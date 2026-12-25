const express = require("express");
const router = express.Router();
const { authenticateToken } = require("../middleware/authMiddleware");
const {
  listAlerts,
  createAlert,
  deleteAlert,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead
} = require("../controllers/alertController");

router.use(authenticateToken);

router.get("/", listAlerts);
router.post("/", createAlert);
router.delete("/:id", deleteAlert);

router.get("/notifications", listNotifications);
router.patch("/notifications/:id/read", markNotificationRead);
router.post("/notifications/read-all", markAllNotificationsRead);

module.exports = router;
