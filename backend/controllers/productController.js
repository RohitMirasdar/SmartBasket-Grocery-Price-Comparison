const { isValidPincode, parsePositiveInt, roundMoney } = require("../utils/validation");
const { pickLatestRows } = require("../utils/pricing");

function getDb(req) {
  return req.app.get("db");
}

exports.getCategories = async (req, res, next) => {
  try {
    const db = getDb(req);
    const [rows] = await db.query(
      `SELECT category, COUNT(*) AS product_count
       FROM products
       GROUP BY category
       ORDER BY category ASC`
    );
    return res.json({ categories: rows });
  } catch (err) {
    return next(err);
  }
};

exports.listProducts = async (req, res, next) => {
  try {
    const db = getDb(req);
    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "").trim();
    const pincode = String(req.query.pincode || "560001").trim();

    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required (e.g., 560001)." });
    }

    const whereClauses = [];
    const params = [];

    if (search) {
      whereClauses.push("(p.product_name LIKE ? OR p.brand LIKE ? OR p.variant LIKE ? OR p.pack_size LIKE ? OR p.category LIKE ?)");
      const likeTerm = `%${search}%`;
      params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
    }

    if (category && category !== "All") {
      whereClauses.push("p.category = ?");
      params.push(category);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [products] = await db.query(
      `SELECT p.product_id, p.product_name, p.brand, p.category, p.variant, p.pack_size, p.created_at
       FROM products p
       ${whereSql}
       ORDER BY p.product_id ASC`,
      params
    );

    if (products.length === 0) {
      return res.json({ pincode, products: [] });
    }

    const productIds = products.map((p) => p.product_id);
    const placeholders = productIds.map(() => "?").join(", ");

    const [priceRows] = await db.query(
      `SELECT pp.price_id, pp.product_id, pp.store_id, s.store_name, pp.selling_price, pp.mrp,
              pp.stock_status, pp.collected_at, pp.source_type, pp.is_verified
       FROM product_prices pp
       JOIN stores s ON pp.store_id = s.store_id
       WHERE pp.pincode = ? AND pp.product_id IN (${placeholders}) AND s.is_active = 1
       ORDER BY pp.collected_at DESC, pp.price_id DESC`,
      [pincode, ...productIds]
    );

    const latestRows = pickLatestRows(priceRows, (r) => `${r.product_id}:${r.store_id}`);
    const byProduct = new Map();
    for (const row of latestRows) {
      if (!byProduct.has(row.product_id)) {
        byProduct.set(row.product_id, []);
      }
      byProduct.get(row.product_id).push(row);
    }

    const enriched = products.map((product) => {
      const rows = byProduct.get(product.product_id) || [];
      const available = rows
        .filter((r) => r.stock_status !== "Out of Stock")
        .sort((a, b) => Number(a.selling_price) - Number(b.selling_price));

      const lowest = available[0] || null;
      const highestPrice = available.length > 0
        ? Math.max(...available.map((r) => Number(r.selling_price)))
        : null;

      return {
        ...product,
        store_count: rows.length,
        available_store_count: available.length,
        lowest_price: lowest ? roundMoney(lowest.selling_price) : null,
        lowest_mrp: lowest && lowest.mrp !== null ? roundMoney(lowest.mrp) : null,
        cheapest_store: lowest ? lowest.store_name : null,
        potential_savings: lowest && highestPrice !== null
          ? roundMoney(highestPrice - Number(lowest.selling_price))
          : 0,
        last_collected_at: lowest ? lowest.collected_at : (rows[0] ? rows[0].collected_at : null),
        has_verified_price: rows.some((r) => Boolean(r.is_verified))
      };
    });

    return res.json({
      pincode,
      total: enriched.length,
      products: enriched
    });
  } catch (err) {
    return next(err);
  }
};

exports.getProductById = async (req, res, next) => {
  try {
    const db = getDb(req);
    const productId = parsePositiveInt(req.params.id);
    if (!productId) {
      return res.status(400).json({ message: "Valid positive integer Product ID is required." });
    }

    const [rows] = await db.query(
      "SELECT product_id, product_name, brand, category, variant, pack_size, created_at FROM products WHERE product_id = ? LIMIT 1",
      [productId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: `Product #${productId} was not found.` });
    }

    return res.json({ product: rows[0] });
  } catch (err) {
    return next(err);
  }
};
