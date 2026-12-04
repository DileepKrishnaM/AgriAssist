const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    createCrop,
    getCrops,
    getActiveCrops,
    getCropSummary,
    getCropById,
    updateCrop,
    updateCropStage,
    updateCropStatus,
    deleteCrop,
    getCropHistory,
} = require("../controllers/cropController");

const router = express.Router();

router.use(protect);

router.get("/active", getActiveCrops);
router.get("/summary", getCropSummary);
router.get("/:id/history", getCropHistory);
router.get("/", getCrops);
router.post("/", createCrop);
router.get("/:id", getCropById);
router.put("/:id", updateCrop);
router.patch("/:id/stage", updateCropStage);
router.patch("/:id/status", updateCropStatus);
router.delete("/:id", deleteCrop);

module.exports = router;
