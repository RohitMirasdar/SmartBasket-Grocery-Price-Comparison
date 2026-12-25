const express = require("express");
const router = express.Router();
const { forecastPrice } = require("../controllers/predictionController");

router.post("/forecast", forecastPrice);

module.exports = router;
