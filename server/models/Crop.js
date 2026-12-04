const mongoose = require("mongoose");

const CROP_SEASONS = ["Kharif", "Rabi", "Zaid", "Perennial", "Other"];
const CROP_STAGES = [
    "Planned",
    "Land Preparation",
    "Sowing",
    "Germination",
    "Vegetative",
    "Flowering",
    "Fruiting",
    "Maturity",
    "Harvested",
    "Failed",
];
const CROP_STATUSES = ["Active", "Completed", "Failed", "Archived"];
const AREA_UNITS = ["Acre", "Hectare", "Cent"];
const YIELD_UNITS = ["Kg", "Quintal", "Ton"];

const lifecycleEntrySchema = new mongoose.Schema(
    {
        eventType: {
            type: String,
            enum: ["created", "stage_changed", "status_changed", "updated"],
            required: true,
        },
        currentStage: {
            type: String,
            enum: CROP_STAGES,
            required: true,
        },
        status: {
            type: String,
            enum: CROP_STATUSES,
            required: true,
        },
        date: {
            type: Date,
            required: true,
            default: Date.now,
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
    },
    { _id: true }
);

const cropSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        cropName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        cropType: {
            type: String,
            trim: true,
            maxlength: 80,
            default: "",
        },
        variety: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "",
        },
        season: {
            type: String,
            enum: CROP_SEASONS,
            default: "Other",
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: "",
        },
        landArea: {
            type: Number,
            required: true,
            validate: {
                validator: (value) =>
                    typeof value === "number" &&
                    Number.isFinite(value) &&
                    value > 0,
                message: "Land area must be greater than zero",
            },
        },
        areaUnit: {
            type: String,
            enum: AREA_UNITS,
            required: true,
            default: "Acre",
        },
        location: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        soilType: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },
        irrigationType: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },
        sowingDate: {
            type: Date,
            required: true,
        },
        expectedHarvestDate: {
            type: Date,
            default: null,
            validate: {
                validator(value) {
                    return (
                        !value ||
                        !this.sowingDate ||
                        value >= this.sowingDate
                    );
                },
                message: "Expected harvest date cannot be before sowing date",
            },
        },
        actualHarvestDate: {
            type: Date,
            default: null,
            validate: {
                validator(value) {
                    return (
                        !value ||
                        !this.sowingDate ||
                        value >= this.sowingDate
                    );
                },
                message: "Actual harvest date cannot be before sowing date",
            },
        },
        currentStage: {
            type: String,
            enum: CROP_STAGES,
            default: "Planned",
            required: true,
        },
        status: {
            type: String,
            enum: CROP_STATUSES,
            default: "Active",
            required: true,
        },
        estimatedYield: {
            type: Number,
            default: null,
            validate: {
                validator: (value) =>
                    value === null ||
                    value === undefined ||
                    (typeof value === "number" &&
                        Number.isFinite(value) &&
                        value > 0),
                message: "Estimated yield must be greater than zero",
            },
        },
        yieldUnit: {
            type: String,
            enum: YIELD_UNITS,
            default: null,
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        lifecycleHistory: {
            type: [lifecycleEntrySchema],
            default: [],
        },
    },
    { timestamps: true }
);

cropSchema.pre("validate", function validateLifecycle() {
    if (
        (this.status === "Completed" || this.currentStage === "Harvested") &&
        this.currentStage !== "Harvested"
    ) {
        this.invalidate(
            "currentStage",
            "Completed crops must have the Harvested stage"
        );
    }

    if (this.currentStage === "Harvested" && !this.actualHarvestDate) {
        this.invalidate(
            "actualHarvestDate",
            "Actual harvest date is required for harvested crops"
        );
    }
    if (
        this.currentStage === "Harvested" &&
        !["Completed", "Archived"].includes(this.status)
    ) {
        this.invalidate(
            "status",
            "Harvested crops must have Completed or Archived status"
        );
    }

    if (
        this.currentStage === "Failed" &&
        !["Failed", "Archived"].includes(this.status)
    ) {
        this.invalidate("status", "Failed crops must have Failed status");
    }

    if (this.status === "Failed" && this.currentStage !== "Failed") {
        this.invalidate("currentStage", "Failed status requires Failed stage");
    }

    if (
        this.status === "Archived" &&
        !["Harvested", "Failed"].includes(this.currentStage)
    ) {
        this.invalidate(
            "status",
            "Only completed or failed crops can be archived"
        );
    }
});

cropSchema.index({ userId: 1, status: 1, sowingDate: -1 });
cropSchema.index({ userId: 1, expectedHarvestDate: 1 });
cropSchema.index({ userId: 1, cropName: 1 });

module.exports = mongoose.model("Crop", cropSchema);
module.exports.CROP_SEASONS = CROP_SEASONS;
module.exports.CROP_STAGES = CROP_STAGES;
module.exports.CROP_STATUSES = CROP_STATUSES;
module.exports.AREA_UNITS = AREA_UNITS;
module.exports.YIELD_UNITS = YIELD_UNITS;
