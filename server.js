// ═══════════════════════════════════════════════════════
//  FinFlow — Servidor Node.js
//  Dependências: npm install express better-sqlite3 bcryptjs jsonwebtoken cors
// ═══════════════════════════════════════════════════════
require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const Database   = require('better-sqlite3');
const path       = require('path');

const app    = express();
const PORT   = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'finflow-secret-troque-em-producao';

// ── Banco de dados ──────────────────────────────────────
const db = new Database(path.join(__dirname, 'finflow.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── Criação das tabelas ─────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    email      TEXT    UNIQUE NOT NULL,
    password   TEXT    NOT NULL,
    profile    TEXT    NOT NULL DEFAULT 'economico',
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS salaries (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    value      REAL    NOT NULL,
    month      TEXT    NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS extras (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT    NOT NULL,
    value       REAL    NOT NULL,
    date        TEXT    NOT NULL,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT    NOT NULL,
    category    TEXT    NOT NULL,
    value       REAL    NOT NULL,
    date        TEXT    NOT NULL,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// ── Middlewares ─────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // serve os HTMLs na mesma pasta
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'login.html'));
});





// Middleware de autenticação JWT
function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer '))
    return res.status(401).json({ error: 'Token não fornecido' });
  try {
    req.user = jwt.verify(header.slice(7), SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido ou expirado' });
  }
}

// ── ROTAS DE AUTENTICAÇÃO ───────────────────────────────

// POST /auth/register
app.post('/auth/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Senha deve ter ao menos 6 caracteres' });

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'E-mail já cadastrado' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)')
                 .run(name, email, hash);

  res.status(201).json({ message: 'Conta criada com sucesso', userId: info.lastInsertRowid });
});

// POST /auth/login
app.post('/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'E-mail e senha são obrigatórios' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'E-mail ou senha incorretos' });

  const token = jwt.sign({ id: user.id, email: user.email }, SECRET, { expiresIn: '7d' });
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, profile: user.profile }
  });
});

// ── ROTAS DE PERFIL ─────────────────────────────────────

// GET /me
app.get('/me', auth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, profile, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

// PATCH /me/profile
app.patch('/me/profile', auth, (req, res) => {
  const { profile } = req.body;
  const valid = ['economico', 'investidor', 'gastao'];
  if (!valid.includes(profile)) return res.status(400).json({ error: 'Perfil inválido' });
  db.prepare('UPDATE users SET profile = ? WHERE id = ?').run(profile, req.user.id);
  res.json({ message: 'Perfil atualizado' });
});

// ── ROTAS DE SALÁRIO ────────────────────────────────────

// GET /salaries
app.get('/salaries', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM salaries WHERE user_id = ? ORDER BY month DESC').all(req.user.id);
  res.json(rows);
});

// POST /salaries
app.post('/salaries', auth, (req, res) => {
  const { value, month } = req.body;
  if (!value || !month) return res.status(400).json({ error: 'Valor e mês são obrigatórios' });
  const info = db.prepare('INSERT INTO salaries (user_id, value, month) VALUES (?, ?, ?)')
                 .run(req.user.id, value, month);
  res.status(201).json({ id: info.lastInsertRowid, value, month });
});

// DELETE /salaries/:id
app.delete('/salaries/:id', auth, (req, res) => {
  const info = db.prepare('DELETE FROM salaries WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Não encontrado' });
  res.json({ message: 'Removido' });
});

// ── ROTAS DE RENDA EXTRA ────────────────────────────────

// GET /extras
app.get('/extras', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM extras WHERE user_id = ? ORDER BY date DESC').all(req.user.id);
  res.json(rows);
});

// POST /extras
app.post('/extras', auth, (req, res) => {
  const { description, value, date } = req.body;
  if (!description || !value || !date)
    return res.status(400).json({ error: 'Descrição, valor e data são obrigatórios' });
  const info = db.prepare('INSERT INTO extras (user_id, description, value, date) VALUES (?, ?, ?, ?)')
                 .run(req.user.id, description, value, date);
  res.status(201).json({ id: info.lastInsertRowid, description, value, date });
});

// DELETE /extras/:id
app.delete('/extras/:id', auth, (req, res) => {
  const info = db.prepare('DELETE FROM extras WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Não encontrado' });
  res.json({ message: 'Removido' });
});

// ── ROTAS DE GASTOS ─────────────────────────────────────

// GET /expenses  (suporta ?month=2025-04)
app.get('/expenses', auth, (req, res) => {
  const { month } = req.query;
  let rows;
  if (month) {
    rows = db.prepare("SELECT * FROM expenses WHERE user_id = ? AND strftime('%Y-%m', date) = ? ORDER BY date DESC")
             .all(req.user.id, month);
  } else {
    rows = db.prepare('SELECT * FROM expenses WHERE user_id = ? ORDER BY date DESC').all(req.user.id);
  }
  res.json(rows);
});

// POST /expenses
app.post('/expenses', auth, (req, res) => {
  const { description, category, value, date } = req.body;
  if (!description || !category || !value || !date)
    return res.status(400).json({ error: 'Todos os campos são obrigatórios' });
  const info = db.prepare('INSERT INTO expenses (user_id, description, category, value, date) VALUES (?, ?, ?, ?, ?)')
                 .run(req.user.id, description, category, value, date);
  res.status(201).json({ id: info.lastInsertRowid, description, category, value, date });
});

// DELETE /expenses/:id
app.delete('/expenses/:id', auth, (req, res) => {
  const info = db.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Não encontrado' });
  res.json({ message: 'Removido' });
});

// ── ROTA DE RESUMO ──────────────────────────────────────

// GET /summary?month=2025-04
app.get('/summary', auth, (req, res) => {
  const { month } = req.query;
  const uid = req.user.id;

  const salRow = month
    ? db.prepare('SELECT COALESCE(SUM(value),0) as total FROM salaries WHERE user_id = ? AND month = ?').get(uid, month)
    : db.prepare('SELECT COALESCE(SUM(value),0) as total FROM salaries WHERE user_id = ?').get(uid);

  const extRow = month
    ? db.prepare("SELECT COALESCE(SUM(value),0) as total FROM extras WHERE user_id = ? AND strftime('%Y-%m', date) = ?").get(uid, month)
    : db.prepare('SELECT COALESCE(SUM(value),0) as total FROM extras WHERE user_id = ?').get(uid);

  const expRow = month
    ? db.prepare("SELECT COALESCE(SUM(value),0) as total FROM expenses WHERE user_id = ? AND strftime('%Y-%m', date) = ?").get(uid, month)
    : db.prepare('SELECT COALESCE(SUM(value),0) as total FROM expenses WHERE user_id = ?').get(uid);

  const byCategory = db.prepare(
    month
      ? "SELECT category, SUM(value) as total FROM expenses WHERE user_id = ? AND strftime('%Y-%m', date) = ? GROUP BY category"
      : 'SELECT category, SUM(value) as total FROM expenses WHERE user_id = ? GROUP BY category'
  ).all(uid, ...(month ? [month] : []));

  const salary    = salRow.total;
  const extras    = extRow.total;
  const expenses  = expRow.total;
  const totalIn   = salary + extras;
  const balance   = totalIn - expenses;

  res.json({ salary, extras, expenses, totalIn, balance, byCategory });
});

// ── INICIA SERVIDOR ─────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅  FinFlow rodando em http://localhost:${PORT}`);
  console.log(`📁  Banco de dados: finflow.db`);
  console.log(`\nRotas disponíveis:`);
  console.log(`  POST   /auth/register`);
  console.log(`  POST   /auth/login`);
  console.log(`  GET    /me`);
  console.log(`  PATCH  /me/profile`);
  console.log(`  GET    /salaries`);
  console.log(`  POST   /salaries`);
  console.log(`  DELETE /salaries/:id`);
  console.log(`  GET    /extras`);
  console.log(`  POST   /extras`);
  console.log(`  DELETE /extras/:id`);
  console.log(`  GET    /expenses[?month=YYYY-MM]`);
  console.log(`  POST   /expenses`);
  console.log(`  DELETE /expenses/:id`);
  console.log(`  GET    /summary[?month=YYYY-MM]\n`);
});
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});