const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
    getSchemes, getSchemeById, getSchemeCategories, getSchemeStates, getSchemeSummary,
} = require("../controllers/governmentSchemeController");

const router = express.Router();
router.use(protect);
router.get("/", getSchemes);
router.get("/categories", getSchemeCategories);
router.get("/states", getSchemeStates);
router.get("/summary", getSchemeSummary);
router.get("/:id", getSchemeById);

module.exports = router;
