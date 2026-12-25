const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

async function initDatabase() {
  const schemaPath = path.resolve(__dirname, "../../database/schema.sql");
  const seedPath = path.resolve(__dirname, "../../database/seed.sql");

  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  const seedSql = fs.readFileSync(seedPath, "utf8");

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    multipleStatements: true
  });

  try {
    console.log("Running database/schema.sql...");
    await connection.query(schemaSql);
    console.log("Running database/seed.sql...");
    await connection.query(seedSql);
    console.log("Database schema and sample seed data initialized successfully!");
  } finally {
    await connection.end();
  }
}

initDatabase().catch((err) => {
  console.error("Failed to initialize MySQL database:", err.code || err.message);
  console.error("Check backend/.env (DB_HOST, DB_USER, DB_PASSWORD) and ensure MySQL Server is running.");
  process.exit(1);
});
