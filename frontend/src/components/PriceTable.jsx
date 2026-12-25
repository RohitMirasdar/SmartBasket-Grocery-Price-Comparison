import { Award, Clock, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

const STORE_COLORS = {
  DMart: "#0f766e",
  JioMart: "#1d4ed8",
  Zepto: "#7e22ce",
  Blinkit: "#ca8a04"
};

export default function PriceTable({ stores = [], cheapestStoreId = null }) {
  if (!stores.length) {
    return (
      <div className="empty-box">
        No store records found for this product and PIN code.
      </div>
    );
  }

  return (
    <div className="store-grid">
      {stores.map((entry) => {
        const isCheapest = cheapestStoreId && entry.store_id === cheapestStoreId && entry.is_available;
        const storeColor = STORE_COLORS[entry.store_name] || "#334155";
        const notListed = entry.selling_price === null;

        return (
          <div
            key={entry.store_id}
            className={`store-card ${isCheapest ? "store-card-cheapest" : ""} ${!entry.is_available ? "store-card-muted" : ""}`}
          >
            <div className="store-card-header">
              <div className="store-name-wrap">
                <span className="store-dot" style={{ backgroundColor: storeColor }} />
                <h3>{entry.store_name}</h3>
              </div>
              {isCheapest && (
                <span className="winner-badge">
                  <Award size={14} /> Cheapest Available
                </span>
              )}
            </div>

            {notListed ? (
              <div className="not-listed-body">
                <XCircle size={20} />
                <p>Not listed for this PIN code</p>
              </div>
            ) : (
              <>
                <div className="store-price-section">
                  <span className="store-price">₹{Number(entry.selling_price).toFixed(2)}</span>
                  {entry.mrp && entry.mrp > entry.selling_price && (
                    <span className="price-mrp">MRP ₹{Number(entry.mrp).toFixed(2)}</span>
                  )}
                  {entry.discount_percent > 0 && (
                    <span className="discount-badge">{entry.discount_percent}% OFF</span>
                  )}
                </div>

                <div className="store-status-row">
                  <span
                    className={`status-pill ${
                      entry.stock_status === "Available"
                        ? "status-ok"
                        : entry.stock_status === "Low Stock"
                        ? "status-warn"
                        : "status-out"
                    }`}
                  >
                    {entry.stock_status}
                  </span>

                  <span className={`source-pill ${entry.is_verified ? "source-verified" : "source-sample"}`}>
                    {entry.is_verified ? <CheckCircle2 size={12} /> : null}
                    {entry.is_verified ? `Verified (${entry.source_type})` : entry.source_type || "Sample"}
                  </span>
                </div>

                <div className="store-fees-note">
                  {entry.fees?.feesIncluded ? (
                    <span>
                      Delivery: ₹{entry.fees.deliveryFee.toFixed(0)} • Handling: ₹{entry.fees.handlingFee.toFixed(0)}
                      {" "}| Effective Total: <strong>₹{entry.effective_total.toFixed(2)}</strong>
                    </span>
                  ) : (
                    <span>
                      Est. store delivery ₹{entry.fees?.rawDeliveryFee?.toFixed(0) || 0} / handling ₹{entry.fees?.rawHandlingFee?.toFixed(0) || 0} (unverified)
                    </span>
                  )}
                </div>

                <div className="store-timestamp">
                  <Clock size={12} />
                  <span>
                    Recorded: {entry.collected_at ? new Date(entry.collected_at).toLocaleString() : "N/A"}
                  </span>
                  {entry.is_stale && (
                    <span className="stale-badge" title="Price record is older than 7 days">
                      <AlertTriangle size={12} /> Older record
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
