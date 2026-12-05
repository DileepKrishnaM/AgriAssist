const Revenue = require("../models/Revenue");
const Crop = require("../models/Crop");
const { QUANTITY_UNITS } = require("../models/Revenue");
const {
    isValidObjectId,
    parsePositiveNumber,
    parseValidDate,
    parsePagination,
    escapeRegex,
    buildDateRangeFilter,
} = require("../utils/financeValidation");
const { resolveOwnedCrop } = require("../utils/financeCrop");

// POST /api/revenues
const createRevenue = async (req, res) => {
    try {
        const {
            cropId,
            cropName,
            quantity,
            quantityUnit,
            pricePerUnit,
            saleDate,
            buyerName,
            notes,
        } = req.body || {};

        const parsedQuantity = parsePositiveNumber(quantity);
        if (parsedQuantity === null) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a number greater than zero",
            });
        }

        if (!quantityUnit || !QUANTITY_UNITS.includes(quantityUnit)) {
            return res.status(400).json({
                success: false,
                message: `Invalid quantityUnit. Allowed: ${QUANTITY_UNITS.join(", ")}`,
            });
        }

        const parsedPrice = parsePositiveNumber(pricePerUnit);
        if (parsedPrice === null) {
            return res.status(400).json({
                success: false,
                message: "Price per unit must be a number greater than zero",
            });
        }

        const parsedDate = parseValidDate(saleDate);
        if (!parsedDate) {
            return res.status(400).json({
                success: false,
                message: "Valid sale date is required",
            });
        }

        const cropSelection = await resolveOwnedCrop(cropId, req.user._id);
        if (cropSelection.error) {
            return res.status(cropSelection.error.status).json({
                success: false,
                message: cropSelection.error.message,
            });
        }
        const resolvedCropName = cropSelection.crop
            ? cropSelection.crop.cropName
            : cropName;
        if (typeof resolvedCropName !== "string" || !resolvedCropName.trim()) {
            return res.status(400).json({
                success: false,
                message: "Crop name is required",
            });
        }

        // Always compute totalAmount server-side, never trust client totalAmount
        const calculatedTotal =
            Math.round(parsedQuantity * parsedPrice * 100) / 100;

        const revenue = await Revenue.create({
            userId: req.user._id,
            cropId: cropSelection.crop?._id || null,
            cropName: resolvedCropName.trim(),
            quantity: parsedQuantity,
            quantityUnit,
            pricePerUnit: Math.round(parsedPrice * 100) / 100,
            totalAmount: calculatedTotal,
            saleDate: parsedDate,
            buyerName: typeof buyerName === "string" ? buyerName.trim() : "",
            notes: typeof notes === "string" ? notes.trim() : "",
        });

        return res.status(201).json({
            success: true,
            message: "Revenue recorded successfully",
            revenue,
        });
    } catch (error) {
        console.error("Create Revenue Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to record revenue",
        });
    }
};

// GET /api/revenues
const getRevenues = async (req, res) => {
    try {
        const {
            cropId,
            cropName,
            startDate,
            endDate,
            sortBy,
            sortOrder,
        } = req.query;

        const filter = { userId: req.user._id };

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

        const { range: dateRange, error: dateError } = buildDateRangeFilter(
            startDate,
            endDate
        );
        if (dateError) {
            return res.status(400).json({ success: false, message: dateError });
        }
        if (dateRange) {
            filter.saleDate = dateRange;
        }

        const allowedSortFields = {
            saleDate: "saleDate",
            date: "saleDate",
            totalAmount: "totalAmount",
            amount: "totalAmount",
            quantity: "quantity",
        };
        const sortField = allowedSortFields[sortBy] || "saleDate";
        const order = sortOrder === "asc" ? 1 : -1;

        const { page, limit, skip } = parsePagination(req.query);

        const [revenues, total] = await Promise.all([
            Revenue.find(filter)
                .sort({ [sortField]: order, createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Revenue.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            revenues,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit) || 1,
            },
        });
    } catch (error) {
        console.error("Get Revenues Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch revenues",
        });
    }
};

// GET /api/revenues/:id
const getRevenueById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid revenue ID",
            });
        }

        const revenue = await Revenue.findById(id);
        if (!revenue) {
            return res.status(404).json({
                success: false,
                message: "Revenue record not found",
            });
        }

        if (revenue.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own revenue records.",
            });
        }

        return res.status(200).json({
            success: true,
            revenue,
        });
    } catch (error) {
        console.error("Get Revenue By ID Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch revenue record",
        });
    }
};

// PUT /api/revenues/:id
const updateRevenue = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid revenue ID",
            });
        }

        const revenue = await Revenue.findById(id);
        if (!revenue) {
            return res.status(404).json({
                success: false,
                message: "Revenue record not found",
            });
        }

        if (revenue.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only update your own revenue records.",
            });
        }

        const {
            cropId,
            cropName,
            quantity,
            quantityUnit,
            pricePerUnit,
            saleDate,
            buyerName,
            notes,
        } = req.body || {};

        if (quantity !== undefined) {
            const parsedQuantity = parsePositiveNumber(quantity);
            if (parsedQuantity === null) {
                return res.status(400).json({
                    success: false,
                    message: "Quantity must be a number greater than zero",
                });
            }
            revenue.quantity = parsedQuantity;
        }

        if (quantityUnit !== undefined) {
            if (!QUANTITY_UNITS.includes(quantityUnit)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid quantityUnit. Allowed: ${QUANTITY_UNITS.join(", ")}`,
                });
            }
            revenue.quantityUnit = quantityUnit;
        }

        if (pricePerUnit !== undefined) {
            const parsedPrice = parsePositiveNumber(pricePerUnit);
            if (parsedPrice === null) {
                return res.status(400).json({
                    success: false,
                    message: "Price per unit must be a number greater than zero",
                });
            }
            revenue.pricePerUnit = Math.round(parsedPrice * 100) / 100;
        }

        if (saleDate !== undefined) {
            const parsedDate = parseValidDate(saleDate);
            if (!parsedDate) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid sale date",
                });
            }
            revenue.saleDate = parsedDate;
        }

        if (cropId !== undefined) {
            const cropSelection = await resolveOwnedCrop(cropId, req.user._id);
            if (cropSelection.error) {
                return res.status(cropSelection.error.status).json({
                    success: false,
                    message: cropSelection.error.message,
                });
            }
            revenue.cropId = cropSelection.crop?._id || null;
            if (cropSelection.crop) revenue.cropName = cropSelection.crop.cropName;
            else if (cropName !== undefined) {
                if (typeof cropName !== "string" || !cropName.trim()) {
                    return res.status(400).json({
                        success: false,
                        message: "Crop name cannot be empty",
                    });
                }
                revenue.cropName = cropName.trim();
            } else {
                revenue.cropName = "";
            }
        } else if (revenue.cropId) {
            const crop = await Crop.findOne({
                _id: revenue.cropId,
                userId: req.user._id,
            });
            if (crop) revenue.cropName = crop.cropName;
        } else if (cropName !== undefined) {
            if (typeof cropName !== "string" || !cropName.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Crop name cannot be empty",
                });
            }
            revenue.cropName = cropName.trim();
        }

        if (buyerName !== undefined) {
            revenue.buyerName = typeof buyerName === "string" ? buyerName.trim() : "";
        }

        if (notes !== undefined) {
            revenue.notes = typeof notes === "string" ? notes.trim() : "";
        }

        // Recalculate totalAmount server-side
        revenue.totalAmount =
            Math.round(revenue.quantity * revenue.pricePerUnit * 100) / 100;

        const updatedRevenue = await revenue.save();

        return res.status(200).json({
            success: true,
            message: "Revenue updated successfully",
            revenue: updatedRevenue,
        });
    } catch (error) {
        console.error("Update Revenue Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update revenue record",
        });
    }
};

// DELETE /api/revenues/:id
const deleteRevenue = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid revenue ID",
            });
        }

        const revenue = await Revenue.findById(id);
        if (!revenue) {
            return res.status(404).json({
                success: false,
                message: "Revenue record not found",
            });
        }

        if (revenue.userId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only delete your own revenue records.",
            });
        }

        await Revenue.findByIdAndDelete(id);

        return res.status(200).json({
            success: true,
            message: "Revenue deleted successfully",
        });
    } catch (error) {
        console.error("Delete Revenue Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete revenue record",
        });
    }
};

module.exports = {
    createRevenue,
    getRevenues,
    getRevenueById,
    updateRevenue,
    deleteRevenue,
};
