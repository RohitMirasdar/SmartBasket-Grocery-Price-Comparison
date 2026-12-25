const { isValidPincode, parsePositiveInt, roundMoney } = require("../utils/validation");
const { buildStoreComparison, pickLatestRows } = require("../utils/pricing");

function getDb(req) {
  return req.app.get("db");
}

exports.comparePrices = async (req, res, next) => {
  try {
    const db = getDb(req);
    const rawProductId = req.query.productId;
    const rawPincode = req.query.pincode;
    const includeUnverifiedFees = req.query.includeUnverifiedFees === "true";

    if (!rawProductId || !rawPincode) {
      return res.status(400).json({ message: "Product ID and pincode are required." });
    }

    const productId = parsePositiveInt(rawProductId);
    if (!productId) {
      return res.status(400).json({ message: "Product ID must be a positive integer." });
    }

    const pincode = String(rawPincode).trim();
    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Invalid PIN code. Please enter a valid 6-digit Indian PIN code (e.g., 560001)." });
    }

    const [productRows] = await db.query(
      "SELECT product_id, product_name, brand, category, variant, pack_size FROM products WHERE product_id = ? LIMIT 1",
      [productId]
    );
    if (productRows.length === 0) {
      return res.status(404).json({ message: `No product found with ID ${productId}.` });
    }
    const product = productRows[0];

    const [stores] = await db.query(
      "SELECT store_id, store_name, delivery_fee, handling_fee, free_delivery_threshold, fee_verified, notes FROM stores WHERE is_active = 1 ORDER BY store_id ASC"
    );

    const [priceRows] = await db.query(
      `SELECT pp.price_id, pp.product_id, pp.store_id, s.store_name, pp.pincode,
              pp.selling_price, pp.mrp, pp.stock_status, pp.delivery_fee, pp.handling_fee,
              pp.collected_at, pp.source_type, pp.is_verified
       FROM product_prices pp
       JOIN stores s ON pp.store_id = s.store_id
       WHERE pp.product_id = ? AND pp.pincode = ? AND s.is_active = 1
       ORDER BY pp.collected_at DESC, pp.price_id DESC`,
      [productId, pincode]
    );

    const comparison = buildStoreComparison(product, stores, priceRows, { includeUnverifiedFees });

    return res.json({
      product,
      pincode,
      cheapestStore: comparison.cheapestStore,
      highestAvailablePrice: comparison.highestAvailablePrice,
      maxSavings: comparison.maxSavings,
      stores: comparison.stores,
      prices: comparison.prices,
      hasDataForPincode: comparison.prices.length > 0,
      disclaimer: "Prices marked 'Sample' are demonstration data, not live retailer prices. Always check verification status and collection timestamp."
    });
  } catch (err) {
    return next(err);
  }
};

exports.getPriceHistory = async (req, res, next) => {
  try {
    const db = getDb(req);
    const productId = parsePositiveInt(req.query.productId);
    const pincode = String(req.query.pincode || "560001").trim();
    const rawDays = parsePositiveInt(req.query.days) || 30;
    const days = Math.min(Math.max(rawDays, 7), 90);

    if (!productId) {
      return res.status(400).json({ message: "Valid Product ID is required." });
    }
    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Valid 6-digit PIN code is required." });
    }

    const [productRows] = await db.query(
      "SELECT product_id, product_name, brand, category, variant, pack_size FROM products WHERE product_id = ? LIMIT 1",
      [productId]
    );
    if (productRows.length === 0) {
      return res.status(404).json({ message: `No product found with ID ${productId}.` });
    }
    const product = productRows[0];

    const [stores] = await db.query("SELECT store_id, store_name FROM stores WHERE is_active = 1 ORDER BY store_id ASC");

    const [allRows] = await db.query(
      `SELECT pp.price_id, pp.store_id, s.store_name, pp.selling_price, pp.mrp,
              pp.stock_status, DATE_FORMAT(pp.collected_at, '%Y-%m-%d') AS price_date,
              pp.collected_at, pp.source_type, pp.is_verified
       FROM product_prices pp
       JOIN stores s ON pp.store_id = s.store_id
       WHERE pp.product_id = ? AND pp.pincode = ?
       ORDER BY pp.collected_at ASC, pp.price_id ASC`,
      [productId, pincode]
    );

    if (allRows.length === 0) {
      return res.json({
        product,
        pincode,
        days,
        stores: stores.map((s) => s.store_name),
        chartData: [],
        summary: {
          highestPrice: null,
          lowestPrice: null,
          averagePrice: null,
          percentageChange: 0,
          totalRecords: 0
        },
        storeStats: []
      });
    }

    // Pivot by date (latest record per date+store) and slice to requested window
    const byDateMap = new Map();
    for (const row of allRows) {
      const dateStr = row.price_date || new Date(row.collected_at).toISOString().slice(0, 10);
      if (!byDateMap.has(dateStr)) {
        byDateMap.set(dateStr, { date: dateStr });
      }
      byDateMap.get(dateStr)[row.store_name] = roundMoney(row.selling_price);
    }

    const sortedDates = Array.from(byDateMap.keys()).sort();
    const slicedDates = sortedDates.slice(-days);
    const chartData = slicedDates.map((d) => byDateMap.get(d));

    const slicedDateSet = new Set(slicedDates);
    const windowRows = allRows.filter((r) => {
      const dateStr = r.price_date || new Date(r.collected_at).toISOString().slice(0, 10);
      return slicedDateSet.has(dateStr);
    });

    const allPrices = windowRows.map((r) => Number(r.selling_price));
    const highestPrice = roundMoney(Math.max(...allPrices));
    const lowestPrice = roundMoney(Math.min(...allPrices));
    const averagePrice = roundMoney(allPrices.reduce((acc, v) => acc + v, 0) / allPrices.length);

    // Compute percentage change between first date average and latest date average
    const dateAvg = (entry) => {
      const vals = stores.map((s) => entry[s.store_name]).filter((v) => typeof v === "number");
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const firstAvg = chartData.length > 0 ? dateAvg(chartData[0]) : null;
    const lastAvg = chartData.length > 0 ? dateAvg(chartData[chartData.length - 1]) : null;
    const percentageChange = firstAvg && lastAvg
      ? Math.round(((lastAvg - firstAvg) / firstAvg) * 10000) / 100
      : 0;

    const storeStats = stores.map((store) => {
      const sRows = windowRows.filter((r) => r.store_id === store.store_id);
      if (sRows.length === 0) {
        return {
          store_id: store.store_id,
          store_name: store.store_name,
          observations: 0,
          latestPrice: null,
          lowestPrice: null,
          highestPrice: null,
          averagePrice: null,
          percentageChange: 0,
          recentPrices: []
        };
      }
      const vals = sRows.map((r) => roundMoney(r.selling_price));
      const first = vals[0];
      const last = vals[vals.length - 1];
      return {
        store_id: store.store_id,
        store_name: store.store_name,
        observations: vals.length,
        latestPrice: last,
        lowestPrice: roundMoney(Math.min(...vals)),
        highestPrice: roundMoney(Math.max(...vals)),
        averagePrice: roundMoney(vals.reduce((a, b) => a + b, 0) / vals.length),
        percentageChange: first > 0 ? Math.round(((last - first) / first) * 10000) / 100 : 0,
        recentPrices: vals.slice(-14)
      };
    });

    return res.json({
      product,
      pincode,
      days,
      stores: stores.map((s) => s.store_name),
      chartData,
      summary: {
        highestPrice,
        lowestPrice,
        averagePrice,
        percentageChange,
        totalRecords: windowRows.length
      },
      storeStats
    });
  } catch (err) {
    return next(err);
  }
};

exports.getReports = async (req, res, next) => {
  try {
    const db = getDb(req);
    const pincode = String(req.query.pincode || "560001").trim();
    if (!isValidPincode(pincode)) {
      return res.status(400).json({ message: "Valid 6-digit Indian PIN code is required." });
    }

    const [products] = await db.query(
      "SELECT product_id, product_name, brand, category, variant, pack_size FROM products ORDER BY product_id ASC"
    );
    const [stores] = await db.query("SELECT store_id, store_name FROM stores WHERE is_active = 1 ORDER BY store_id ASC");
    const [priceRows] = await db.query(
      `SELECT pp.price_id, pp.product_id, pp.store_id, s.store_name, pp.selling_price, pp.mrp,
              pp.stock_status, pp.collected_at, pp.source_type, pp.is_verified
       FROM product_prices pp
       JOIN stores s ON pp.store_id = s.store_id
       WHERE pp.pincode = ? AND s.is_active = 1
       ORDER BY pp.collected_at DESC, pp.price_id DESC`,
      [pincode]
    );

    const latestRows = pickLatestRows(priceRows, (r) => `${r.product_id}:${r.store_id}`);
    const byProduct = new Map();
    for (const row of latestRows) {
      if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, []);
      byProduct.get(row.product_id).push(row);
    }

    const storeWins = Object.fromEntries(stores.map((s) => [s.store_name, 0]));
    const categoryStats = new Map();
    const productComparisons = [];
    let verifiedCount = 0;
    let sampleCount = 0;

    for (const row of latestRows) {
      if (row.is_verified) verifiedCount += 1;
      else sampleCount += 1;
    }

    for (const product of products) {
      const pRows = byProduct.get(product.product_id) || [];
      const available = pRows
        .filter((r) => r.stock_status !== "Out of Stock")
        .sort((a, b) => Number(a.selling_price) - Number(b.selling_price));

      if (available.length === 0) continue;

      const minRow = available[0];
      const maxRow = available[available.length - 1];
      const spread = roundMoney(Number(maxRow.selling_price) - Number(minRow.selling_price));
      const savingsPct = Number(maxRow.selling_price) > 0
        ? Math.round((spread / Number(maxRow.selling_price)) * 1000) / 10
        : 0;

      if (storeWins[minRow.store_name] !== undefined) {
        storeWins[minRow.store_name] += 1;
      }

      if (!categoryStats.has(product.category)) {
        categoryStats.set(product.category, {
          category: product.category,
          productCount: 0,
          totalSavings: 0,
          avgLowestPriceSum: 0
        });
      }
      const cStat = categoryStats.get(product.category);
      cStat.productCount += 1;
      cStat.totalSavings = roundMoney(cStat.totalSavings + spread);
      cStat.avgLowestPriceSum = roundMoney(cStat.avgLowestPriceSum + Number(minRow.selling_price));

      productComparisons.push({
        product_id: product.product_id,
        product_name: product.product_name,
        brand: product.brand,
        pack_size: product.pack_size,
        category: product.category,
        cheapest_store: minRow.store_name,
        lowest_price: roundMoney(minRow.selling_price),
        highest_price: roundMoney(maxRow.selling_price),
        spread,
        savings_percent: savingsPct
      });
    }

    productComparisons.sort((a, b) => b.spread - a.spread);

    const categories = Array.from(categoryStats.values()).map((c) => ({
      category: c.category,
      productCount: c.productCount,
      totalSavingsPotential: roundMoney(c.totalSavings),
      avgLowestPrice: c.productCount > 0 ? roundMoney(c.avgLowestPriceSum / c.productCount) : 0
    }));

    const storeWinChart = Object.entries(storeWins).map(([store_name, wins]) => ({
      store_name,
      wins
    }));

    const totalBasketLowest = roundMoney(productComparisons.reduce((acc, p) => acc + p.lowest_price, 0));
    const totalBasketHighest = roundMoney(productComparisons.reduce((acc, p) => acc + p.highest_price, 0));

    return res.json({
      pincode,
      overview: {
        productsCompared: productComparisons.length,
        totalLatestRecords: latestRows.length,
        verifiedLatestRecords: verifiedCount,
        sampleLatestRecords: sampleCount,
        totalCatalogSavings: roundMoney(totalBasketHighest - totalBasketLowest)
      },
      storeWinChart,
      categories,
      topSavings: productComparisons.slice(0, 10)
    });
  } catch (err) {
    return next(err);
  }
};
