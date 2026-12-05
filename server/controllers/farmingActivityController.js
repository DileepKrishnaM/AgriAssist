const mongoose = require("mongoose");
const FarmingActivity = require("../models/FarmingActivity");
const Expense = require("../models/Expense");
const {
    ACTIVITY_TYPES,
    WATER_UNITS,
    IRRIGATION_METHODS,
    FERTILIZER_TYPES,
    PESTICIDE_TYPES,
    QUANTITY_UNITS,
    YIELD_UNITS,
    HARVEST_QUALITIES,
} = require("../models/FarmingActivity");
const { resolveOwnedCrop } = require("../utils/financeCrop");
const {
    isValidObjectId,
    parsePositiveNumber,
    parseNonNegativeNumber,
    parseValidDate,
    parsePagination,
    escapeRegex,
    buildDateRangeFilter,
} = require("../utils/financeValidation");

const hasOwn = (object, key) =>
    Object.prototype.hasOwnProperty.call(object, key);

const clearActivityDetails = (activity) => {
    activity.waterQuantity = null;
    activity.waterUnit = null;
    activity.irrigationMethod = null;
    activity.durationMinutes = null;
    activity.fertilizerName = "";
    activity.fertilizerType = null;
    activity.quantity = null;
    activity.quantityUnit = null;
    activity.applicationMethod = "";
    activity.pesticideName = "";
    activity.pesticideType = null;
    activity.targetPestOrDisease = "";
    activity.safetyNotes = "";
    activity.harvestedQuantity = null;
    activity.yieldUnit = null;
    activity.harvestQuality = null;
    activity.harvestNotes = "";
};

const validateAndApplyDetails = (body, existing, partial = false) => {
    const type =
        body.activityType === undefined
            ? existing?.activityType
            : body.activityType;
    if (!ACTIVITY_TYPES.includes(type)) {
        return { error: "Invalid activityType" };
    }

    const details = {};
    if (type === "Irrigation") {
        const waterQuantity =
            body.waterQuantity === undefined
                ? existing?.waterQuantity
                : parsePositiveNumber(body.waterQuantity);
        const waterUnit =
            body.waterUnit === undefined ? existing?.waterUnit : body.waterUnit;
        const irrigationMethod =
            body.irrigationMethod === undefined
                ? existing?.irrigationMethod
                : body.irrigationMethod;
        let durationMinutes =
            body.durationMinutes === undefined
                ? existing?.durationMinutes
                : body.durationMinutes;

        if (waterQuantity === null) {
            return { error: "Irrigation waterQuantity must be greater than zero" };
        }
        if (!WATER_UNITS.includes(waterUnit)) {
            return { error: `Invalid waterUnit. Allowed: ${WATER_UNITS.join(", ")}` };
        }
        if (!IRRIGATION_METHODS.includes(irrigationMethod)) {
            return { error: `Invalid irrigationMethod. Allowed: ${IRRIGATION_METHODS.join(", ")}` };
        }
        if (durationMinutes !== undefined && durationMinutes !== null && durationMinutes !== "") {
            durationMinutes = parsePositiveNumber(durationMinutes);
            if (durationMinutes === null) {
                return { error: "durationMinutes must be greater than zero" };
            }
        } else {
            durationMinutes = null;
        }
        Object.assign(details, {
            waterQuantity,
            waterUnit,
            irrigationMethod,
            durationMinutes,
        });
    }

    if (type === "Fertilizer") {
        const fertilizerName =
            body.fertilizerName === undefined
                ? existing?.fertilizerName
                : body.fertilizerName;
        const fertilizerType =
            body.fertilizerType === undefined
                ? existing?.fertilizerType
                : body.fertilizerType;
        const quantity =
            body.quantity === undefined
                ? existing?.quantity
                : parsePositiveNumber(body.quantity);
        const quantityUnit =
            body.quantityUnit === undefined ? existing?.quantityUnit : body.quantityUnit;
        const applicationMethod =
            body.applicationMethod === undefined
                ? existing?.applicationMethod
                : body.applicationMethod;

        if (typeof fertilizerName !== "string" || !fertilizerName.trim()) {
            return { error: "Fertilizer name is required" };
        }
        if (!FERTILIZER_TYPES.includes(fertilizerType)) {
            return { error: `Invalid fertilizerType. Allowed: ${FERTILIZER_TYPES.join(", ")}` };
        }
        if (quantity === null) {
            return { error: "Fertilizer quantity must be greater than zero" };
        }
        if (!QUANTITY_UNITS.includes(quantityUnit)) {
            return { error: `Invalid quantityUnit. Allowed: ${QUANTITY_UNITS.join(", ")}` };
        }
        Object.assign(details, {
            fertilizerName: fertilizerName.trim(),
            fertilizerType,
            quantity,
            quantityUnit,
            applicationMethod:
                typeof applicationMethod === "string"
                    ? applicationMethod.trim()
                    : "",
        });
    }

    if (type === "Pesticide") {
        const pesticideName =
            body.pesticideName === undefined
                ? existing?.pesticideName
                : body.pesticideName;
        const pesticideType =
            body.pesticideType === undefined
                ? existing?.pesticideType
                : body.pesticideType;
        const quantity =
            body.quantity === undefined
                ? existing?.quantity
                : parsePositiveNumber(body.quantity);
        const quantityUnit =
            body.quantityUnit === undefined ? existing?.quantityUnit : body.quantityUnit;
        const applicationMethod =
            body.applicationMethod === undefined
                ? existing?.applicationMethod
                : body.applicationMethod;
        const targetPestOrDisease =
            body.targetPestOrDisease === undefined
                ? existing?.targetPestOrDisease
                : body.targetPestOrDisease;
        const safetyNotes =
            body.safetyNotes === undefined ? existing?.safetyNotes : body.safetyNotes;

        if (typeof pesticideName !== "string" || !pesticideName.trim()) {
            return { error: "Pesticide name is required" };
        }
        if (!PESTICIDE_TYPES.includes(pesticideType)) {
            return { error: `Invalid pesticideType. Allowed: ${PESTICIDE_TYPES.join(", ")}` };
        }
        if (quantity === null) {
            return { error: "Pesticide quantity must be greater than zero" };
        }
        if (!QUANTITY_UNITS.includes(quantityUnit)) {
            return { error: `Invalid quantityUnit. Allowed: ${QUANTITY_UNITS.join(", ")}` };
        }
        Object.assign(details, {
            pesticideName: pesticideName.trim(),
            pesticideType,
            quantity,
            quantityUnit,
            applicationMethod:
                typeof applicationMethod === "string"
                    ? applicationMethod.trim()
                    : "",
            targetPestOrDisease:
                typeof targetPestOrDisease === "string"
                    ? targetPestOrDisease.trim()
                    : "",
            safetyNotes:
                typeof safetyNotes === "string" ? safetyNotes.trim() : "",
        });
    }

    if (type === "Harvesting") {
        const harvestedQuantity =
            body.harvestedQuantity === undefined
                ? existing?.harvestedQuantity
                : parsePositiveNumber(body.harvestedQuantity);
        const yieldUnit =
            body.yieldUnit === undefined ? existing?.yieldUnit : body.yieldUnit;
        const harvestQuality =
            body.harvestQuality === undefined
                ? existing?.harvestQuality
                : body.harvestQuality;
        const harvestNotes =
            body.harvestNotes === undefined ? existing?.harvestNotes : body.harvestNotes;

        if (harvestedQuantity === null) {
            return { error: "Harvested quantity must be greater than zero" };
        }
        if (!YIELD_UNITS.includes(yieldUnit)) {
            return { error: `Invalid yieldUnit. Allowed: ${YIELD_UNITS.join(", ")}` };
        }
        if (!HARVEST_QUALITIES.includes(harvestQuality)) {
            return { error: `Invalid harvestQuality. Allowed: ${HARVEST_QUALITIES.join(", ")}` };
        }
        Object.assign(details, {
            harvestedQuantity,
            yieldUnit,
            harvestQuality,
            harvestNotes:
                typeof harvestNotes === "string" ? harvestNotes.trim() : "",
        });
    }

    return { type, details };
};

const findOwnedActivity = async (id, userId) => {
    if (!isValidObjectId(id)) return { error: { status: 400, message: "Invalid activity ID" } };
    const activity = await FarmingActivity.findOne({ _id: id, userId });
    if (!activity) return { error: { status: 404, message: "Farming activity not found" } };
    return { activity };
};

const activityExpenseCategory = (activityType) => {
    if (activityType === "Irrigation") return "Irrigation";
    if (activityType === "Fertilizer") return "Fertilizers";
    if (activityType === "Pesticide") return "Pesticides";
    return "Other";
};

const runSafeCreate = async (activity, expenseData, session) => {
    if (session) {
        await activity.save({ session });
        if (expenseData) {
            const expense = new Expense({
                ...expenseData,
                farmingActivityId: activity._id,
            });
            await expense.save({ session });
            activity.expenseId = expense._id;
            await activity.save({ session });
        }
        return;
    }

    await activity.save();
    if (expenseData) {
        let expense = null;
        try {
            expense = await Expense.create({
                ...expenseData,
                farmingActivityId: activity._id,
            });
            activity.expenseId = expense._id;
            await activity.save();
        } catch (error) {
            if (expense?._id) await Expense.deleteOne({ _id: expense._id }).catch(() => {});
            await FarmingActivity.deleteOne({ _id: activity._id }).catch(() => {});
            throw error;
        }
    }
};

const createLinkedExpense = async ({
    userId,
    crop,
    activity,
    cost,
    session,
}) => {
    const expense = new Expense({
        userId,
        cropId: crop._id,
        cropName: crop.cropName,
        farmingActivityId: activity._id,
        category: activityExpenseCategory(activity.activityType),
        description: `${activity.activityType}: ${activity.title}`,
        amount: cost,
        date: activity.activityDate,
        paymentMethod: "Cash",
        notes: `Linked farming activity ${activity._id}`,
    });
    await expense.save(session ? { session } : undefined);
    activity.expenseId = expense._id;
};

const updateLinkedExpense = async (activity, expenseId, userId, crop, session) => {
    if (!expenseId) return null;
    const expense = await Expense.findOne({
        _id: expenseId,
        userId,
        farmingActivityId: activity._id,
    });
    if (!expense) return null;
    expense.cropId = crop._id;
    expense.cropName = crop.cropName;
    expense.category = activityExpenseCategory(activity.activityType);
    expense.description = `${activity.activityType}: ${activity.title}`;
    expense.amount =
        activity.cost === null || activity.cost === undefined
            ? expense.amount
            : activity.cost;
    expense.date = activity.activityDate;
    expense.notes = `Linked farming activity ${activity._id}`;
    await expense.save(session ? { session } : undefined);
    return expense;
};

const createActivity = async (req, res) => {
    try {
        const body = req.body || {};
        if (typeof body.title !== "string" || !body.title.trim()) {
            return res.status(400).json({ success: false, message: "Activity title is required" });
        }
        if (!isValidObjectId(String(body.cropId || ""))) {
            return res.status(400).json({ success: false, message: "Valid cropId is required" });
        }
        const cropSelection = await resolveOwnedCrop(body.cropId, req.user._id);
        if (cropSelection.error) {
            return res.status(cropSelection.error.status).json({
                success: false,
                message: cropSelection.error.message,
            });
        }

        const activityDate = parseValidDate(body.activityDate);
        if (!activityDate) {
            return res.status(400).json({ success: false, message: "Valid activityDate is required" });
        }
        const detailValidation = validateAndApplyDetails(body);
        if (detailValidation.error) {
            return res.status(400).json({ success: false, message: detailValidation.error });
        }

        let cost = null;
        if (body.cost !== undefined && body.cost !== null && body.cost !== "") {
            cost = parseNonNegativeNumber(body.cost);
            if (cost === null) {
                return res.status(400).json({ success: false, message: "Cost must be non-negative" });
            }
        }
        if (body.addToFinance === true && (!cost || cost <= 0)) {
            return res.status(400).json({
                success: false,
                message: "A positive cost is required when adding to Finance",
            });
        }

        const activity = new FarmingActivity({
            userId: req.user._id,
            cropId: cropSelection.crop._id,
            activityType: detailValidation.type,
            title: body.title.trim(),
            description: typeof body.description === "string" ? body.description.trim() : "",
            activityDate,
            notes: typeof body.notes === "string" ? body.notes.trim() : "",
            cost,
            ...detailValidation.details,
        });
        clearActivityDetails(activity);
        Object.assign(activity, detailValidation.details);

        let session = null;
        let transactionUsed = false;
        if (mongoose.connection.readyState === 1) {
            try {
                session = await mongoose.startSession();
                await session.startTransaction();
                await runSafeCreate(activity, null, session);
                if (body.addToFinance === true) {
                    await createLinkedExpense({
                        userId: req.user._id,
                        crop: cropSelection.crop,
                        activity,
                        cost,
                        session,
                    });
                    await activity.save({ session });
                }
                await session.commitTransaction();
                transactionUsed = true;
            } catch (error) {
                await session.abortTransaction().catch(() => {});
            } finally {
                await session?.endSession();
            }
        }

        if (!transactionUsed) {
            await runSafeCreate(activity, null, null);
            if (body.addToFinance === true) {
                try {
                    await createLinkedExpense({
                        userId: req.user._id,
                        crop: cropSelection.crop,
                        activity,
                        cost,
                    });
                    await activity.save();
                } catch (error) {
                    if (activity.expenseId) {
                        await Expense.deleteOne({ _id: activity.expenseId }).catch(() => {});
                    }
                    await FarmingActivity.deleteOne({ _id: activity._id }).catch(() => {});
                    throw error;
                }
            }
        }

        return res.status(201).json({
            success: true,
            message: "Farming activity created successfully",
            activity,
        });
    } catch (error) {
        if (error.name === "ValidationError" || error.name === "CastError") {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Create Farming Activity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to create farming activity" });
    }
};

const getActivities = async (req, res) => {
    try {
        const filter = { userId: req.user._id };
        if (req.query.activityType) {
            if (!ACTIVITY_TYPES.includes(String(req.query.activityType))) {
                return res.status(400).json({ success: false, message: "Invalid activityType filter" });
            }
            filter.activityType = String(req.query.activityType);
        }
        if (req.query.cropId) {
            if (!isValidObjectId(String(req.query.cropId))) {
                return res.status(400).json({ success: false, message: "Invalid cropId filter" });
            }
            filter.cropId = String(req.query.cropId);
        }
        const dateFilter = buildDateRangeFilter(req.query.startDate, req.query.endDate);
        if (dateFilter.error) {
            return res.status(400).json({ success: false, message: dateFilter.error });
        }
        if (dateFilter.range) filter.activityDate = dateFilter.range;
        if (req.query.search && String(req.query.search).trim()) {
            const regex = escapeRegex(String(req.query.search).trim());
            filter.$or = [
                { title: { $regex: regex, $options: "i" } },
                { description: { $regex: regex, $options: "i" } },
            ];
        }

        const order = req.query.sortOrder === "asc" ? 1 : -1;
        const { page, limit, skip } = parsePagination(req.query);
        const [activities, total] = await Promise.all([
            FarmingActivity.find(filter)
                .sort({ activityDate: order, createdAt: -1 })
                .skip(skip)
                .limit(limit),
            FarmingActivity.countDocuments(filter),
        ]);
        return res.status(200).json({
            success: true,
            activities,
            pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
        });
    } catch (error) {
        console.error("Get Farming Activities Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch farming activities" });
    }
};

const getActivitySummary = async (req, res) => {
    try {
        const userFilter = { userId: req.user._id };
        const [total, irrigation, fertilizer, pesticide, harvesting] =
            await Promise.all([
                FarmingActivity.countDocuments(userFilter),
                FarmingActivity.countDocuments({ ...userFilter, activityType: "Irrigation" }),
                FarmingActivity.countDocuments({ ...userFilter, activityType: "Fertilizer" }),
                FarmingActivity.countDocuments({ ...userFilter, activityType: "Pesticide" }),
                FarmingActivity.countDocuments({ ...userFilter, activityType: "Harvesting" }),
            ]);
        return res.status(200).json({
            success: true,
            summary: { total, irrigation, fertilizer, pesticide, harvesting },
        });
    } catch (error) {
        console.error("Farming Activity Summary Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch activity summary" });
    }
};

const getRecentActivities = async (req, res) => {
    try {
        const rawLimit = Number.parseInt(req.query.limit, 10);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;
        const activities = await FarmingActivity.find({ userId: req.user._id })
            .sort({ activityDate: -1, createdAt: -1 })
            .limit(limit);
        return res.status(200).json({ success: true, activities });
    } catch (error) {
        console.error("Recent Farming Activities Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch recent activities" });
    }
};

const getActivitiesByCrop = async (req, res) => {
    try {
        const cropSelection = await resolveOwnedCrop(req.params.cropId, req.user._id);
        if (cropSelection.error) {
            return res.status(cropSelection.error.status).json({
                success: false,
                message: cropSelection.error.message,
            });
        }
        req.query.cropId = req.params.cropId;
        return getActivities(req, res);
    } catch (error) {
        console.error("Crop Farming Activities Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch crop activities" });
    }
};

const getActivityById = async (req, res) => {
    try {
        const result = await findOwnedActivity(req.params.id, req.user._id);
        if (result.error) {
            return res.status(result.error.status).json({ success: false, message: result.error.message });
        }
        let expense = null;
        if (result.activity.expenseId) {
            expense = await Expense.findOne({
                _id: result.activity.expenseId,
                userId: req.user._id,
            });
        }
        return res.status(200).json({ success: true, activity: result.activity, expense });
    } catch (error) {
        console.error("Get Farming Activity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch farming activity" });
    }
};

const updateActivity = async (req, res) => {
    try {
        const result = await findOwnedActivity(req.params.id, req.user._id);
        if (result.error) {
            return res.status(result.error.status).json({ success: false, message: result.error.message });
        }
        const activity = result.activity;
        const body = req.body || {};

        if (body.cropId !== undefined) {
            const cropSelection = await resolveOwnedCrop(body.cropId, req.user._id);
            if (cropSelection.error) {
                return res.status(cropSelection.error.status).json({ success: false, message: cropSelection.error.message });
            }
            activity.cropId = cropSelection.crop._id;
        }
        if (body.title !== undefined) {
            if (typeof body.title !== "string" || !body.title.trim()) {
                return res.status(400).json({ success: false, message: "Activity title is required" });
            }
            activity.title = body.title.trim();
        }
        if (body.description !== undefined) activity.description = typeof body.description === "string" ? body.description.trim() : "";
        if (body.notes !== undefined) activity.notes = typeof body.notes === "string" ? body.notes.trim() : "";
        if (body.activityDate !== undefined) {
            const date = parseValidDate(body.activityDate);
            if (!date) return res.status(400).json({ success: false, message: "Valid activityDate is required" });
            activity.activityDate = date;
        }
        if (body.cost !== undefined) {
            const cost = body.cost === null || body.cost === "" ? null : parseNonNegativeNumber(body.cost);
            if (cost === null && body.cost !== null && body.cost !== "") {
                return res.status(400).json({ success: false, message: "Cost must be non-negative" });
            }
            activity.cost = cost;
        }

        const detailBody = body.activityType === undefined ? { ...body, activityType: activity.activityType } : body;
        const detailValidation = validateAndApplyDetails(detailBody, activity);
        if (detailValidation.error) {
            return res.status(400).json({ success: false, message: detailValidation.error });
        }
        if (body.activityType !== undefined) activity.activityType = detailValidation.type;
        clearActivityDetails(activity);
        Object.assign(activity, detailValidation.details);

        if (body.addToFinance === true) {
            if (!activity.cost || activity.cost <= 0) {
                return res.status(400).json({ success: false, message: "A positive cost is required when adding to Finance" });
            }
        }

        await activity.save();

        if (body.addToFinance === true && activity.expenseId) {
            await updateLinkedExpense(
                activity,
                activity.expenseId,
                req.user._id,
                await resolveOwnedCrop(activity.cropId.toString(), req.user._id).then((result) => result.crop),
                null
            );
        } else if (body.addToFinance === true) {
            const cropSelection = await resolveOwnedCrop(activity.cropId.toString(), req.user._id);
            if (!cropSelection.crop) {
                return res.status(404).json({ success: false, message: "Crop not found" });
            }
            await createLinkedExpense({
                userId: req.user._id,
                crop: cropSelection.crop,
                activity,
                cost: activity.cost,
            });
            await activity.save();
        }

        return res.status(200).json({ success: true, message: "Farming activity updated successfully", activity });
    } catch (error) {
        if (error.name === "ValidationError" || error.name === "CastError") {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Update Farming Activity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to update farming activity" });
    }
};

const deleteActivity = async (req, res) => {
    try {
        const result = await findOwnedActivity(req.params.id, req.user._id);
        if (result.error) {
            return res.status(result.error.status).json({ success: false, message: result.error.message });
        }
        const activity = result.activity;
        if (activity.expenseId) {
            const expense = await Expense.findOne({
                _id: activity.expenseId,
                userId: req.user._id,
            });
            if (expense) {
                const suffix = " (farming activity deleted)";
                expense.notes = `${expense.notes || ""}${suffix}`.trim().slice(0, 1000);
                expense.farmingActivityId = null;
                await expense.save();
            }
        }
        await FarmingActivity.deleteOne({ _id: activity._id, userId: req.user._id });
        return res.status(200).json({
            success: true,
            message: "Farming activity deleted. Any linked expense was preserved.",
        });
    } catch (error) {
        console.error("Delete Farming Activity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to delete farming activity" });
    }
};

module.exports = {
    createActivity,
    getActivities,
    getActivitySummary,
    getRecentActivities,
    getActivitiesByCrop,
    getActivityById,
    updateActivity,
    deleteActivity,
};
