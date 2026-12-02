const mongoose = require("mongoose");

const isValidObjectId = (id) =>
    typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

const parsePositiveNumber = (value) => {
    if (value === undefined || value === null || value === "") return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num;
};

const parseNonNegativeNumber = (value) => {
    if (value === undefined || value === null || value === "") return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return null;
    return num;
};

const parseValidDate = (value, { endOfDayIfDateOnly = false } = {}) => {
    if (!value) return null;
    const str = String(value).trim();
    const date = new Date(str);
    if (Number.isNaN(date.getTime())) return null;
    if (endOfDayIfDateOnly && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
        date.setUTCHours(23, 59, 59, 999);
    }
    return date;
};

const parsePagination = (query) => {
    const rawPage = Number.parseInt(query.page, 10);
    const rawLimit = Number.parseInt(query.limit, 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit =
        Number.isFinite(rawLimit) && rawLimit > 0
            ? Math.min(rawLimit, 100)
            : 20;
    return { page, limit, skip: (page - 1) * limit };
};

const escapeRegex = (str) =>
    String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildDateRangeFilter = (startDateRaw, endDateRaw) => {
    const range = {};
    if (startDateRaw) {
        const start = parseValidDate(startDateRaw);
        if (!start) {
            return { error: "Invalid startDate format" };
        }
        range.$gte = start;
    }
    if (endDateRaw) {
        const end = parseValidDate(endDateRaw, { endOfDayIfDateOnly: true });
        if (!end) {
            return { error: "Invalid endDate format" };
        }
        range.$lte = end;
    }
    if (range.$gte && range.$lte && range.$gte > range.$lte) {
        return { error: "startDate cannot be after endDate" };
    }
    return { range: Object.keys(range).length > 0 ? range : null };
};

module.exports = {
    isValidObjectId,
    parsePositiveNumber,
    parseNonNegativeNumber,
    parseValidDate,
    parsePagination,
    escapeRegex,
    buildDateRangeFilter,
};
