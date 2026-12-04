import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { API_BASE_URL } from "../config/api";
import "./FinanceDashboard.css";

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
const QUANTITY_UNITS = ["Kg", "Quintal", "Ton"];
const TRANSACTIONS_PER_PAGE = 20;

const formatCurrency = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDateInput = (dateVal) => {
  if (!dateVal) return new Date().toISOString().slice(0, 10);
  return new Date(dateVal).toISOString().slice(0, 10);
};

const formatDisplayDate = (dateVal) =>
  new Date(dateVal).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const getCropQuantities = (crop) =>
  crop.quantityByUnit ||
  (crop.quantityUnit
    ? { [crop.quantityUnit]: crop.totalQuantitySold }
    : {});

const emptyExpenseForm = () => ({
  category: "Seeds",
  description: "",
  amount: "",
  date: new Date().toISOString().slice(0, 10),
  paymentMethod: "Cash",
  cropId: "",
  cropName: "",
  notes: "",
});

const emptyRevenueForm = () => ({
  cropId: "",
  cropName: "",
  quantity: "",
  quantityUnit: "Quintal",
  pricePerUnit: "",
  saleDate: new Date().toISOString().slice(0, 10),
  buyerName: "",
  notes: "",
});

function PaginationControls({ pagination, onPageChange, label }) {
  if (!pagination || pagination.totalPages <= 1) return null;

  return (
    <div className="fin-pagination" aria-label={`${label} pagination`}>
      <span>
        {pagination.total} records · Page {pagination.page} of{" "}
        {pagination.totalPages}
      </span>
      <div className="fin-row-actions">
        <button
          type="button"
          className="fin-btn fin-btn--expense fin-btn--sm"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="fin-btn fin-btn--expense fin-btn--sm"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

function FinanceDashboard() {
  const [summary, setSummary] = useState({
    totalExpenses: 0,
    totalRevenue: 0,
    netProfit: 0,
    profitMargin: 0,
    expenseCount: 0,
    revenueCount: 0,
    status: "Break-even",
  });
  const [monthly, setMonthly] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [breakdown, setBreakdown] = useState([]);
  const [crops, setCrops] = useState([]);
  const [availableCrops, setAvailableCrops] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [revenues, setRevenues] = useState([]);
  const [expensePage, setExpensePage] = useState(1);
  const [revenuePage, setRevenuePage] = useState(1);
  const [expensePagination, setExpensePagination] = useState({
    total: 0,
    page: 1,
    limit: TRANSACTIONS_PER_PAGE,
    totalPages: 1,
  });
  const [revenuePagination, setRevenuePagination] = useState({
    total: 0,
    page: 1,
    limit: TRANSACTIONS_PER_PAGE,
    totalPages: 1,
  });

  const [activeTab, setActiveTab] = useState("recent");
  const [activeForm, setActiveForm] = useState(null); // "expense" | "revenue" | null
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [editingRevenueId, setEditingRevenueId] = useState(null);
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
  const [revenueForm, setRevenueForm] = useState(emptyRevenueForm);

  const [filters, setFilters] = useState({
    category: "",
    cropName: "",
    startDate: "",
    endDate: "",
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const getAuthHeaders = () => {
    const token = localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const loadFinanceData = useCallback(async () => {
    try {
      const headers = getAuthHeaders();

      const filterParams = {};
      if (filters.category) filterParams.category = filters.category;
      if (filters.cropName.trim()) filterParams.cropName = filters.cropName.trim();
      if (filters.startDate) filterParams.startDate = filters.startDate;
      if (filters.endDate) filterParams.endDate = filters.endDate;

      const revParams = {};
      if (filters.cropName.trim()) revParams.cropName = filters.cropName.trim();
      if (filters.startDate) revParams.startDate = filters.startDate;
      if (filters.endDate) revParams.endDate = filters.endDate;

      const [sumRes, monRes, catRes, cropRes, recRes, expRes, revRes, farmCropRes] =
        await Promise.all([
          axios.get(`${API_BASE_URL}/finance/summary`, { headers }),
          axios.get(`${API_BASE_URL}/finance/monthly`, {
            headers,
            params: { year },
          }),
          axios.get(`${API_BASE_URL}/finance/category-breakdown`, { headers }),
          axios.get(`${API_BASE_URL}/finance/crop-performance`, { headers }),
          axios.get(`${API_BASE_URL}/finance/recent-transactions`, {
            headers,
            params: { limit: 15 },
          }),
          axios.get(`${API_BASE_URL}/expenses`, {
            headers,
            params: {
              ...filterParams,
              page: expensePage,
              limit: TRANSACTIONS_PER_PAGE,
            },
          }),
          axios.get(`${API_BASE_URL}/revenues`, {
            headers,
            params: {
              ...revParams,
              page: revenuePage,
              limit: TRANSACTIONS_PER_PAGE,
            },
          }),
          axios.get(`${API_BASE_URL}/crops`, {
            headers,
            params: { page: 1, limit: 100 },
          }),
        ]);

      setSummary(sumRes.data.summary);
      setMonthly(monRes.data.monthly || []);
      setBreakdown(catRes.data.breakdown || []);
      setCrops(cropRes.data.crops || []);
      setAvailableCrops(farmCropRes.data.crops || []);
      setRecentTransactions(recRes.data.transactions || []);
      setExpenses(expRes.data.expenses || []);
      setRevenues(revRes.data.revenues || []);
      setExpensePagination(
        expRes.data.pagination || {
          total: expRes.data.expenses?.length || 0,
          page: expensePage,
          limit: TRANSACTIONS_PER_PAGE,
          totalPages: 1,
        }
      );
      setRevenuePagination(
        revRes.data.pagination || {
          total: revRes.data.revenues?.length || 0,
          page: revenuePage,
          limit: TRANSACTIONS_PER_PAGE,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load financial data. Please ensure you are logged in."
      );
    } finally {
      setLoading(false);
    }
  }, [year, filters, expensePage, revenuePage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFinanceData();
    });

    return () => {
      active = false;
    };
  }, [loadFinanceData]);

  const updateFilters = (key, value) => {
    setLoading(true);
    setError("");
    setExpensePage(1);
    setRevenuePage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const handleExpenseSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setLoading(true);
    setError("");
    setSuccessMsg("");
    try {
      const payload = {
        ...expenseForm,
        amount: Number(expenseForm.amount),
      };
      if (editingExpenseId) {
        await axios.put(`${API_BASE_URL}/expenses/${editingExpenseId}`, payload, {
          headers: getAuthHeaders(),
        });
        setSuccessMsg("Expense updated successfully.");
      } else {
        await axios.post(`${API_BASE_URL}/expenses`, payload, {
          headers: getAuthHeaders(),
        });
        setSuccessMsg("Expense added successfully.");
      }
      setExpenseForm(emptyExpenseForm());
      setEditingExpenseId(null);
      setActiveForm(null);
      await loadFinanceData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save expense.");
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleRevenueSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setLoading(true);
    setError("");
    setSuccessMsg("");
    try {
      const payload = {
        ...revenueForm,
        quantity: Number(revenueForm.quantity),
        pricePerUnit: Number(revenueForm.pricePerUnit),
      };
      if (editingRevenueId) {
        await axios.put(`${API_BASE_URL}/revenues/${editingRevenueId}`, payload, {
          headers: getAuthHeaders(),
        });
        setSuccessMsg("Revenue updated successfully.");
      } else {
        await axios.post(`${API_BASE_URL}/revenues`, payload, {
          headers: getAuthHeaders(),
        });
        setSuccessMsg("Revenue recorded successfully.");
      }
      setRevenueForm(emptyRevenueForm());
      setEditingRevenueId(null);
      setActiveForm(null);
      await loadFinanceData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save revenue.");
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  const handleDeleteExpense = async (id) => {
    if (!window.confirm("Delete this expense record?")) return;
    setLoading(true);
    setError("");
    try {
      await axios.delete(`${API_BASE_URL}/expenses/${id}`, {
        headers: getAuthHeaders(),
      });
      setSuccessMsg("Expense deleted.");
      await loadFinanceData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete expense.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRevenue = async (id) => {
    if (!window.confirm("Delete this revenue record?")) return;
    setLoading(true);
    setError("");
    try {
      await axios.delete(`${API_BASE_URL}/revenues/${id}`, {
        headers: getAuthHeaders(),
      });
      setSuccessMsg("Revenue deleted.");
      await loadFinanceData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete revenue.");
    } finally {
      setLoading(false);
    }
  };

  const changeExpensePage = (page) => {
    setLoading(true);
    setExpensePage(page);
  };

  const changeRevenuePage = (page) => {
    setLoading(true);
    setRevenuePage(page);
  };

  const startEditExpense = (exp) => {
    setEditingExpenseId(exp._id);
    setEditingRevenueId(null);
    setExpenseForm({
      category: exp.category,
      description: exp.description,
      amount: String(exp.amount),
      date: formatDateInput(exp.date),
      paymentMethod: exp.paymentMethod || "Cash",
      cropId: exp.cropId ? String(exp.cropId._id || exp.cropId) : "",
      cropName: exp.cropName || "",
      notes: exp.notes || "",
    });
    setActiveForm("expense");
  };

  const startEditRevenue = (rev) => {
    setEditingRevenueId(rev._id);
    setEditingExpenseId(null);
    setRevenueForm({
      cropId: rev.cropId ? String(rev.cropId._id || rev.cropId) : "",
      cropName: rev.cropName,
      quantity: String(rev.quantity),
      quantityUnit: rev.quantityUnit || "Quintal",
      pricePerUnit: String(rev.pricePerUnit),
      saleDate: formatDateInput(rev.saleDate),
      buyerName: rev.buyerName || "",
      notes: rev.notes || "",
    });
    setActiveForm("revenue");
  };

  const updateExpenseCrop = (cropId) => {
    const crop = availableCrops.find((item) => item._id === cropId);
    setExpenseForm((current) => ({
      ...current,
      cropId,
      cropName: crop ? crop.cropName : current.cropName,
    }));
  };

  const updateRevenueCrop = (cropId) => {
    const crop = availableCrops.find((item) => item._id === cropId);
    setRevenueForm((current) => ({
      ...current,
      cropId,
      cropName: crop ? crop.cropName : current.cropName,
    }));
  };

  const maxMonthlyValue = Math.max(
    1,
    ...monthly.map((m) => Math.max(m.revenue, m.expenses))
  );

  const calculatedRevenuePreview =
    (Number(revenueForm.quantity) || 0) *
    (Number(revenueForm.pricePerUnit) || 0);

  return (
    <div className="fin-page">
      <div className="fin-inner">
        <header className="fin-top">
          <div className="fin-title-group">
            <Link to="/dashboard" className="fin-back">
              ← Dashboard
            </Link>
            <h1 className="fin-brand">Expenses &amp; Profit/Loss</h1>
          </div>

          <div className="fin-actions">
            <Link to="/crops" className="fin-btn fin-btn--expense">
              Manage Crops
            </Link>
            <button
              type="button"
              className="fin-btn fin-btn--expense"
              onClick={() => {
                setEditingExpenseId(null);
                setExpenseForm(emptyExpenseForm());
                setActiveForm(activeForm === "expense" ? null : "expense");
              }}
            >
              + Add Expense
            </button>
            <button
              type="button"
              className="fin-btn fin-btn--primary"
              onClick={() => {
                setEditingRevenueId(null);
                setRevenueForm(emptyRevenueForm());
                setActiveForm(activeForm === "revenue" ? null : "revenue");
              }}
            >
              + Record Revenue
            </button>
          </div>
        </header>

        {error && <div className="fin-alert fin-alert--error">{error}</div>}
        {successMsg && (
          <div className="fin-alert fin-alert--success">{successMsg}</div>
        )}

        {/* Add/Edit Expense Form */}
        {activeForm === "expense" && (
          <section className="fin-panel">
            <div className="fin-panel-head">
              <h2>{editingExpenseId ? "Edit Expense" : "Add New Expense"}</h2>
            </div>
            <form onSubmit={handleExpenseSubmit}>
              <div className="fin-form-grid">
                <div className="fin-field">
                  <label htmlFor="exp-cat">Category</label>
                  <select
                    id="exp-cat"
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, category: e.target.value })
                    }
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-desc">Description</label>
                  <input
                    id="exp-desc"
                    type="text"
                    required
                    placeholder="e.g. Urea fertilizer bags"
                    value={expenseForm.description}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        description: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-amt">Amount (₹)</label>
                  <input
                    id="exp-amt"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={expenseForm.amount}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, amount: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-date">Date</label>
                  <input
                    id="exp-date"
                    type="date"
                    required
                    value={expenseForm.date}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, date: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-pay">Payment Method</label>
                  <select
                    id="exp-pay"
                    value={expenseForm.paymentMethod}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        paymentMethod: e.target.value,
                      })
                    }
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-crop-id">Link to managed crop (Optional)</label>
                  <select
                    id="exp-crop-id"
                    value={expenseForm.cropId}
                    onChange={(e) => updateExpenseCrop(e.target.value)}
                  >
                    <option value="">No linked crop</option>
                    {expenseForm.cropId &&
                      !availableCrops.some((crop) => crop._id === expenseForm.cropId) && (
                        <option value={expenseForm.cropId}>
                          Existing linked crop
                        </option>
                      )}
                    {availableCrops.map((crop) => (
                      <option key={crop._id} value={crop._id}>
                        {crop.cropName} · {crop.season} · {crop.status}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fin-field">
                  <label htmlFor="exp-crop">Crop name (Optional)</label>
                  <input
                    id="exp-crop"
                    type="text"
                    placeholder="Optional name when not linking a crop"
                    value={expenseForm.cropName}
                    disabled={Boolean(expenseForm.cropId)}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, cropName: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field fin-field--full">
                  <label htmlFor="exp-notes">Notes (Optional)</label>
                  <input
                    id="exp-notes"
                    type="text"
                    placeholder="Additional details..."
                    value={expenseForm.notes}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, notes: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="fin-form-footer">
                <button
                  type="button"
                  className="fin-btn fin-btn--expense"
                  onClick={() => {
                    setActiveForm(null);
                    setEditingExpenseId(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fin-btn fin-btn--primary"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving..."
                    : editingExpenseId
                    ? "Update Expense"
                    : "Save Expense"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Add/Edit Revenue Form */}
        {activeForm === "revenue" && (
          <section className="fin-panel">
            <div className="fin-panel-head">
              <h2>
                {editingRevenueId ? "Edit Crop Revenue" : "Record Crop Revenue"}
              </h2>
            </div>
            <form onSubmit={handleRevenueSubmit}>
              <div className="fin-form-grid">
                <div className="fin-field">
                  <label htmlFor="rev-crop-id">Link to managed crop (Optional)</label>
                  <select
                    id="rev-crop-id"
                    value={revenueForm.cropId}
                    onChange={(e) => updateRevenueCrop(e.target.value)}
                  >
                    <option value="">No linked crop</option>
                    {revenueForm.cropId &&
                      !availableCrops.some((crop) => crop._id === revenueForm.cropId) && (
                        <option value={revenueForm.cropId}>
                          Existing linked crop
                        </option>
                      )}
                    {availableCrops.map((crop) => (
                      <option key={crop._id} value={crop._id}>
                        {crop.cropName} · {crop.season} · {crop.status}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-crop">Crop Name</label>
                  <input
                    id="rev-crop"
                    type="text"
                    required={!revenueForm.cropId}
                    disabled={Boolean(revenueForm.cropId)}
                    placeholder="Select a crop or enter a name"
                    value={revenueForm.cropName}
                    onChange={(e) =>
                      setRevenueForm({ ...revenueForm, cropName: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-qty">Quantity</label>
                  <input
                    id="rev-qty"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={revenueForm.quantity}
                    onChange={(e) =>
                      setRevenueForm({ ...revenueForm, quantity: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-unit">Unit</label>
                  <select
                    id="rev-unit"
                    value={revenueForm.quantityUnit}
                    onChange={(e) =>
                      setRevenueForm({
                        ...revenueForm,
                        quantityUnit: e.target.value,
                      })
                    }
                  >
                    {QUANTITY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-price">Price Per Unit (₹)</label>
                  <input
                    id="rev-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={revenueForm.pricePerUnit}
                    onChange={(e) =>
                      setRevenueForm({
                        ...revenueForm,
                        pricePerUnit: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-date">Sale Date</label>
                  <input
                    id="rev-date"
                    type="date"
                    required
                    value={revenueForm.saleDate}
                    onChange={(e) =>
                      setRevenueForm({ ...revenueForm, saleDate: e.target.value })
                    }
                  />
                </div>

                <div className="fin-field">
                  <label htmlFor="rev-buyer">Buyer Name (Optional)</label>
                  <input
                    id="rev-buyer"
                    type="text"
                    placeholder="e.g. Local Mandi"
                    value={revenueForm.buyerName}
                    onChange={(e) =>
                      setRevenueForm({
                        ...revenueForm,
                        buyerName: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="fin-field fin-field--full">
                  <label htmlFor="rev-notes">Notes (Optional)</label>
                  <input
                    id="rev-notes"
                    type="text"
                    placeholder="Additional details..."
                    value={revenueForm.notes}
                    onChange={(e) =>
                      setRevenueForm({ ...revenueForm, notes: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="fin-total-preview">
                <span>Calculated Total Revenue</span>
                <span>{formatCurrency(calculatedRevenuePreview)}</span>
              </div>

              <div className="fin-form-footer">
                <button
                  type="button"
                  className="fin-btn fin-btn--expense"
                  onClick={() => {
                    setActiveForm(null);
                    setEditingRevenueId(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fin-btn fin-btn--primary"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving..."
                    : editingRevenueId
                    ? "Update Revenue"
                    : "Save Revenue"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* KPI Cards */}
        <section className="fin-kpi-grid" aria-label="Financial Summary">
          <div className="fin-kpi fin-kpi--hero">
            <p className="fin-kpi-label">Net Profit / Loss</p>
            <p className="fin-kpi-value">{formatCurrency(summary.netProfit)}</p>
            <p className="fin-kpi-sub">Status: {summary.status}</p>
          </div>

          <div className="fin-kpi">
            <p className="fin-kpi-label">Total Revenue</p>
            <p className="fin-kpi-value fin-positive">
              {formatCurrency(summary.totalRevenue)}
            </p>
            <p className="fin-kpi-sub">{summary.revenueCount} sales recorded</p>
          </div>

          <div className="fin-kpi">
            <p className="fin-kpi-label">Total Expenses</p>
            <p className="fin-kpi-value fin-negative">
              {formatCurrency(summary.totalExpenses)}
            </p>
            <p className="fin-kpi-sub">{summary.expenseCount} expenses logged</p>
          </div>

          <div className="fin-kpi">
            <p className="fin-kpi-label">Profit Margin</p>
            <p className="fin-kpi-value">{summary.profitMargin}%</p>
            <p className="fin-kpi-sub">Net profit / Total revenue</p>
          </div>
        </section>

        {/* Charts */}
        <section className="fin-two-col">
          <div className="fin-panel" style={{ marginBottom: 0 }}>
            <div className="fin-panel-head">
              <h2>Monthly Revenue vs Expenses ({year})</h2>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div className="fin-chart-legend">
                  <span>
                    <span className="fin-dot fin-dot--rev" />
                    Revenue
                  </span>
                  <span>
                    <span className="fin-dot fin-dot--exp" />
                    Expenses
                  </span>
                </div>
                <select
                  aria-label="Select year"
                  value={year}
                  onChange={(e) => {
                    setLoading(true);
                    setYear(Number(e.target.value));
                  }}
                  style={{
                    padding: "6px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                  }}
                >
                  {[year - 1, year, year + 1].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="fin-bars-wrap">
              {monthly.map((m) => (
                <div
                  className="fin-bar-col"
                  key={m.month}
                  title={`${m.monthName}: Rev ${formatCurrency(m.revenue)} | Exp ${formatCurrency(m.expenses)}`}
                >
                  <div className="fin-bar-pair">
                    <div
                      className="fin-bar fin-bar--rev"
                      style={{
                        height: `${Math.round((m.revenue / maxMonthlyValue) * 100)}%`,
                      }}
                    />
                    <div
                      className="fin-bar fin-bar--exp"
                      style={{
                        height: `${Math.round((m.expenses / maxMonthlyValue) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="fin-bar-label">{m.monthName}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="fin-panel" style={{ marginBottom: 0 }}>
            <div className="fin-panel-head">
              <h2>Expense Breakdown</h2>
            </div>

            {breakdown.length === 0 ? (
              <p className="fin-empty">No expenses logged yet.</p>
            ) : (
              <div className="fin-cat-list">
                {breakdown.map((item) => (
                  <div className="fin-cat-row" key={item.category}>
                    <div className="fin-cat-meta">
                      <span>{item.category}</span>
                      <span>
                        {formatCurrency(item.totalAmount)} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="fin-cat-track">
                      <div
                        className="fin-cat-fill"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Crop-Wise Performance */}
        <section className="fin-panel">
          <div className="fin-panel-head">
            <h2>Crop-Wise Profit &amp; Loss</h2>
          </div>

          {crops.length === 0 ? (
            <p className="fin-empty">
              Add crop names to your expenses and revenues to compare crop
              profitability.
            </p>
          ) : (
            <div className="fin-table-wrap">
              <table className="fin-table">
                <thead>
                  <tr>
                    <th>Crop</th>
                    <th>Expenses</th>
                    <th>Revenue</th>
                    <th>Net Profit / Loss</th>
                    <th>Margin</th>
                    <th>Qty Sold (by unit)</th>
                  </tr>
                </thead>
                <tbody>
                  {crops.map((c) => (
                    <tr key={c.cropId || c.cropName}>
                      <td>
                        <strong>{c.cropName}</strong>
                      </td>
                      <td>{formatCurrency(c.totalExpenses)}</td>
                      <td>{formatCurrency(c.totalRevenue)}</td>
                      <td
                        className={
                          c.netProfit >= 0 ? "fin-positive" : "fin-negative"
                        }
                      >
                        <strong>{formatCurrency(c.netProfit)}</strong>
                      </td>
                      <td>{c.profitMargin}%</td>
                      <td>
                        {Object.entries(getCropQuantities(c)).length > 0
                          ? Object.entries(getCropQuantities(c)).map(
                              ([unit, quantity]) => (
                              <div key={unit}>
                                {quantity} {unit}
                              </div>
                              )
                            )
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Transactions & Management */}
        <section className="fin-panel">
          <div className="fin-panel-head">
            <h2>Transactions</h2>
            <div className="fin-tabs">
              <button
                type="button"
                className={`fin-tab ${activeTab === "recent" ? "is-active" : ""}`}
                onClick={() => setActiveTab("recent")}
              >
                Recent ({recentTransactions.length})
              </button>
              <button
                type="button"
                className={`fin-tab ${activeTab === "expenses" ? "is-active" : ""}`}
                onClick={() => setActiveTab("expenses")}
              >
                Expenses ({expensePagination.total})
              </button>
              <button
                type="button"
                className={`fin-tab ${activeTab === "revenues" ? "is-active" : ""}`}
                onClick={() => setActiveTab("revenues")}
              >
                Revenues ({revenuePagination.total})
              </button>
            </div>
          </div>

          {activeTab !== "recent" && (
            <div className="fin-filters">
              {activeTab === "expenses" && (
                <select
                  aria-label="Filter by category"
                  value={filters.category}
                  onChange={(e) => updateFilters("category", e.target.value)}
                >
                  <option value="">All Categories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                placeholder="Filter by crop..."
                value={filters.cropName}
                onChange={(e) => updateFilters("cropName", e.target.value)}
              />
              <input
                type="date"
                aria-label="Start date"
                value={filters.startDate}
                onChange={(e) => updateFilters("startDate", e.target.value)}
              />
              <input
                type="date"
                aria-label="End date"
                value={filters.endDate}
                onChange={(e) => updateFilters("endDate", e.target.value)}
              />
              <button
                type="button"
                className="fin-btn fin-btn--expense fin-btn--sm"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setExpensePage(1);
                  setRevenuePage(1);
                  setFilters({
                    category: "",
                    cropName: "",
                    startDate: "",
                    endDate: "",
                  });
                }}
              >
                Clear
              </button>
            </div>
          )}

          {loading ? (
            <p className="fin-empty">Loading financial records...</p>
          ) : activeTab === "recent" ? (
            recentTransactions.length === 0 ? (
              <p className="fin-empty">No transactions recorded yet.</p>
            ) : (
              <div className="fin-table-wrap">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Details</th>
                      <th>Crop</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTransactions.map((t) => (
                      <tr key={`${t.type}-${t._id}`}>
                        <td>{formatDisplayDate(t.date)}</td>
                        <td>
                          <span className={`fin-badge fin-badge--${t.type}`}>
                            {t.type === "revenue" ? "Revenue" : t.category}
                          </span>
                        </td>
                        <td>{t.title}</td>
                        <td>{t.cropName || "—"}</td>
                        <td
                          className={
                            t.type === "revenue" ? "fin-positive" : "fin-negative"
                          }
                        >
                          <strong>
                            {t.type === "revenue" ? "+" : "-"}
                            {formatCurrency(t.amount)}
                          </strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeTab === "expenses" ? (
            expenses.length === 0 ? (
              <p className="fin-empty">No matching expenses found.</p>
            ) : (
              <div className="fin-table-wrap">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Category</th>
                      <th>Description</th>
                      <th>Crop</th>
                      <th>Payment</th>
                      <th>Amount</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map((exp) => (
                      <tr key={exp._id}>
                        <td>{formatDisplayDate(exp.date)}</td>
                        <td>
                          <span className="fin-badge fin-badge--expense">
                            {exp.category}
                          </span>
                        </td>
                        <td>{exp.description}</td>
                        <td>{exp.cropName || "—"}</td>
                        <td>{exp.paymentMethod}</td>
                        <td className="fin-negative">
                          <strong>{formatCurrency(exp.amount)}</strong>
                        </td>
                        <td>
                          <div className="fin-row-actions">
                            <button
                              type="button"
                              className="fin-btn fin-btn--edit fin-btn--sm"
                              onClick={() => startEditExpense(exp)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="fin-btn fin-btn--danger fin-btn--sm"
                              onClick={() => handleDeleteExpense(exp._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : revenues.length === 0 ? (
            <p className="fin-empty">No matching revenue records found.</p>
          ) : (
            <div className="fin-table-wrap">
              <table className="fin-table">
                <thead>
                  <tr>
                    <th>Sale Date</th>
                    <th>Crop</th>
                    <th>Quantity</th>
                    <th>Price/Unit</th>
                    <th>Buyer</th>
                    <th>Total</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {revenues.map((rev) => (
                    <tr key={rev._id}>
                      <td>{formatDisplayDate(rev.saleDate)}</td>
                      <td>
                        <strong>{rev.cropName}</strong>
                      </td>
                      <td>
                        {rev.quantity} {rev.quantityUnit}
                      </td>
                      <td>{formatCurrency(rev.pricePerUnit)}</td>
                      <td>{rev.buyerName || "—"}</td>
                      <td className="fin-positive">
                        <strong>{formatCurrency(rev.totalAmount)}</strong>
                      </td>
                      <td>
                        <div className="fin-row-actions">
                          <button
                            type="button"
                            className="fin-btn fin-btn--edit fin-btn--sm"
                            onClick={() => startEditRevenue(rev)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="fin-btn fin-btn--danger fin-btn--sm"
                            onClick={() => handleDeleteRevenue(rev._id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && activeTab === "expenses" && (
            <PaginationControls
              pagination={expensePagination}
              onPageChange={changeExpensePage}
              label="Expense"
            />
          )}
          {!loading && activeTab === "revenues" && (
            <PaginationControls
              pagination={revenuePagination}
              onPageChange={changeRevenuePage}
              label="Revenue"
            />
          )}
        </section>
      </div>
    </div>
  );
}

export default FinanceDashboard;
