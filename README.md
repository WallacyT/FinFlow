# FinFlow — Guia de instalação

## Estrutura de arquivos

```
finflow/
├── server.js           ← Servidor Node.js
├── login.html          ← Página de login
├── controle-gastos.html← Dashboard principal
├── finflow.db          ← Banco SQLite (criado automaticamente)
└── package.json        ← (gerado pelo npm init)
```

---

## 1. Instalar dependências

```bash
npm init -y
npm install express better-sqlite3 bcryptjs jsonwebtoken cors
```

---

## 2. Rodar o servidor

```bash
node server.js
```

Saída esperada:
```
✅  FinFlow rodando em http://localhost:3000
📁  Banco de dados: finflow.db
```

---

## 3. Abrir no navegador

Abra `login.html` no navegador (ou sirva com a extensão Live Server do VS Code).

---

## Banco de dados (SQLite)

O arquivo `finflow.db` é criado automaticamente na primeira execução.

### Tabelas

| Tabela     | Campos principais                              |
|------------|------------------------------------------------|
| `users`    | id, name, email, password (hash), profile      |
| `salaries` | id, user_id, value, month                      |
| `extras`   | id, user_id, description, value, date          |
| `expenses` | id, user_id, description, category, value, date|

### Ver dados direto no banco

```bash
# Instalar cliente SQLite (se não tiver)
# macOS:   brew install sqlite
# Ubuntu:  sudo apt install sqlite3

sqlite3 finflow.db

# Comandos úteis dentro do sqlite3:
.tables
SELECT * FROM users;
SELECT * FROM expenses;
.quit
```

---

## Variáveis de ambiente (opcional)

```bash
PORT=3000                        # Porta do servidor
JWT_SECRET=sua-chave-secreta     # Troque em produção!
```

---

## API — Exemplos com curl

### Criar conta
```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"João","email":"joao@email.com","password":"123456"}'
```

### Login
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"joao@email.com","password":"123456"}'
```

### Adicionar gasto (com token)
```bash
curl -X POST http://localhost:3000/expenses \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer SEU_TOKEN_AQUI" \
  -d '{"description":"Aluguel","category":"Moradia","value":1200,"date":"2025-04-01"}'
```

### Resumo do mês
```bash
curl http://localhost:3000/summary?month=2025-04 \
  -H "Authorization: Bearer SEU_TOKEN_AQUI"
```
