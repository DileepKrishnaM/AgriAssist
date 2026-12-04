const Expense = require("../models/Expense");
const Revenue = require("../models/Revenue");
const Crop = require("../models/Crop");
const {
    buildDateRangeFilter,
    isValidObjectId,
} = require("../utils/financeValidation");

const MONTH_NAMES = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
];

const round2 = (num) => Math.round((num || 0) * 100) / 100;
const normalizeCropName = (name) =>
    typeof name === "string"
        ? name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US")
        : "";

// GET /api/finance/summary
const getSummary = async (req, res) => {
    try {
        const { startDate, endDate, cropId } = req.query;
        const { range: dateRange, error: dateError } = buildDateRangeFilter(
            startDate,
            endDate
        );
        if (dateError) {
            return res.status(400).json({ success: false, message: dateError });
        }

        const expenseMatch = { userId: req.user._id };
        const revenueMatch = { userId: req.user._id };
        if (cropId) {
            if (!isValidObjectId(String(cropId))) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid cropId",
                });
            }
            const crop = await Crop.findOne({
                _id: String(cropId),
                userId: req.user._id,
            }).select("_id");
            if (!crop) {
                return res.status(404).json({
                    success: false,
                    message: "Crop not found",
                });
            }
            expenseMatch.cropId = crop._id;
            revenueMatch.cropId = crop._id;
        }
        if (dateRange) {
            expenseMatch.date = dateRange;
            revenueMatch.saleDate = dateRange;
        }

        const [expenseAgg, revenueAgg] = await Promise.all([
            Expense.aggregate([
                { $match: expenseMatch },
                {
                    $group: {
                        _id: null,
                        totalExpenses: { $sum: "$amount" },
                        expenseCount: { $sum: 1 },
                    },
                },
            ]),
            Revenue.aggregate([
                { $match: revenueMatch },
                {
                    $group: {
                        _id: null,
                        totalRevenue: { $sum: "$totalAmount" },
                        revenueCount: { $sum: 1 },
                    },
                },
            ]),
        ]);

        const totalExpenses = round2(expenseAgg[0]?.totalExpenses || 0);
        const expenseCount = expenseAgg[0]?.expenseCount || 0;
        const totalRevenue = round2(revenueAgg[0]?.totalRevenue || 0);
        const revenueCount = revenueAgg[0]?.revenueCount || 0;

        const netProfit = round2(totalRevenue - totalExpenses);
        const profitMargin =
            totalRevenue > 0 ? round2((netProfit / totalRevenue) * 100) : 0;

        return res.status(200).json({
            success: true,
            summary: {
                totalExpenses,
                totalRevenue,
                netProfit,
                profitMargin,
                expenseCount,
                revenueCount,
                status:
                    netProfit > 0
                        ? "Profit"
                        : netProfit < 0
                        ? "Loss"
                        : "Break-even",
            },
        });
    } catch (error) {
        console.error("Finance Summary Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch financial summary",
        });
    }
};

// GET /api/finance/monthly
const getMonthlyStats = async (req, res) => {
    try {
        const currentYear = new Date().getUTCFullYear();
        const yearParam = req.query.year
            ? Number.parseInt(req.query.year, 10)
            : currentYear;

        if (!Number.isFinite(yearParam) || yearParam < 1970 || yearParam > 2100) {
            return res.status(400).json({
                success: false,
                message: "Invalid year parameter",
            });
        }

        const startOfYear = new Date(Date.UTC(yearParam, 0, 1, 0, 0, 0, 0));
        const endOfYear = new Date(Date.UTC(yearParam, 11, 31, 23, 59, 59, 999));

        const [expenseByMonth, revenueByMonth] = await Promise.all([
            Expense.aggregate([
                {
                    $match: {
                        userId: req.user._id,
                        date: { $gte: startOfYear, $lte: endOfYear },
                    },
                },
                {
                    $group: {
                        _id: { $month: "$date" },
                        total: { $sum: "$amount" },
                    },
                },
            ]),
            Revenue.aggregate([
                {
                    $match: {
                        userId: req.user._id,
                        saleDate: { $gte: startOfYear, $lte: endOfYear },
                    },
                },
                {
                    $group: {
                        _id: { $month: "$saleDate" },
                        total: { $sum: "$totalAmount" },
                    },
                },
            ]),
        ]);

        const expenseMap = new Map(
            expenseByMonth.map((item) => [item._id, round2(item.total)])
        );
        const revenueMap = new Map(
            revenueByMonth.map((item) => [item._id, round2(item.total)])
        );

        const monthly = MONTH_NAMES.map((monthName, idx) => {
            const month = idx + 1;
            const expenses = expenseMap.get(month) || 0;
            const revenue = revenueMap.get(month) || 0;
            return {
                month,
                monthName,
                revenue,
                expenses,
                profit: round2(revenue - expenses),
            };
        });

        return res.status(200).json({
            success: true,
            year: yearParam,
            monthly,
        });
    } catch (error) {
        console.error("Finance Monthly Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch monthly financial data",
        });
    }
};

// GET /api/finance/category-breakdown
const getCategoryBreakdown = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { range: dateRange, error: dateError } = buildDateRangeFilter(
            startDate,
            endDate
        );
        if (dateError) {
            return res.status(400).json({ success: false, message: dateError });
        }

        const match = { userId: req.user._id };
        if (dateRange) {
            match.date = dateRange;
        }

        const rows = await Expense.aggregate([
            { $match: match },
            {
                $group: {
                    _id: "$category",
                    totalAmount: { $sum: "$amount" },
                    count: { $sum: 1 },
                },
            },
            { $sort: { totalAmount: -1 } },
        ]);

        const grandTotal = rows.reduce((sum, r) => sum + r.totalAmount, 0);

        const breakdown = rows.map((row) => ({
            category: row._id,
            totalAmount: round2(row.totalAmount),
            count: row.count,
            percentage:
                grandTotal > 0 ? round2((row.totalAmount / grandTotal) * 100) : 0,
        }));

        return res.status(200).json({
            success: true,
            totalExpenses: round2(grandTotal),
            breakdown,
        });
    } catch (error) {
        console.error("Category Breakdown Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch category breakdown",
        });
    }
};

// GET /api/finance/crop-performance
const getCropPerformance = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { range: dateRange, error: dateError } = buildDateRangeFilter(
            startDate,
            endDate
        );
        if (dateError) {
            return res.status(400).json({ success: false, message: dateError });
        }

        const expenseMatch = { userId: req.user._id };
        const revenueMatch = { userId: req.user._id };
        if (dateRange) {
            expenseMatch.date = dateRange;
            revenueMatch.saleDate = dateRange;
        }

        const [expenses, revenues] = await Promise.all([
            Expense.find(expenseMatch).select("cropId cropName amount"),
            Revenue.find(revenueMatch).select(
                "cropId cropName quantity quantityUnit totalAmount"
            ),
        ]);

        const cropMap = new Map();

        const getCropEntry = (cropId, rawName) => {
            const trimmed = typeof rawName === "string" ? rawName.trim() : "";
            const normalizedName = normalizeCropName(trimmed);
            const normalizedCropId = cropId ? cropId.toString().toLowerCase() : "";
            const key = normalizedCropId
                ? `id:${normalizedCropId}`
                : normalizedName
                ? `name:${normalizedName}`
                : "general";
            const displayName = trimmed || "General / Unassigned";

            if (!cropMap.has(key)) {
                cropMap.set(key, {
                    cropId: normalizedCropId || null,
                    cropName: displayName,
                    totalExpenses: 0,
                    totalRevenue: 0,
                    quantityByUnit: {},
                });
            }
            return cropMap.get(key);
        };

        for (const exp of expenses) {
            const entry = getCropEntry(exp.cropId, exp.cropName);
            entry.totalExpenses += exp.amount;
        }

        for (const rev of revenues) {
            const entry = getCropEntry(rev.cropId, rev.cropName);
            entry.totalRevenue += rev.totalAmount;
            const unit = rev.quantityUnit || "Kg";
            entry.quantityByUnit[unit] =
                (entry.quantityByUnit[unit] || 0) + rev.quantity;
        }

        const crops = Array.from(cropMap.values())
            .map((c) => {
                const totalExpenses = round2(c.totalExpenses);
                const totalRevenue = round2(c.totalRevenue);
                const netProfit = round2(totalRevenue - totalExpenses);
                const profitMargin =
                    totalRevenue > 0
                        ? round2((netProfit / totalRevenue) * 100)
                        : 0;
                const quantityByUnit = Object.fromEntries(
                    Object.entries(c.quantityByUnit).map(([unit, quantity]) => [
                        unit,
                        round2(quantity),
                    ])
                );
                const quantityEntries = Object.entries(quantityByUnit);
                const hasSingleQuantityUnit = quantityEntries.length === 1;
                return {
                    cropId: c.cropId,
                    cropName: c.cropName,
                    totalExpenses,
                    totalRevenue,
                    netProfit,
                    profitMargin,
                    totalQuantitySold: hasSingleQuantityUnit
                        ? quantityEntries[0][1]
                        : quantityEntries.length === 0
                        ? 0
                        : null,
                    quantityUnit: hasSingleQuantityUnit
                        ? quantityEntries[0][0]
                        : null,
                    quantityByUnit,
                };
            })
            .sort((a, b) => b.netProfit - a.netProfit);

        return res.status(200).json({
            success: true,
            crops,
        });
    } catch (error) {
        console.error("Crop Performance Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch crop performance",
        });
    }
};

// GET /api/finance/recent-transactions
const getRecentTransactions = async (req, res) => {
    try {
        const rawLimit = Number.parseInt(req.query.limit, 10);
        const limit =
            Number.isFinite(rawLimit) && rawLimit > 0
                ? Math.min(rawLimit, 50)
                : 10;

        const [expenses, revenues] = await Promise.all([
            Expense.find({ userId: req.user._id })
                .sort({ date: -1, createdAt: -1 })
                .limit(limit),
            Revenue.find({ userId: req.user._id })
                .sort({ saleDate: -1, createdAt: -1 })
                .limit(limit),
        ]);

        const normalized = [
            ...expenses.map((e) => ({
                _id: e._id,
                type: "expense",
                title: e.description,
                category: e.category,
                cropName: e.cropName || "",
                amount: e.amount,
                date: e.date,
                paymentMethod: e.paymentMethod,
                notes: e.notes || "",
                createdAt: e.createdAt,
            })),
            ...revenues.map((r) => ({
                _id: r._id,
                type: "revenue",
                title: `${r.cropName} Sale (${r.quantity} ${r.quantityUnit})`,
                category: "Crop Sale",
                cropName: r.cropName,
                amount: r.totalAmount,
                date: r.saleDate,
                buyerName: r.buyerName || "",
                quantity: r.quantity,
                quantityUnit: r.quantityUnit,
                pricePerUnit: r.pricePerUnit,
                notes: r.notes || "",
                createdAt: r.createdAt,
            })),
        ];

        normalized.sort((a, b) => {
            const dateDiff = new Date(b.date) - new Date(a.date);
            if (dateDiff !== 0) return dateDiff;
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        return res.status(200).json({
            success: true,
            transactions: normalized.slice(0, limit),
        });
    } catch (error) {
        console.error("Recent Transactions Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch recent transactions",
        });
    }
};

module.exports = {
    getSummary,
    getMonthlyStats,
    getCategoryBreakdown,
    getCropPerformance,
    getRecentTransactions,
};
