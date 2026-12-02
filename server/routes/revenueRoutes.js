const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    createRevenue,
    getRevenues,
    getRevenueById,
    updateRevenue,
    deleteRevenue,
} = require("../controllers/revenueController");

const router = express.Router();

router.use(protect);

router.post("/", createRevenue);
router.get("/", getRevenues);
router.get("/:id", getRevenueById);
router.put("/:id", updateRevenue);
router.delete("/:id", deleteRevenue);

module.exports = router;
