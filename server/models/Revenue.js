const mongoose = require("mongoose");

const QUANTITY_UNITS = ["Kg", "Quintal", "Ton"];

const revenueSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        cropId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Crop",
            default: null,
        },
        cropName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        quantity: {
            type: Number,
            required: true,
            validate: {
                validator: (val) => typeof val === "number" && Number.isFinite(val) && val > 0,
                message: "Quantity must be greater than zero",
            },
        },
        quantityUnit: {
            type: String,
            enum: QUANTITY_UNITS,
            required: true,
        },
        pricePerUnit: {
            type: Number,
            required: true,
            validate: {
                validator: (val) => typeof val === "number" && Number.isFinite(val) && val > 0,
                message: "Price per unit must be greater than zero",
            },
        },
        totalAmount: {
            type: Number,
            required: true,
        },
        saleDate: {
            type: Date,
            required: true,
        },
        buyerName: {
            type: String,
            trim: true,
            default: "",
            maxlength: 120,
        },
        notes: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000,
        },
    },
    {
        timestamps: true,
    }
);

revenueSchema.pre("validate", function () {
    if (
        typeof this.quantity === "number" &&
        typeof this.pricePerUnit === "number" &&
        Number.isFinite(this.quantity) &&
        Number.isFinite(this.pricePerUnit)
    ) {
        this.totalAmount = Math.round(this.quantity * this.pricePerUnit * 100) / 100;
    }
});

revenueSchema.index({ userId: 1, saleDate: -1 });
revenueSchema.index({ userId: 1, cropId: 1 });
revenueSchema.index({ userId: 1, cropName: 1 });

module.exports = mongoose.model("Revenue", revenueSchema);
module.exports.QUANTITY_UNITS = QUANTITY_UNITS;
