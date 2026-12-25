import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Award, BellPlus, Plus, TrendingUp, PackageCheck, Search } from "lucide-react";
import {
  comparePrices,
  getProducts,
  createAlert,
  getErrorMessage
} from "../services/api";
import { useApp } from "../context/AppContext";
import PriceTable from "../components/PriceTable";

export default function Compare() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pincode, setPincode, addToBasket, user } = useApp();

  const [productId, setProductId] = useState(() => searchParams.get("productId") || "1");
  const [pinInput, setPinInput] = useState(pincode);
  const [includeUnverifiedFees, setIncludeUnverifiedFees] = useState(false);
  const [catalog, setCatalog] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Price alert state
  const [targetPrice, setTargetPrice] = useState("160");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertError, setAlertError] = useState("");

  useEffect(() => {
    setPinInput(pincode);
  }, [pincode]);

  useEffect(() => {
    const qpId = searchParams.get("productId");
    if (qpId) setProductId(qpId);
  }, [searchParams]);

  useEffect(() => {
    getProducts({ pincode })
      .then((res) => setCatalog(res.data.products || []))
      .catch(() => {});
  }, [pincode]);

  const runComparison = async (pid = productId, pin = pinInput, feesToggle = includeUnverifiedFees) => {
    try {
      setLoading(true);
      setError("");
      const res = await comparePrices(pid, pin, feesToggle);
      setData(res.data);
      if (/^[1-9][0-9]{5}$/.test(pin.trim())) {
        setPincode(pin.trim());
      }
    } catch (err) {
      setData(null);
      setError(getErrorMessage(err, "Unable to retrieve prices."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runComparison(productId, pincode, includeUnverifiedFees);
  }, [productId, pincode, includeUnverifiedFees]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSearchParams({ productId });
    runComparison(productId, pinInput, includeUnverifiedFees);
  };

  const handleSelectProduct = (newId) => {
    setProductId(newId);
    setSearchParams({ productId: newId });
  };

  const handleCreateAlert = async (e) => {
    e.preventDefault();
    setAlertMessage("");
    setAlertError("");
    try {
      const res = await createAlert({
        productId: Number(productId),
        pincode: pinInput,
        targetPrice: Number(targetPrice)
      });
      setAlertMessage(
        res.data.immediateMatch
          ? "Alert saved & an existing verified price already meets your target! Check Notifications."
          : "Price alert saved. You will receive a website notification when a qualifying verified price is recorded."
      );
    } catch (err) {
      setAlertError(getErrorMessage(err, "Unable to create price alert."));
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Store Price Comparison</h1>
          <p className="subtitle">
            Compare exact brand, variant, and package size across DMart, JioMart, Zepto, and Blinkit.
          </p>
        </div>
      </div>

      <form className="filter-panel" onSubmit={handleSubmit}>
        <div className="form-group flex-2">
          <label htmlFor="compare-product-select">Select Product (Brand • Variant • Pack Size)</label>
          <select
            id="compare-product-select"
            value={productId}
            onChange={(e) => handleSelectProduct(e.target.value)}
            className="input"
          >
            {catalog.map((p) => (
              <option key={p.product_id} value={String(p.product_id)}>
                #{p.product_id} — {p.brand} {p.product_name} ({p.variant}, {p.pack_size})
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="compare-product-id">Product ID</label>
          <input
            id="compare-product-id"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            placeholder="e.g., 1"
            className="input"
          />
        </div>

        <div className="form-group">
          <label htmlFor="compare-pincode">PIN Code</label>
          <input
            id="compare-pincode"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            maxLength={6}
            placeholder="560001"
            className="input"
          />
        </div>

        <div className="form-group form-actions-end">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={16} />
            <span>{loading ? "Comparing..." : "Compare"}</span>
          </button>
        </div>
      </form>

      <div className="toggle-row">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={includeUnverifiedFees}
            onChange={(e) => setIncludeUnverifiedFees(e.target.checked)}
          />
          <span>Include unverified estimated store delivery &amp; handling charges in effective total</span>
        </label>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {data && data.product && (
        <>
          <section className="product-detail-banner">
            <div>
              <div className="product-badges">
                <span className="category-chip">{data.product.category}</span>
                <span className="pack-chip">{data.product.pack_size}</span>
                <span className="verified-match-chip">
                  <PackageCheck size={13} /> Exact Match: {data.product.brand} • {data.product.variant}
                </span>
              </div>
              <h2>
                {data.product.brand} {data.product.product_name} ({data.product.pack_size})
              </h2>
              <p className="subtitle">
                PIN Code: <strong>{data.pincode}</strong> • {data.disclaimer}
              </p>
            </div>

            <div className="banner-cta-group">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => addToBasket(data.product, 1)}
              >
                <Plus size={16} />
                <span>Add to Basket</span>
              </button>
              <Link
                to={`/history?productId=${data.product.product_id}`}
                className="btn btn-secondary"
              >
                <TrendingUp size={16} />
                <span>Price History &amp; ML</span>
              </Link>
            </div>
          </section>

          {data.cheapestStore ? (
            <section className="winner-banner">
              <Award size={26} />
              <div>
                <span className="winner-label">Cheapest Available Store for PIN {data.pincode}</span>
                <h3>
                  {data.cheapestStore.store_name} — ₹{Number(data.cheapestStore.selling_price).toFixed(2)}
                </h3>
              </div>
              {data.maxSavings > 0 && (
                <div className="winner-savings">
                  <span>Save up to</span>
                  <strong>₹{Number(data.maxSavings).toFixed(2)}</strong>
                </div>
              )}
            </section>
          ) : (
            <div className="alert-warn">
              No available store prices found for this product in PIN code {data.pincode}. Try PIN 560001, 560034, or 560038.
            </div>
          )}

          <PriceTable
            stores={data.stores}
            cheapestStoreId={data.cheapestStore ? data.cheapestStore.store_id : null}
          />

          <section className="card alert-widget">
            <div className="card-header-row">
              <div>
                <h3>
                  <BellPlus size={18} /> Set Price Drop Alert
                </h3>
                <p className="subtitle">
                  Get a website notification when an admin verifies a price at or below your target for{" "}
                  <strong>{data.product.brand} {data.product.product_name} ({data.product.pack_size})</strong>.
                </p>
              </div>
            </div>

            {user ? (
              <form className="inline-alert-form" onSubmit={handleCreateAlert}>
                <label htmlFor="target-price-input">Target Price (₹):</label>
                <input
                  id="target-price-input"
                  type="number"
                  min="1"
                  step="0.5"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="input small-input"
                  required
                />
                <button type="submit" className="btn btn-primary">
                  Save Alert for PIN {pinInput}
                </button>
              </form>
            ) : (
              <div className="inline-login-hint">
                <span>Please log in to save price drop alerts to your account.</span>
                <Link to="/login" className="btn btn-secondary">
                  Go to Login
                </Link>
              </div>
            )}
            {alertMessage && <div className="alert-success">{alertMessage}</div>}
            {alertError && <div className="alert-error">{alertError}</div>}
          </section>
        </>
      )}
    </div>
  );
}
