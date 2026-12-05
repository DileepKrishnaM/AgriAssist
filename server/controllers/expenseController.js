const Expense = require("../models/Expense");
const Crop = require("../models/Crop");
const {
    EXPENSE_CATEGORIES,
    PAYMENT_METHODS,
} = require("../models/Expense");
const {
    isValidObjectId,
    parsePositiveNumber,
    parseNonNegativeNumber,
    parseValidDate,
    parsePagination,
    escapeRegex,
    buildDateRangeFilter,
} = require("../utils/financeValidation");
const { resolveOwnedCrop } = require("../utils/financeCrop");

// POST /api/expenses
const createExpense = async (req, res) => {
    try {
        const {
            cropId,
            cropName,
            category,
            description,
            amount,
            date,
            paymentMethod,
            notes,
        } = req.body || {};

        if (!category || !EXPENSE_CATEGORIES.includes(category)) {
            return res.status(400).json({
                success: false,
                message: `Invalid category. Allowed: ${EXPENSE_CATEGORIES.join(", ")}`,
            });
        }

        if (typeof description !== "string" || !description.trim()) {
            return res.status(400).json({
                success: false,
                message: "Description is required",
            });
        }

        const parsedAmount = parsePositiveNumber(amount);
        if (parsedAmount === null) {
            return res.status(400).json({
                success: false,
                message: "Amount must be a number greater than zero",
            });
        }

        const parsedDate = parseValidDate(date);
        if (!parsedDate) {
            return res.status(400).json({
                success: false,
                message: "Valid expense date is required",
            });
        }

        const method = paymentMethod || "Cash";
        if (!PAYMENT_METHODS.includes(method)) {
            return res.status(400).json({
                success: false,
                message: `Invalid paymentMethod. Allowed: ${PAYMENT_METHODS.join(", ")}`,
            });
        }

        const cropSelection = await resolveOwnedCrop(cropId, req.user._id);
        if (cropSelection.error) {
            return res.status(cropSelection.error.status).json({
                success: false,
                message: cropSelection.error.message,
            });
        }

        const expense = await Expense.create({
            userId: req.user._id,
            cropId: cropSelection.crop?._id || null,
            cropName: cropSelection.crop
                ? cropSelection.crop.cropName
                : typeof cropName === "string"
                ? cropName.trim()
                : "",
            category,
            description: description.trim(),
            amount: Math.round(parsedAmount * 100) / 100,
            date: parsedDate,
            paymentMethod: method,
            notes: typeof notes === "string" ? notes.trim() : "",
        });

        return res.status(201).json({
            success: true,
            message: "Expense added successfully",
            expense,
        });
    } catch (error) {
        console.error("Create Expense Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add expense",
        });
    }
};

// GET /api/expenses
const getExpenses = async (req, res) => {
    try {
        const {
            category,
            startDate,
            endDate,
            cropId,
            cropName,
            minAmount,
            maxAmount,
            sortBy,
            sortOrder,
        } = req.query;

        const filter = { userId: req.user._id };

        if (category) {
            if (!EXPENSE_CATEGORIES.includes(String(category))) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category filter",
                });
            }
            filter.category = String(category);
        }

        const { range: dateRange, error: dateError } = buildDateRangeFilter(
            startDate,
            endDate
        );
        if (dateError) {
            return res.status(400).json({ success: false, message: dateError });
        }
        if (dateRange) {
            filter.date = dateRange;
        }

        if (cropId) {
            if (!isValidObjectId(String(cropId))) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid cropId filter",
                });
            }
            filter.cropId = String(cropId);
        }

        if (cropName && String(cropName).trim()) {
            filter.cropName = {
                $regex: escapeRegex(String(cropName).trim()),
                $options: "i",
            };
        }

        const amountFilter = {};
        if (minAmount !== undefined && minAmount !== "") {
            const min = parseNonNegativeNumber(minAmount);
            if (min === null) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid minAmount filter",
                });
            }
            amountFilter.$gte = min;
        }
        if (maxAmount !== undefined && maxAmount !== "") {
            const max = parseNonNegativeNumber(maxAmount);
            if (max === null) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid maxAmount filter",
                });
            }
            amountFilter.$lte = max;
        }
        if (
            amountFilter.$gte !== undefined &&
            amountFilter.$lte !== undefined &&
            amountFilter.$gte > amountFilter.$lte
        ) {
            return res.status(400).json({
                success: false,
                message: "minAmount cannot exceed maxAmount",
            });
        }
        if (Object.keys(amountFilter).length > 0) {
            filter.amount = amountFilter;
        }

        const allowedSortFields = { date: "date", amount: "amount" };
        const sortField = allowedSortFields[sortBy] || "date";
        const order = sortOrder === "asc" ? 1 : -1;

        const { page, limit, skip } = parsePagination(req.query);

        const [expenses, total] = await Promise.all([
            Expense.find(filter)
                .sort({ [sortField]: order, createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Expense.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            expenses,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit) || 1,
            },
        });
    } catch (error) {
        console.error("Get Expenses Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch expenses",
        });
    }
};

// GET /api/expenses/:id
const getExpenseById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid expense ID",
            });
        }

        const expense = await Expense.findById(id);
        if (!expense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found",
            });
        }

        if (expense.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own expenses.",
            });
        }

        return res.status(200).json({
            success: true,
            expense,
        });
    } catch (error) {
        console.error("Get Expense By ID Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch expense",
        });
    }
};

// PUT /api/expenses/:id
const updateExpense = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid expense ID",
            });
        }

        const expense = await Expense.findById(id);
        if (!expense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found",
            });
        }

        if (expense.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only update your own expenses.",
            });
        }

        const {
            cropId,
            cropName,
            category,
            description,
            amount,
            date,
            paymentMethod,
            notes,
        } = req.body || {};

        if (category !== undefined) {
            if (!EXPENSE_CATEGORIES.includes(category)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid category. Allowed: ${EXPENSE_CATEGORIES.join(", ")}`,
                });
            }
            expense.category = category;
        }

        if (description !== undefined) {
            if (typeof description !== "string" || !description.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Description cannot be empty",
                });
            }
            expense.description = description.trim();
        }

        if (amount !== undefined) {
            const parsedAmount = parsePositiveNumber(amount);
            if (parsedAmount === null) {
                return res.status(400).json({
                    success: false,
                    message: "Amount must be a number greater than zero",
                });
            }
            expense.amount = Math.round(parsedAmount * 100) / 100;
        }

        if (date !== undefined) {
            const parsedDate = parseValidDate(date);
            if (!parsedDate) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid expense date",
                });
            }
            expense.date = parsedDate;
        }

        if (paymentMethod !== undefined) {
            if (!PAYMENT_METHODS.includes(paymentMethod)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid paymentMethod. Allowed: ${PAYMENT_METHODS.join(", ")}`,
                });
            }
            expense.paymentMethod = paymentMethod;
        }

        if (cropId !== undefined) {
            const cropSelection = await resolveOwnedCrop(cropId, req.user._id);
            if (cropSelection.error) {
                return res.status(cropSelection.error.status).json({
                    success: false,
                    message: cropSelection.error.message,
                });
            }
            expense.cropId = cropSelection.crop?._id || null;
            if (cropSelection.crop) expense.cropName = cropSelection.crop.cropName;
            else {
                expense.cropName =
                    typeof cropName === "string" ? cropName.trim() : "";
            }
        } else if (expense.cropId) {
            const crop = await Crop.findOne({
                _id: expense.cropId,
                userId: req.user._id,
            });
            if (crop) expense.cropName = crop.cropName;
        } else if (cropName !== undefined) {
            expense.cropName =
                typeof cropName === "string" ? cropName.trim() : "";
        }

        if (notes !== undefined) {
            expense.notes = typeof notes === "string" ? notes.trim() : "";
        }

        const updatedExpense = await expense.save();

        return res.status(200).json({
            success: true,
            message: "Expense updated successfully",
            expense: updatedExpense,
        });
    } catch (error) {
        console.error("Update Expense Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update expense",
        });
    }
};

// DELETE /api/expenses/:id
const deleteExpense = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid expense ID",
            });
        }

        const expense = await Expense.findById(id);
        if (!expense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found",
            });
        }

        if (expense.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only delete your own expenses.",
            });
        }

        await Expense.findByIdAndDelete(id);

        return res.status(200).json({
            success: true,
            message: "Expense deleted successfully",
        });
    } catch (error) {
        console.error("Delete Expense Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete expense",
        });
    }
};

module.exports = {
    createExpense,
    getExpenses,
    getExpenseById,
    updateExpense,
    deleteExpense,
};
