const assert = require("node:assert/strict");
const test = require("node:test");

const Expense = require("../models/Expense");
const Revenue = require("../models/Revenue");
const protect = require("../middleware/authMiddleware");
const expenseController = require("../controllers/expenseController");
const revenueController = require("../controllers/revenueController");
const financeController = require("../controllers/financeController");
const {
    buildDateRangeFilter,
    parseValidDate,
} = require("../utils/financeValidation");

const userId = "650000000000000000000001";
const otherUserId = "650000000000000000000002";
const expenseId = "650000000000000000000010";
const revenueId = "650000000000000000000011";
const cropId = "650000000000000000000020";

const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(statusCode) {
        this.statusCode = statusCode;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
});

const runHandler = async (handler, overrides = {}) => {
    const req = {
        body: {},
        params: {},
        query: {},
        user: { _id: userId },
        ...overrides,
    };
    const res = makeResponse();
    await handler(req, res);
    return res;
};

const makeQuery = (result) => {
    const query = {
        select() {
            return query;
        },
        sort() {
            return query;
        },
        skip() {
            return query;
        },
        limit() {
            return query;
        },
        then(resolve, reject) {
            return Promise.resolve(result).then(resolve, reject);
        },
    };
    return query;
};

const replaceMethod = (t, target, key, replacement) => {
    const original = target[key];
    target[key] = replacement;
    t.after(() => {
        target[key] = original;
    });
};

const validExpense = {
    category: "Seeds",
    description: "Seed purchase",
    amount: 25.5,
    date: "2026-12-03",
};

const validRevenue = {
    cropName: "Paddy",
    quantity: 2,
    quantityUnit: "Quintal",
    pricePerUnit: 1250,
    saleDate: "2026-12-03",
};

test("validates ISO calendar dates and rejects invalid or malformed dates", () => {
    assert.ok(parseValidDate("2026-12-03") instanceof Date);
    assert.ok(parseValidDate("2026-02-28") instanceof Date);
    assert.ok(parseValidDate("2024-02-29") instanceof Date);
    assert.equal(parseValidDate("2026-02-31"), null);
    assert.equal(parseValidDate("2026-13-03"), null);
    assert.equal(parseValidDate("2026-2-03"), null);
    assert.equal(parseValidDate("not-a-date"), null);
    assert.equal(parseValidDate("2026-12-03T25:00:00Z"), null);
    assert.equal(parseValidDate("2026-12-03T10:00:00+14:30"), null);

    const dateRange = buildDateRangeFilter(undefined, "2026-12-03").range;
    assert.equal(dateRange.$lte.toISOString(), "2026-12-03T23:59:59.999Z");
});

test("creates an expense using the authenticated user", async (t) => {
    let created;
    replaceMethod(t, Expense, "create", async (document) => {
        created = document;
        return { _id: expenseId, ...document };
    });

    const res = await runHandler(expenseController.createExpense, {
        body: { ...validExpense, userId: otherUserId },
    });

    assert.equal(res.statusCode, 201);
    assert.equal(created.userId, userId);
    assert.equal(res.body.expense.amount, validExpense.amount);
});

test("rejects an invalid expense calendar date", async () => {
    const res = await runHandler(expenseController.createExpense, {
        body: { ...validExpense, date: "2026-02-31" },
    });
    assert.equal(res.statusCode, 400);
});

test("retrieves expenses with user-scoped pagination", async (t) => {
    let filter;
    replaceMethod(t, Expense, "find", (queryFilter) => {
        filter = queryFilter;
        return makeQuery([{ _id: expenseId }]);
    });
    replaceMethod(t, Expense, "countDocuments", async () => 21);

    const res = await runHandler(expenseController.getExpenses, {
        query: { page: "2", limit: "20" },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(filter.userId, userId);
    assert.equal(res.body.expenses.length, 1);
    assert.deepEqual(res.body.pagination, {
        total: 21,
        page: 2,
        limit: 20,
        totalPages: 2,
    });
});

test("updates an owned expense", async (t) => {
    const record = {
        _id: expenseId,
        userId,
        ...validExpense,
        save: async function save() {
            return this;
        },
    };
    replaceMethod(t, Expense, "findById", async () => record);

    const res = await runHandler(expenseController.updateExpense, {
        params: { id: expenseId },
        body: { amount: 45 },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.expense.amount, 45);
});

test("deletes an owned expense", async (t) => {
    let deletedId;
    replaceMethod(t, Expense, "findById", async () => ({ _id: expenseId, userId }));
    replaceMethod(t, Expense, "findByIdAndDelete", async (id) => {
        deletedId = id;
    });

    const res = await runHandler(expenseController.deleteExpense, {
        params: { id: expenseId },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(deletedId, expenseId);
});

test("creates revenue with a server-calculated total", async (t) => {
    let created;
    replaceMethod(t, Revenue, "create", async (document) => {
        created = document;
        return { _id: revenueId, ...document };
    });

    const res = await runHandler(revenueController.createRevenue, {
        body: { ...validRevenue, totalAmount: 0, userId: otherUserId },
    });

    assert.equal(res.statusCode, 201);
    assert.equal(created.userId, userId);
    assert.equal(created.totalAmount, 2500);
    assert.equal(res.body.revenue.totalAmount, 2500);
});

test("rejects an invalid revenue calendar date", async () => {
    const res = await runHandler(revenueController.createRevenue, {
        body: { ...validRevenue, saleDate: "2026-02-31" },
    });
    assert.equal(res.statusCode, 400);
});

test("retrieves revenues with user-scoped pagination", async (t) => {
    let filter;
    replaceMethod(t, Revenue, "find", (queryFilter) => {
        filter = queryFilter;
        return makeQuery([{ _id: revenueId }]);
    });
    replaceMethod(t, Revenue, "countDocuments", async () => 1);

    const res = await runHandler(revenueController.getRevenues, {
        query: { page: "1", limit: "20" },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(filter.userId, userId);
    assert.equal(res.body.revenues.length, 1);
    assert.equal(res.body.pagination.total, 1);
});

test("updates owned revenue and recalculates its total", async (t) => {
    const record = {
        _id: revenueId,
        userId,
        ...validRevenue,
        totalAmount: 2500,
        save: async function save() {
            return this;
        },
    };
    replaceMethod(t, Revenue, "findById", async () => record);

    const res = await runHandler(revenueController.updateRevenue, {
        params: { id: revenueId },
        body: { quantity: 3 },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.revenue.totalAmount, 3750);
});

test("deletes owned revenue", async (t) => {
    let deletedId;
    replaceMethod(t, Revenue, "findById", async () => ({ _id: revenueId, userId }));
    replaceMethod(t, Revenue, "findByIdAndDelete", async (id) => {
        deletedId = id;
    });

    const res = await runHandler(revenueController.deleteRevenue, {
        params: { id: revenueId },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(deletedId, revenueId);
});

test("Revenue model recalculates totalAmount during validation", async () => {
    const record = new Revenue({
        ...validRevenue,
        userId,
        totalAmount: 1,
    });

    await record.validate();
    assert.equal(record.totalAmount, 2500);
});

test("returns correct financial summary totals and margin", async (t) => {
    replaceMethod( t, Expense, "aggregate", async () => [
        { totalExpenses: 150, expenseCount: 2 },
    ]);
    replaceMethod(t, Revenue, "aggregate", async () => [
        { totalRevenue: 250, revenueCount: 3 },
    ]);

    const res = await runHandler(financeController.getSummary);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.summary, {
        totalExpenses: 150,
        totalRevenue: 250,
        netProfit: 100,
        profitMargin: 40,
        expenseCount: 2,
        revenueCount: 3,
        status: "Profit",
    });
});

test("returns twelve monthly totals and handles months with no transactions", async (t) => {
    replaceMethod(t, Expense, "aggregate", async () => [
        { _id: 1, total: 120 },
    ]);
    replaceMethod(t, Revenue, "aggregate", async () => [
        { _id: 1, total: 300 },
    ]);

    const res = await runHandler(financeController.getMonthlyStats, {
        query: { year: "2026" },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.monthly.length, 12);
    assert.deepEqual(res.body.monthly[0], {
        month: 1,
        monthName: "Jan",
        revenue: 300,
        expenses: 120,
        profit: 180,
    });
    assert.equal(res.body.monthly[1].profit, 0);
});

test("returns category totals and percentages", async (t) => {
    replaceMethod(t, Expense, "aggregate", async () => [
        { _id: "Seeds", totalAmount: 75, count: 2 },
        { _id: "Labor", totalAmount: 25, count: 1 },
    ]);

    const res = await runHandler(financeController.getCategoryBreakdown);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.totalExpenses, 100);
    assert.deepEqual(
        res.body.breakdown.map(({ category, percentage }) => ({
            category,
            percentage,
        })),
        [
            { category: "Seeds", percentage: 75 },
            { category: "Labor", percentage: 25 },
        ]
    );
});

test("groups crop records by ID or normalized exact name and keeps units separate", async (t) => {
    const expenses = [
        { cropId, cropName: "Paddy", amount: 100 },
        { cropId: null, cropName: "  PADDY  ", amount: 50 },
        { cropId: null, cropName: "Paddy Field", amount: 10 },
    ];
    const revenues = [
        {
            cropId,
            cropName: "paddy",
            quantity: 5,
            quantityUnit: "Kg",
            totalAmount: 200,
        },
        {
            cropId: null,
            cropName: "Paddy",
            quantity: 2,
            quantityUnit: "Quintal",
            totalAmount: 100,
        },
        {
            cropId: null,
            cropName: " paddy ",
            quantity: 3.005,
            quantityUnit: "Kg",
            totalAmount: 50,
        },
        {
            cropId: null,
            cropName: "Paddy",
            quantity: 0.005,
            quantityUnit: "Kg",
            totalAmount: 0,
        },
        {
            cropId: null,
            cropName: "Paddy Field",
            quantity: 1,
            quantityUnit: "Ton",
            totalAmount: 40,
        },
    ];
    replaceMethod(t, Expense, "find", () => makeQuery(expenses));
    replaceMethod(t, Revenue, "find", () => makeQuery(revenues));

    const res = await runHandler(financeController.getCropPerformance);
    const byId = res.body.crops.find((crop) => crop.cropId === cropId);
    const byName = res.body.crops.find(
        (crop) => crop.cropId === null && crop.cropName.trim() === "PADDY"
    );
    const similarName = res.body.crops.find(
        (crop) => crop.cropName === "Paddy Field"
    );

    assert.equal(res.statusCode, 200);
    assert.equal(byId.totalExpenses, 100);
    assert.equal(byId.totalRevenue, 200);
    assert.equal(byId.netProfit, 100);
    assert.equal(byId.profitMargin, 50);
    assert.deepEqual(byId.quantityByUnit, { Kg: 5 });
    assert.equal(byName.totalExpenses, 50);
    assert.equal(byName.totalRevenue, 150);
    assert.equal(byName.netProfit, 100);
    assert.deepEqual(byName.quantityByUnit, { Quintal: 2, Kg: 3.01 });
    assert.equal(byName.totalQuantitySold, null);
    assert.equal(byName.quantityUnit, null);
    assert.deepEqual(similarName.quantityByUnit, { Ton: 1 });
    assert.equal(similarName.totalQuantitySold, 1);
    assert.equal(similarName.quantityUnit, "Ton");
    assert.equal(res.body.crops.length, 3);
});

test("returns zero-valued summary and empty crop results for an empty database", async (t) => {
    replaceMethod(t, Expense, "aggregate", async () => []);
    replaceMethod(t, Revenue, "aggregate", async () => []);
    const summary = await runHandler(financeController.getSummary);

    assert.equal(summary.body.summary.totalExpenses, 0);
    assert.equal(summary.body.summary.totalRevenue, 0);
    assert.equal(summary.body.summary.netProfit, 0);
    assert.equal(summary.body.summary.profitMargin, 0);

    replaceMethod(t, Expense, "find", () => makeQuery([]));
    replaceMethod(t, Revenue, "find", () => makeQuery([]));
    const crops = await runHandler(financeController.getCropPerformance);
    assert.deepEqual(crops.body.crops, []);
});

test("rejects unauthenticated finance requests", async () => {
    const req = { headers: {} };
    const res = makeResponse();
    let calledNext = false;

    await protect(req, res, () => {
        calledNext = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(calledNext, false);
});

test("prevents another user from reading, updating, or deleting an expense", async (t) => {
    let deleteCalled = false;
    replaceMethod(t, Expense, "findById", async () => ({
        _id: expenseId,
        userId: otherUserId,
        ...validExpense,
        save: async function save() {
            return this;
        },
    }));
    replaceMethod(t, Expense, "findByIdAndDelete", async () => {
        deleteCalled = true;
    });

    for (const handler of [
        expenseController.getExpenseById,
        expenseController.updateExpense,
        expenseController.deleteExpense,
    ]) {
        const res = await runHandler(handler, {
            params: { id: expenseId },
            body: { amount: 50 },
        });
        assert.equal(res.statusCode, 403);
    }

    assert.equal(deleteCalled, false);
});

test("prevents another user from reading, updating, or deleting revenue", async (t) => {
    let deleteCalled = false;
    replaceMethod(t, Revenue, "findById", async () => ({
        _id: revenueId,
        userId: otherUserId,
        ...validRevenue,
        totalAmount: 2500,
        save: async function save() {
            return this;
        },
    }));
    replaceMethod(t, Revenue, "findByIdAndDelete", async () => {
        deleteCalled = true;
    });

    for (const handler of [
        revenueController.getRevenueById,
        revenueController.updateRevenue,
        revenueController.deleteRevenue,
    ]) {
        const res = await runHandler(handler, {
            params: { id: revenueId },
            body: { quantity: 4 },
        });
        assert.equal(res.statusCode, 403);
    }

    assert.equal(deleteCalled, false);
});
