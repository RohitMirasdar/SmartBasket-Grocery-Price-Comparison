const express = require("express");
const multer = require("multer");
const router = express.Router();
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");
const {
  createProduct,
  listStores,
  upsertStore,
  addPriceRecord,
  uploadPricesCsv,
  verifyPriceRecord,
  updateStockStatus,
  listPriceRecords,
  deletePriceRecord
} = require("../controllers/adminController");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isCsv = file.originalname.toLowerCase().endsWith(".csv")
      || file.mimetype === "text/csv"
      || file.mimetype === "application/vnd.ms-excel";
    if (!isCsv) {
      return cb(new Error("Only .csv files are accepted."));
    }
    return cb(null, true);
  }
});

router.use(authenticateToken, requireAdmin);

router.post("/products", createProduct);
router.get("/stores", listStores);
router.post("/stores", upsertStore);
router.put("/stores/:id", upsertStore);

router.get("/prices", listPriceRecords);
router.post("/prices", addPriceRecord);
router.post("/prices/upload-csv", upload.single("file"), uploadPricesCsv);
router.patch("/prices/:id/verify", verifyPriceRecord);
router.patch("/prices/:id/availability", updateStockStatus);
router.delete("/prices/:id", deletePriceRecord);

module.exports = router;
