const { isValidPincode, parsePositiveInt, parsePositiveNumber } = require("../utils/validation");

function getDb(req) {
  return req.app.get("db");
}

exports.listAlerts = async (req, res, next) => {
  try {
    const db = getDb(req);
    const [alerts] = await db.query(
      `SELECT a.alert_id, a.product_id, a.pincode, a.target_price, a.is_active, a.created_at,
              p.product_name, p.brand, p.variant, p.pack_size
       FROM price_alerts a
       JOIN products p ON p.product_id = a.product_id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC`,
      [req.user.user_id]
    );
    return res.json({ alerts });
  } catch (err) {
    return next(err);
  }
};

exports.createAlert = async (req, res, next) => {
  try {
    const db = getDb(req);
    const productId = parsePositiveInt(req.body && req.body.productId);
    const pincode = String((req.body && req.body.pincode) || "560001").trim();
    const targetPrice = parsePositiveNumber(req.body && req.body.targetPrice);

    if (!productId) {
      return res.status(400).json({ message: "Valid Product ID is required." });
    }
    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required." });
    }
    if (!targetPrice) {
      return res.status(400).json({ message: "Target price must be a positive number." });
    }

    const [products] = await db.query(
      "SELECT product_id, product_name, brand, pack_size FROM products WHERE product_id = ? LIMIT 1",
      [productId]
    );
    if (products.length === 0) {
      return res.status(404).json({ message: `Product #${productId} not found.` });
    }

    const [result] = await db.query(
      `INSERT INTO price_alerts (user_id, product_id, pincode, target_price, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [req.user.user_id, productId, pincode, targetPrice]
    );

    // Also check if an already-verified available price currently meets the target
    const [matchingVerified] = await db.query(
      `SELECT pp.price_id, pp.store_id, pp.selling_price, s.store_name
       FROM product_prices pp
       JOIN stores s ON s.store_id = pp.store_id
       WHERE pp.product_id = ? AND pp.pincode = ? AND pp.is_verified = 1
         AND pp.stock_status != 'Out of Stock' AND pp.selling_price <= ?
       ORDER BY pp.selling_price ASC
       LIMIT 1`,
      [productId, pincode, targetPrice]
    );

    if (matchingVerified.length > 0) {
      const m = matchingVerified[0];
      const prod = products[0];
      const message = `Verified Match Found: ${prod.brand} ${prod.product_name} (${prod.pack_size}) is already ₹${Number(m.selling_price).toFixed(2)} at ${m.store_name} (PIN ${pincode}), meeting your target ≤ ₹${targetPrice.toFixed(2)}.`;
      await db.query(
        `INSERT INTO notifications (user_id, alert_id, product_id, store_id, price_id, message, triggered_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [req.user.user_id, result.insertId, productId, m.store_id, m.price_id, message, m.selling_price]
      );
    }

    return res.status(201).json({
      message: "Price alert created.",
      alert_id: result.insertId,
      immediateMatch: matchingVerified.length > 0
    });
  } catch (err) {
    return next(err);
  }
};

exports.deleteAlert = async (req, res, next) => {
  try {
    const db = getDb(req);
    const alertId = parsePositiveInt(req.params.id);
    if (!alertId) {
      return res.status(400).json({ message: "Valid Alert ID is required." });
    }

    const [result] = await db.query(
      "DELETE FROM price_alerts WHERE alert_id = ? AND user_id = ?",
      [alertId, req.user.user_id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Alert not found." });
    }
    return res.json({ message: "Price alert removed." });
  } catch (err) {
    return next(err);
  }
};

exports.listNotifications = async (req, res, next) => {
  try {
    const db = getDb(req);
    const [notifications] = await db.query(
      `SELECT n.notification_id, n.alert_id, n.product_id, n.store_id, n.price_id,
              n.message, n.triggered_price, n.is_read, n.created_at,
              p.product_name, p.brand, p.pack_size, s.store_name
       FROM notifications n
       JOIN products p ON p.product_id = n.product_id
       JOIN stores s ON s.store_id = n.store_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.notification_id DESC
       LIMIT 50`,
      [req.user.user_id]
    );
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    return res.json({ unreadCount, notifications });
  } catch (err) {
    return next(err);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    const db = getDb(req);
    const notificationId = parsePositiveInt(req.params.id);
    if (!notificationId) {
      return res.status(400).json({ message: "Valid Notification ID is required." });
    }

    const [result] = await db.query(
      "UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?",
      [notificationId, req.user.user_id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Notification not found." });
    }
    return res.json({ message: "Notification marked as read." });
  } catch (err) {
    return next(err);
  }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    const db = getDb(req);
    await db.query("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.user_id]);
    return res.json({ message: "All notifications marked as read." });
  } catch (err) {
    return next(err);
  }
};
