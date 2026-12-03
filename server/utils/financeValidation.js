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
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }
  if (typeof value !== "string" || !value.trim()) return null;

  const str = value.trim();
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:([Zz])|([+-])(\d{2}):?(\d{2}))?)?$/.exec(
      str,
    );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) {
    return null;
  }

  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6] || 0);
    if (hour > 23 || minute > 59 || second > 59) return null;
  }

  if (match[10] !== undefined) {
    const offsetHour = Number(match[10]);
    const offsetMinute = Number(match[11]);
    if (
      offsetMinute > 59 ||
      offsetHour > 14 ||
      (offsetHour === 14 && offsetMinute !== 0)
    ) {
      return null;
    }
  }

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
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
  return { page, limit, skip: (page - 1) * limit };
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
