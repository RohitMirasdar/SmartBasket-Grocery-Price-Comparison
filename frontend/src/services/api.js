import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  timeout: 12000
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem("grocery_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Product & Comparison APIs
export const getCategories = () => API.get("/products/categories");

export const getProducts = (params = {}) => API.get("/products", { params });

export const getProductById = (id) => API.get(`/products/${id}`);

export const comparePrices = (productId, pincode, includeUnverifiedFees = false) =>
  API.get("/prices/compare", {
    params: { productId, pincode, includeUnverifiedFees }
  });

export const getPriceHistory = (productId, pincode, days = 30) =>
  API.get("/prices/history", {
    params: { productId, pincode, days }
  });

export const getReports = (pincode) =>
  API.get("/prices/reports", { params: { pincode } });

export const compareBasket = (payload) => API.post("/basket/compare", payload);

export const forecastPrice = (payload) => API.post("/predictions/forecast", payload);

// Auth & Account APIs
export const loginUser = (payload) => API.post("/auth/login", payload);

export const registerUser = (payload) => API.post("/auth/register", payload);

export const getProfile = () => API.get("/auth/profile");

export const updateProfile = (payload) => API.put("/auth/profile", payload);

// Alerts & Website Notifications APIs
export const getAlerts = () => API.get("/alerts");

export const createAlert = (payload) => API.post("/alerts", payload);

export const deleteAlert = (id) => API.delete(`/alerts/${id}`);

export const getNotifications = () => API.get("/alerts/notifications");

export const markNotificationRead = (id) => API.patch(`/alerts/notifications/${id}/read`);

export const markAllNotificationsRead = () => API.post("/alerts/notifications/read-all");

// Admin APIs
export const adminCreateProduct = (payload) => API.post("/admin/products", payload);

export const adminGetStores = () => API.get("/admin/stores");

export const adminUpsertStore = (payload, storeId = null) =>
  storeId ? API.put(`/admin/stores/${storeId}`, payload) : API.post("/admin/stores", payload);

export const adminGetPrices = (params = {}) => API.get("/admin/prices", { params });

export const adminAddPrice = (payload) => API.post("/admin/prices", payload);

export const adminUploadCsv = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return API.post("/admin/prices/upload-csv", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  });
};

export const adminVerifyPrice = (id) => API.patch(`/admin/prices/${id}/verify`);

export const adminUpdateStock = (id, stock_status) =>
  API.patch(`/admin/prices/${id}/availability`, { stock_status });

export const adminDeletePrice = (id) => API.delete(`/admin/prices/${id}`);

export const getErrorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  err?.response?.data?.message || err?.message || fallback;

export default API;
