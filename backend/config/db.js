const path = require("path");
const mysql = require("mysql2/promise");
const { createSqlitePool } = require("./sqliteDb");
require("dotenv").config();

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "grocery_comparison",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 3000
};

let activeClient = null;
let activeMode = "uninitialized";
let mysqlPool = null;

function getMysqlPool() {
  if (!mysqlPool) {
    mysqlPool = mysql.createPool(dbConfig);
  }
  return mysqlPool;
}

async function initActiveDb() {
  const requested = String(process.env.DB_CLIENT || "auto").trim().toLowerCase();
  const hasRealMysqlPassword =
    Boolean(process.env.DB_PASSWORD) && process.env.DB_PASSWORD !== "YOUR_MYSQL_PASSWORD";

  if (requested === "mysql" || (requested === "auto" && hasRealMysqlPassword)) {
    try {
      const candidate = getMysqlPool();
      const conn = await candidate.getConnection();
      try {
        await conn.ping();
      } finally {
        conn.release();
      }
      activeClient = candidate;
      activeMode = "mysql";
      return activeMode;
    } catch (err) {
      if (requested === "mysql") {
        throw err;
      }
      // Fall back cleanly to local SQLite in auto mode
    }
  }

  const sqlitePath = process.env.SQLITE_DB_PATH
    ? path.resolve(process.env.SQLITE_DB_PATH)
    : path.resolve(__dirname, "../../database/grocery_local.db");
  const seedPath = path.resolve(__dirname, "../../database/seed.sql");

  activeClient = createSqlitePool(sqlitePath, seedPath);
  activeMode = "sqlite";
  return activeMode;
}

const pool = {
  async query(sql, params = []) {
    if (!activeClient) {
      await initActiveDb();
    }
    return activeClient.query(sql, params);
  }
};

function getDbMode() {
  return activeMode;
}

async function testConnection() {
  if (!activeClient) {
    await initActiveDb();
  }
  await activeClient.query("SELECT 1");
  return true;
}

module.exports = {
  pool,
  dbConfig,
  initActiveDb,
  getDbMode,
  testConnection
};
