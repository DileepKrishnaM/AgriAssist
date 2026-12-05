const assert = require("node:assert/strict");
const test = require("node:test");

const Crop = require("../models/Crop");
const Expense = require("../models/Expense");
const Revenue = require("../models/Revenue");
const protect = require("../middleware/authMiddleware");
const cropController = require("../controllers/cropController");
const expenseController = require("../controllers/expenseController");
const revenueController = require("../controllers/revenueController");
const { resolveOwnedCrop } = require("../utils/financeCrop");

const userId = "650000000000000000000001";
const otherUserId = "650000000000000000000002";
const cropId = "650000000000000000000020";

const validCrop = {
    cropName: "Paddy",
    cropType: "Cereal",
    variety: "IR64",
    season: "Kharif",
    landArea: 2.5,
    areaUnit: "Acre",
    sowingDate: "2026-06-01",
    expectedHarvestDate: "2026-10-01",
    currentStage: "Vegetative",
    status: "Active",
    estimatedYield: 4,
    yieldUnit: "Ton",
};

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
        sort() {
            return query;
        },
        skip() {
            return query;
        },
        limit() {
            return query;
        },
        select() {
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

const makeOwnedCrop = (overrides = {}) => ({
    _id: cropId,
    userId,
    cropName: "Paddy",
    cropType: "Cereal",
    variety: "IR64",
    season: "Kharif",
    description: "",
    landArea: 2.5,
    areaUnit: "Acre",
    location: "",
    soilType: "",
    irrigationType: "",
    sowingDate: new Date("2026-06-01T00:00:00.000Z"),
    expectedHarvestDate: new Date("2026-10-01T00:00:00.000Z"),
    actualHarvestDate: null,
    currentStage: "Vegetative",
    status: "Active",
    estimatedYield: 4,
    yieldUnit: "Ton",
    notes: "",
    lifecycleHistory: [],
    save: async function save() {
        return this;
    },
    ...overrides,
});

test("validates the Crop model and lifecycle constraints", async () => {
    const crop = new Crop({ ...validCrop, userId });
    await crop.validate();
    assert.equal(crop.status, "Active");

    const invalidArea = new Crop({ ...validCrop, userId, landArea: 0 });
    await assert.rejects(invalidArea.validate(), { name: "ValidationError" });

    const invalidHarvest = new Crop({
        ...validCrop,
        userId,
        currentStage: "Harvested",
        status: "Completed",
    });
    await assert.rejects(invalidHarvest.validate(), { name: "ValidationError" });
});

test("registers a crop with authenticated owner and initial history", async (t) => {
    replaceMethod(t, Crop.prototype, "save", async function save() {
        return this;
    });

    const res = await runHandler(cropController.createCrop, {
        body: { ...validCrop, userId: otherUserId },
    });

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.crop.userId.toString(), userId);
    assert.equal(res.body.crop.lifecycleHistory.length, 1);
    assert.equal(res.body.crop.lifecycleHistory[0].eventType, "created");
});

test("rejects invalid sowing dates and non-positive acreage", async () => {
    const invalidDate = await runHandler(cropController.createCrop, {
        body: { ...validCrop, sowingDate: "2026-02-31" },
    });
    const invalidArea = await runHandler(cropController.createCrop, {
        body: { ...validCrop, landArea: 0 },
    });

    assert.equal(invalidDate.statusCode, 400);
    assert.equal(invalidArea.statusCode, 400);
});

test("lists only the authenticated user's crops with validated filters", async (t) => {
    let capturedFilter;
    replaceMethod(t, Crop, "find", (filter) => {
        capturedFilter = filter;
        return makeQuery([makeOwnedCrop()]);
    });
    replaceMethod(t, Crop, "countDocuments", async () => 1);

    const res = await runHandler(cropController.getCrops, {
        query: {
            season: "Kharif",
            currentStage: "Vegetative",
            status: "Active",
            page: "1",
            limit: "10",
        },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(capturedFilter.userId, userId);
    assert.equal(capturedFilter.season, "Kharif");
    assert.equal(capturedFilter.currentStage, "Vegetative");
    assert.equal(res.body.pagination.total, 1);
});

test("returns only active crops from the active endpoint", async (t) => {
    let capturedFilter;
    replaceMethod(t, Crop, "find", (filter) => {
        capturedFilter = filter;
        return makeQuery([]);
    });
    replaceMethod(t, Crop, "countDocuments", async () => 0);

    const res = await runHandler(cropController.getActiveCrops, {
        query: { status: "Failed" },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(capturedFilter.status, "Active");
    assert.deepEqual(res.body.crops, []);
});

test("updates crop details and records activity history", async (t) => {
    const crop = makeOwnedCrop();
    replaceMethod(t, Crop, "findOne", async () => crop);

    const res = await runHandler(cropController.updateCrop, {
        params: { id: cropId },
        body: { variety: "IR8" },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.crop.variety, "IR8");
    assert.equal(res.body.crop.lifecycleHistory[0].eventType, "updated");
});

test("harvest stage requires a date and completes the crop when valid", async (t) => {
    const crop = makeOwnedCrop();
    replaceMethod(t, Crop, "findOne", async () => crop);

    const missingDate = await runHandler(cropController.updateCropStage, {
        params: { id: cropId },
        body: { currentStage: "Harvested" },
    });
    assert.equal(missingDate.statusCode, 400);

    const harvested = await runHandler(cropController.updateCropStage, {
        params: { id: cropId },
        body: {
            currentStage: "Harvested",
            actualHarvestDate: "2026-10-12",
        },
    });
    assert.equal(harvested.statusCode, 200);
    assert.equal(harvested.body.crop.currentStage, "Harvested");
    assert.equal(harvested.body.crop.status, "Completed");
    assert.equal(
        harvested.body.crop.actualHarvestDate.toISOString(),
        "2026-10-12T00:00:00.000Z"
    );
});

test("failed crops are not left active and can be archived", async (t) => {
    const crop = makeOwnedCrop();
    replaceMethod(t, Crop, "findOne", async () => crop);

    const failed = await runHandler(cropController.updateCropStatus, {
        params: { id: cropId },
        body: { status: "Failed" },
    });
    assert.equal(failed.statusCode, 200);
    assert.equal(failed.body.crop.status, "Failed");
    assert.equal(failed.body.crop.currentStage, "Failed");

    const archived = await runHandler(cropController.updateCropStatus, {
        params: { id: cropId },
        body: { status: "Archived" },
    });
    assert.equal(archived.statusCode, 200);
    assert.equal(archived.body.crop.status, "Archived");
});

test("returns user-scoped crop summary values and unit-specific cultivated areas", async (t) => {
    const counts = [];
    let empty = false;
    let mixedUnits = false;
    replaceMethod(t, Crop, "countDocuments", async (filter) => {
        if (empty) return 0;
        counts.push(filter);
        if (filter.expectedHarvestDate) return 1;
        if (filter.status === "Active") return 2;
        if (filter.currentStage === "Harvested") return 1;
        if (filter.currentStage === "Failed") return 1;
        return 4;
    });
    replaceMethod(t, Crop, "aggregate", async () =>
        empty
            ? []
            : mixedUnits
            ? [
                  { _id: "Acre", total: 3.75 },
                  { _id: "Hectare", total: 2 },
              ]
            : [{ _id: "Acre", total: 3.75 }]
    );
    replaceMethod(t, Crop, "find", () =>
        makeQuery(empty ? [] : [{ cropName: "Paddy" }])
    );

    const res = await runHandler(cropController.getCropSummary);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.summary.totalCrops, 4);
    assert.equal(res.body.summary.activeCrops, 2);
    assert.equal(res.body.summary.harvestedCrops, 1);
    assert.equal(res.body.summary.failedCrops, 1);
    assert.equal(res.body.summary.totalCultivatedLandArea, 3.75);
    assert.deepEqual(res.body.summary.cultivatedLandByUnit, { Acre: 3.75 });
    assert.equal(res.body.summary.upcomingHarvests, 1);
    assert.ok(counts.every((filter) => filter.userId === userId));

    mixedUnits = true;
    const mixedResponse = await runHandler(cropController.getCropSummary);
    assert.equal(mixedResponse.body.summary.totalCultivatedLandArea, null);
    assert.deepEqual(mixedResponse.body.summary.cultivatedLandByUnit, {
        Acre: 3.75,
        Hectare: 2,
    });

    empty = true;
    const emptyResponse = await runHandler(cropController.getCropSummary);
    assert.equal(emptyResponse.body.summary.totalCrops, 0);
    assert.equal(emptyResponse.body.summary.totalCultivatedLandArea, 0);
});

test("lifecycle endpoints ignore fields outside their operation", async (t) => {
    const crop = makeOwnedCrop({ cropName: "Paddy" });
    replaceMethod(t, Crop, "findOne", async () => crop);

    const res = await runHandler(cropController.updateCropStatus, {
        params: { id: cropId },
        body: {
            status: "Failed",
            cropName: "Injected name",
            currentStage: "Harvested",
        },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.crop.cropName, "Paddy");
    assert.equal(res.body.crop.currentStage, "Failed");
    assert.equal(res.body.crop.status, "Failed");
});

test("prevents access to another user's crop", async (t) => {
    let capturedFilter;
    replaceMethod(t, Crop, "findOne", async (filter) => {
        capturedFilter = filter;
        return filter.userId === otherUserId
            ? makeOwnedCrop({ userId: otherUserId })
            : null;
    });

    const res = await runHandler(cropController.getCropById, {
        params: { id: cropId },
    });

    assert.equal(res.statusCode, 404);
    assert.equal(capturedFilter.userId, userId);
});

test("deletes unreferenced crops and blocks deletion when finances reference them", async (t) => {
    const crop = makeOwnedCrop();
    let deleted = false;
    let hasExpense = false;
    replaceMethod(t, Crop, "findOne", async () => crop);
    replaceMethod(t, Expense, "exists", async () =>
        hasExpense ? { _id: "expense" } : null
    );
    replaceMethod(t, Revenue, "exists", async () => null);
    replaceMethod(t, Crop, "deleteOne", async () => {
        deleted = true;
    });

    const removed = await runHandler(cropController.deleteCrop, {
        params: { id: cropId },
    });
    assert.equal(removed.statusCode, 200);
    assert.equal(deleted, true);

    deleted = false;
    hasExpense = true;
    const blocked = await runHandler(cropController.deleteCrop, {
        params: { id: cropId },
    });
    assert.equal(blocked.statusCode, 409);
    assert.equal(deleted, false);
});

test("crop history returns lifecycle fields and recorded events", async (t) => {
    const crop = makeOwnedCrop({
        lifecycleHistory: [{ eventType: "created", currentStage: "Planned" }],
    });
    replaceMethod(t, Crop, "findOne", async () => crop);

    const res = await runHandler(cropController.getCropHistory, {
        params: { id: cropId },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.lifecycle.currentStage, "Vegetative");
    assert.equal(res.body.history.length, 1);
});

test("rejects unauthenticated crop requests", async () => {
    const req = { headers: {} };
    const res = makeResponse();
    let passed = false;
    await protect(req, res, () => {
        passed = true;
    });
    assert.equal(res.statusCode, 401);
    assert.equal(passed, false);
});

test("financial transaction crop selection verifies ownership and canonical name", async (t) => {
    const ownedCrop = makeOwnedCrop();
    let foundCrop = ownedCrop;
    replaceMethod(t, Crop, "findOne", async () => foundCrop);

    const selected = await resolveOwnedCrop(cropId, userId);
    assert.equal(selected.crop, ownedCrop);

    foundCrop = null;
    const foreign = await resolveOwnedCrop(cropId, userId);
    assert.equal(foreign.error.status, 404);
});

test("expense and revenue creation reject crops not owned by the user", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => null);

    const expense = await runHandler(expenseController.createExpense, {
        body: {
            cropId,
            category: "Seeds",
            description: "Seeds",
            amount: 10,
            date: "2026-06-01",
        },
    });
    const revenue = await runHandler(revenueController.createRevenue, {
        body: {
            cropId,
            quantity: 1,
            quantityUnit: "Kg",
            pricePerUnit: 10,
            saleDate: "2026-06-01",
        },
    });

    assert.equal(expense.statusCode, 404);
    assert.equal(revenue.statusCode, 404);
});

test("expense and revenue creation use the selected crop's canonical name", async (t) => {
    replaceMethod(t, Crop, "findOne", async () => makeOwnedCrop());
    replaceMethod(t, Expense, "create", async (record) => record);
    replaceMethod(t, Revenue, "create", async (record) => record);

    const expense = await runHandler(expenseController.createExpense, {
        body: {
            cropId,
            cropName: "Spoofed name",
            category: "Seeds",
            description: "Seeds",
            amount: 10,
            date: "2026-06-01",
        },
    });
    const revenue = await runHandler(revenueController.createRevenue, {
        body: {
            cropId,
            cropName: "Spoofed name",
            quantity: 1,
            quantityUnit: "Kg",
            pricePerUnit: 10,
            saleDate: "2026-06-01",
        },
    });

    assert.equal(expense.statusCode, 201);
    assert.equal(expense.body.expense.cropName, "Paddy");
    assert.equal(revenue.statusCode, 201);
    assert.equal(revenue.body.revenue.cropName, "Paddy");
});
