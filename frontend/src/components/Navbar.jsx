import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  ShoppingBasket,
  MapPin,
  TrendingUp,
  BarChart3,
  ShieldCheck,
  Bell,
  User,
  Scale,
  Home
} from "lucide-react";
import { BENGALURU_PINCODES, useApp } from "../context/AppContext";

export default function Navbar() {
  const { pincode, setPincode, basketCount, user, unreadCount } = useApp();
  const [pinInput, setPinInput] = useState(pincode);
  const [pinError, setPinError] = useState("");

  useEffect(() => {
    setPinInput(pincode);
    setPinError("");
  }, [pincode]);

  const applyPincode = (val) => {
    const clean = val.trim();
    setPinInput(clean);
    if (/^[1-9][0-9]{5}$/.test(clean)) {
      setPinError("");
      setPincode(clean);
    } else {
      setPinError("Enter 6-digit PIN");
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">
          <div className="brand-icon">
            <ShoppingBasket size={22} />
          </div>
          <div>
            <span className="brand-title">SmartBasket</span>
            <span className="brand-sub">DMart • JioMart • Zepto • Blinkit</span>
          </div>
        </Link>

        <div className="pin-bar">
          <MapPin size={16} className="pin-icon" />
          <label htmlFor="global-pin" className="sr-only">PIN Code</label>
          <input
            id="global-pin"
            type="text"
            maxLength={6}
            value={pinInput}
            onChange={(e) => applyPincode(e.target.value)}
            placeholder="560001"
            className="pin-input"
            aria-label="Bengaluru PIN code"
          />
          <select
            value={BENGALURU_PINCODES.some((p) => p.code === pincode) ? pincode : ""}
            onChange={(e) => e.target.value && applyPincode(e.target.value)}
            className="pin-select"
            aria-label="Quick Bengaluru PIN code"
          >
            <option value="">Quick PIN</option>
            {BENGALURU_PINCODES.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
          {pinError && <span className="pin-error">{pinError}</span>}
        </div>

        <nav className="nav-links" aria-label="Primary navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <Home size={16} />
            <span>Home</span>
          </NavLink>
          <NavLink to="/compare" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <Scale size={16} />
            <span>Compare</span>
          </NavLink>
          <NavLink to="/basket" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <ShoppingBasket size={16} />
            <span>Basket</span>
            {basketCount > 0 && <span className="badge-pill">{basketCount}</span>}
          </NavLink>
          <NavLink to="/history" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <TrendingUp size={16} />
            <span>History & ML</span>
          </NavLink>
          <NavLink to="/reports" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <BarChart3 size={16} />
            <span>Reports</span>
          </NavLink>
          <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <ShieldCheck size={16} />
            <span>Admin</span>
          </NavLink>
          <NavLink to="/login" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <User size={16} />
            <span>{user ? user.full_name.split(" ")[0] : "Login"}</span>
            {user && unreadCount > 0 && (
              <span className="badge-pill alert-pill" title="Unread price alerts">
                <Bell size={11} /> {unreadCount}
              </span>
            )}
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
