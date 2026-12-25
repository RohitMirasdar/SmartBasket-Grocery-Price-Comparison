import { createContext, useContext, useEffect, useState } from "react";
import { getNotifications } from "../services/api";

const AppContext = createContext(null);

export const BENGALURU_PINCODES = [
  { code: "560001", label: "560001 — MG Road / Central" },
  { code: "560034", label: "560034 — Koramangala" },
  { code: "560038", label: "560038 — Indiranagar" }
];

const DEFAULT_BASKET = [
  { productId: 1, product_name: "Toor Dal", brand: "Tata Sampann", variant: "Regular", pack_size: "1 kg", quantity: 1 },
  { productId: 3, product_name: "Sugar", brand: "Madhur", variant: "Pure White", pack_size: "1 kg", quantity: 1 },
  { productId: 4, product_name: "Basmati Rice", brand: "India Gate", variant: "Classic", pack_size: "1 kg", quantity: 1 }
];

export function AppProvider({ children }) {
  const [pincode, setPincode] = useState(() => localStorage.getItem("grocery_pincode") || "560001");
  const [basket, setBasket] = useState(() => {
    try {
      const saved = localStorage.getItem("grocery_basket");
      return saved ? JSON.parse(saved) : DEFAULT_BASKET;
    } catch {
      return DEFAULT_BASKET;
    }
  });
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("grocery_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    localStorage.setItem("grocery_pincode", pincode);
  }, [pincode]);

  useEffect(() => {
    localStorage.setItem("grocery_basket", JSON.stringify(basket));
  }, [basket]);

  const refreshNotifications = async () => {
    if (!localStorage.getItem("grocery_token")) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await getNotifications();
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // Ignore silent polling errors
    }
  };

  useEffect(() => {
    refreshNotifications();
  }, [user]);

  const loginSuccess = (token, userData) => {
    localStorage.setItem("grocery_token", token);
    localStorage.setItem("grocery_user", JSON.stringify(userData));
    setUser(userData);
    if (userData?.default_pincode && /^[1-9][0-9]{5}$/.test(userData.default_pincode)) {
      setPincode(userData.default_pincode);
    }
  };

  const logout = () => {
    localStorage.removeItem("grocery_token");
    localStorage.removeItem("grocery_user");
    setUser(null);
    setUnreadCount(0);
  };

  const addToBasket = (product, quantity = 1) => {
    setBasket((prev) => {
      const existing = prev.find((item) => item.productId === product.product_id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.product_id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.product_id,
          product_name: product.product_name,
          brand: product.brand,
          variant: product.variant,
          pack_size: product.pack_size,
          quantity
        }
      ];
    });
  };

  const updateBasketQty = (productId, quantity) => {
    if (quantity <= 0) {
      setBasket((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setBasket((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, quantity } : item))
    );
  };

  const removeFromBasket = (productId) => {
    setBasket((prev) => prev.filter((item) => item.productId !== productId));
  };

  const clearBasket = () => setBasket([]);

  const basketCount = basket.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <AppContext.Provider
      value={{
        pincode,
        setPincode,
        basket,
        basketCount,
        addToBasket,
        updateBasketQty,
        removeFromBasket,
        clearBasket,
        user,
        setUser,
        loginSuccess,
        logout,
        unreadCount,
        refreshNotifications
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
