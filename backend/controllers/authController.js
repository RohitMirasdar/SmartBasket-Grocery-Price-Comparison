const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../middleware/authMiddleware");
const { isValidPincode } = require("../utils/validation");

function getDb(req) {
  return req.app.get("db");
}

function signToken(user) {
  return jwt.sign(
    {
      user_id: user.user_id,
      email: user.email,
      full_name: user.full_name,
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

exports.register = async (req, res, next) => {
  try {
    const db = getDb(req);
    const { full_name, email, password, default_pincode = "560001" } = req.body || {};

    if (!full_name || String(full_name).trim().length < 2) {
      return res.status(400).json({ message: "Full name must be at least 2 characters." });
    }
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: "Please provide a valid email address." });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters." });
    }
    if (!isValidPincode(default_pincode)) {
      return res.status(400).json({ message: "Default PIN code must be a valid 6-digit Indian PIN code." });
    }

    const [existing] = await db.query("SELECT user_id FROM users WHERE email = ? LIMIT 1", [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [result] = await db.query(
      "INSERT INTO users (full_name, email, password_hash, role, default_pincode) VALUES (?, ?, ?, 'user', ?)",
      [String(full_name).trim(), cleanEmail, passwordHash, String(default_pincode).trim()]
    );

    const user = {
      user_id: result.insertId,
      full_name: String(full_name).trim(),
      email: cleanEmail,
      role: "user",
      default_pincode: String(default_pincode).trim()
    };

    return res.status(201).json({
      message: "Registration successful.",
      token: signToken(user),
      user
    });
  } catch (err) {
    return next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const db = getDb(req);
    const { email, password } = req.body || {};

    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const [rows] = await db.query(
      "SELECT user_id, full_name, email, password_hash, role, default_pincode, created_at FROM users WHERE email = ? LIMIT 1",
      [cleanEmail]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const found = rows[0];
    const passwordMatches = await bcrypt.compare(String(password), found.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const user = {
      user_id: found.user_id,
      full_name: found.full_name,
      email: found.email,
      role: found.role,
      default_pincode: found.default_pincode,
      created_at: found.created_at
    };

    return res.json({
      message: "Login successful.",
      token: signToken(user),
      user
    });
  } catch (err) {
    return next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const db = getDb(req);
    const [rows] = await db.query(
      "SELECT user_id, full_name, email, role, default_pincode, created_at FROM users WHERE user_id = ? LIMIT 1",
      [req.user.user_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "User profile not found." });
    }
    return res.json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const db = getDb(req);
    const { full_name, default_pincode } = req.body || {};

    if (!full_name || String(full_name).trim().length < 2) {
      return res.status(400).json({ message: "Full name must be at least 2 characters." });
    }
    if (!isValidPincode(default_pincode)) {
      return res.status(400).json({ message: "Default PIN code must be a valid 6-digit Indian PIN code." });
    }

    await db.query(
      "UPDATE users SET full_name = ?, default_pincode = ? WHERE user_id = ?",
      [String(full_name).trim(), String(default_pincode).trim(), req.user.user_id]
    );

    const [rows] = await db.query(
      "SELECT user_id, full_name, email, role, default_pincode, created_at FROM users WHERE user_id = ? LIMIT 1",
      [req.user.user_id]
    );

    return res.json({ message: "Profile updated.", user: rows[0] });
  } catch (err) {
    return next(err);
  }
};
