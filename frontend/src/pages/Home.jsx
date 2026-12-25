import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, ShoppingBag, Sparkles, ShieldAlert, ArrowRight } from "lucide-react";
import { getCategories, getProducts, getErrorMessage } from "../services/api";
import { useApp } from "../context/AppContext";
import ProductCard from "../components/ProductCard";

export default function Home() {
  const { pincode } = useApp();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getCategories()
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        const res = await getProducts({
          search: search.trim(),
          category: selectedCategory,
          pincode
        });
        if (active) {
          setProducts(res.data.products || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, "Unable to load grocery catalog."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, selectedCategory, pincode]);

  return (
    <div className="page-container">
      <section className="hero-banner">
        <div className="hero-content">
          <span className="hero-eyebrow">Bengaluru Multi-Store Grocery Comparison • PIN {pincode}</span>
          <h1>Compare exact grocery packs across DMart, JioMart, Zepto &amp; Blinkit</h1>
          <p>
            Match the exact brand, variant, and package size before you buy. Compare full shopping baskets,
            inspect price history charts, and forecast 7-day &amp; 30-day prices with Random Forest ML.
          </p>

          <div className="hero-search-wrap">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search grocery products (e.g., Toor Dal, Fortune Sunflower Oil, Nandini, 500 g)..."
              className="hero-search-input"
              aria-label="Search grocery products"
            />
            {search && (
              <button type="button" className="clear-btn" onClick={() => setSearch("")}>
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="hero-actions-card">
          <h3>Quick Workflows</h3>
          <Link to="/compare?productId=1" className="quick-link-row">
            <ShoppingBag size={18} />
            <div>
              <strong>Compare Tata Sampann Toor Dal (1 kg)</strong>
              <span>See all 4 store prices &amp; cheapest store</span>
            </div>
            <ArrowRight size={16} />
          </Link>
          <Link to="/basket" className="quick-link-row">
            <Sparkles size={18} />
            <div>
              <strong>Compare Complete Shopping Basket</strong>
              <span>Find the lowest total bill across stores</span>
            </div>
            <ArrowRight size={16} />
          </Link>
          <Link to="/history" className="quick-link-row">
            <Sparkles size={18} />
            <div>
              <strong>Price History &amp; ML Forecast</strong>
              <span>View 7-day &amp; 30-day Random Forest trends</span>
            </div>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <div className="info-strip">
        <ShieldAlert size={16} />
        <span>
          <strong>Exact Pack-Size Protection:</strong> 500 g and 1 kg variants are listed and compared separately.
          Sample records are clearly labeled and never presented as live retailer prices.
        </span>
      </div>

      <section className="category-bar" aria-label="Grocery categories">
        <button
          type="button"
          className={`cat-pill ${selectedCategory === "All" ? "active" : ""}`}
          onClick={() => setSelectedCategory("All")}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.category}
            type="button"
            className={`cat-pill ${selectedCategory === cat.category ? "active" : ""}`}
            onClick={() => setSelectedCategory(cat.category)}
          >
            {cat.category} ({cat.product_count})
          </button>
        ))}
      </section>

      {error && <div className="alert-error">{error}</div>}

      <section>
        <div className="section-header">
          <h2>
            {selectedCategory === "All" ? "Popular Grocery Products" : selectedCategory}
            {!loading && <span className="count-muted"> ({products.length})</span>}
          </h2>
          <span className="pin-tag">Showing prices for PIN {pincode}</span>
        </div>

        {loading ? (
          <div className="loading-box">Loading grocery catalog for PIN {pincode}...</div>
        ) : products.length === 0 ? (
          <div className="empty-box">
            No matching products found for "{search}" in {selectedCategory}.
          </div>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.product_id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
