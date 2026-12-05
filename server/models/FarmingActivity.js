const mongoose = require("mongoose");

const ACTIVITY_TYPES = ["Irrigation", "Fertilizer", "Pesticide", "Harvesting"];
const WATER_UNITS = ["Litres", "Kilolitres", "Cubic Metres"];
const IRRIGATION_METHODS = ["Drip", "Sprinkler", "Flood", "Manual", "Other"];
const FERTILIZER_TYPES = ["Organic", "Chemical", "Biofertilizer", "Other"];
const PESTICIDE_TYPES = ["Insecticide", "Herbicide", "Fungicide", "Other"];
const QUANTITY_UNITS = ["Kg", "Gram", "Litre", "Millilitre"];
const YIELD_UNITS = ["Kg", "Quintal", "Ton"];
const HARVEST_QUALITIES = ["Excellent", "Good", "Average", "Poor"];

const positiveNumber = (value) =>
    value === undefined ||
    value === null ||
    (typeof value === "number" && Number.isFinite(value) && value > 0);

const activitySchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        cropId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Crop",
            required: true,
            index: true,
        },
        activityType: {
            type: String,
            enum: ACTIVITY_TYPES,
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        activityDate: {
            type: Date,
            required: true,
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        cost: {
            type: Number,
            default: null,
            validate: {
                validator: (value) =>
                    value === null ||
                    value === undefined ||
                    (typeof value === "number" &&
                        Number.isFinite(value) &&
                        value >= 0),
                message: "Cost must be a non-negative number",
            },
        },
        expenseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Expense",
            default: null,
        },
        waterQuantity: {
            type: Number,
            default: null,
            validate: positiveNumber,
        },
        waterUnit: {
            type: String,
            enum: [...WATER_UNITS, null],
            default: null,
        },
        irrigationMethod: {
            type: String,
            enum: [...IRRIGATION_METHODS, null],
            default: null,
        },
        durationMinutes: {
            type: Number,
            default: null,
            validate: positiveNumber,
        },
        fertilizerName: {
            type: String,
            trim: true,
            maxlength: 160,
            default: "",
        },
        fertilizerType: {
            type: String,
            enum: [...FERTILIZER_TYPES, null],
            default: null,
        },
        quantity: {
            type: Number,
            default: null,
            validate: positiveNumber,
        },
        quantityUnit: {
            type: String,
            enum: [...QUANTITY_UNITS, null],
            default: null,
        },
        applicationMethod: {
            type: String,
            trim: true,
            maxlength: 160,
            default: "",
        },
        pesticideName: {
            type: String,
            trim: true,
            maxlength: 160,
            default: "",
        },
        pesticideType: {
            type: String,
            enum: [...PESTICIDE_TYPES, null],
            default: null,
        },
        targetPestOrDisease: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        safetyNotes: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        harvestedQuantity: {
            type: Number,
            default: null,
            validate: positiveNumber,
        },
        yieldUnit: {
            type: String,
            enum: [...YIELD_UNITS, null],
            default: null,
        },
        harvestQuality: {
            type: String,
            enum: [...HARVEST_QUALITIES, null],
            default: null,
        },
        harvestNotes: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
    },
    { timestamps: true }
);

activitySchema.pre("validate", function validateActivityDetails() {
    if (this.activityType === "Irrigation") {
        if (!this.waterQuantity || !WATER_UNITS.includes(this.waterUnit)) {
            this.invalidate("waterQuantity", "Irrigation requires water quantity and a valid water unit");
        }
        if (!IRRIGATION_METHODS.includes(this.irrigationMethod)) {
            this.invalidate("irrigationMethod", "Irrigation requires a valid irrigation method");
        }
    }
    if (this.activityType === "Fertilizer") {
        if (!this.fertilizerName) this.invalidate("fertilizerName", "Fertilizer name is required");
        if (!FERTILIZER_TYPES.includes(this.fertilizerType)) this.invalidate("fertilizerType", "Invalid fertilizer type");
        if (!this.quantity || !QUANTITY_UNITS.includes(this.quantityUnit)) {
            this.invalidate("quantity", "Fertilizer requires quantity and a valid unit");
        }
    }
    if (this.activityType === "Pesticide") {
        if (!this.pesticideName) this.invalidate("pesticideName", "Pesticide name is required");
        if (!PESTICIDE_TYPES.includes(this.pesticideType)) this.invalidate("pesticideType", "Invalid pesticide type");
        if (!this.quantity || !QUANTITY_UNITS.includes(this.quantityUnit)) {
            this.invalidate("quantity", "Pesticide requires quantity and a valid unit");
        }
    }
    if (this.activityType === "Harvesting") {
        if (!this.harvestedQuantity || !YIELD_UNITS.includes(this.yieldUnit)) {
            this.invalidate("harvestedQuantity", "Harvesting requires quantity and a valid yield unit");
        }
        if (!HARVEST_QUALITIES.includes(this.harvestQuality)) {
            this.invalidate("harvestQuality", "Harvesting requires a valid quality");
        }
    }
});

activitySchema.index({ userId: 1, activityDate: -1 });
activitySchema.index({ userId: 1, cropId: 1, activityDate: -1 });
activitySchema.index({ userId: 1, activityType: 1, activityDate: -1 });
activitySchema.index({ expenseId: 1 }, { sparse: true });

module.exports = mongoose.model("FarmingActivity", activitySchema);
module.exports.ACTIVITY_TYPES = ACTIVITY_TYPES;
module.exports.WATER_UNITS = WATER_UNITS;
module.exports.IRRIGATION_METHODS = IRRIGATION_METHODS;
module.exports.FERTILIZER_TYPES = FERTILIZER_TYPES;
module.exports.PESTICIDE_TYPES = PESTICIDE_TYPES;
module.exports.QUANTITY_UNITS = QUANTITY_UNITS;
module.exports.YIELD_UNITS = YIELD_UNITS;
module.exports.HARVEST_QUALITIES = HARVEST_QUALITIES;
