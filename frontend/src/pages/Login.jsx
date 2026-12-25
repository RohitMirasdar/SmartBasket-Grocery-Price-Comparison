import { useEffect, useState } from "react";
import { Bell, Check, LogOut, Shield, Trash2, UserCheck } from "lucide-react";
import {
  loginUser,
  registerUser,
  updateProfile,
  getAlerts,
  createAlert,
  deleteAlert,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getProducts,
  getErrorMessage
} from "../services/api";
import { useApp } from "../context/AppContext";

export default function Login() {
  const { user, loginSuccess, logout, pincode, setPincode, refreshNotifications } = useApp();

  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [defaultPin, setDefaultPin] = useState("560001");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Authenticated account data
  const [profileName, setProfileName] = useState("");
  const [profilePin, setProfilePin] = useState("560001");
  const [profileMsg, setProfileMsg] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [alertProdId, setAlertProdId] = useState("1");
  const [alertTarget, setAlertTarget] = useState("160");
  const [alertPin, setAlertPin] = useState(pincode);

  const loadAccountData = async () => {
    try {
      const [alertsRes, notifRes, prodRes] = await Promise.all([
        getAlerts(),
        getNotifications(),
        getProducts({ pincode })
      ]);
      setAlerts(alertsRes.data.alerts || []);
      setNotifications(notifRes.data.notifications || []);
      setCatalog(prodRes.data.products || []);
      refreshNotifications();
    } catch {
      // ignore if token expired
    }
  };

  useEffect(() => {
    if (user) {
      setProfileName(user.full_name || "");
      setProfilePin(user.default_pincode || "560001");
      setAlertPin(pincode);
      loadAccountData();
    }
  }, [user]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await loginUser({ email, password });
        loginSuccess(res.data.token, res.data.user);
      } else {
        const res = await registerUser({
          full_name: fullName,
          email,
          password,
          default_pincode: defaultPin
        });
        loginSuccess(res.data.token, res.data.user);
      }
    } catch (err) {
      setAuthError(getErrorMessage(err, "Authentication failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role) => {
    setMode("login");
    setAuthError("");
    if (role === "admin") {
      setEmail("admin@grocerycompare.local");
      setPassword("Admin@123");
    } else {
      setEmail("user@grocerycompare.local");
      setPassword("User@123");
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileMsg("");
    try {
      const res = await updateProfile({ full_name: profileName, default_pincode: profilePin });
      const updated = res.data.user;
      localStorage.setItem("grocery_user", JSON.stringify(updated));
      setPincode(updated.default_pincode);
      setProfileMsg("Profile updated successfully.");
    } catch (err) {
      setProfileMsg(getErrorMessage(err, "Failed to update profile."));
    }
  };

  const handleAddAlert = async (e) => {
    e.preventDefault();
    try {
      await createAlert({
        productId: Number(alertProdId),
        pincode: alertPin,
        targetPrice: Number(alertTarget)
      });
      await loadAccountData();
    } catch (err) {
      setProfileMsg(getErrorMessage(err, "Failed to create alert."));
    }
  };

  const handleDeleteAlert = async (id) => {
    await deleteAlert(id);
    loadAccountData();
  };

  const handleMarkRead = async (id) => {
    await markNotificationRead(id);
    loadAccountData();
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    loadAccountData();
  };

  if (!user) {
    return (
      <div className="page-container auth-page">
        <div className="card auth-card">
          <div className="segmented-control auth-tabs">
            <button
              type="button"
              className={`seg-btn ${mode === "login" ? "active" : ""}`}
              onClick={() => { setMode("login"); setAuthError(""); }}
            >
              Login
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === "register" ? "active" : ""}`}
              onClick={() => { setMode("register"); setAuthError(""); }}
            >
              Register
            </button>
          </div>

          <h1>{mode === "login" ? "Welcome Back" : "Create Account"}</h1>
          <p className="subtitle">
            Sign in to save price drop alerts, receive website notifications, or access the Admin panel.
          </p>

          {authError && <div className="alert-error">{authError}</div>}

          <form onSubmit={handleAuthSubmit} className="stack-form">
            {mode === "register" && (
              <div className="form-group">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input"
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="auth-email">Email Address</label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="auth-pass">Password</label>
              <input
                id="auth-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                required
                minLength={6}
              />
            </div>

            {mode === "register" && (
              <div className="form-group">
                <label htmlFor="auth-pin">Default Bengaluru PIN Code</label>
                <input
                  id="auth-pin"
                  value={defaultPin}
                  onChange={(e) => setDefaultPin(e.target.value)}
                  maxLength={6}
                  className="input"
                  required
                />
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="demo-box">
            <span className="demo-label">Seeded Test Accounts:</span>
            <div className="demo-btns">
              <button type="button" className="btn btn-secondary" onClick={() => fillDemo("user")}>
                Fill Shopper Demo
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => fillDemo("admin")}>
                Fill Admin Demo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>
            <UserCheck size={22} /> {user.full_name}
            {user.role === "admin" && (
              <span className="winner-badge" style={{ marginLeft: 10 }}>
                <Shield size={13} /> Admin
              </span>
            )}
          </h1>
          <p className="subtitle">{user.email} • Role: {user.role}</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={logout}>
          <LogOut size={16} /> Logout
        </button>
      </div>

      <div className="account-grid">
        <section className="card">
          <h2>Profile Settings</h2>
          <form onSubmit={handleUpdateProfile} className="stack-form">
            <div className="form-group">
              <label htmlFor="prof-name">Full Name</label>
              <input
                id="prof-name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="input"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="prof-pin">Default PIN Code</label>
              <input
                id="prof-pin"
                value={profilePin}
                onChange={(e) => setProfilePin(e.target.value)}
                maxLength={6}
                className="input"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">Save Profile</button>
            {profileMsg && <div className="alert-success">{profileMsg}</div>}
          </form>
        </section>

        <section className="card">
          <h2>Price Alerts ({alerts.length})</h2>
          <form onSubmit={handleAddAlert} className="inline-alert-grid">
            <select
              value={alertProdId}
              onChange={(e) => setAlertProdId(e.target.value)}
              className="input"
            >
              {catalog.map((p) => (
                <option key={p.product_id} value={String(p.product_id)}>
                  {p.brand} {p.product_name} ({p.pack_size})
                </option>
              ))}
            </select>
            <input
              value={alertPin}
              onChange={(e) => setAlertPin(e.target.value)}
              placeholder="PIN"
              maxLength={6}
              className="input"
            />
            <input
              type="number"
              min="1"
              step="0.5"
              value={alertTarget}
              onChange={(e) => setAlertTarget(e.target.value)}
              placeholder="Target ₹"
              className="input"
            />
            <button type="submit" className="btn btn-primary">Add Alert</button>
          </form>

          <div className="stack-list">
            {alerts.length === 0 ? (
              <p className="subtitle">No active price alerts yet.</p>
            ) : (
              alerts.map((a) => (
                <div key={a.alert_id} className="alert-row">
                  <div>
                    <strong>{a.brand} {a.product_name} ({a.pack_size})</strong>
                    <div className="cell-sub">
                      Target: ≤ ₹{Number(a.target_price).toFixed(2)} • PIN {a.pincode}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => handleDeleteAlert(a.alert_id)}
                    aria-label="Delete alert"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="card-header-row">
          <h2>
            <Bell size={18} /> Website Price Alert Notifications
          </h2>
          {notifications.some((n) => !n.is_read) && (
            <button type="button" className="btn btn-secondary" onClick={handleMarkAllRead}>
              <Check size={15} /> Mark All Read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="empty-box">
            No price drop notifications yet. When an admin verifies a qualifying price ≤ your target, it appears here.
          </div>
        ) : (
          <div className="stack-list">
            {notifications.map((n) => (
              <div key={n.notification_id} className={`notif-row ${n.is_read ? "" : "notif-unread"}`}>
                <div>
                  <p>{n.message}</p>
                  <span className="cell-sub">{new Date(n.created_at).toLocaleString()}</span>
                </div>
                {!n.is_read && (
                  <button type="button" className="btn btn-secondary" onClick={() => handleMarkRead(n.notification_id)}>
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
