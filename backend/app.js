const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const axios = require("axios");
const { getDbMode } = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const priceRoutes = require("./routes/priceRoutes");
const basketRoutes = require("./routes/basketRoutes");
const alertRoutes = require("./routes/alertRoutes");
const predictionRoutes = require("./routes/predictionRoutes");
const adminRoutes = require("./routes/adminRoutes");

function createApp(dbPool, options = {}) {
  const app = express();

  app.set("db", dbPool);
  if (options.mlApiUrl) {
    app.set("mlApiUrl", options.mlApiUrl);
  }

  const configuredOrigin = options.corsOrigin || process.env.CORS_ORIGIN;
  let corsOriginOption = true;
  if (configuredOrigin && configuredOrigin !== "*") {
    const allowed = configuredOrigin.split(",").map((o) => o.trim()).filter(Boolean);
    if (allowed.includes("http://localhost:5173") && !allowed.includes("http://127.0.0.1:5173")) {
      allowed.push("http://127.0.0.1:5173");
    }
    if (allowed.includes("http://localhost:5000") && !allowed.includes("http://127.0.0.1:5000")) {
      allowed.push("http://127.0.0.1:5000");
    }
    corsOriginOption = allowed;
  }

  app.use(cors({
    origin: corsOriginOption
  }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/status", (req, res) => {
    res.send("Grocery Price Comparison API Running");
  });

  app.get("/api/health", async (req, res) => {
    const mlBaseUrl = (app.get("mlApiUrl") || process.env.ML_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    let mlStatus = "offline";
    try {
      const mlRes = await axios.get(`${mlBaseUrl}/health`, { timeout: 1500 });
      if (mlRes.status === 200) mlStatus = "connected";
    } catch {
      mlStatus = "offline";
    }

    try {
      await dbPool.query("SELECT 1");
      return res.json({
        status: "ok",
        database: "connected",
        dbMode: dbPool.dialect || getDbMode(),
        mlService: mlStatus
      });
    } catch (err) {
      return res.status(503).json({
        status: "degraded",
        database: "disconnected",
        mlService: mlStatus,
        message: "Unable to connect to database."
      });
    }
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/prices", priceRoutes);
  app.use("/api/basket", basketRoutes);
  app.use("/api/alerts", alertRoutes);
  app.use("/api/predictions", predictionRoutes);
  app.use("/api/admin", adminRoutes);

  app.use("/api", (req, res) => {
    res.status(404).json({ message: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  const distDir = options.frontendDistDir || path.resolve(__dirname, "../frontend/dist");
  const indexHtml = path.join(distDir, "index.html");
  const shouldServeFrontend = options.serveFrontend !== false && fs.existsSync(indexHtml);

  if (shouldServeFrontend) {
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      res.sendFile(indexHtml);
    });
  } else {
    app.get("/", (req, res) => {
      res.send("Grocery Price Comparison API Running");
    });
    app.use((req, res) => {
      res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === "entity.parse.failed") {
      return res.status(400).json({ message: "Invalid JSON payload." });
    }
    if (err && (err.message === "Only .csv files are accepted." || err.code === "LIMIT_FILE_SIZE")) {
      return res.status(400).json({ message: err.message });
    }
    if (err && (err.code === "ECONNREFUSED" || err.code === "PROTOCOL_CONNECTION_LOST" || err.code === "ER_ACCESS_DENIED_ERROR" || err.code === "ER_BAD_DB_ERROR")) {
      return res.status(503).json({
        message: "Database connection failed. Ensure database is running and credentials are configured.",
        code: err.code
      });
    }
    console.error("Unhandled API Error:", err);
    return res.status(err.status || 500).json({
      message: err.message || "Internal server error."
    });
  });

  return app;
}

module.exports = { createApp };
