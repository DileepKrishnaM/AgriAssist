const mongoose = require("mongoose");

const EXPENSE_CATEGORIES = [
    "Seeds",
    "Fertilizers",
    "Pesticides",
    "Labor",
    "Irrigation",
    "Equipment",
    "Transportation",
    "Machinery",
    "Other",
];

const PAYMENT_METHODS = ["Cash", "UPI", "Bank Transfer", "Other"];

const expenseSchema = new mongoose.Schema(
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
        farmingActivityId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "FarmingActivity",
            default: null,
        },
        cropName: {
            type: String,
            trim: true,
            default: "",
            maxlength: 120,
        },
        category: {
            type: String,
            enum: EXPENSE_CATEGORIES,
            required: true,
        },
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 300,
        },
        amount: {
            type: Number,
            required: true,
            validate: {
                validator: (val) => typeof val === "number" && Number.isFinite(val) && val > 0,
                message: "Amount must be greater than zero",
            },
        },
        date: {
            type: Date,
            required: true,
        },
        paymentMethod: {
            type: String,
            enum: PAYMENT_METHODS,
            default: "Cash",
            required: true,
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

expenseSchema.index({ userId: 1, date: -1 });
expenseSchema.index({ userId: 1, category: 1 });
expenseSchema.index({ userId: 1, cropId: 1 });
expenseSchema.index({ userId: 1, farmingActivityId: 1 }, { sparse: true });

module.exports = mongoose.model("Expense", expenseSchema);
module.exports.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
