import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from "recharts";
import { Download, BarChart3 } from "lucide-react";
import { getReports, getErrorMessage } from "../services/api";
import { useApp } from "../context/AppContext";

export default function Reports() {
  const { pincode } = useApp();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getReports(pincode)
      .then((res) => {
        if (active) setReport(res.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "Unable to load comparison reports."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pincode]);

  const exportCsv = () => {
    if (!report || !report.topSavings?.length) return;
    const header = "product_id,product_name,brand,pack_size,category,cheapest_store,lowest_price,highest_price,spread,savings_percent";
    const lines = report.topSavings.map((r) =>
      [
        r.product_id,
        `"${r.product_name}"`,
        `"${r.brand}"`,
        `"${r.pack_size}"`,
        `"${r.category}"`,
        r.cheapest_store,
        r.lowest_price,
        r.highest_price,
        r.spread,
        r.savings_percent
      ].join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `grocery_savings_report_${pincode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Savings &amp; Store Comparison Reports</h1>
          <p className="subtitle">
            Analytics across {pincode} showing which store wins most often and category-level savings potential.
          </p>
        </div>
        {report && report.topSavings?.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={exportCsv}>
            <Download size={16} /> Export CSV Report
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {loading && <div className="loading-box">Generating savings report for PIN {pincode}...</div>}

      {report && (
        <>
          <div className="kpi-grid">
            <div className="card kpi-card">
              <span>Products Compared</span>
              <strong>{report.overview.productsCompared}</strong>
            </div>
            <div className="card kpi-card">
              <span>Catalog Savings Potential</span>
              <strong className="text-emerald">₹{Number(report.overview.totalCatalogSavings).toFixed(2)}</strong>
            </div>
            <div className="card kpi-card">
              <span>Verified Latest Prices</span>
              <strong>{report.overview.verifiedLatestRecords}</strong>
            </div>
            <div className="card kpi-card">
              <span>Sample Latest Prices</span>
              <strong>{report.overview.sampleLatestRecords}</strong>
            </div>
          </div>

          <div className="reports-grid">
            <section className="card chart-card">
              <h2>
                <BarChart3 size={18} /> Cheapest Store Wins (PIN {pincode})
              </h2>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={report.storeWinChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="store_name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="wins" name="Lowest-Price Products" fill="#0f766e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card chart-card">
              <h2>Category Savings Potential (₹)</h2>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={report.categories} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tickFormatter={(v) => `₹${v}`} />
                    <YAxis type="category" dataKey="category" width={120} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => [`₹${Number(val).toFixed(2)}`, "Potential Savings"]} />
                    <Bar dataKey="totalSavingsPotential" fill="#059669" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="card table-card">
            <h3>Top Price Spread Opportunities</h3>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Pack Size</th>
                    <th>Category</th>
                    <th>Cheapest Store</th>
                    <th>Lowest</th>
                    <th>Highest</th>
                    <th>Savings</th>
                  </tr>
                </thead>
                <tbody>
                  {report.topSavings.map((row) => (
                    <tr key={row.product_id}>
                      <td><strong>{row.brand} {row.product_name}</strong></td>
                      <td>{row.pack_size}</td>
                      <td>{row.category}</td>
                      <td><span className="status-pill status-ok">{row.cheapest_store}</span></td>
                      <td>₹{Number(row.lowest_price).toFixed(2)}</td>
                      <td>₹{Number(row.highest_price).toFixed(2)}</td>
                      <td className="text-emerald">
                        <strong>₹{Number(row.spread).toFixed(2)} ({row.savings_percent}%)</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
