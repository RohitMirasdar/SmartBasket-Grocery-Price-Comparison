const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const SQLITE_SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stores (
  store_id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_name TEXT NOT NULL UNIQUE,
  delivery_fee REAL NOT NULL DEFAULT 0.00,
  handling_fee REAL NOT NULL DEFAULT 0.00,
  free_delivery_threshold REAL DEFAULT NULL,
  fee_verified INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  product_id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_name TEXT NOT NULL,
  brand TEXT NOT NULL,
  category TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT 'Regular',
  pack_size TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (product_name, brand, variant, pack_size)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(product_name);

CREATE TABLE IF NOT EXISTS users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  default_pincode TEXT NOT NULL DEFAULT '560001',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_prices (
  price_id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  store_id INTEGER NOT NULL,
  pincode TEXT NOT NULL,
  selling_price REAL NOT NULL,
  mrp REAL DEFAULT NULL,
  stock_status TEXT NOT NULL DEFAULT 'Available' CHECK (stock_status IN ('Available', 'Low Stock', 'Out of Stock')),
  delivery_fee REAL DEFAULT NULL,
  handling_fee REAL DEFAULT NULL,
  collected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source_type TEXT NOT NULL DEFAULT 'Sample',
  is_verified INTEGER NOT NULL DEFAULT 0,
  verified_by INTEGER DEFAULT NULL,
  verified_at TEXT DEFAULT NULL,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_prices_lookup ON product_prices(product_id, pincode, collected_at);
CREATE INDEX IF NOT EXISTS idx_prices_store_pin ON product_prices(store_id, pincode);
CREATE INDEX IF NOT EXISTS idx_prices_verified ON product_prices(is_verified);

CREATE TABLE IF NOT EXISTS price_alerts (
  alert_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  pincode TEXT NOT NULL,
  target_price REAL NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_alerts_active ON price_alerts(product_id, pincode, is_active);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  alert_id INTEGER DEFAULT NULL,
  product_id INTEGER NOT NULL,
  store_id INTEGER NOT NULL,
  price_id INTEGER DEFAULT NULL,
  message TEXT NOT NULL,
  triggered_price REAL NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (alert_id) REFERENCES price_alerts(alert_id) ON DELETE SET NULL,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  FOREIGN KEY (price_id) REFERENCES product_prices(price_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);
`;

function translateMysqlToSqlite(sql) {
  return sql
    .replace(/\bNOW\(\)/gi, "datetime('now', 'localtime')")
    .replace(/DATE_FORMAT\s*\(\s*([^,]+?)\s*,\s*'%Y-%m-%d'\s*\)/gi, "strftime('%Y-%m-%d', $1)");
}

function normalizeParam(val) {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) {
    return val.toISOString().slice(0, 19).replace("T", " ");
  }
  if (typeof val === "boolean") return val ? 1 : 0;
  return val;
}

function seedSqliteFromSqlFile(db, seedFilePath) {
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM stores").get();
  if (countRow && countRow.cnt > 0) {
    return;
  }

  let seedSql = fs.readFileSync(seedFilePath, "utf8").replace(/^\uFEFF/, "");
  seedSql = seedSql
    .replace(/^USE\s+grocery_comparison;\s*$/gim, "")
    .replace(/INSERT INTO /g, "INSERT OR IGNORE INTO ")
    .replace(/ON DUPLICATE KEY UPDATE[\s\S]*?;/g, ";");

  db.exec("BEGIN;");
  try {
    db.exec(seedSql);
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

function createSqlitePool(dbFilePath, seedFilePath) {
  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  const db = new DatabaseSync(dbFilePath);
  db.exec(SQLITE_SCHEMA);

  if (seedFilePath && fs.existsSync(seedFilePath)) {
    seedSqliteFromSqlFile(db, seedFilePath);
  }

  return {
    dialect: "sqlite",
    filePath: dbFilePath,
    async query(sql, params = []) {
      const translated = translateMysqlToSqlite(sql).trim();
      const bound = params.map(normalizeParam);
      const stmt = db.prepare(translated);

      const isRead = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(translated);
      if (isRead) {
        const rows = stmt.all(...bound).map((r) => ({ ...r }));
        return [rows];
      }

      const info = stmt.run(...bound);
      return [
        {
          insertId: Number(info.lastInsertRowid || 0),
          affectedRows: Number(info.changes || 0)
        }
      ];
    },
    close() {
      db.close();
    }
  };
}

module.exports = {
  createSqlitePool
};
