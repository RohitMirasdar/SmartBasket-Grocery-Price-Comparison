-- Multi-Store Grocery Price Comparison and Smart Shopping Recommendation System
-- MySQL Database Schema

CREATE DATABASE IF NOT EXISTS grocery_comparison
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE grocery_comparison;

CREATE TABLE IF NOT EXISTS stores (
  store_id INT AUTO_INCREMENT PRIMARY KEY,
  store_name VARCHAR(100) NOT NULL UNIQUE,
  delivery_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  handling_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  free_delivery_threshold DECIMAL(10, 2) DEFAULT NULL,
  fee_verified BOOLEAN NOT NULL DEFAULT FALSE,
  notes VARCHAR(255) DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  product_name VARCHAR(150) NOT NULL,
  brand VARCHAR(100) NOT NULL,
  category VARCHAR(100) NOT NULL,
  variant VARCHAR(100) NOT NULL DEFAULT 'Regular',
  pack_size VARCHAR(50) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_identity (product_name, brand, variant, pack_size),
  INDEX idx_products_category (category),
  INDEX idx_products_name (product_name)
);

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  default_pincode VARCHAR(10) NOT NULL DEFAULT '560001',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_prices (
  price_id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  store_id INT NOT NULL,
  pincode VARCHAR(10) NOT NULL,
  selling_price DECIMAL(10, 2) NOT NULL,
  mrp DECIMAL(10, 2) DEFAULT NULL,
  stock_status ENUM('Available', 'Low Stock', 'Out of Stock') NOT NULL DEFAULT 'Available',
  delivery_fee DECIMAL(10, 2) DEFAULT NULL,
  handling_fee DECIMAL(10, 2) DEFAULT NULL,
  collected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source_type VARCHAR(30) NOT NULL DEFAULT 'Sample',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by INT DEFAULT NULL,
  verified_at DATETIME DEFAULT NULL,
  CONSTRAINT fk_prices_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  CONSTRAINT fk_prices_store FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  CONSTRAINT fk_prices_verified_by FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_prices_lookup (product_id, pincode, collected_at),
  INDEX idx_prices_store_pin (store_id, pincode),
  INDEX idx_prices_verified (is_verified)
);

CREATE TABLE IF NOT EXISTS price_alerts (
  alert_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  pincode VARCHAR(10) NOT NULL,
  target_price DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alerts_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_alerts_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  INDEX idx_alerts_active (product_id, pincode, is_active)
);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  alert_id INT DEFAULT NULL,
  product_id INT NOT NULL,
  store_id INT NOT NULL,
  price_id INT DEFAULT NULL,
  message VARCHAR(255) NOT NULL,
  triggered_price DECIMAL(10, 2) NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_alert FOREIGN KEY (alert_id) REFERENCES price_alerts(alert_id) ON DELETE SET NULL,
  CONSTRAINT fk_notifications_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_store FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_price FOREIGN KEY (price_id) REFERENCES product_prices(price_id) ON DELETE SET NULL,
  INDEX idx_notifications_user_read (user_id, is_read, created_at)
);
