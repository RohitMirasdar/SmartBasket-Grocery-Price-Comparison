const express = require("express");
const router = express.Router();
const { getCategories, listProducts, getProductById } = require("../controllers/productController");

router.get("/categories", getCategories);
router.get("/", listProducts);
router.get("/:id", getProductById);

module.exports = router;
