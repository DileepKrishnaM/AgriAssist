const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    createActivity,
    getActivities,
    getActivitySummary,
    getRecentActivities,
    getActivitiesByCrop,
    getActivityById,
    updateActivity,
    deleteActivity,
} = require("../controllers/farmingActivityController");

const router = express.Router();

router.use(protect);

router.post("/", createActivity);
router.get("/summary", getActivitySummary);
router.get("/recent", getRecentActivities);
router.get("/crop/:cropId", getActivitiesByCrop);
router.get("/", getActivities);
router.get("/:id", getActivityById);
router.put("/:id", updateActivity);
router.delete("/:id", deleteActivity);

module.exports = router;
