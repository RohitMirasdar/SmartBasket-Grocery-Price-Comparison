const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const bcrypt = require("bcrypt");
const { createApp } = require("../app");
const { createSqlitePool } = require("../config/sqliteDb");
const { buildStoreComparison, calculateBasketComparison } = require("../utils/pricing");
const { isValidPincode, isStalePrice } = require("../utils/validation");

function createStatefulMockDb() {
  const stores = [
    { store_id: 1, store_name: "DMart", delivery_fee: 49, handling_fee: 0, free_delivery_threshold: 999, fee_verified: 0, notes: "Sample", is_active: 1 },
    { store_id: 2, store_name: "JioMart", delivery_fee: 29, handling_fee: 0, free_delivery_threshold: 299, fee_verified: 0, notes: "Sample", is_active: 1 },
    { store_id: 3, store_name: "Zepto", delivery_fee: 25, handling_fee: 9, free_delivery_threshold: 199, fee_verified: 0, notes: "Sample", is_active: 1 },
    { store_id: 4, store_name: "Blinkit", delivery_fee: 30, handling_fee: 5, free_delivery_threshold: 199, fee_verified: 0, notes: "Sample", is_active: 1 }
  ];

  const products = [
    { product_id: 1, product_name: "Toor Dal", brand: "Tata Sampann", category: "Rice and pulses", variant: "Regular", pack_size: "1 kg", created_at: "2026-12-01" },
    { product_id: 2, product_name: "Toor Dal", brand: "Tata Sampann", category: "Rice and pulses", variant: "Regular", pack_size: "500 g", created_at: "2026-12-01" },
    { product_id: 3, product_name: "Sugar", brand: "Madhur", category: "Sugar and salt", variant: "Pure White", pack_size: "1 kg", created_at: "2026-12-01" },
    { product_id: 11, product_name: "Jaggery Powder", brand: "24 Mantra Organic", category: "Sugar and salt", variant: "Natural", pack_size: "500 g", created_at: "2026-12-01" },
    { product_id: 14, product_name: "Fresh Paneer", brand: "Amul", category: "Milk and dairy", variant: "Malai", pack_size: "200 g", created_at: "2026-12-01" }
  ];

  const userHash = bcrypt.hashSync("User@123", 6);
  const adminHash = bcrypt.hashSync("Admin@123", 6);
  const users = [
    { user_id: 1, full_name: "Demo Shopper", email: "user@grocerycompare.local", password_hash: userHash, role: "user", default_pincode: "560001", created_at: "2026-12-01" },
    { user_id: 2, full_name: "Store Admin", email: "admin@grocerycompare.local", password_hash: adminHash, role: "admin", default_pincode: "560001", created_at: "2026-12-01" }
  ];

  const prices = [
    // Toor Dal 1 kg - including duplicate older record for DMart to verify latest deduplication
    { price_id: 1, product_id: 1, store_id: 1, pincode: "560001", selling_price: 168, mrp: 190, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-17T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 2, product_id: 1, store_id: 1, pincode: "560001", selling_price: 165, mrp: 190, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 1 },
    { price_id: 3, product_id: 1, store_id: 2, pincode: "560001", selling_price: 175, mrp: 190, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 4, product_id: 1, store_id: 3, pincode: "560001", selling_price: 180, mrp: 195, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 5, product_id: 1, store_id: 4, pincode: "560001", selling_price: 170, mrp: 190, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    // Toor Dal 500 g
    { price_id: 6, product_id: 2, store_id: 1, pincode: "560001", selling_price: 86, mrp: 99, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    // Sugar 1 kg
    { price_id: 7, product_id: 3, store_id: 1, pincode: "560001", selling_price: 45, mrp: 55, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 1 },
    { price_id: 8, product_id: 3, store_id: 2, pincode: "560001", selling_price: 48, mrp: 55, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 9, product_id: 3, store_id: 3, pincode: "560001", selling_price: 50, mrp: 55, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 10, product_id: 3, store_id: 4, pincode: "560001", selling_price: 47, mrp: 55, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    // Fresh Paneer (Zepto is cheaper at 85 but Out of Stock!)
    { price_id: 11, product_id: 14, store_id: 1, pincode: "560001", selling_price: 88, mrp: 95, stock_status: "Available", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 12, product_id: 14, store_id: 3, pincode: "560001", selling_price: 85, mrp: 95, stock_status: "Out of Stock", delivery_fee: null, handling_fee: null, collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 }
  ];

  const alerts = [
    { alert_id: 1, user_id: 1, product_id: 1, pincode: "560001", target_price: 160, is_active: 1, created_at: "2026-12-18T08:00:00Z" }
  ];
  const notifications = [];

  let nextPriceId = 20;
  let nextNotifId = 1;

  return {
    simulateDown: false,
    async query(sql, params = []) {
      if (this.simulateDown) {
        const err = new Error("connect ECONNREFUSED");
        err.code = "ECONNREFUSED";
        throw err;
      }
      const norm = sql.replace(/\s+/g, " ").trim();

      if (norm === "SELECT 1") return [[{ 1: 1 }]];

      if (norm.includes("FROM users WHERE email = ?")) {
        return [users.filter((u) => u.email === params[0])];
      }
      if (norm.includes("FROM products p") && norm.includes("ORDER BY p.product_id ASC")) {
        if (norm.includes("LIKE ?")) {
          const term = params[0].replace(/%/g, "").toLowerCase();
          return [products.filter((p) =>
            p.product_name.toLowerCase().includes(term) ||
            p.brand.toLowerCase().includes(term) ||
            p.pack_size.toLowerCase().includes(term)
          )];
        }
        return [products];
      }
      if (norm.includes("FROM products WHERE product_id IN")) {
        return [products.filter((p) => params.includes(p.product_id))];
      }
      if (norm.includes("FROM products WHERE product_id = ?")) {
        return [products.filter((p) => p.product_id === Number(params[0]))];
      }
      if (norm.includes("FROM products ORDER BY product_id ASC")) {
        return [products];
      }
      if (norm.includes("SELECT product_id FROM products")) {
        return [products.map((p) => ({ product_id: p.product_id }))];
      }
      if (norm.includes("SELECT store_id, store_name FROM stores")) {
        return [stores];
      }
      if (norm.includes("FROM stores WHERE LOWER(store_name) = LOWER(?)")) {
        return [stores.filter((s) => s.store_name.toLowerCase() === String(params[0]).toLowerCase())];
      }
      if (norm.includes("FROM stores WHERE is_active = 1")) {
        return [stores.filter((s) => s.is_active === 1)];
      }
      if (norm.includes("FROM stores WHERE store_id = ?")) {
        return [stores.filter((s) => s.store_id === Number(params[0]))];
      }
      if (norm.includes("FROM product_prices pp") && norm.includes("WHERE pp.product_id = ? AND pp.pincode = ?") && norm.includes("ORDER BY pp.collected_at ASC")) {
        const pid = Number(params[0]);
        const pin = params[1];
        const joined = prices
          .filter((r) => r.product_id === pid && r.pincode === pin)
          .map((r) => ({
            ...r,
            price_date: String(r.collected_at).slice(0, 10),
            store_name: stores.find((s) => s.store_id === r.store_id).store_name
          }))
          .sort((a, b) => new Date(a.collected_at) - new Date(b.collected_at) || a.price_id - b.price_id);
        return [joined];
      }
      if (norm.includes("FROM product_prices pp") && norm.includes("WHERE pp.pincode = ? AND s.is_active = 1")) {
        const pin = params[0];
        const joined = prices
          .filter((r) => r.pincode === pin)
          .map((r) => ({ ...r, store_name: stores.find((s) => s.store_id === r.store_id).store_name }))
          .sort((a, b) => new Date(b.collected_at) - new Date(a.collected_at) || b.price_id - a.price_id);
        return [joined];
      }
      if (norm.includes("FROM product_prices") && norm.includes("WHERE product_id = ? AND store_id = ? AND pincode = ?") && norm.includes("ORDER BY collected_at ASC")) {
        const [pid, sid, pin] = params;
        const rows = prices
          .filter((r) => r.product_id === Number(pid) && r.store_id === Number(sid) && r.pincode === pin)
          .map((r) => ({ selling_price: r.selling_price, price_date: String(r.collected_at).slice(0, 10) }));
        return [rows];
      }
      if (norm.includes("FROM product_prices pp") && norm.includes("WHERE pp.product_id = ? AND pp.pincode = ?")) {
        const pid = Number(params[0]);
        const pin = params[1];
        const joined = prices
          .filter((r) => r.product_id === pid && r.pincode === pin)
          .map((r) => ({ ...r, store_name: stores.find((s) => s.store_id === r.store_id).store_name }))
          .sort((a, b) => new Date(b.collected_at) - new Date(a.collected_at) || b.price_id - a.price_id);
        return [joined];
      }
      if (norm.includes("FROM product_prices pp") && norm.includes("WHERE pp.pincode = ? AND pp.product_id IN")) {
        const pin = params[0];
        const pids = params.slice(1).map(Number);
        const joined = prices
          .filter((r) => r.pincode === pin && pids.includes(r.product_id))
          .map((r) => ({ ...r, store_name: stores.find((s) => s.store_id === r.store_id).store_name }))
          .sort((a, b) => new Date(b.collected_at) - new Date(a.collected_at) || b.price_id - a.price_id);
        return [joined];
      }
      if (norm.includes("FROM product_prices") && norm.includes("WHERE product_id = ? AND store_id = ? AND pincode = ?")) {
        const [pid, sid, pin] = params;
        return [prices.filter((r) => r.product_id === pid && r.store_id === sid && r.pincode === pin).slice(-1)];
      }
      if (norm.startsWith("INSERT INTO product_prices")) {
        const [pid, sid, pin, selling, mrp, stock, source, verified] = params;
        const id = nextPriceId++;
        prices.push({
          price_id: id,
          product_id: pid,
          store_id: sid,
          pincode: pin,
          selling_price: selling,
          mrp,
          stock_status: stock,
          collected_at: new Date().toISOString(),
          source_type: source,
          is_verified: verified
        });
        return [{ insertId: id }];
      }
      if (norm.includes("FROM price_alerts a")) {
        const [sid, pid, pin, selling] = params;
        const store = stores.find((s) => s.store_id === sid);
        const prod = products.find((p) => p.product_id === pid);
        const matched = alerts
          .filter((a) => a.product_id === pid && a.pincode === pin && a.is_active && a.target_price >= selling)
          .map((a) => ({
            ...a,
            product_name: prod.product_name,
            brand: prod.brand,
            pack_size: prod.pack_size,
            store_name: store.store_name
          }));
        return [matched];
      }
      if (norm.includes("FROM notifications WHERE alert_id = ? AND price_id = ?")) {
        return [notifications.filter((n) => n.alert_id === params[0] && n.price_id === params[1])];
      }
      if (norm.startsWith("INSERT INTO notifications")) {
        const [userId, alertId, pid, sid, priceId, message, triggeredPrice] = params;
        const id = nextNotifId++;
        notifications.push({
          notification_id: id,
          user_id: userId,
          alert_id: alertId,
          product_id: pid,
          store_id: sid,
          price_id: priceId,
          message,
          triggered_price: triggeredPrice,
          is_read: 0,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }
      if (norm.includes("FROM notifications n")) {
        const userId = params[0];
        const rows = notifications
          .filter((n) => n.user_id === userId)
          .map((n) => {
            const p = products.find((x) => x.product_id === n.product_id);
            const s = stores.find((x) => x.store_id === n.store_id);
            return { ...n, product_name: p.product_name, brand: p.brand, pack_size: p.pack_size, store_name: s.store_name };
          });
        return [rows];
      }
      return [[]];
    }
  };
}

async function withServer(db, fn, appOptions = { serveFrontend: false }) {
  const app = createApp(db, appOptions);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("Validation helpers enforce 6-digit PIN codes and stale timestamp detection", () => {
  assert.equal(isValidPincode("560001"), true);
  assert.equal(isValidPincode("060001"), false);
  assert.equal(isValidPincode("5600"), false);
  assert.equal(isValidPincode("abc123"), false);

  const now = new Date("2026-12-19T12:00:00Z");
  assert.equal(isStalePrice("2026-12-18T10:00:00Z", now, 7), false);
  assert.equal(isStalePrice("2026-11-30T10:00:00Z", now, 7), true);
});

test("Pricing utility deduplicates stores, excludes out-of-stock from cheapest, and isolates pack sizes", () => {
  const product = { product_id: 14, product_name: "Fresh Paneer", brand: "Amul", variant: "Malai", pack_size: "200 g" };
  const stores = [
    { store_id: 1, store_name: "DMart", delivery_fee: 49, handling_fee: 0, free_delivery_threshold: 999, fee_verified: 0 },
    { store_id: 3, store_name: "Zepto", delivery_fee: 25, handling_fee: 9, free_delivery_threshold: 199, fee_verified: 0 }
  ];
  const rows = [
    { price_id: 1, store_id: 1, selling_price: 92, mrp: 95, stock_status: "Available", collected_at: "2026-12-17T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 2, store_id: 1, selling_price: 88, mrp: 95, stock_status: "Available", collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 },
    { price_id: 3, store_id: 3, selling_price: 85, mrp: 95, stock_status: "Out of Stock", collected_at: "2026-12-18T10:00:00Z", source_type: "Sample", is_verified: 0 }
  ];

  const comparison = buildStoreComparison(product, stores, rows, { referenceDate: new Date("2026-12-19T00:00:00Z") });
  assert.equal(comparison.prices.length, 2);
  assert.equal(comparison.cheapestStore.store_name, "DMart");
  assert.equal(comparison.cheapestStore.selling_price, 88);
});

test("Basket utility calculates exact totals, handles verified fees, and flags missing stores", () => {
  const productsById = new Map([
    [1, { product_id: 1, product_name: "Toor Dal", brand: "Tata Sampann", variant: "Regular", pack_size: "1 kg" }],
    [3, { product_id: 3, product_name: "Sugar", brand: "Madhur", variant: "Pure White", pack_size: "1 kg" }]
  ]);
  const stores = [
    { store_id: 1, store_name: "DMart", delivery_fee: 49, handling_fee: 0, free_delivery_threshold: 500, fee_verified: 1 },
    { store_id: 2, store_name: "JioMart", delivery_fee: 29, handling_fee: 0, free_delivery_threshold: 200, fee_verified: 1 },
    { store_id: 3, store_name: "Zepto", delivery_fee: 25, handling_fee: 9, free_delivery_threshold: 199, fee_verified: 1 }
  ];
  const priceRows = [
    { product_id: 1, store_id: 1, selling_price: 165, stock_status: "Available", collected_at: "2026-12-18" },
    { product_id: 3, store_id: 1, selling_price: 45, stock_status: "Available", collected_at: "2026-12-18" },
    { product_id: 1, store_id: 2, selling_price: 175, stock_status: "Available", collected_at: "2026-12-18" },
    { product_id: 3, store_id: 2, selling_price: 48, stock_status: "Available", collected_at: "2026-12-18" },
    { product_id: 1, store_id: 3, selling_price: 180, stock_status: "Available", collected_at: "2026-12-18" }
  ];

  const res = calculateBasketComparison(
    [{ productId: 1, quantity: 1 }, { productId: 3, quantity: 1 }],
    productsById,
    stores,
    priceRows
  );
  // JioMart subtotal 223 >= free threshold 200 => total 223; DMart subtotal 210 < 500 => +49 = 259; Zepto incomplete!
  assert.equal(res.cheapestCompleteBasket.store_name, "JioMart");
  assert.equal(res.cheapestCompleteBasket.total_cost, 223);
  const zepto = res.stores.find((s) => s.store_name === "Zepto");
  assert.equal(zepto.is_complete, false);
  assert.equal(zepto.missing_items.length, 1);
});

test("API integration: search, compare 4 stores, invalid ID/PIN, basket, auth RBAC, and DB failure handling", async () => {
  const db = createStatefulMockDb();
  await withServer(db, async (baseUrl) => {
    // Root health check
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.equal(await rootRes.text(), "Grocery Price Comparison API Running");

    // Search Toor Dal (returns both 1 kg and 500 g distinctly)
    const searchRes = await fetch(`${baseUrl}/api/products?search=Toor%20Dal&pincode=560001`);
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.equal(searchData.products.length, 2);
    assert.notEqual(searchData.products[0].pack_size, searchData.products[1].pack_size);

    // Compare 4 stores for productId=1&pincode=560001
    const cmpRes = await fetch(`${baseUrl}/api/prices/compare?productId=1&pincode=560001`);
    assert.equal(cmpRes.status, 200);
    const cmpData = await cmpRes.json();
    assert.equal(cmpData.prices.length, 4);
    assert.deepEqual(
      cmpData.prices.map((p) => [p.store_name, p.selling_price]),
      [["DMart", 165], ["Blinkit", 170], ["JioMart", 175], ["Zepto", 180]]
    );
    assert.equal(cmpData.cheapestStore.store_name, "DMart");

    // Unavailable product cheapest fallback (Fresh Paneer)
    const paneerRes = await fetch(`${baseUrl}/api/prices/compare?productId=14&pincode=560001`);
    const paneerData = await paneerRes.json();
    assert.equal(paneerData.cheapestStore.store_name, "DMart");

    // Invalid product ID -> 404
    const badProdRes = await fetch(`${baseUrl}/api/prices/compare?productId=9999&pincode=560001`);
    assert.equal(badProdRes.status, 404);

    // Invalid PIN code -> 400
    const badPinRes = await fetch(`${baseUrl}/api/prices/compare?productId=1&pincode=123`);
    assert.equal(badPinRes.status, 400);

    // Basket comparison
    const basketRes = await fetch(`${baseUrl}/api/basket/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pincode: "560001",
        items: [{ productId: 1, quantity: 1 }, { productId: 3, quantity: 1 }]
      })
    });
    assert.equal(basketRes.status, 200);
    const basketData = await basketRes.json();
    assert.equal(basketData.cheapestCompleteBasket.store_name, "DMart");
    assert.equal(basketData.cheapestCompleteBasket.total_cost, 210);

    // Unauthenticated admin access -> 401
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: 1, store_id: 1, selling_price: 155 })
    });
    assert.equal(unauthAdmin.status, 401);

    // Regular user login -> 403 on admin route
    const userLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@grocerycompare.local", password: "User@123" })
    });
    const { token: userToken } = await userLogin.json();
    const userAdminAttempt = await fetch(`${baseUrl}/api/admin/prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ product_id: 1, store_id: 1, selling_price: 155 })
    });
    assert.equal(userAdminAttempt.status, 403);

    // Admin login -> adds verified price <= 160 -> triggers user notification!
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@grocerycompare.local", password: "Admin@123" })
    });
    const { token: adminToken } = await adminLogin.json();
    const addPriceRes = await fetch(`${baseUrl}/api/admin/prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        product_id: 1,
        store_id: 1,
        pincode: "560001",
        selling_price: 158,
        mrp: 190,
        stock_status: "Available",
        source_type: "Verified Manual",
        is_verified: true
      })
    });
    assert.equal(addPriceRes.status, 201);
    const addPriceData = await addPriceRes.json();
    assert.equal(addPriceData.alertsTriggered, 1);

    // User sees website notification
    const notifRes = await fetch(`${baseUrl}/api/alerts/notifications`, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    const notifData = await notifRes.json();
    assert.equal(notifData.unreadCount, 1);
    assert.match(notifData.notifications[0].message, /₹158\.00/);

    // Admin duplicate insert protection -> 409 Conflict
    const dupPriceRes = await fetch(`${baseUrl}/api/admin/prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        product_id: 1,
        store_id: 1,
        pincode: "560001",
        selling_price: 158,
        mrp: 190,
        stock_status: "Available",
        source_type: "Verified Manual",
        is_verified: true
      })
    });
    assert.equal(dupPriceRes.status, 409);

    // Price history & reports endpoints
    const historyRes = await fetch(`${baseUrl}/api/prices/history?productId=1&pincode=560001&days=30`);
    assert.equal(historyRes.status, 200);
    const historyData = await historyRes.json();
    assert.ok(historyData.chartData.length >= 1);
    assert.equal(historyData.summary.lowestPrice, 158);

    const reportsRes = await fetch(`${baseUrl}/api/prices/reports?pincode=560001`);
    assert.equal(reportsRes.status, 200);
    const reportsData = await reportsRes.json();
    assert.ok(reportsData.overview.productsCompared >= 3);

    // Admin CSV upload
    const csvContent = "product_id,store_name,pincode,selling_price,mrp,stock_status,source_type,is_verified\n3,Blinkit,560001,44.00,55.00,Available,Verified Manual,true\n";
    const form = new FormData();
    form.append("file", new Blob([csvContent], { type: "text/csv" }), "upload.csv");
    const csvRes = await fetch(`${baseUrl}/api/admin/prices/upload-csv`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form
    });
    assert.equal(csvRes.status, 201);
    const csvData = await csvRes.json();
    assert.equal(csvData.insertedCount, 1);

    // ML prediction service unavailable -> graceful 503 (using guaranteed-closed ephemeral port)
    const closedPort = await new Promise((resolve) => {
      const s = http.createServer();
      s.listen(0, "127.0.0.1", () => {
        const p = s.address().port;
        s.close(() => resolve(p));
      });
    });
    const prevMlUrl = process.env.ML_API_URL;
    process.env.ML_API_URL = `http://127.0.0.1:${closedPort}`;
    const predRes = await fetch(`${baseUrl}/api/predictions/forecast`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: 1, storeName: "DMart", pincode: "560001", horizonDays: 7 })
    });
    assert.equal(predRes.status, 503);

    // ML prediction service online -> forwards forecast payload cleanly
    const mockMlServer = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        predictions: [{ date: "2026-12-19", day_index: 1, predicted_price: 164.5 }],
        summary: { min_predicted: 164.5, max_predicted: 164.5, avg_predicted: 164.5, end_predicted: 164.5, expected_change_percent: 4.11 },
        disclaimer: "Estimate"
      }));
    });
    await new Promise((resolve) => mockMlServer.listen(0, "127.0.0.1", resolve));
    const mlPort = mockMlServer.address().port;
    process.env.ML_API_URL = `http://127.0.0.1:${mlPort}`;
    try {
      const okPredRes = await fetch(`${baseUrl}/api/predictions/forecast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: 1, storeName: "DMart", pincode: "560001", horizonDays: 7 })
      });
      assert.equal(okPredRes.status, 200);
      const okPredData = await okPredRes.json();
      assert.equal(okPredData.predictions.length, 1);
      assert.equal(okPredData.predictions[0].predicted_price, 164.5);
    } finally {
      process.env.ML_API_URL = prevMlUrl || "";
      await new Promise((resolve) => mockMlServer.close(resolve));
    }

    // Simulated DB failure -> graceful 503
    db.simulateDown = true;
    const dbDownRes = await fetch(`${baseUrl}/api/prices/compare?productId=1&pincode=560001`);
    assert.equal(dbDownRes.status, 503);
    const dbDownData = await dbDownRes.json();
    assert.match(dbDownData.message, /Database connection failed/i);
  });
});

test("Full SQLite database seeding + all routes + unified frontend serving work end-to-end", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "grocery-sqlite-test-"));
  const dbPath = path.join(tmpDir, "test.db");
  const seedPath = path.resolve(__dirname, "../../database/seed.sql");
  const sqlitePool = createSqlitePool(dbPath, seedPath);

  try {
    await withServer(
      sqlitePool,
      async (baseUrl) => {
        // Unified frontend HTML served on / and SPA fallback /compare
        const homeRes = await fetch(`${baseUrl}/`);
        assert.equal(homeRes.status, 200);
        const homeHtml = await homeRes.text();
        assert.match(homeHtml, /SmartBasket/);

        const spaRes = await fetch(`${baseUrl}/basket`);
        assert.equal(spaRes.status, 200);

        const healthRes = await fetch(`${baseUrl}/api/health`);
        assert.equal(healthRes.status, 200);
        const health = await healthRes.json();
        assert.equal(health.database, "connected");
        assert.equal(health.dbMode, "sqlite");

        // All 24 products & 7 categories seeded
        const catRes = await fetch(`${baseUrl}/api/products/categories`);
        const catData = await catRes.json();
        assert.equal(catData.categories.length, 7);

        const prodRes = await fetch(`${baseUrl}/api/products?pincode=560001`);
        const prodData = await prodRes.json();
        assert.equal(prodData.products.length, 24);

        // Compare productId=1
        const cmpRes = await fetch(`${baseUrl}/api/prices/compare?productId=1&pincode=560001`);
        const cmpData = await cmpRes.json();
        assert.equal(cmpData.cheapestStore.store_name, "DMart");
        assert.equal(cmpData.cheapestStore.selling_price, 165);

        // History 30d + Reports
        const histRes = await fetch(`${baseUrl}/api/prices/history?productId=1&pincode=560001&days=30`);
        const histData = await histRes.json();
        assert.equal(histData.chartData.length, 30);

        const repRes = await fetch(`${baseUrl}/api/prices/reports?pincode=560001`);
        const repData = await repRes.json();
        assert.equal(repData.overview.productsCompared, 24);

        // Basket exact PDF example: Toor Dal (1) + Sugar (3) + Basmati Rice (4) = 290 DMart
        const basketRes = await fetch(`${baseUrl}/api/basket/compare`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pincode: "560001",
            items: [
              { productId: 1, quantity: 1 },
              { productId: 3, quantity: 1 },
              { productId: 4, quantity: 1 }
            ]
          })
        });
        const basketData = await basketRes.json();
        assert.equal(basketData.cheapestCompleteBasket.store_name, "DMart");
        assert.equal(basketData.cheapestCompleteBasket.total_cost, 290);

        // Admin login + add verified price + check triggered alert on user
        const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "admin@grocerycompare.local", password: "Admin@123" })
        });
        assert.equal(adminLogin.status, 200);
        const { token: adminToken } = await adminLogin.json();

        const addRes = await fetch(`${baseUrl}/api/admin/prices`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            product_id: 1,
            store_id: 1,
            pincode: "560001",
            selling_price: 159,
            mrp: 190,
            stock_status: "Available",
            source_type: "Verified Manual",
            is_verified: true
          })
        });
        assert.equal(addRes.status, 201);
        const addData = await addRes.json();
        assert.equal(addData.alertsTriggered, 1);

        // Update stock + delete inserted price
        const stockRes = await fetch(`${baseUrl}/api/admin/prices/${addData.price_id}/availability`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ stock_status: "Low Stock" })
        });
        assert.equal(stockRes.status, 200);

        const delRes = await fetch(`${baseUrl}/api/admin/prices/${addData.price_id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(delRes.status, 200);
      },
      { serveFrontend: true }
    );
  } finally {
    sqlitePool.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
