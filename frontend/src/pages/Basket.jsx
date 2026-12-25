import { useEffect, useState } from "react";
import { Trash2, Plus, Minus, Award, AlertTriangle, ShoppingBasket } from "lucide-react";
import { compareBasket, getProducts, getErrorMessage } from "../services/api";
import { useApp } from "../context/AppContext";

export default function Basket() {
  const {
    pincode,
    basket,
    addToBasket,
    updateBasketQty,
    removeFromBasket,
    clearBasket
  } = useApp();

  const [catalog, setCatalog] = useState([]);
  const [selectedAddId, setSelectedAddId] = useState("1");
  const [includeUnverifiedFees, setIncludeUnverifiedFees] = useState(false);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getProducts({ pincode })
      .then((res) => {
        const list = res.data.products || [];
        setCatalog(list);
        if (list.length > 0 && !selectedAddId) {
          setSelectedAddId(String(list[0].product_id));
        }
      })
      .catch(() => {});
  }, [pincode]);

  useEffect(() => {
    if (basket.length === 0) {
      setComparison(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");
    compareBasket({
      pincode,
      items: basket.map((item) => ({
        productId: item.productId,
        quantity: item.quantity
      })),
      includeUnverifiedFees
    })
      .then((res) => {
        if (active) setComparison(res.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "Unable to compare shopping basket."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [basket, pincode, includeUnverifiedFees]);

  const handleQuickAdd = () => {
    const prod = catalog.find((p) => String(p.product_id) === String(selectedAddId));
    if (prod) addToBasket(prod, 1);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Complete Shopping Basket Comparison</h1>
          <p className="subtitle">
            Compare your full grocery basket across DMart, JioMart, Zepto, and Blinkit for PIN {pincode}.
            Missing or out-of-stock items are excluded from partial totals and flagged clearly.
          </p>
        </div>
      </div>

      <div className="basket-layout">
        <section className="card basket-editor">
          <div className="card-header-row">
            <h2>
              <ShoppingBasket size={20} /> Your Basket ({basket.length} items)
            </h2>
            {basket.length > 0 && (
              <button type="button" className="btn-link-danger" onClick={clearBasket}>
                Clear all
              </button>
            )}
          </div>

          <div className="quick-add-row">
            <select
              value={selectedAddId}
              onChange={(e) => setSelectedAddId(e.target.value)}
              className="input"
              aria-label="Choose product to add to basket"
            >
              {catalog.map((p) => (
                <option key={p.product_id} value={String(p.product_id)}>
                  {p.brand} {p.product_name} ({p.pack_size})
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-primary" onClick={handleQuickAdd}>
              <Plus size={16} /> Add Item
            </button>
          </div>

          <div className="toggle-row">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeUnverifiedFees}
                onChange={(e) => setIncludeUnverifiedFees(e.target.checked)}
              />
              <span>Include unverified sample delivery &amp; handling fees</span>
            </label>
          </div>

          {basket.length === 0 ? (
            <div className="empty-box">
              Your basket is empty. Add grocery items above or from the Home page to compare store totals.
            </div>
          ) : (
            <div className="basket-items-list">
              {basket.map((item) => (
                <div key={item.productId} className="basket-item-row">
                  <div>
                    <strong>{item.brand} {item.product_name}</strong>
                    <span className="basket-item-sub">{item.variant} • {item.pack_size}</span>
                  </div>
                  <div className="qty-controls">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => updateBasketQty(item.productId, item.quantity - 1)}
                      aria-label={`Decrease ${item.product_name} quantity`}
                    >
                      <Minus size={14} />
                    </button>
                    <span className="qty-val">{item.quantity}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => updateBasketQty(item.productId, item.quantity + 1)}
                      aria-label={`Increase ${item.product_name} quantity`}
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => removeFromBasket(item.productId)}
                      aria-label={`Remove ${item.product_name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="formula-note">
            Formula: <code>Basket Total = Σ (Product Price × Quantity) + Verified Fees</code>
          </p>
        </section>

        <section className="basket-results">
          {error && <div className="alert-error">{error}</div>}
          {loading && <div className="loading-box">Calculating store basket totals...</div>}

          {comparison && (
            <>
              {comparison.cheapestCompleteBasket ? (
                <div className="winner-banner">
                  <Award size={26} />
                  <div>
                    <span className="winner-label">Cheapest Complete Basket (All {comparison.itemCount} items available)</span>
                    <h3>
                      {comparison.cheapestCompleteBasket.store_name} — ₹
                      {Number(comparison.cheapestCompleteBasket.total_cost).toFixed(2)}
                    </h3>
                  </div>
                  {comparison.potentialSavings > 0 && (
                    <div className="winner-savings">
                      <span>Basket Savings</span>
                      <strong>₹{Number(comparison.potentialSavings).toFixed(2)}</strong>
                    </div>
                  )}
                </div>
              ) : (
                <div className="alert-warn">
                  No single store has all {comparison.itemCount} items in stock for PIN {pincode}. Review partial totals below.
                </div>
              )}

              <div className="basket-store-cards">
                {comparison.stores.map((store) => {
                  const isWinner =
                    comparison.cheapestCompleteBasket &&
                    comparison.cheapestCompleteBasket.store_id === store.store_id;

                  return (
                    <div
                      key={store.store_id}
                      className={`card store-summary-card ${isWinner ? "store-card-cheapest" : ""}`}
                    >
                      <div className="store-card-header">
                        <h3>{store.store_name}</h3>
                        {isWinner ? (
                          <span className="winner-badge">Lowest Total</span>
                        ) : !store.is_complete ? (
                          <span className="status-pill status-warn">Incomplete</span>
                        ) : null}
                      </div>

                      <div className="basket-total-figure">
                        ₹{Number(store.total_cost).toFixed(2)}
                      </div>
                      <p className="subtitle">
                        {store.available_count}/{store.requested_count} items available
                        {store.fees.feesIncluded
                          ? ` • Fees: ₹${store.fees.totalFee.toFixed(2)}`
                          : " • Fees excluded (unverified)"}
                      </p>

                      {(store.missing_items.length > 0 || store.unavailable_items.length > 0) && (
                        <div className="missing-warning">
                          <AlertTriangle size={14} />
                          <span>
                            Excluded:{" "}
                            {[...store.missing_items, ...store.unavailable_items]
                              .map((m) => `${m.product_name} (${m.reason})`)
                              .join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="card table-card">
                <h3>Item-by-Item Breakdown</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product (Exact Pack)</th>
                        <th>Qty</th>
                        {comparison.stores.map((s) => (
                          <th key={s.store_id}>{s.store_name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {basket.map((item) => (
                        <tr key={item.productId}>
                          <td>
                            <strong>{item.brand} {item.product_name}</strong>
                            <div className="cell-sub">{item.variant} • {item.pack_size}</div>
                          </td>
                          <td>{item.quantity}</td>
                          {comparison.stores.map((store) => {
                            const rowItem = store.items.find((x) => x.product_id === item.productId);
                            return (
                              <td key={store.store_id}>
                                {rowItem && rowItem.is_available ? (
                                  <>
                                    <strong>₹{Number(rowItem.line_total).toFixed(2)}</strong>
                                    {item.quantity > 1 && (
                                      <div className="cell-sub">₹{Number(rowItem.unit_price).toFixed(2)} each</div>
                                    )}
                                  </>
                                ) : (
                                  <span className="status-pill status-out">
                                    {rowItem ? rowItem.stock_status : "Not Listed"}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      <tr className="table-total-row">
                        <td colSpan={2}>
                          <strong>Store Basket Total</strong>
                        </td>
                        {comparison.stores.map((store) => (
                          <td key={store.store_id}>
                            <strong>₹{Number(store.total_cost).toFixed(2)}</strong>
                            {!store.is_complete && <div className="cell-sub">Partial basket</div>}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
