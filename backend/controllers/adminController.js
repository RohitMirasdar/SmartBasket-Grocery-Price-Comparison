const { parse } = require("csv-parse/sync");
const {
  isValidPincode,
  parsePositiveInt,
  parsePositiveNumber,
  parseNonNegativeNumber,
  isValidStockStatus
} = require("../utils/validation");
const { evaluateAlertTriggers } = require("../utils/pricing");

function getDb(req) {
  return req.app.get("db");
}

exports.createProduct = async (req, res, next) => {
  try {
    const db = getDb(req);
    const {
      product_name,
      brand,
      category,
      variant = "Regular",
      pack_size
    } = req.body || {};

    if (!product_name || !brand || !category || !pack_size) {
      return res.status(400).json({
        message: "product_name, brand, category, and pack_size are required."
      });
    }

    const cleanName = String(product_name).trim();
    const cleanBrand = String(brand).trim();
    const cleanCat = String(category).trim();
    const cleanVariant = String(variant || "Regular").trim();
    const cleanPack = String(pack_size).trim();

    const [existing] = await db.query(
      `SELECT product_id FROM products
       WHERE LOWER(product_name) = LOWER(?) AND LOWER(brand) = LOWER(?)
         AND LOWER(variant) = LOWER(?) AND LOWER(pack_size) = LOWER(?)
       LIMIT 1`,
      [cleanName, cleanBrand, cleanVariant, cleanPack]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        message: "A product with the exact same name, brand, variant, and pack size already exists."
      });
    }

    const [result] = await db.query(
      `INSERT INTO products (product_name, brand, category, variant, pack_size)
       VALUES (?, ?, ?, ?, ?)`,
      [cleanName, cleanBrand, cleanCat, cleanVariant, cleanPack]
    );

    return res.status(201).json({
      message: "Product added successfully.",
      product: {
        product_id: result.insertId,
        product_name: cleanName,
        brand: cleanBrand,
        category: cleanCat,
        variant: cleanVariant,
        pack_size: cleanPack
      }
    });
  } catch (err) {
    return next(err);
  }
};

exports.listStores = async (req, res, next) => {
  try {
    const db = getDb(req);
    const [stores] = await db.query(
      `SELECT store_id, store_name, delivery_fee, handling_fee, free_delivery_threshold,
              fee_verified, notes, is_active, created_at
       FROM stores
       ORDER BY store_id ASC`
    );
    return res.json({ stores });
  } catch (err) {
    return next(err);
  }
};

exports.upsertStore = async (req, res, next) => {
  try {
    const db = getDb(req);
    const storeIdParam = parsePositiveInt(req.params.id);
    const {
      store_name,
      delivery_fee = 0,
      handling_fee = 0,
      free_delivery_threshold = null,
      fee_verified = false,
      notes = "",
      is_active = true
    } = req.body || {};

    if (!store_name || String(store_name).trim().length < 2) {
      return res.status(400).json({ message: "Store name is required." });
    }

    const cleanDelivery = parseNonNegativeNumber(delivery_fee);
    const cleanHandling = parseNonNegativeNumber(handling_fee);
    if (cleanDelivery === null || cleanHandling === null) {
      return res.status(400).json({ message: "Delivery fee and handling fee must be non-negative numbers." });
    }

    let cleanThreshold = null;
    if (free_delivery_threshold !== null && free_delivery_threshold !== "") {
      cleanThreshold = parseNonNegativeNumber(free_delivery_threshold);
      if (cleanThreshold === null) {
        return res.status(400).json({ message: "Free delivery threshold must be a non-negative number." });
      }
    }

    const cleanName = String(store_name).trim();
    const cleanNotes = notes ? String(notes).trim() : null;
    const verifiedFlag = fee_verified ? 1 : 0;
    const activeFlag = is_active ? 1 : 0;

    if (storeIdParam) {
      const [result] = await db.query(
        `UPDATE stores
         SET store_name = ?, delivery_fee = ?, handling_fee = ?, free_delivery_threshold = ?,
             fee_verified = ?, notes = ?, is_active = ?
         WHERE store_id = ?`,
        [cleanName, cleanDelivery, cleanHandling, cleanThreshold, verifiedFlag, cleanNotes, activeFlag, storeIdParam]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: `Store #${storeIdParam} not found.` });
      }
      return res.json({ message: "Store information updated." });
    }

    const [existing] = await db.query("SELECT store_id FROM stores WHERE LOWER(store_name) = LOWER(?) LIMIT 1", [cleanName]);
    if (existing.length > 0) {
      await db.query(
        `UPDATE stores
         SET delivery_fee = ?, handling_fee = ?, free_delivery_threshold = ?,
             fee_verified = ?, notes = ?, is_active = ?
         WHERE store_id = ?`,
        [cleanDelivery, cleanHandling, cleanThreshold, verifiedFlag, cleanNotes, activeFlag, existing[0].store_id]
      );
      return res.json({ message: "Existing store updated.", store_id: existing[0].store_id });
    }

    const [result] = await db.query(
      `INSERT INTO stores (store_name, delivery_fee, handling_fee, free_delivery_threshold, fee_verified, notes, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [cleanName, cleanDelivery, cleanHandling, cleanThreshold, verifiedFlag, cleanNotes, activeFlag]
    );

    return res.status(201).json({ message: "Store added.", store_id: result.insertId });
  } catch (err) {
    return next(err);
  }
};

exports.addPriceRecord = async (req, res, next) => {
  try {
    const db = getDb(req);
    const {
      product_id,
      store_id,
      pincode = "560001",
      selling_price,
      mrp = null,
      stock_status = "Available",
      source_type = "Verified Manual",
      is_verified = false,
      allow_duplicate = false
    } = req.body || {};

    const cleanPid = parsePositiveInt(product_id);
    const cleanSid = parsePositiveInt(store_id);
    const cleanPin = String(pincode).trim();
    const cleanPrice = parsePositiveNumber(selling_price);
    const cleanMrp = mrp !== null && mrp !== "" ? parsePositiveNumber(mrp) : null;

    if (!cleanPid || !cleanSid) {
      return res.status(400).json({ message: "Valid product_id and store_id are required." });
    }
    if (!isValidPincode(cleanPin)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required." });
    }
    if (!cleanPrice) {
      return res.status(400).json({ message: "Selling price must be a positive number." });
    }
    if (!isValidStockStatus(stock_status)) {
      return res.status(400).json({ message: "Invalid stock_status. Use Available, Low Stock, or Out of Stock." });
    }

    const [prodRows] = await db.query("SELECT product_id FROM products WHERE product_id = ? LIMIT 1", [cleanPid]);
    if (prodRows.length === 0) {
      return res.status(404).json({ message: `Product #${cleanPid} not found.` });
    }
    const [storeRows] = await db.query("SELECT store_id FROM stores WHERE store_id = ? LIMIT 1", [cleanSid]);
    if (storeRows.length === 0) {
      return res.status(404).json({ message: `Store #${cleanSid} not found.` });
    }

    if (!allow_duplicate) {
      const [latest] = await db.query(
        `SELECT price_id, selling_price, stock_status, is_verified
         FROM product_prices
         WHERE product_id = ? AND store_id = ? AND pincode = ?
         ORDER BY collected_at DESC, price_id DESC
         LIMIT 1`,
        [cleanPid, cleanSid, cleanPin]
      );
      if (
        latest.length > 0 &&
        Number(latest[0].selling_price) === cleanPrice &&
        latest[0].stock_status === stock_status &&
        Boolean(latest[0].is_verified) === Boolean(is_verified)
      ) {
        return res.status(409).json({
          message: "Identical latest price record already exists for this product, store, and PIN code."
        });
      }
    }

    const verifiedFlag = is_verified ? 1 : 0;
    const verifiedBy = verifiedFlag ? req.user.user_id : null;
    const verifiedAt = verifiedFlag ? new Date() : null;
    const cleanSource = String(source_type || "Manual Entry").trim();

    const [result] = await db.query(
      `INSERT INTO product_prices
       (product_id, store_id, pincode, selling_price, mrp, stock_status, collected_at, source_type, is_verified, verified_by, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
      [cleanPid, cleanSid, cleanPin, cleanPrice, cleanMrp, stock_status, cleanSource, verifiedFlag, verifiedBy, verifiedAt]
    );

    let alertsTriggered = 0;
    if (verifiedFlag) {
      alertsTriggered = await evaluateAlertTriggers(db, {
        price_id: result.insertId,
        product_id: cleanPid,
        store_id: cleanSid,
        pincode: cleanPin,
        selling_price: cleanPrice,
        stock_status,
        is_verified: true
      });
    }

    return res.status(201).json({
      message: "Price record saved successfully.",
      price_id: result.insertId,
      alertsTriggered
    });
  } catch (err) {
    return next(err);
  }
};

exports.uploadPricesCsv = async (req, res, next) => {
  try {
    const db = getDb(req);
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: "Please upload a valid CSV file." });
    }

    const csvText = req.file.buffer.toString("utf8");
    let rows;
    try {
      rows = parse(csvText, {
        columns: true,
        skip_empty_lines: true,
        trim: true
      });
    } catch (parseErr) {
      return res.status(400).json({ message: `Malformed CSV file: ${parseErr.message}` });
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: "Uploaded CSV contains no data rows." });
    }

    const [allStores] = await db.query("SELECT store_id, store_name FROM stores");
    const storeByName = new Map(allStores.map((s) => [s.store_name.toLowerCase(), s.store_id]));
    const storeIdSet = new Set(allStores.map((s) => s.store_id));

    const [allProducts] = await db.query("SELECT product_id FROM products");
    const productIdSet = new Set(allProducts.map((p) => p.product_id));

    const validRecords = [];
    const errors = [];

    rows.forEach((row, index) => {
      const rowNum = index + 2;
      const pid = parsePositiveInt(row.product_id);
      if (!pid || !productIdSet.has(pid)) {
        errors.push(`Row ${rowNum}: invalid or unknown product_id '${row.product_id || ""}'.`);
        return;
      }

      let sid = parsePositiveInt(row.store_id);
      if (!sid && row.store_name) {
        sid = storeByName.get(String(row.store_name).trim().toLowerCase()) || null;
      }
      if (!sid || !storeIdSet.has(sid)) {
        errors.push(`Row ${rowNum}: unknown store '${row.store_name || row.store_id || ""}'.`);
        return;
      }

      const pincode = String(row.pincode || "560001").trim();
      if (!isValidPincode(pincode)) {
        errors.push(`Row ${rowNum}: invalid PIN code '${pincode}'.`);
        return;
      }

      const sellingPrice = parsePositiveNumber(row.selling_price);
      if (!sellingPrice) {
        errors.push(`Row ${rowNum}: invalid selling_price '${row.selling_price || ""}'.`);
        return;
      }

      const mrp = row.mrp !== undefined && row.mrp !== "" ? parsePositiveNumber(row.mrp) : null;
      const stockStatus = row.stock_status ? String(row.stock_status).trim() : "Available";
      if (!isValidStockStatus(stockStatus)) {
        errors.push(`Row ${rowNum}: invalid stock_status '${stockStatus}'.`);
        return;
      }

      const sourceType = row.source_type ? String(row.source_type).trim() : "CSV Upload";
      const isVerified = ["true", "1", "yes"].includes(String(row.is_verified || "").toLowerCase());

      validRecords.push({
        product_id: pid,
        store_id: sid,
        pincode,
        selling_price: sellingPrice,
        mrp,
        stock_status: stockStatus,
        source_type: sourceType,
        is_verified: isVerified
      });
    });

    if (validRecords.length === 0) {
      return res.status(400).json({
        message: "No valid rows found in CSV upload.",
        errors
      });
    }

    let insertedCount = 0;
    let alertsTriggered = 0;

    for (const rec of validRecords) {
      const verifiedFlag = rec.is_verified ? 1 : 0;
      const [result] = await db.query(
        `INSERT INTO product_prices
         (product_id, store_id, pincode, selling_price, mrp, stock_status, collected_at, source_type, is_verified, verified_by, verified_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
        [
          rec.product_id,
          rec.store_id,
          rec.pincode,
          rec.selling_price,
          rec.mrp,
          rec.stock_status,
          rec.source_type,
          verifiedFlag,
          verifiedFlag ? req.user.user_id : null,
          verifiedFlag ? new Date() : null
        ]
      );
      insertedCount += 1;

      if (verifiedFlag) {
        alertsTriggered += await evaluateAlertTriggers(db, {
          price_id: result.insertId,
          ...rec
        });
      }
    }

    return res.status(201).json({
      message: `CSV processed: ${insertedCount} record(s) inserted.`,
      insertedCount,
      alertsTriggered,
      skippedCount: errors.length,
      errors
    });
  } catch (err) {
    return next(err);
  }
};

exports.verifyPriceRecord = async (req, res, next) => {
  try {
    const db = getDb(req);
    const priceId = parsePositiveInt(req.params.id);
    if (!priceId) {
      return res.status(400).json({ message: "Valid Price ID is required." });
    }

    const [rows] = await db.query(
      "SELECT price_id, product_id, store_id, pincode, selling_price, stock_status, is_verified FROM product_prices WHERE price_id = ? LIMIT 1",
      [priceId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: `Price record #${priceId} not found.` });
    }

    await db.query(
      `UPDATE product_prices
       SET is_verified = 1,
           source_type = CASE WHEN source_type = 'Sample' THEN 'Verified Manual' ELSE source_type END,
           verified_by = ?,
           verified_at = NOW()
       WHERE price_id = ?`,
      [req.user.user_id, priceId]
    );

    const record = rows[0];
    const alertsTriggered = await evaluateAlertTriggers(db, {
      ...record,
      is_verified: true
    });

    return res.json({
      message: "Price record marked as verified.",
      price_id: priceId,
      alertsTriggered
    });
  } catch (err) {
    return next(err);
  }
};

exports.updateStockStatus = async (req, res, next) => {
  try {
    const db = getDb(req);
    const priceId = parsePositiveInt(req.params.id);
    const { stock_status } = req.body || {};

    if (!priceId) {
      return res.status(400).json({ message: "Valid Price ID is required." });
    }
    if (!isValidStockStatus(stock_status)) {
      return res.status(400).json({ message: "Invalid stock_status. Use Available, Low Stock, or Out of Stock." });
    }

    const [result] = await db.query(
      "UPDATE product_prices SET stock_status = ? WHERE price_id = ?",
      [stock_status, priceId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: `Price record #${priceId} not found.` });
    }

    return res.json({ message: "Availability updated.", price_id: priceId, stock_status });
  } catch (err) {
    return next(err);
  }
};

exports.listPriceRecords = async (req, res, next) => {
  try {
    const db = getDb(req);
    const productId = parsePositiveInt(req.query.productId);
    const storeId = parsePositiveInt(req.query.storeId);
    const pincode = req.query.pincode ? String(req.query.pincode).trim() : null;
    const verified = req.query.verified;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 60, 200);

    const clauses = [];
    const params = [];

    if (productId) {
      clauses.push("pp.product_id = ?");
      params.push(productId);
    }
    if (storeId) {
      clauses.push("pp.store_id = ?");
      params.push(storeId);
    }
    if (pincode) {
      clauses.push("pp.pincode = ?");
      params.push(pincode);
    }
    if (verified === "true" || verified === "1") {
      clauses.push("pp.is_verified = 1");
    } else if (verified === "false" || verified === "0") {
      clauses.push("pp.is_verified = 0");
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const [records] = await db.query(
      `SELECT pp.price_id, pp.product_id, pp.store_id, pp.pincode, pp.selling_price, pp.mrp,
              pp.stock_status, pp.collected_at, pp.source_type, pp.is_verified, pp.verified_at,
              p.product_name, p.brand, p.variant, p.pack_size, s.store_name
       FROM product_prices pp
       JOIN products p ON p.product_id = pp.product_id
       JOIN stores s ON s.store_id = pp.store_id
       ${whereSql}
       ORDER BY pp.collected_at DESC, pp.price_id DESC
       LIMIT ?`,
      [...params, limit]
    );

    return res.json({ records });
  } catch (err) {
    return next(err);
  }
};

exports.deletePriceRecord = async (req, res, next) => {
  try {
    const db = getDb(req);
    const priceId = parsePositiveInt(req.params.id);
    if (!priceId) {
      return res.status(400).json({ message: "Valid Price ID is required." });
    }

    const [result] = await db.query("DELETE FROM product_prices WHERE price_id = ?", [priceId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: `Price record #${priceId} not found.` });
    }

    return res.json({ message: "Price record removed." });
  } catch (err) {
    return next(err);
  }
};
