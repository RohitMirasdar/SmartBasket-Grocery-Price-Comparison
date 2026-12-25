const { isValidPincode, parsePositiveInt } = require("../utils/validation");
const { calculateBasketComparison } = require("../utils/pricing");

function getDb(req) {
  return req.app.get("db");
}

exports.compareBasket = async (req, res, next) => {
  try {
    const db = getDb(req);
    const { pincode = "560001", items, includeUnverifiedFees = false } = req.body || {};

    const cleanPin = String(pincode).trim();
    if (!isValidPincode(cleanPin)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "Please add at least one product to compare baskets." });
    }

    const normalizedMap = new Map();
    for (const raw of items) {
      const productId = parsePositiveInt(raw && raw.productId);
      const quantity = parsePositiveInt(raw && raw.quantity);
      if (!productId || !quantity) {
        return res.status(400).json({
          message: "Each basket item must have a valid positive productId and integer quantity."
        });
      }
      normalizedMap.set(productId, (normalizedMap.get(productId) || 0) + quantity);
    }

    const normalizedItems = Array.from(normalizedMap.entries()).map(([productId, quantity]) => ({
      productId,
      quantity
    }));

    const productIds = normalizedItems.map((i) => i.productId);
    const placeholders = productIds.map(() => "?").join(", ");

    const [products] = await db.query(
      `SELECT product_id, product_name, brand, category, variant, pack_size
       FROM products
       WHERE product_id IN (${placeholders})`,
      productIds
    );

    const productsById = new Map(products.map((p) => [p.product_id, p]));
    const missingProductIds = productIds.filter((id) => !productsById.has(id));
    if (missingProductIds.length > 0) {
      return res.status(404).json({
        message: `Unknown product ID(s) in basket: ${missingProductIds.join(", ")}.`
      });
    }

    const [stores] = await db.query(
      "SELECT store_id, store_name, delivery_fee, handling_fee, free_delivery_threshold, fee_verified, notes FROM stores WHERE is_active = 1 ORDER BY store_id ASC"
    );

    const [priceRows] = await db.query(
      `SELECT pp.price_id, pp.product_id, pp.store_id, pp.selling_price, pp.mrp,
              pp.stock_status, pp.collected_at, pp.source_type, pp.is_verified
       FROM product_prices pp
       WHERE pp.pincode = ? AND pp.product_id IN (${placeholders})
       ORDER BY pp.collected_at DESC, pp.price_id DESC`,
      [cleanPin, ...productIds]
    );

    const result = calculateBasketComparison(normalizedItems, productsById, stores, priceRows, {
      includeUnverifiedFees: Boolean(includeUnverifiedFees)
    });

    return res.json({
      pincode: cleanPin,
      itemCount: normalizedItems.length,
      totalUnits: normalizedItems.reduce((acc, i) => acc + i.quantity, 0),
      includeUnverifiedFees: Boolean(includeUnverifiedFees),
      ...result,
      formula: "Basket Total = Sum(Product Price_i * Quantity_i) + Verified Delivery & Handling Fees",
      disclaimer: "Missing or Out-of-Stock items are excluded from partial store totals and clearly flagged."
    });
  } catch (err) {
    return next(err);
  }
};
