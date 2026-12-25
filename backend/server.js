require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const axios = require("axios");
const { pool, initActiveDb, getDbMode } = require("./config/db");
const { createApp } = require("./app");

const PORT = Number(process.env.PORT || 5000);
const ML_API_URL = (process.env.ML_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

let mlProcess = null;

async function isMlReady() {
  try {
    const res = await axios.get(`${ML_API_URL}/health`, { timeout: 1000 });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function ensureMlService() {
  if (await isMlReady()) {
    console.log(`ML Prediction API already running at ${ML_API_URL}`);
    return;
  }

  const mlDir = path.resolve(__dirname, "../ml-model");
  const venvPython = path.join(mlDir, "venv", "Scripts", "python.exe");
  const pythonCmd = fs.existsSync(venvPython) ? venvPython : "py";
  const baseArgs = fs.existsSync(venvPython) ? [] : ["-3.11"];

  const parsedUrl = new URL(ML_API_URL);
  const host = parsedUrl.hostname || "127.0.0.1";
  const port = parsedUrl.port || "8000";

  mlProcess = spawn(
    pythonCmd,
    [...baseArgs, "-m", "uvicorn", "predict_api:app", "--host", host, "--port", port],
    {
      cwd: mlDir,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    }
  );

  mlProcess.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    if (msg && !msg.includes("INFO:")) {
      console.error("[ML API]", msg);
    }
  });

  mlProcess.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.warn(`ML API process exited with code ${code}`);
    }
    mlProcess = null;
  });

  for (let i = 0; i < 30; i += 1) {
    if (await isMlReady()) {
      console.log(`ML Prediction API started cleanly at ${ML_API_URL}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  console.warn("ML Prediction API did not respond within timeout; predictions may be temporarily unavailable.");
}

function cleanupChildren() {
  if (mlProcess && !mlProcess.killed) {
    try {
      mlProcess.kill();
    } catch {
      // ignore cleanup errors
    }
  }
}

process.on("SIGINT", () => {
  cleanupChildren();
  process.exit(0);
});
process.on("SIGTERM", () => {
  cleanupChildren();
  process.exit(0);
});
process.on("exit", cleanupChildren);

async function start() {
  const mode = await initActiveDb();
  console.log(`Database ready (mode: ${mode})`);

  await ensureMlService();

  const app = createApp(pool, { serveFrontend: true });
  app.listen(PORT, () => {
    console.log(`SmartBasket Unified App running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Fatal startup error:", err);
  cleanupChildren();
  process.exit(1);
});
