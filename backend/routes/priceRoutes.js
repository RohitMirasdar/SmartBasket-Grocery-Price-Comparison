const express = require("express");
const router = express.Router();
const { comparePrices, getPriceHistory, getReports } = require("../controllers/priceController");

router.get("/compare", comparePrices);
router.get("/history", getPriceHistory);
router.get("/reports", getReports);

module.exports = router;
