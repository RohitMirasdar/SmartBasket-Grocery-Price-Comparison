import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Store,
  Package
} from "lucide-react";
import {
  getProducts,
  adminGetStores,
  adminUpsertStore,
  adminCreateProduct,
  adminGetPrices,
  adminAddPrice,
  adminUploadCsv,
  adminVerifyPrice,
  adminUpdateStock,
  adminDeletePrice,
  getErrorMessage
} from "../services/api";
import { useApp } from "../context/AppContext";

export default function Admin() {
  const { user, pincode } = useApp();
  const [tab, setTab] = useState("prices");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [catalog, setCatalog] = useState([]);
  const [stores, setStores] = useState([]);
  const [priceLog, setPriceLog] = useState([]);
  const [filterPid, setFilterPid] = useState("");
  const [filterPin, setFilterPin] = useState("");

  // New price form
  const [priceForm, setPriceForm] = useState({
    product_id: "1",
    store_id: "1",
    pincode: pincode,
    selling_price: "",
    mrp: "",
    stock_status: "Available",
    source_type: "Verified Manual",
    is_verified: true
  });

  // CSV upload
  const [csvFile, setCsvFile] = useState(null);
  const [csvResult, setCsvResult] = useState(null);

  // New product form
  const [prodForm, setProdForm] = useState({
    product_name: "",
    brand: "",
    category: "Rice and pulses",
    variant: "Regular",
    pack_size: ""
  });

  // Store fee form
  const [storeEdits, setStoreEdits] = useState({});

  const loadAdminData = async () => {
    try {
      const [pRes, sRes, logRes] = await Promise.all([
        getProducts({ pincode }),
        adminGetStores(),
        adminGetPrices({
          productId: filterPid || undefined,
          pincode: filterPin || undefined,
          limit: 60
        })
      ]);
      setCatalog(pRes.data.products || []);
      const sList = sRes.data.stores || [];
      setStores(sList);
      const editMap = {};
      sList.forEach((s) => {
        editMap[s.store_id] = {
          store_name: s.store_name,
          delivery_fee: s.delivery_fee,
          handling_fee: s.handling_fee,
          free_delivery_threshold: s.free_delivery_threshold ?? "",
          fee_verified: Boolean(s.fee_verified),
          notes: s.notes || "",
          is_active: Boolean(s.is_active)
        };
      });
      setStoreEdits(editMap);
      setPriceLog(logRes.data.records || []);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Failed to load admin records."));
    }
  };

  useEffect(() => {
    if (user && user.role === "admin") {
      loadAdminData();
    }
  }, [user, filterPid, filterPin]);

  if (!user || user.role !== "admin") {
    return (
      <div className="page-container">
        <div className="card auth-guard-card">
          <ShieldCheck size={36} className="text-emerald" />
          <h1>Administrator Access Required</h1>
          <p className="subtitle">
            Only authenticated administrators can add products, update store prices, upload CSVs, or verify records.
          </p>
          <Link to="/login" className="btn btn-primary">
            Sign In as Admin
          </Link>
        </div>
      </div>
    );
  }

  const clearFeedback = () => {
    setStatusMsg("");
    setErrorMsg("");
  };

  const handleAddPrice = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      const res = await adminAddPrice(priceForm);
      setStatusMsg(
        `Price record #${res.data.price_id} saved. ${
          res.data.alertsTriggered ? `${res.data.alertsTriggered} user price alert(s) triggered!` : ""
        }`
      );
      setPriceForm((prev) => ({ ...prev, selling_price: "", mrp: "" }));
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to save price record."));
    }
  };

  const handleVerify = async (id) => {
    clearFeedback();
    try {
      const res = await adminVerifyPrice(id);
      setStatusMsg(
        `Price #${id} verified. ${
          res.data.alertsTriggered ? `${res.data.alertsTriggered} price alert(s) triggered!` : ""
        }`
      );
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Verification failed."));
    }
  };

  const handleStockChange = async (id, stock_status) => {
    clearFeedback();
    try {
      await adminUpdateStock(id, stock_status);
      setStatusMsg(`Updated availability for record #${id} to ${stock_status}.`);
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Availability update failed."));
    }
  };

  const handleDeletePrice = async (id) => {
    clearFeedback();
    try {
      await adminDeletePrice(id);
      setStatusMsg(`Removed incorrect price record #${id}.`);
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Delete failed."));
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!csvFile) {
      setErrorMsg("Please choose a .csv file first.");
      return;
    }
    try {
      const res = await adminUploadCsv(csvFile);
      setCsvResult(res.data);
      setStatusMsg(res.data.message);
      setCsvFile(null);
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "CSV upload failed."));
    }
  };

  const downloadCsvTemplate = () => {
    const sample = [
      "product_id,store_name,pincode,selling_price,mrp,stock_status,source_type,is_verified",
      "1,DMart,560001,158.00,190.00,Available,Verified Manual,true",
      "3,Blinkit,560001,46.00,55.00,Available,Verified Manual,true"
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "price_upload_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    clearFeedback();
    try {
      const res = await adminCreateProduct(prodForm);
      setStatusMsg(`Added product #${res.data.product.product_id}: ${res.data.product.brand} ${res.data.product.product_name} (${res.data.product.pack_size}).`);
      setProdForm({ product_name: "", brand: "", category: "Rice and pulses", variant: "Regular", pack_size: "" });
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to create product."));
    }
  };

  const handleSaveStore = async (storeId) => {
    clearFeedback();
    try {
      await adminUpsertStore(storeEdits[storeId], storeId);
      setStatusMsg(`Updated store #${storeId} settings.`);
      loadAdminData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to update store."));
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p className="subtitle">
            Manage verified grocery prices, stock availability, CSV uploads, products, and store fee policies.
          </p>
        </div>
      </div>

      <div className="segmented-control admin-tabs">
        <button type="button" className={`seg-btn ${tab === "prices" ? "active" : ""}`} onClick={() => setTab("prices")}>
          Prices &amp; Verification
        </button>
        <button type="button" className={`seg-btn ${tab === "csv" ? "active" : ""}`} onClick={() => setTab("csv")}>
          <Upload size={14} /> CSV Upload
        </button>
        <button type="button" className={`seg-btn ${tab === "products" ? "active" : ""}`} onClick={() => setTab("products")}>
          <Package size={14} /> Add Products
        </button>
        <button type="button" className={`seg-btn ${tab === "stores" ? "active" : ""}`} onClick={() => setTab("stores")}>
          <Store size={14} /> Stores &amp; Fees
        </button>
      </div>

      {statusMsg && <div className="alert-success">{statusMsg}</div>}
      {errorMsg && <div className="alert-error">{errorMsg}</div>}

      {tab === "prices" && (
        <div className="admin-section">
          <section className="card">
            <h2>Enter New Price Record</h2>
            <form onSubmit={handleAddPrice} className="admin-form-grid">
              <div className="form-group">
                <label>Product</label>
                <select
                  value={priceForm.product_id}
                  onChange={(e) => setPriceForm({ ...priceForm, product_id: e.target.value })}
                  className="input"
                >
                  {catalog.map((p) => (
                    <option key={p.product_id} value={String(p.product_id)}>
                      #{p.product_id} {p.brand} {p.product_name} ({p.pack_size})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Store</label>
                <select
                  value={priceForm.store_id}
                  onChange={(e) => setPriceForm({ ...priceForm, store_id: e.target.value })}
                  className="input"
                >
                  {stores.map((s) => (
                    <option key={s.store_id} value={String(s.store_id)}>
                      {s.store_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>PIN Code</label>
                <input
                  value={priceForm.pincode}
                  onChange={(e) => setPriceForm({ ...priceForm, pincode: e.target.value })}
                  maxLength={6}
                  className="input"
                  required
                />
              </div>

              <div className="form-group">
                <label>Selling Price (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={priceForm.selling_price}
                  onChange={(e) => setPriceForm({ ...priceForm, selling_price: e.target.value })}
                  className="input"
                  required
                />
              </div>

              <div className="form-group">
                <label>MRP (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={priceForm.mrp}
                  onChange={(e) => setPriceForm({ ...priceForm, mrp: e.target.value })}
                  className="input"
                />
              </div>

              <div className="form-group">
                <label>Stock Status</label>
                <select
                  value={priceForm.stock_status}
                  onChange={(e) => setPriceForm({ ...priceForm, stock_status: e.target.value })}
                  className="input"
                >
                  <option value="Available">Available</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </div>

              <div className="form-group">
                <label>Source Type</label>
                <input
                  value={priceForm.source_type}
                  onChange={(e) => setPriceForm({ ...priceForm, source_type: e.target.value })}
                  className="input"
                />
              </div>

              <div className="form-group form-actions-end">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={priceForm.is_verified}
                    onChange={(e) => setPriceForm({ ...priceForm, is_verified: e.target.checked })}
                  />
                  <span>Mark Verified</span>
                </label>
                <button type="submit" className="btn btn-primary">
                  <Plus size={16} /> Save Price
                </button>
              </div>
            </form>
          </section>

          <section className="card table-card">
            <div className="card-header-row">
              <h2>Price History &amp; Verification Log</h2>
              <div className="inline-filters">
                <select
                  value={filterPid}
                  onChange={(e) => setFilterPid(e.target.value)}
                  className="input"
                >
                  <option value="">All Products</option>
                  {catalog.map((p) => (
                    <option key={p.product_id} value={String(p.product_id)}>
                      {p.brand} {p.product_name} ({p.pack_size})
                    </option>
                  ))}
                </select>
                <input
                  value={filterPin}
                  onChange={(e) => setFilterPin(e.target.value)}
                  placeholder="Filter PIN"
                  maxLength={6}
                  className="input small-input"
                />
              </div>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Product</th>
                    <th>Store</th>
                    <th>PIN</th>
                    <th>Price / MRP</th>
                    <th>Availability</th>
                    <th>Status</th>
                    <th>Recorded</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {priceLog.map((rec) => (
                    <tr key={rec.price_id}>
                      <td>#{rec.price_id}</td>
                      <td>
                        <strong>{rec.brand} {rec.product_name}</strong>
                        <div className="cell-sub">{rec.pack_size}</div>
                      </td>
                      <td>{rec.store_name}</td>
                      <td>{rec.pincode}</td>
                      <td>
                        <strong>₹{Number(rec.selling_price).toFixed(2)}</strong>
                        {rec.mrp && <div className="cell-sub">MRP ₹{Number(rec.mrp).toFixed(2)}</div>}
                      </td>
                      <td>
                        <select
                          value={rec.stock_status}
                          onChange={(e) => handleStockChange(rec.price_id, e.target.value)}
                          className="input compact-select"
                        >
                          <option value="Available">Available</option>
                          <option value="Low Stock">Low Stock</option>
                          <option value="Out of Stock">Out of Stock</option>
                        </select>
                      </td>
                      <td>
                        <span className={`source-pill ${rec.is_verified ? "source-verified" : "source-sample"}`}>
                          {rec.is_verified ? "Verified" : rec.source_type}
                        </span>
                      </td>
                      <td className="cell-sub">{new Date(rec.collected_at).toLocaleString()}</td>
                      <td>
                        <div className="row-actions">
                          {!rec.is_verified && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              onClick={() => handleVerify(rec.price_id)}
                            >
                              <CheckCircle2 size={13} /> Verify
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => handleDeletePrice(rec.price_id)}
                            aria-label={`Delete price record ${rec.price_id}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === "csv" && (
        <section className="card">
          <div className="card-header-row">
            <div>
              <h2>Upload CSV Price Data</h2>
              <p className="subtitle">
                Bulk import verified or updated price records. Matching user price drop alerts trigger automatically.
              </p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={downloadCsvTemplate}>
              Download Sample CSV
            </button>
          </div>

          <form onSubmit={handleCsvUpload} className="csv-upload-form">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="input"
            />
            <button type="submit" className="btn btn-primary">
              <Upload size={16} /> Upload &amp; Import CSV
            </button>
          </form>

          {csvResult && (
            <div className="csv-summary">
              <p>
                Inserted: <strong>{csvResult.insertedCount}</strong> • Alerts Triggered:{" "}
                <strong>{csvResult.alertsTriggered}</strong> • Skipped: <strong>{csvResult.skippedCount}</strong>
              </p>
              {csvResult.errors?.length > 0 && (
                <ul>
                  {csvResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {tab === "products" && (
        <section className="card">
          <h2>Add New Grocery Product</h2>
          <p className="subtitle">
            Each brand, variant, and pack size (e.g., 500 g vs 1 kg) is stored as a distinct product.
          </p>
          <form onSubmit={handleAddProduct} className="admin-form-grid">
            <div className="form-group">
              <label>Product Name</label>
              <input
                value={prodForm.product_name}
                onChange={(e) => setProdForm({ ...prodForm, product_name: e.target.value })}
                placeholder="e.g., Toor Dal"
                className="input"
                required
              />
            </div>
            <div className="form-group">
              <label>Brand</label>
              <input
                value={prodForm.brand}
                onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })}
                placeholder="e.g., Tata Sampann"
                className="input"
                required
              />
            </div>
            <div className="form-group">
              <label>Category</label>
              <select
                value={prodForm.category}
                onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                className="input"
              >
                {[
                  "Rice and pulses",
                  "Cooking oil",
                  "Sugar and salt",
                  "Milk and dairy",
                  "Biscuits and snacks",
                  "Cleaning products",
                  "Personal care products"
                ].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Variant</label>
              <input
                value={prodForm.variant}
                onChange={(e) => setProdForm({ ...prodForm, variant: e.target.value })}
                placeholder="e.g., Unpolished"
                className="input"
              />
            </div>
            <div className="form-group">
              <label>Exact Pack Size</label>
              <input
                value={prodForm.pack_size}
                onChange={(e) => setProdForm({ ...prodForm, pack_size: e.target.value })}
                placeholder="e.g., 1 kg or 500 g"
                className="input"
                required
              />
            </div>
            <div className="form-group form-actions-end">
              <button type="submit" className="btn btn-primary">
                <Plus size={16} /> Create Product
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === "stores" && (
        <section className="card">
          <h2>Store Information &amp; Verified Fee Policies</h2>
          <p className="subtitle">
            When "Fees Verified" is enabled, delivery &amp; handling charges are included automatically in basket comparisons.
          </p>
          <div className="store-admin-list">
            {stores.map((s) => {
              const edit = storeEdits[s.store_id] || {};
              return (
                <div key={s.store_id} className="store-admin-row">
                  <div className="form-group">
                    <label>Store Name</label>
                    <input
                      value={edit.store_name || ""}
                      onChange={(e) =>
                        setStoreEdits({
                          ...storeEdits,
                          [s.store_id]: { ...edit, store_name: e.target.value }
                        })
                      }
                      className="input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Delivery Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={edit.delivery_fee ?? 0}
                      onChange={(e) =>
                        setStoreEdits({
                          ...storeEdits,
                          [s.store_id]: { ...edit, delivery_fee: e.target.value }
                        })
                      }
                      className="input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Handling Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={edit.handling_fee ?? 0}
                      onChange={(e) =>
                        setStoreEdits({
                          ...storeEdits,
                          [s.store_id]: { ...edit, handling_fee: e.target.value }
                        })
                      }
                      className="input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Free Delivery ≥ (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={edit.free_delivery_threshold ?? ""}
                      onChange={(e) =>
                        setStoreEdits({
                          ...storeEdits,
                          [s.store_id]: { ...edit, free_delivery_threshold: e.target.value }
                        })
                      }
                      className="input"
                    />
                  </div>
                  <div className="form-group form-actions-end">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={Boolean(edit.fee_verified)}
                        onChange={(e) =>
                          setStoreEdits({
                            ...storeEdits,
                            [s.store_id]: { ...edit, fee_verified: e.target.checked }
                          })
                        }
                      />
                      <span>Fees Verified</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleSaveStore(s.store_id)}
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
