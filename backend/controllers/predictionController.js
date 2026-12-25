const axios = require("axios");
const { isValidPincode, parsePositiveInt } = require("../utils/validation");

function getDb(req) {
  return req.app.get("db");
}

exports.forecastPrice = async (req, res, next) => {
  try {
    const db = getDb(req);
    const productId = parsePositiveInt(req.body && req.body.productId);
    const storeName = String((req.body && req.body.storeName) || "DMart").trim();
    const pincode = String((req.body && req.body.pincode) || "560001").trim();
    const rawHorizon = parsePositiveInt(req.body && req.body.horizonDays) || 7;
    const horizonDays = rawHorizon === 30 ? 30 : 7;

    if (!productId) {
      return res.status(400).json({ message: "Valid Product ID is required." });
    }
    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required." });
    }

    const [productRows] = await db.query(
      "SELECT product_id, product_name, brand, category, variant, pack_size FROM products WHERE product_id = ? LIMIT 1",
      [productId]
    );
    if (productRows.length === 0) {
      return res.status(404).json({ message: `Product #${productId} not found.` });
    }
    const product = productRows[0];

    const [storeRows] = await db.query(
      "SELECT store_id, store_name FROM stores WHERE LOWER(store_name) = LOWER(?) LIMIT 1",
      [storeName]
    );
    if (storeRows.length === 0) {
      return res.status(404).json({ message: `Store '${storeName}' not found.` });
    }
    const store = storeRows[0];

    // Fetch chronological recent prices for (product, store, pincode)
    let [historyRows] = await db.query(
      `SELECT selling_price, DATE_FORMAT(collected_at, '%Y-%m-%d') AS price_date
       FROM product_prices
       WHERE product_id = ? AND store_id = ? AND pincode = ?
       ORDER BY collected_at ASC, price_id ASC`,
      [productId, store.store_id, pincode]
    );

    if (historyRows.length === 0) {
      [historyRows] = await db.query(
        `SELECT selling_price, DATE_FORMAT(collected_at, '%Y-%m-%d') AS price_date
         FROM product_prices
         WHERE product_id = ? AND store_id = ?
         ORDER BY collected_at ASC, price_id ASC`,
        [productId, store.store_id]
      );
    }

    if (historyRows.length === 0) {
      return res.status(422).json({
        message: `No historical price records found for ${product.brand} ${product.product_name} (${product.pack_size}) at ${store.store_name} to forecast.`
      });
    }

    const recentPrices = historyRows.slice(-7).map((r) => Number(r.selling_price));
    const latestDateStr = historyRows[historyRows.length - 1].price_date;
    const latestDate = new Date(`${latestDateStr}T00:00:00Z`);
    latestDate.setUTCDate(latestDate.getUTCDate() + 1);
    const startDate = latestDate.toISOString().slice(0, 10);

    const mlBaseUrl = (req.app.get("mlApiUrl") || process.env.ML_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    const mlProductLabel = `${product.brand} ${product.product_name} (${product.pack_size})`;

    const mlResponse = await axios.post(
      `${mlBaseUrl}/forecast`,
      {
        product: mlProductLabel,
        store: store.store_name,
        start_date: startDate,
        horizon_days: horizonDays,
        recent_prices: recentPrices
      },
      { timeout: 10000 }
    );

    return res.json({
      product,
      store: store.store_name,
      pincode,
      horizonDays,
      lastObservedPrice: recentPrices[recentPrices.length - 1],
      lastObservedDate: latestDateStr,
      ...mlResponse.data
    });
  } catch (err) {
    if (err.code === "ECONNREFUSED" || err.code === "ETIMEDOUT" || err.code === "ENOTFOUND") {
      return res.status(503).json({
        message: "ML prediction service is unavailable. Please start the FastAPI service on port 8000."
      });
    }
    if (err.response && err.response.data) {
      return res.status(err.response.status || 502).json({
        message: err.response.data.detail || "ML API failed to produce forecast."
      });
    }
    return next(err);
  }
};
