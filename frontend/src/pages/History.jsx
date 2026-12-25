import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from "recharts";
import { Sparkles, TrendingUp, Info } from "lucide-react";
import {
  getProducts,
  getPriceHistory,
  forecastPrice,
  getErrorMessage
} from "../services/api";
import { useApp } from "../context/AppContext";

const STORE_COLORS = {
  DMart: "#0f766e",
  JioMart: "#1d4ed8",
  Zepto: "#7e22ce",
  Blinkit: "#d97706"
};

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pincode } = useApp();

  const [catalog, setCatalog] = useState([]);
  const [productId, setProductId] = useState(() => searchParams.get("productId") || "1");
  const [days, setDays] = useState(30);
  const [history, setHistory] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // ML Forecast state
  const [mlStore, setMlStore] = useState("DMart");
  const [horizonDays, setHorizonDays] = useState(7);
  const [forecast, setForecast] = useState(null);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [forecastError, setForecastError] = useState("");

  useEffect(() => {
    getProducts({ pincode })
      .then((res) => setCatalog(res.data.products || []))
      .catch(() => {});
  }, [pincode]);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    setHistoryError("");
    getPriceHistory(productId, pincode, days)
      .then((res) => {
        if (active) setHistory(res.data);
      })
      .catch((err) => {
        if (active) setHistoryError(getErrorMessage(err, "Unable to load price history."));
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [productId, pincode, days]);

  const handleProductChange = (newId) => {
    setProductId(newId);
    setSearchParams({ productId: newId });
    setForecast(null);
  };

  const handleRunForecast = async () => {
    try {
      setLoadingForecast(true);
      setForecastError("");
      const res = await forecastPrice({
        productId: Number(productId),
        storeName: mlStore,
        pincode,
        horizonDays
      });
      setForecast(res.data);
    } catch (err) {
      setForecast(null);
      setForecastError(getErrorMessage(err, "Unable to generate price forecast."));
    } finally {
      setLoadingForecast(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Price History &amp; ML Price Forecasting</h1>
          <p className="subtitle">
            Track daily price movements across DMart, JioMart, Zepto, and Blinkit, and run 7-day or 30-day
            Random Forest price estimates.
          </p>
        </div>
      </div>

      <div className="filter-panel">
        <div className="form-group flex-2">
          <label htmlFor="history-product">Select Product</label>
          <select
            id="history-product"
            value={productId}
            onChange={(e) => handleProductChange(e.target.value)}
            className="input"
          >
            {catalog.map((p) => (
              <option key={p.product_id} value={String(p.product_id)}>
                {p.brand} {p.product_name} ({p.variant}, {p.pack_size})
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>History Window</label>
          <div className="segmented-control">
            {[7, 30, 60].map((d) => (
              <button
                key={d}
                type="button"
                className={`seg-btn ${days === d ? "active" : ""}`}
                onClick={() => setDays(d)}
              >
                {d} Days
              </button>
            ))}
          </div>
        </div>
      </div>

      {historyError && <div className="alert-error">{historyError}</div>}
      {loadingHistory && <div className="loading-box">Loading historical price data...</div>}

      {history && (
        <>
          <div className="kpi-grid">
            <div className="card kpi-card">
              <span>Highest Recorded</span>
              <strong>
                {history.summary.highestPrice !== null ? `₹${history.summary.highestPrice.toFixed(2)}` : "N/A"}
              </strong>
            </div>
            <div className="card kpi-card">
              <span>Lowest Recorded</span>
              <strong>
                {history.summary.lowestPrice !== null ? `₹${history.summary.lowestPrice.toFixed(2)}` : "N/A"}
              </strong>
            </div>
            <div className="card kpi-card">
              <span>Average Price</span>
              <strong>
                {history.summary.averagePrice !== null ? `₹${history.summary.averagePrice.toFixed(2)}` : "N/A"}
              </strong>
            </div>
            <div className="card kpi-card">
              <span>{days}-Day Trend Change</span>
              <strong className={history.summary.percentageChange <= 0 ? "text-emerald" : "text-rose"}>
                {history.summary.percentageChange > 0 ? "+" : ""}
                {history.summary.percentageChange}%
              </strong>
            </div>
          </div>

          <section className="card chart-card">
            <div className="card-header-row">
              <div>
                <h2>
                  <TrendingUp size={18} /> Historical Price Chart ({history.product.brand} {history.product.product_name} — {history.product.pack_size})
                </h2>
                <p className="subtitle">PIN {history.pincode} • Last {history.days} days</p>
              </div>
            </div>

            {history.chartData.length === 0 ? (
              <div className="empty-box">No historical records found for this product in PIN {history.pincode}.</div>
            ) : (
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={340}>
                  <LineChart data={history.chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis domain={["auto", "auto"]} tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => [`₹${Number(value).toFixed(2)}`, ""]} />
                    <Legend />
                    {history.stores.map((storeName) => (
                      <Line
                        key={storeName}
                        type="monotone"
                        dataKey={storeName}
                        stroke={STORE_COLORS[storeName] || "#334155"}
                        strokeWidth={2.2}
                        dot={days <= 14}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="card ml-panel">
            <div className="card-header-row">
              <div>
                <h2>
                  <Sparkles size={18} /> Random Forest Future Price Forecast
                </h2>
                <p className="subtitle">
                  Iterative multi-day forecasting powered by Python Scikit-learn &amp; FastAPI (port 8000).
                </p>
              </div>
            </div>

            <div className="ml-controls">
              <div className="form-group">
                <label htmlFor="ml-store">Target Store</label>
                <select
                  id="ml-store"
                  value={mlStore}
                  onChange={(e) => setMlStore(e.target.value)}
                  className="input"
                >
                  {["DMart", "JioMart", "Zepto", "Blinkit"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Forecast Horizon</label>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`seg-btn ${horizonDays === 7 ? "active" : ""}`}
                    onClick={() => setHorizonDays(7)}
                  >
                    7-Day Forecast
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${horizonDays === 30 ? "active" : ""}`}
                    onClick={() => setHorizonDays(30)}
                  >
                    30-Day Forecast
                  </button>
                </div>
              </div>

              <div className="form-group form-actions-end">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRunForecast}
                  disabled={loadingForecast}
                >
                  <Sparkles size={16} />
                  <span>{loadingForecast ? "Predicting..." : "Predict Future Prices"}</span>
                </button>
              </div>
            </div>

            {forecastError && <div className="alert-error">{forecastError}</div>}

            {forecast && (
              <div className="forecast-results">
                <div className="info-strip">
                  <Info size={16} />
                  <span>{forecast.disclaimer}</span>
                </div>

                <div className="kpi-grid">
                  <div className="card kpi-card">
                    <span>Last Observed ({forecast.lastObservedDate})</span>
                    <strong>₹{Number(forecast.lastObservedPrice).toFixed(2)}</strong>
                  </div>
                  <div className="card kpi-card">
                    <span>Predicted Average ({forecast.horizonDays}d)</span>
                    <strong>₹{Number(forecast.summary.avg_predicted).toFixed(2)}</strong>
                  </div>
                  <div className="card kpi-card">
                    <span>Predicted Range</span>
                    <strong>
                      ₹{Number(forecast.summary.min_predicted).toFixed(2)} – ₹{Number(forecast.summary.max_predicted).toFixed(2)}
                    </strong>
                  </div>
                  <div className="card kpi-card">
                    <span>Model MAE vs Baseline</span>
                    <strong>
                      ₹{forecast.metrics?.random_forest_mae ?? "N/A"} (Base: ₹{forecast.metrics?.baseline_last_price_mae ?? "N/A"})
                    </strong>
                  </div>
                </div>

                <div className="chart-wrap">
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={forecast.predictions} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis domain={["auto", "auto"]} tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => [`₹${Number(val).toFixed(2)}`, "Predicted Price"]} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="predicted_price"
                        name={`${forecast.store} Forecast (₹)`}
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={forecast.horizonDays <= 10}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
