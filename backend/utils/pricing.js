const { isStalePrice, roundMoney } = require("./validation");

/**
 * Deduplicates price rows so only the latest record per key (store_id or product_id:store_id)
 * is returned for current price comparison. Expects rows ordered by collected_at DESC, price_id DESC.
 */
function pickLatestRows(rows, keyFn) {
  const seen = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (!seen.has(key)) {
      seen.set(key, row);
    }
  }
  return Array.from(seen.values());
}

/**
 * Computes effective delivery and handling charges for a store or price record.
 */
function computeStoreFees(store, subtotal, record = null, includeUnverified = false) {
  const hasVerifiedStoreFees = Boolean(store.fee_verified);
  const recordHasDelivery = record && record.delivery_fee !== null && record.delivery_fee !== undefined;
  const recordHasHandling = record && record.handling_fee !== null && record.handling_fee !== undefined;
  const feesApplicable = hasVerifiedStoreFees || includeUnverified || recordHasDelivery || recordHasHandling;

  if (!feesApplicable) {
    return {
      feesIncluded: false,
      feeVerified: false,
      deliveryFee: 0,
      handlingFee: 0,
      totalFee: 0,
      freeDeliveryApplied: false,
      rawDeliveryFee: roundMoney(store.delivery_fee),
      rawHandlingFee: roundMoney(store.handling_fee),
      freeDeliveryThreshold: store.free_delivery_threshold !== null ? roundMoney(store.free_delivery_threshold) : null
    };
  }

  const baseDelivery = recordHasDelivery ? roundMoney(record.delivery_fee) : roundMoney(store.delivery_fee);
  const handlingFee = recordHasHandling ? roundMoney(record.handling_fee) : roundMoney(store.handling_fee);
  const threshold = store.free_delivery_threshold !== null && store.free_delivery_threshold !== undefined
    ? roundMoney(store.free_delivery_threshold)
    : null;

  const freeDeliveryApplied = threshold !== null && subtotal >= threshold;
  const deliveryFee = freeDeliveryApplied ? 0 : baseDelivery;

  return {
    feesIncluded: true,
    feeVerified: hasVerifiedStoreFees,
    deliveryFee,
    handlingFee,
    totalFee: roundMoney(deliveryFee + handlingFee),
    freeDeliveryApplied,
    rawDeliveryFee: baseDelivery,
    rawHandlingFee: handlingFee,
    freeDeliveryThreshold: threshold
  };
}

/**
 * Builds a complete store-by-store comparison for one product at a given pincode.
 */
function buildStoreComparison(product, stores, rawPriceRows, options = {}) {
  const referenceDate = options.referenceDate || new Date();
  const includeUnverifiedFees = Boolean(options.includeUnverifiedFees);

  // Ensure deterministic latest-first ordering before deduplicating
  const sortedRows = [...rawPriceRows].sort((a, b) => {
    const timeDiff = new Date(b.collected_at).getTime() - new Date(a.collected_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return Number(b.price_id) - Number(a.price_id);
  });

  const latestPerStore = new Map();
  for (const row of sortedRows) {
    if (!latestPerStore.has(row.store_id)) {
      latestPerStore.set(row.store_id, row);
    }
  }

  const storeEntries = stores.map((store) => {
    const rec = latestPerStore.get(store.store_id);
    if (!rec) {
      return {
        store_id: store.store_id,
        store_name: store.store_name,
        price_id: null,
        product_id: product.product_id,
        product_name: product.product_name,
        brand: product.brand,
        variant: product.variant,
        pack_size: product.pack_size,
        selling_price: null,
        mrp: null,
        discount_amount: 0,
        discount_percent: 0,
        stock_status: "Not Listed",
        is_available: false,
        collected_at: null,
        is_stale: false,
        source_type: null,
        is_verified: false,
        fees: computeStoreFees(store, 0, null, includeUnverifiedFees),
        effective_total: null
      };
    }

    const sellingPrice = roundMoney(rec.selling_price);
    const mrp = rec.mrp !== null && rec.mrp !== undefined ? roundMoney(rec.mrp) : null;
    const discountAmount = mrp && mrp > sellingPrice ? roundMoney(mrp - sellingPrice) : 0;
    const discountPercent = mrp && mrp > 0 && mrp > sellingPrice
      ? Math.round(((mrp - sellingPrice) / mrp) * 100)
      : 0;
    const isAvailable = rec.stock_status !== "Out of Stock";
    const fees = computeStoreFees(store, sellingPrice, rec, includeUnverifiedFees);

    return {
      store_id: store.store_id,
      store_name: store.store_name,
      price_id: rec.price_id,
      product_id: product.product_id,
      product_name: product.product_name,
      brand: product.brand,
      variant: product.variant,
      pack_size: product.pack_size,
      selling_price: sellingPrice,
      mrp,
      discount_amount: discountAmount,
      discount_percent: discountPercent,
      stock_status: rec.stock_status,
      is_available: isAvailable,
      collected_at: rec.collected_at,
      is_stale: isStalePrice(rec.collected_at, referenceDate),
      source_type: rec.source_type,
      is_verified: Boolean(rec.is_verified),
      fees,
      effective_total: roundMoney(sellingPrice + fees.totalFee)
    };
  });

  // Sort: available first (lowest price ascending), then out-of-stock, then not listed
  storeEntries.sort((a, b) => {
    const rank = (entry) => (entry.selling_price === null ? 2 : entry.is_available ? 0 : 1);
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    if (a.selling_price !== null && b.selling_price !== null) {
      return a.selling_price - b.selling_price;
    }
    return a.store_name.localeCompare(b.store_name);
  });

  const availableEntries = storeEntries.filter((e) => e.is_available && e.selling_price !== null);
  const cheapestStore = availableEntries.length > 0 ? availableEntries[0] : null;
  const highestAvailablePrice = availableEntries.length > 0
    ? Math.max(...availableEntries.map((e) => e.selling_price))
    : null;

  return {
    cheapestStore,
    highestAvailablePrice,
    maxSavings: cheapestStore && highestAvailablePrice !== null
      ? roundMoney(highestAvailablePrice - cheapestStore.selling_price)
      : 0,
    stores: storeEntries,
    prices: storeEntries.filter((e) => e.selling_price !== null)
  };
}

/**
 * Calculates per-store totals for a multi-item shopping basket, strictly matching
 * product_id (exact brand, variant, pack_size) and handling missing/out-of-stock items.
 */
function calculateBasketComparison(items, productsById, stores, rawPriceRows, options = {}) {
  const includeUnverifiedFees = Boolean(options.includeUnverifiedFees);

  // Deduplicate latest price per (product_id, store_id)
  const sortedRows = [...rawPriceRows].sort((a, b) => {
    const timeDiff = new Date(b.collected_at).getTime() - new Date(a.collected_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return Number(b.price_id) - Number(a.price_id);
  });

  const priceLookup = new Map();
  for (const row of sortedRows) {
    const key = `${row.product_id}:${row.store_id}`;
    if (!priceLookup.has(key)) {
      priceLookup.set(key, row);
    }
  }

  const storeSummaries = stores.map((store) => {
    let itemsSubtotal = 0;
    const itemBreakdown = [];
    const missingItems = [];
    const unavailableItems = [];

    for (const item of items) {
      const product = productsById.get(item.productId);
      const rec = priceLookup.get(`${item.productId}:${store.store_id}`);

      if (!rec) {
        missingItems.push({
          product_id: item.productId,
          product_name: product.product_name,
          brand: product.brand,
          variant: product.variant,
          pack_size: product.pack_size,
          quantity: item.quantity,
          reason: "Not Listed"
        });
        itemBreakdown.push({
          product_id: item.productId,
          product_name: product.product_name,
          brand: product.brand,
          variant: product.variant,
          pack_size: product.pack_size,
          quantity: item.quantity,
          unit_price: null,
          line_total: null,
          stock_status: "Not Listed",
          is_available: false,
          source_type: null,
          is_verified: false
        });
        continue;
      }

      if (rec.stock_status === "Out of Stock") {
        unavailableItems.push({
          product_id: item.productId,
          product_name: product.product_name,
          brand: product.brand,
          variant: product.variant,
          pack_size: product.pack_size,
          quantity: item.quantity,
          unit_price: roundMoney(rec.selling_price),
          reason: "Out of Stock"
        });
        itemBreakdown.push({
          product_id: item.productId,
          product_name: product.product_name,
          brand: product.brand,
          variant: product.variant,
          pack_size: product.pack_size,
          quantity: item.quantity,
          unit_price: roundMoney(rec.selling_price),
          line_total: null,
          stock_status: "Out of Stock",
          is_available: false,
          source_type: rec.source_type,
          is_verified: Boolean(rec.is_verified)
        });
        continue;
      }

      const unitPrice = roundMoney(rec.selling_price);
      const lineTotal = roundMoney(unitPrice * item.quantity);
      itemsSubtotal = roundMoney(itemsSubtotal + lineTotal);

      itemBreakdown.push({
        product_id: item.productId,
        product_name: product.product_name,
        brand: product.brand,
        variant: product.variant,
        pack_size: product.pack_size,
        quantity: item.quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
        stock_status: rec.stock_status,
        is_available: true,
        collected_at: rec.collected_at,
        source_type: rec.source_type,
        is_verified: Boolean(rec.is_verified)
      });
    }

    const isComplete = missingItems.length === 0 && unavailableItems.length === 0;
    const availableCount = itemBreakdown.filter((i) => i.is_available).length;
    const fees = computeStoreFees(store, itemsSubtotal, null, includeUnverifiedFees);
    const totalCost = availableCount > 0 ? roundMoney(itemsSubtotal + fees.totalFee) : 0;

    return {
      store_id: store.store_id,
      store_name: store.store_name,
      is_complete: isComplete,
      available_count: availableCount,
      requested_count: items.length,
      items_subtotal: itemsSubtotal,
      fees,
      total_cost: totalCost,
      missing_items: missingItems,
      unavailable_items: unavailableItems,
      items: itemBreakdown
    };
  });

  // Sort: complete baskets first (lowest total_cost ascending), then partial by available_count DESC / total_cost ASC
  storeSummaries.sort((a, b) => {
    if (a.is_complete !== b.is_complete) return a.is_complete ? -1 : 1;
    if (a.available_count !== b.available_count) return b.available_count - a.available_count;
    return a.total_cost - b.total_cost;
  });

  const completeBaskets = storeSummaries.filter((s) => s.is_complete);
  const cheapestCompleteBasket = completeBaskets.length > 0 ? completeBaskets[0] : null;
  const highestCompleteTotal = completeBaskets.length > 1
    ? Math.max(...completeBaskets.map((s) => s.total_cost))
    : cheapestCompleteBasket
      ? cheapestCompleteBasket.total_cost
      : 0;

  return {
    cheapestCompleteBasket,
    potentialSavings: cheapestCompleteBasket
      ? roundMoney(highestCompleteTotal - cheapestCompleteBasket.total_cost)
      : 0,
    stores: storeSummaries
  };
}

/**
 * Checks active price alerts for a newly verified qualifying price record and creates
 * website notifications for matching users.
 */
async function evaluateAlertTriggers(db, priceRecord) {
  if (!priceRecord || !priceRecord.is_verified || priceRecord.stock_status === "Out of Stock") {
    return 0;
  }

  const [alerts] = await db.query(
    `SELECT a.alert_id, a.user_id, a.target_price, p.product_name, p.brand, p.pack_size, s.store_name
     FROM price_alerts a
     JOIN products p ON p.product_id = a.product_id
     JOIN stores s ON s.store_id = ?
     WHERE a.product_id = ?
       AND a.pincode = ?
       AND a.is_active = 1
       AND a.target_price >= ?`,
    [priceRecord.store_id, priceRecord.product_id, priceRecord.pincode, priceRecord.selling_price]
  );

  let createdCount = 0;
  for (const alert of alerts) {
    const [existing] = await db.query(
      "SELECT notification_id FROM notifications WHERE alert_id = ? AND price_id = ? LIMIT 1",
      [alert.alert_id, priceRecord.price_id]
    );
    if (existing.length > 0) continue;

    const message = `Price Drop Alert: ${alert.brand} ${alert.product_name} (${alert.pack_size}) is now ₹${Number(priceRecord.selling_price).toFixed(2)} at ${alert.store_name} (PIN ${priceRecord.pincode}), matching your target ≤ ₹${Number(alert.target_price).toFixed(2)}.`;
    await db.query(
      `INSERT INTO notifications (user_id, alert_id, product_id, store_id, price_id, message, triggered_price)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        alert.user_id,
        alert.alert_id,
        priceRecord.product_id,
        priceRecord.store_id,
        priceRecord.price_id,
        message,
        priceRecord.selling_price
      ]
    );
    createdCount += 1;
  }

  return createdCount;
}

module.exports = {
  pickLatestRows,
  computeStoreFees,
  buildStoreComparison,
  calculateBasketComparison,
  evaluateAlertTriggers
};
