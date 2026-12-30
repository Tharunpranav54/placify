# Placify Institute — Real-Time Full-Stack EdTech Platform

Complete production-ready website built strictly following the **Placify Complete Website Flow**:
**Home Page → Student Flow → Trainer Flow → Admin Flow → HR Flow (+ Owner Flow)**.

## Quick Start (Local — Zero Setup)
```bash
cd placify-app
python app.py
```
Open: `http://127.0.0.1:5000`

Default runs on **SQLite in WAL mode** (auto-initialized & seeded on first launch).

## Demo Accounts (Password: `Placify@123`)
| Role | Email |
|---|---|
| Student | `student@placify.edu` |
| Trainer | `trainer@placify.edu` |
| Admin | `admin@placify.edu` |
| HR | `hr@placify.edu` |
| Owner | `owner@placify.edu` |

> Tip: Replace or remove demo accounts before going live publicly.

## Switching to MySQL (for 1,000+ Simultaneous Users)
1. Create a MySQL 8+ database named `placify`.
2. Import `schema_mysql.sql`:
   ```bash
   mysql -u root -p placify < schema_mysql.sql
   ```
3. Copy `.env.example` to `.env` and set:
   ```env
   DB_BACKEND=mysql
   MYSQL_HOST=your-db-host
   MYSQL_USER=your-db-user
   MYSQL_PASSWORD=your-db-password
   MYSQL_DATABASE=placify
   MYSQL_POOL_SIZE=32
   DEV_EXPOSE_OTP=false
   SECRET_KEY=your-long-random-secret
   ```
4. Run with production WSGI server:
   - **Linux / Docker / Cloud (Render, Railway, Fly.io, VPS):** `gunicorn -w 4 --threads 16 -b 0.0.0.0:5000 app:app`
   - **Windows Server:** `waitress-serve --threads=32 --listen=0.0.0.0:5000 app:app`

## Architecture Highlights for 1,000+ Concurrent Users
- **Stateless HMAC-SHA256 Bearer Tokens** (no shared memory session lock)
- **PBKDF2-SHA256 Password Hashing** & **Sliding-Window Login Rate Limiting**
- **Server-Sent Events (SSE) Real-Time Hub** (`/api/stream`) — instant UI sync with bounded per-client queues
- **Database Indexes** on every foreign key & filter column
- **Connection Pooling** (`MySQLConnectionPool`, up to 32 pooled connections per worker)
- **Server-Side Pagination** on student & admin lists
- **Role-Based Access Control (RBAC)** enforced on every backend route

## Load Testing (1,000 Requests)
```bash
python load_test.py --url http://127.0.0.1:5000/api/public/courses --users 1000 --concurrency 100
```

## Publishing Online (Under Tharun's Account)
Push the `placify-app/` folder to **Tharun's** GitHub account/repository (e.g., `github.com/tharun/placify`) and deploy via:
- **Railway / Render / Fly.io** using the included `Dockerfile`
- Connect a managed **MySQL 8** database (e.g., PlanetScale/Aiven/Railway MySQL)
- Add your custom domain with HTTPS
