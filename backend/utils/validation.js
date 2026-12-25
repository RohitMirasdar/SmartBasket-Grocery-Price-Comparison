const VALID_STOCK_STATUSES = new Set(["Available", "Low Stock", "Out of Stock"]);

/**
 * Validates an Indian 6-digit PIN code (starts with 1-9, followed by 5 digits).
 */
function isValidPincode(pincode) {
  if (typeof pincode !== "string" && typeof pincode !== "number") {
    return false;
  }
  return /^[1-9][0-9]{5}$/.test(String(pincode).trim());
}

/**
 * Parses a positive integer ID safely. Returns null when invalid.
 */
function parsePositiveInt(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

/**
 * Parses a positive monetary/numeric amount safely. Returns null when invalid.
 */
function parsePositiveNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Parses a non-negative monetary amount safely. Returns null when invalid.
 */
function parseNonNegativeNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

function isValidStockStatus(status) {
  return VALID_STOCK_STATUSES.has(status);
}

/**
 * Flags records older than `maxAgeDays` (default 7 days) as stale so users
 * are alerted when comparing old price timestamps.
 */
function isStalePrice(collectedAt, referenceDate = new Date(), maxAgeDays = 7) {
  if (!collectedAt) return true;
  const collected = new Date(collectedAt);
  if (Number.isNaN(collected.getTime())) return true;
  const diffMs = referenceDate.getTime() - collected.getTime();
  return diffMs > maxAgeDays * 24 * 60 * 60 * 1000;
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

module.exports = {
  VALID_STOCK_STATUSES,
  isValidPincode,
  parsePositiveInt,
  parsePositiveNumber,
  parseNonNegativeNumber,
  isValidStockStatus,
  isStalePrice,
  roundMoney
};
