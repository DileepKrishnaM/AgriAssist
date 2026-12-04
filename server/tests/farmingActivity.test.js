const assert = require("node:assert/strict");
const test = require("node:test");

const Crop = require("../models/Crop");
const Expense = require("../models/Expense");
const FarmingActivity = require("../models/FarmingActivity");
const controller = require("../controllers/farmingActivityController");

const userId = "650000000000000000000001";
const otherUserId = "650000000000000000000002";
const cropId = "650000000000000000000020";
const activityId = "650000000000000000000030";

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
        sort() { return query; },
        skip() { return query; },
        limit() { return query; },
        select() { return query; },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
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

const ownedCrop = {
    _id: cropId,
    userId,
    cropName: "Paddy",
};

const makeActivity = (overrides = {}) => ({
    _id: activityId,
    userId,
    cropId,
    activityType: "Irrigation",
    title: "Morning irrigation",
    description: "",
    activityDate: new Date("2026-11-01T00:00:00.000Z"),
    notes: "",
    cost: null,
    expenseId: null,
    waterQuantity: 100,
    waterUnit: "Litres",
    irrigationMethod: "Drip",
    durationMinutes: 30,
    save: async function save() { return this; },
    ...overrides,
});

test("validates irrigation, fertilizer, pesticide and harvesting models", async () => {
    const cases = [
        {
            activityType: "Irrigation",
            title: "Irrigation",
            cropId,
            userId,
            activityDate: "2026-11-01",
            waterQuantity: 100,
            waterUnit: "Litres",
            irrigationMethod: "Drip",
        },
        {
            activityType: "Fertilizer",
            title: "Fertilizer",
            cropId,
            userId,
            activityDate: "2026-11-01",
            fertilizerName: "Compost",
            fertilizerType: "Organic",
            quantity: 20,
            quantityUnit: "Kg",
        },
        {
            activityType: "Pesticide",
            title: "Pesticide",
            cropId,
            userId,
            activityDate: "2026-11-01",
            pesticideName: "Neem oil",
            pesticideType: "Insecticide",
            quantity: 2,
            quantityUnit: "Litre",
        },
        {
            activityType: "Harvesting",
            title: "Harvest",
            cropId,
            userId,
            activityDate: "2026-11-01",
            harvestedQuantity: 2,
            yieldUnit: "Ton",
            harvestQuality: "Good",
        },
    ];
    for (const value of cases) {
        await new FarmingActivity(value).validate();
    }

    const invalid = new FarmingActivity({
        ...cases[0],
        waterQuantity: -1,
        waterUnit: "Kg",
        irrigationMethod: "Unknown",
    });
    await assert.rejects(invalid.validate(), { name: "ValidationError" });
});

test("creates an irrigation activity", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    replaceMethod(t, FarmingActivity.prototype, "save", async function save() { return this; });

    const res = await runHandler(controller.createActivity, {
        body: {
            cropId,
            activityType: "Irrigation",
            title: "Morning irrigation",
            activityDate: "2026-11-01",
            waterQuantity: 100,
            waterUnit: "Litres",
            irrigationMethod: "Drip",
            durationMinutes: 30,
            addToFinance: false,
        },
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.activity.userId.toString(), userId);
    assert.equal(res.body.activity.expenseId, null);
});

test("creates fertilizer, pesticide and harvesting activities", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    replaceMethod(t, FarmingActivity.prototype, "save", async function save() { return this; });

    const cases = [
        {
            activityType: "Fertilizer",
            fertilizerName: "Compost",
            fertilizerType: "Organic",
            quantity: 20,
            quantityUnit: "Kg",
        },
        {
            activityType: "Pesticide",
            pesticideName: "Neem oil",
            pesticideType: "Insecticide",
            quantity: 2,
            quantityUnit: "Litre",
        },
        {
            activityType: "Harvesting",
            harvestedQuantity: 2,
            yieldUnit: "Ton",
            harvestQuality: "Good",
        },
    ];
    for (let index = 0; index < cases.length; index++) {
        const res = await runHandler(controller.createActivity, {
            body: {
                cropId,
                title: `Activity ${index}`,
                activityDate: "2026-11-01",
                addToFinance: false,
                ...cases[index],
            },
        });
        assert.equal(res.statusCode, 201);
    }
});

test("rejects invalid activity-specific fields", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    const res = await runHandler(controller.createActivity, {
        body: {
            cropId,
            activityType: "Irrigation",
            title: "Invalid",
            activityDate: "2026-11-01",
            waterQuantity: -10,
            waterUnit: "Kg",
            irrigationMethod: "Unknown",
        },
    });
    assert.equal(res.statusCode, 400);
});

test("rejects another user's crop", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => null);
    const res = await runHandler(controller.createActivity, {
        body: {
            cropId,
            activityType: "Irrigation",
            title: "Unauthorized",
            activityDate: "2026-11-01",
            waterQuantity: 10,
            waterUnit: "Litres",
            irrigationMethod: "Manual",
        },
    });
    assert.equal(res.statusCode, 404);
});

test("prevents unauthorized access", async (t) => {
    replaceMethod(t, FarmingActivity, "findOne", async () => null);
    const res = await runHandler(controller.getActivityById, {
        params: { id: activityId },
    });
    assert.equal(res.statusCode, 404);
});

test("edits an owned activity", async (t) => {
    const activity = makeActivity();
    replaceMethod(t, FarmingActivity, "findOne", async () => activity);
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);

    const res = await runHandler(controller.updateActivity, {
        params: { id: activityId },
        body: {
            title: "Updated irrigation",
            notes: "Updated",
            activityType: "Irrigation",
            waterQuantity: 150,
            waterUnit: "Litres",
            irrigationMethod: "Sprinkler",
        },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.activity.title, "Updated irrigation");
});

test("deletes an activity while preserving its linked expense", async (t) => {
    const expense = {
        _id: "650000000000000000000040",
        notes: "Linked",
        save: async function save() { return this; },
        farmingActivityId: activityId,
    };
    const activity = makeActivity({ expenseId: expense._id });
    replaceMethod(t, FarmingActivity, "findOne", async () => activity);
    replaceMethod(t, FarmingActivity, "deleteOne", async () => ({ deletedCount: 1 }));
    replaceMethod(t, Expense, "findOne", async () => expense);

    const res = await runHandler(controller.deleteActivity, {
        params: { id: activityId },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(expense.farmingActivityId, null);
    assert.match(res.body.message, /preserved/i);
});

test("creates one linked finance expense", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    replaceMethod(t, FarmingActivity.prototype, "save", async function save() { return this; });
    replaceMethod(t, Expense.prototype, "save", async function save() { return this; });
    replaceMethod(t, Expense, "create", async (value) => ({
        _id: "650000000000000000000041",
        ...value,
    }));

    const res = await runHandler(controller.createActivity, {
        body: {
            cropId,
            activityType: "Fertilizer",
            title: "Compost application",
            activityDate: "2026-11-01",
            fertilizerName: "Compost",
            fertilizerType: "Organic",
            quantity: 20,
            quantityUnit: "Kg",
            cost: 500,
            addToFinance: true,
        },
    });
    assert.equal(res.statusCode, 201);
    assert.ok(res.body.activity.expenseId);
    assert.equal(res.body.activity.expenseId.toString().length, 24);
});

test("updates existing linked expense instead of creating a duplicate", async (t) => {
    const expense = {
        _id: "650000000000000000000041",
        userId,
        farmingActivityId: activityId,
        amount: 500,
        save: async function save() { return this; },
    };
    const activity = makeActivity({
        expenseId: expense._id,
        activityType: "Fertilizer",
        cost: 600,
        fertilizerName: "Compost",
        fertilizerType: "Organic",
        quantity: 20,
        quantityUnit: "Kg",
    });
    replaceMethod(t, FarmingActivity, "findOne", async () => activity);
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    replaceMethod(t, Expense, "findOne", async () => expense);
    let created = 0;
    replaceMethod(t, Expense, "create", async () => {
        created++;
        return expense;
    });

    const res = await runHandler(controller.updateActivity, {
        params: { id: activityId },
        body: {
            addToFinance: true,
            cost: 600,
            activityType: "Fertilizer",
            fertilizerName: "Compost",
            fertilizerType: "Organic",
            quantity: 20,
            quantityUnit: "Kg",
        },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(created, 0);
    assert.equal(expense.amount, 600);
});

test("supports filtering and pagination", async (t) => {
    let capturedFilter;
    replaceMethod(t, FarmingActivity, "find", (filter) => {
        capturedFilter = filter;
        return makeQuery([makeActivity()]);
    });
    replaceMethod(t, FarmingActivity, "countDocuments", async () => 1);

    const res = await runHandler(controller.getActivities, {
        query: {
            activityType: "Irrigation",
            cropId,
            startDate: "2026-11-01",
            endDate: "2026-11-30",
            page: "1",
            limit: "10",
        },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(capturedFilter.userId, userId);
    assert.equal(capturedFilter.activityType, "Irrigation");
    assert.equal(res.body.pagination.total, 1);
});

test("returns summary and empty history", async (t) => {
    replaceMethod(t, FarmingActivity, "countDocuments", async (filter) =>
        filter.activityType ? 0 : 0
    );
    replaceMethod(t, FarmingActivity, "find", () => makeQuery([]));

    const summary = await runHandler(controller.getActivitySummary);
    assert.equal(summary.body.summary.total, 0);

    replaceMethod(t, FarmingActivity, "countDocuments", async () => 0);
    const list = await runHandler(controller.getActivities);
    assert.deepEqual(list.body.activities, []);
});

test("returns crop-specific activity history", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => ownedCrop);
    replaceMethod(t, FarmingActivity, "find", (filter) => {
        assert.equal(filter.cropId, cropId);
        return makeQuery([makeActivity()]);
    });
    replaceMethod(t, FarmingActivity, "countDocuments", async () => 1);

    const res = await runHandler(controller.getActivitiesByCrop, {
        params: { cropId },
        query: { page: "1", limit: "5" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.activities.length, 1);
});
