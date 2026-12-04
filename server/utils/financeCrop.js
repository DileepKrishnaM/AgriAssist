const Crop = require("../models/Crop");
const { isValidObjectId } = require("./financeValidation");

const resolveOwnedCrop = async (rawCropId, userId) => {
    if (rawCropId === undefined) {
        return { provided: false, crop: null };
    }
    if (rawCropId === null || rawCropId === "") {
        return { provided: true, crop: null };
    }
    if (typeof rawCropId !== "string" || !isValidObjectId(rawCropId)) {
        return {
            provided: true,
            error: { status: 400, message: "Invalid cropId" },
        };
    }

    const crop = await Crop.findOne({ _id: rawCropId, userId });
    if (!crop) {
        return {
            provided: true,
            error: { status: 404, message: "Crop not found" },
        };
    }
    return { provided: true, crop };
};

module.exports = { resolveOwnedCrop };
