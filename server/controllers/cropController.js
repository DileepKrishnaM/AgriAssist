const Crop = require("../models/Crop");
const Expense = require("../models/Expense");
const Revenue = require("../models/Revenue");
const {
    CROP_SEASONS,
    CROP_STAGES,
    CROP_STATUSES,
    AREA_UNITS,
    YIELD_UNITS,
} = require("../models/Crop");
const {
    isValidObjectId,
    parsePagination,
    parsePositiveNumber,
    parseValidDate,
    escapeRegex,
} = require("../utils/financeValidation");

const TEXT_FIELDS = {
    cropType: 80,
    variety: 120,
    description: 1000,
    location: 200,
    soilType: 100,
    irrigationType: 100,
    notes: 2000,
};

const hasOwn = (object, key) =>
    Object.prototype.hasOwnProperty.call(object, key);

const parseOptionalDate = (body, key, currentValue) => {
    if (!hasOwn(body, key)) return { value: currentValue || null };
    if (body[key] === null || body[key] === "") return { value: null };
    const value = parseValidDate(body[key]);
    return value ? { value } : { error: `${key} must be a valid ISO date` };
};

const validateCropInput = (body, existing = null) => {
    const cropName =
        body.cropName === undefined ? existing?.cropName : body.cropName;
    if (
        typeof cropName !== "string" ||
        !cropName.trim() ||
        cropName.trim().length > 120
    ) {
        return { error: "Crop name is required and must be 120 characters or fewer" };
    }

    const textValues = {};
    for (const [field, maxLength] of Object.entries(TEXT_FIELDS)) {
        const value = body[field] === undefined ? existing?.[field] : body[field];
        if (value === undefined || value === null || value === "") {
            textValues[field] = "";
            continue;
        }
        if (typeof value !== "string" || value.trim().length > maxLength) {
            return { error: `${field} must be text of ${maxLength} characters or fewer` };
        }
        textValues[field] = value.trim();
    }

    const season = body.season ?? existing?.season ?? "Other";
    if (!CROP_SEASONS.includes(season)) {
        return { error: `Invalid season. Allowed: ${CROP_SEASONS.join(", ")}` };
    }

    const areaUnit = body.areaUnit ?? existing?.areaUnit ?? "Acre";
    if (!AREA_UNITS.includes(areaUnit)) {
        return { error: `Invalid areaUnit. Allowed: ${AREA_UNITS.join(", ")}` };
    }

    const landAreaInput =
        body.landArea === undefined ? existing?.landArea : body.landArea;
    const landArea = parsePositiveNumber(landAreaInput);
    if (landArea === null) {
        return { error: "Land area must be a number greater than zero" };
    }

    const sowingDateInput =
        body.sowingDate === undefined ? existing?.sowingDate : body.sowingDate;
    const sowingDate = parseValidDate(sowingDateInput);
    if (!sowingDate) {
        return { error: "Sowing date must be a valid ISO date" };
    }

    const expected = parseOptionalDate(
        body,
        "expectedHarvestDate",
        existing?.expectedHarvestDate
    );
    if (expected.error) return expected;
    const actual = parseOptionalDate(
        body,
        "actualHarvestDate",
        existing?.actualHarvestDate
    );
    if (actual.error) return actual;

    if (expected.value && expected.value < sowingDate) {
        return { error: "Expected harvest date cannot be before sowing date" };
    }
    if (actual.value && actual.value < sowingDate) {
        return { error: "Actual harvest date cannot be before sowing date" };
    }

    const estimatedYieldInput =
        body.estimatedYield === undefined
            ? existing?.estimatedYield
            : body.estimatedYield;
    let estimatedYield = null;
    if (
        estimatedYieldInput !== undefined &&
        estimatedYieldInput !== null &&
        estimatedYieldInput !== ""
    ) {
        estimatedYield = parsePositiveNumber(estimatedYieldInput);
        if (estimatedYield === null) {
            return { error: "Estimated yield must be greater than zero" };
        }
    }

    const yieldUnit = body.yieldUnit ?? existing?.yieldUnit ?? null;
    if (yieldUnit !== null && yieldUnit !== "" && !YIELD_UNITS.includes(yieldUnit)) {
        return { error: `Invalid yieldUnit. Allowed: ${YIELD_UNITS.join(", ")}` };
    }

    const stageProvided = hasOwn(body, "currentStage");
    const statusProvided = hasOwn(body, "status");
    let currentStage =
        body.currentStage ?? existing?.currentStage ?? "Planned";
    let status = body.status ?? existing?.status ?? "Active";

    if (!CROP_STAGES.includes(currentStage)) {
        return { error: `Invalid currentStage. Allowed: ${CROP_STAGES.join(", ")}` };
    }
    if (!CROP_STATUSES.includes(status)) {
        return { error: `Invalid status. Allowed: ${CROP_STATUSES.join(", ")}` };
    }

    if (currentStage === "Failed") {
        if (statusProvided && !["Failed", "Archived"].includes(status)) {
            return { error: "Failed stage cannot have Active or Completed status" };
        }
        if (status !== "Archived") status = "Failed";
    } else if (status === "Failed") {
        if (stageProvided) {
            return { error: "Failed status requires the Failed stage" };
        }
        currentStage = "Failed";
    } else if (currentStage === "Harvested") {
        if (statusProvided && !["Completed", "Archived"].includes(status)) {
            return { error: "Harvested stage requires Completed or Archived status" };
        }
        if (!statusProvided && status !== "Archived") status = "Completed";
    } else if (status === "Completed") {
        if (stageProvided) {
            return { error: "Completed status requires the Harvested stage" };
        }
        currentStage = "Harvested";
    } else if (stageProvided && !statusProvided) {
        status = "Active";
    }

    if (
        status === "Archived" &&
        !["Harvested", "Failed"].includes(currentStage)
    ) {
        return { error: "Only completed or failed crops can be archived" };
    }
    if (currentStage === "Harvested" && !actual.value) {
        return { error: "Actual harvest date is required for harvested crops" };
    }

    return {
        value: {
            cropName: cropName.trim(),
            ...textValues,
            season,
            landArea,
            areaUnit,
            sowingDate,
            expectedHarvestDate: expected.value,
            actualHarvestDate: actual.value,
            currentStage,
            status,
            estimatedYield,
            yieldUnit: yieldUnit || null,
        },
    };
};

const respondToSaveError = (res, error, message) => {
    if (error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: error.message,
        });
    }
    console.error(message, error);
    return res.status(500).json({
        success: false,
        message: "Failed to save crop",
    });
};

const addHistoryEntry = (crop, eventType, notes = "") => {
    crop.lifecycleHistory.push({
        eventType,
        currentStage: crop.currentStage,
        status: crop.status,
        date: new Date(),
        notes,
    });
};

const findOwnedCrop = async (id, userId, res) => {
    if (!isValidObjectId(id)) {
        res.status(400).json({ success: false, message: "Invalid crop ID" });
        return null;
    }
    const crop = await Crop.findOne({ _id: id, userId });
    if (!crop) {
        res.status(404).json({ success: false, message: "Crop not found" });
        return null;
    }
    return crop;
};

const createCrop = async (req, res) => {
    const validated = validateCropInput(req.body || {});
    if (validated.error) {
        return res.status(400).json({ success: false, message: validated.error });
    }

    try {
        const crop = new Crop({
            ...validated.value,
            userId: req.user._id,
            lifecycleHistory: [],
        });
        addHistoryEntry(crop, "created", "Crop registered");
        await crop.save();
        return res.status(201).json({
            success: true,
            message: "Crop registered successfully",
            crop,
        });
    } catch (error) {
        return respondToSaveError(res, error, "Create Crop Error:");
    }
};

const listCrops = async (req, res, extraFilter = {}) => {
    const { cropName, season, currentStage, status } = req.query;
    const filter = { userId: req.user._id, ...extraFilter };

    if (season) {
        if (!CROP_SEASONS.includes(String(season))) {
            return res.status(400).json({ success: false, message: "Invalid season filter" });
        }
        filter.season = String(season);
    }
    if (currentStage) {
        if (!CROP_STAGES.includes(String(currentStage))) {
            return res.status(400).json({
                success: false,
                message: "Invalid currentStage filter",
            });
        }
        filter.currentStage = String(currentStage);
    }
    if (status) {
        if (!CROP_STATUSES.includes(String(status))) {
            return res.status(400).json({ success: false, message: "Invalid status filter" });
        }
        filter.status = String(status);
    }
    if (cropName && String(cropName).trim()) {
        filter.cropName = {
            $regex: escapeRegex(String(cropName).trim()),
            $options: "i",
        };
    }

    const { page, limit, skip } = parsePagination(req.query);
    const allowedSortFields = {
        sowingDate: "sowingDate",
        expectedHarvestDate: "expectedHarvestDate",
        cropName: "cropName",
    };
    const sortField = allowedSortFields[req.query.sortBy] || "sowingDate";
    const sortDirection = req.query.sortOrder === "asc" ? 1 : -1;

    try {
        const [crops, total] = await Promise.all([
            Crop.find(filter)
                .sort({ [sortField]: sortDirection, createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Crop.countDocuments(filter),
        ]);
        return res.status(200).json({
            success: true,
            crops,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit) || 1,
            },
        });
    } catch (error) {
        console.error("Get Crops Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch crops" });
    }
};

const getCrops = (req, res) => listCrops(req, res);

const getActiveCrops = (req, res) =>
    listCrops(
        { ...req, query: { ...req.query, status: "Active" } },
        res,
        { status: "Active" }
    );

const getCropSummary = async (req, res) => {
    try {
        const now = new Date();
        const userFilter = { userId: req.user._id };
        const [
            totalCrops,
            activeCrops,
            harvestedCrops,
            failedCrops,
            areaTotals,
            upcomingHarvests,
            upcomingHarvestCrops,
        ] = await Promise.all([
            Crop.countDocuments(userFilter),
            Crop.countDocuments({ ...userFilter, status: "Active" }),
            Crop.countDocuments({ ...userFilter, currentStage: "Harvested" }),
            Crop.countDocuments({ ...userFilter, currentStage: "Failed" }),
            Crop.aggregate([
                { $match: { ...userFilter, status: { $ne: "Archived" } } },
                {
                    $group: {
                        _id: "$areaUnit",
                        total: { $sum: "$landArea" },
                    },
                },
            ]),
            Crop.countDocuments({
                ...userFilter,
                status: "Active",
                expectedHarvestDate: { $gte: now },
            }),
            Crop.find({
                ...userFilter,
                status: "Active",
                expectedHarvestDate: { $gte: now },
            })
                .sort({ expectedHarvestDate: 1 })
                .limit(5)
                .select("cropName expectedHarvestDate currentStage"),
        ]);

        const cultivatedLandByUnit = Object.fromEntries(
            areaTotals.map(({ _id, total }) => [
                _id,
                Math.round(total * 100) / 100,
            ])
        );
        const landEntries = Object.entries(cultivatedLandByUnit);

        return res.status(200).json({
            success: true,
            summary: {
                totalCrops,
                activeCrops,
                harvestedCrops,
                failedCrops,
                totalCultivatedLandArea:
                    landEntries.length === 0
                        ? 0
                        : landEntries.length === 1
                        ? landEntries[0][1]
                        : null,
                cultivatedLandByUnit,
                upcomingHarvests,
            },
            upcomingHarvestCrops,
        });
    } catch (error) {
        console.error("Crop Summary Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch crop summary",
        });
    }
};

const getCropById = async (req, res) => {
    try {
        const crop = await findOwnedCrop(req.params.id, req.user._id, res);
        if (!crop) return;
        return res.status(200).json({ success: true, crop });
    } catch (error) {
        console.error("Get Crop Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch crop" });
    }
};

const updateCropRecord = async (req, res, eventType = "updated") => {
    try {
        const crop = await findOwnedCrop(req.params.id, req.user._id, res);
        if (!crop) return;

        const validated = validateCropInput(req.body || {}, crop);
        if (validated.error) {
            return res.status(400).json({
                success: false,
                message: validated.error,
            });
        }

        const previousStage = crop.currentStage;
        const previousStatus = crop.status;
        Object.assign(crop, validated.value);

        if (crop.currentStage !== previousStage) {
            eventType = "stage_changed";
        } else if (crop.status !== previousStatus) {
            eventType = "status_changed";
        }
        const notes =
            typeof req.body?.historyNote === "string"
                ? req.body.historyNote.trim().slice(0, 500)
                : "";
        addHistoryEntry(crop, eventType, notes);

        await crop.save();
        return res.status(200).json({
            success: true,
            message: "Crop updated successfully",
            crop,
        });
    } catch (error) {
        return respondToSaveError(res, error, "Update Crop Error:");
    }
};

const updateCrop = (req, res) => updateCropRecord(req, res);

const updateCropStage = async (req, res) => {
    if (!CROP_STAGES.includes(req.body?.currentStage)) {
        return res.status(400).json({
            success: false,
            message: `Invalid currentStage. Allowed: ${CROP_STAGES.join(", ")}`,
        });
    }
    const body = {
        currentStage: req.body.currentStage,
        historyNote: req.body.historyNote,
    };
    if (hasOwn(req.body, "actualHarvestDate")) {
        body.actualHarvestDate = req.body.actualHarvestDate;
    }
    return updateCropRecord({ ...req, body }, res, "stage_changed");
};

const updateCropStatus = async (req, res) => {
    if (!CROP_STATUSES.includes(req.body?.status)) {
        return res.status(400).json({
            success: false,
            message: `Invalid status. Allowed: ${CROP_STATUSES.join(", ")}`,
        });
    }
    const body = {
        status: req.body.status,
        historyNote: req.body.historyNote,
    };
    return updateCropRecord({ ...req, body }, res, "status_changed");
};

const deleteCrop = async (req, res) => {
    try {
        const crop = await findOwnedCrop(req.params.id, req.user._id, res);
        if (!crop) return;

        const [hasExpenses, hasRevenue] = await Promise.all([
            Expense.exists({ cropId: crop._id }),
            Revenue.exists({ cropId: crop._id }),
        ]);
        if (hasExpenses || hasRevenue) {
            return res.status(409).json({
                success: false,
                message:
                    "This crop has financial records. Archive it instead of deleting it.",
            });
        }

        await Crop.deleteOne({ _id: crop._id, userId: req.user._id });
        return res.status(200).json({
            success: true,
            message: "Crop deleted successfully",
        });
    } catch (error) {
        console.error("Delete Crop Error:", error);
        return res.status(500).json({ success: false, message: "Failed to delete crop" });
    }
};

const getCropHistory = async (req, res) => {
    try {
        const crop = await findOwnedCrop(req.params.id, req.user._id, res);
        if (!crop) return;
        return res.status(200).json({
            success: true,
            cropId: crop._id,
            lifecycle: {
                sowingDate: crop.sowingDate,
                expectedHarvestDate: crop.expectedHarvestDate,
                actualHarvestDate: crop.actualHarvestDate,
                currentStage: crop.currentStage,
                status: crop.status,
            },
            history: crop.lifecycleHistory || [],
        });
    } catch (error) {
        console.error("Get Crop History Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch crop history",
        });
    }
};

module.exports = {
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
};
