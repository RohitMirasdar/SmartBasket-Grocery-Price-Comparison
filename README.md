# Multi-Store Grocery Price Comparison & Smart Shopping Recommendation System

A full-stack web application + Random Forest ML price prediction service comparing exact grocery products across **DMart**, **JioMart**, **Zepto**, and **Blinkit** (configured initially for Bengaluru PIN codes `560001`, `560034`, `560038`).

> **Data Notice:** Pre-seeded prices tagged `Sample` are demonstration dataset values, not live retailer prices. Prices entered or confirmed by an administrator are marked `Verified` with timestamps and stock status.

---

## Project Structure

```
feft project/
├── backend/              # Node.js + Express + MySQL REST API (Port 5000)
│   ├── config/db.js
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── scripts/initDb.js
│   ├── tests/
│   ├── utils/
│   ├── app.js
│   └── server.js
├── frontend/             # React + Vite + Recharts UI (Port 5173)
│   └── src/
│       ├── components/
│       ├── context/
│       ├── pages/
│       └── services/
├── ml-model/             # Python + Scikit-learn + FastAPI ML API (Port 8000)
│   ├── train_model.py
│   ├── predict_api.py
│   ├── test_ml.py
│   └── requirements.txt
├── database/             # MySQL schema & seed scripts
│   ├── schema.sql
│   └── seed.sql
└── datasets/             # Sample datasets for ML training & CSV upload testing
    ├── products_seed.csv
    ├── price_history.csv
    └── sample_upload.csv
```

---

## Features Implemented

- **Exact Brand, Variant & Pack-Size Matching:** `500 g` and `1 kg` packs are stored and compared separately.
- **4-Store Comparison & Cheapest Available Store:** Excludes `Out of Stock` and `Not Listed` entries when determining the cheapest store; highlights stale records (`> 7 days` old) and verification badges.
- **Complete Shopping Basket Comparison:** Calculates `Basket Total = Sum(Product Price * Quantity) + Verified Delivery & Handling Fees`, flags incomplete stores missing items, and identifies the lowest complete basket.
- **Price History Charts:** Interactive Recharts line charts (7-day, 30-day, and 60-day trends) with highest/lowest/average and percentage-change metrics.
- **ML Price Forecasting (7-Day & 30-Day):** Chronologically evaluated `RandomForestRegressor` (benchmarked against a last-known-price baseline) served via FastAPI for iterative multi-day price estimates.
- **User Accounts & Price Alerts:** JWT authentication with bcrypt password hashing; users can set target prices and receive website notifications when an admin verifies a qualifying price drop.
- **Admin Dashboard:** Role-protected controls to add products, update store fee policies, enter prices, upload CSV price batches, verify prices, update availability, and remove incorrect records.
- **Savings & Comparison Reports:** Store win frequency charts, category savings breakdowns, and CSV export.

---

## Prerequisites & Setup (Windows)

1. **MySQL Community Server** (running locally on port `3306`)
2. **Node.js** (tested with Node `v26.14.0` and `npm.cmd`)
3. **Python 3.11** (`py -3.11`)

> **Windows PowerShell tip:** If `npm` fails with an ExecutionPolicy error on `npm.ps1`, run `npm.cmd` (or run inside Command Prompt / `cmd /c "npm ..."`).

### Quick Start — Single Unified Localhost (`http://localhost:5000`)

The backend supports `DB_CLIENT=auto` (default in `backend/.env`), which connects to MySQL when configured and automatically initializes a pre-seeded local SQLite database (`database/grocery_local.db`) otherwise. It also starts the Python ML service and serves the built React app on a single port:

```cmd
cd backend
npm.cmd start
```

Open **http://localhost:5000** in your browser.

### Optional: Using MySQL Instead of Local SQLite

Edit `backend/.env` and replace `YOUR_MYSQL_PASSWORD` with your MySQL root password (and optionally set `DB_CLIENT=mysql`):

```env
PORT=5000
DB_CLIENT=auto
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=grocery_comparison
JWT_SECRET=change_this_to_a_long_random_secret_string
ML_API_URL=http://127.0.0.1:8000
```

Then run either:
- **Option A (Automatic):**
  ```cmd
  cd backend
  npm.cmd run db:init
  ```
- **Option B (MySQL Workbench):** Execute `database/schema.sql` followed by `database/seed.sql`.

### Optional: Running the 3 Services Separately in Development

1. **Terminal 1 — Node.js Backend (`http://localhost:5000`):** `cd backend` → `npm.cmd start`
2. **Terminal 2 — Python ML API (`http://127.0.0.1:8000`):** `cd ml-model` → `venv\Scripts\uvicorn.exe predict_api:app --reload --port 8000`
3. **Terminal 3 — React Dev Server (`http://localhost:5173`):** `cd frontend` → `npm.cmd run dev`

---

## Seeded Demo Accounts

- **Shopper Account:** `user@grocerycompare.local` / `User@123`
- **Admin Account:** `admin@grocerycompare.local` / `Admin@123`

---

## Running Tests

- **Backend API & Pricing Tests:**
  ```cmd
  cd backend
  npm.cmd test
  ```
- **ML API Tests:**
  ```cmd
  cd ml-model
  venv\Scripts\python.exe -m unittest test_ml.py
  ```
- **Frontend Production Build Check:**
  ```cmd
  cd frontend
  npm.cmd run build
  ```
