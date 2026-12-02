const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    getSummary,
    getMonthlyStats,
    getCategoryBreakdown,
    getCropPerformance,
    getRecentTransactions,
} = require("../controllers/financeController");

const router = express.Router();

router.use(protect);

router.get("/summary", getSummary);
router.get("/monthly", getMonthlyStats);
router.get("/category-breakdown", getCategoryBreakdown);
router.get("/crop-performance", getCropPerformance);
router.get("/recent-transactions", getRecentTransactions);

module.exports = router;
