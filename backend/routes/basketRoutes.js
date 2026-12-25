const express = require("express");
const router = express.Router();
const { compareBasket } = require("../controllers/basketController");

router.post("/compare", compareBasket);

module.exports = router;
