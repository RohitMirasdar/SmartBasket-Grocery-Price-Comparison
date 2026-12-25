import { Link } from "react-router-dom";
import { Plus, Scale, CheckCircle2, AlertCircle } from "lucide-react";
import { useApp } from "../context/AppContext";

export default function ProductCard({ product }) {
  const { addToBasket } = useApp();

  const discountPct =
    product.lowest_mrp && product.lowest_price && product.lowest_mrp > product.lowest_price
      ? Math.round(((product.lowest_mrp - product.lowest_price) / product.lowest_mrp) * 100)
      : 0;

  return (
    <article className="product-card">
      <div className="product-card-top">
        <span className="category-chip">{product.category}</span>
        <span className="pack-chip">{product.pack_size}</span>
      </div>

      <h3 className="product-title">{product.product_name}</h3>
      <p className="product-meta">
        <strong>{product.brand}</strong> • {product.variant}
      </p>

      <div className="product-price-box">
        {product.lowest_price !== null ? (
          <>
            <div className="price-row">
              <span className="price-main">₹{Number(product.lowest_price).toFixed(2)}</span>
              {product.lowest_mrp && product.lowest_mrp > product.lowest_price && (
                <span className="price-mrp">₹{Number(product.lowest_mrp).toFixed(2)}</span>
              )}
              {discountPct > 0 && <span className="discount-badge">{discountPct}% OFF</span>}
            </div>
            <div className="cheapest-line">
              <CheckCircle2 size={14} />
              <span>
                Lowest at <strong>{product.cheapest_store}</strong>
              </span>
              {product.potential_savings > 0 && (
                <span className="save-tag">Save up to ₹{Number(product.potential_savings).toFixed(0)}</span>
              )}
            </div>
          </>
        ) : (
          <div className="unavailable-line">
            <AlertCircle size={14} />
            <span>No available listing in selected PIN</span>
          </div>
        )}
      </div>

      <div className="product-actions">
        <Link to={`/compare?productId=${product.product_id}`} className="btn btn-secondary">
          <Scale size={15} />
          <span>Compare ({product.store_count || 0})</span>
        </Link>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => addToBasket(product, 1)}
        >
          <Plus size={15} />
          <span>Add</span>
        </button>
      </div>
    </article>
  );
}
