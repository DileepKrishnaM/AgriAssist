import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { API_BASE_URL } from "../config/api";
import "./FarmingActivities.css";

const PAGE_SIZE = 12;
const ACTIVITY_TYPES = ["Irrigation", "Fertilizer", "Pesticide", "Harvesting"];
const WATER_UNITS = ["Litres", "Kilolitres", "Cubic Metres"];
const IRRIGATION_METHODS = ["Drip", "Sprinkler", "Flood", "Manual", "Other"];
const FERTILIZER_TYPES = ["Organic", "Chemical", "Biofertilizer", "Other"];
const PESTICIDE_TYPES = ["Insecticide", "Herbicide", "Fungicide", "Other"];
const QUANTITY_UNITS = ["Kg", "Gram", "Litre", "Millilitre"];
const YIELD_UNITS = ["Kg", "Quintal", "Ton"];
const HARVEST_QUALITIES = ["Excellent", "Good", "Average", "Poor"];

const authConfig = () => {
  const token = localStorage.getItem("token");
  return {
    withCredentials: false,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };
};

const today = () => new Date().toISOString().slice(0, 10);
const displayDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const currency = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const emptyForm = () => ({
  cropId: "",
  activityType: "Irrigation",
  title: "",
  description: "",
  activityDate: today(),
  notes: "",
  cost: "",
  addToFinance: false,
  waterQuantity: "",
  waterUnit: "Litres",
  irrigationMethod: "Drip",
  durationMinutes: "",
  fertilizerName: "",
  fertilizerType: "Organic",
  quantity: "",
  quantityUnit: "Kg",
  applicationMethod: "",
  pesticideName: "",
  pesticideType: "Insecticide",
  targetPestOrDisease: "",
  safetyNotes: "",
  harvestedQuantity: "",
  yieldUnit: "Kg",
  harvestQuality: "Good",
  harvestNotes: "",
});

function FarmingActivities() {
  const [searchParams] = useSearchParams();
  const initialCropId = searchParams.get("cropId") || "";
  const [activities, setActivities] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [crops, setCrops] = useState([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: "",
    cropId: initialCropId,
    activityType: "",
    startDate: "",
    endDate: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const cropNameById = useMemo(
    () =>
      new Map(
        crops.map((crop) => [
          String(crop._id),
          crop.cropName,
        ])
      ),
    [crops]
  );

  const loadActivities = useCallback(async () => {
    setError("");
    try {
      const params = { page, limit: PAGE_SIZE, sortOrder: "desc" };
      if (filters.search) params.search = filters.search;
      if (filters.cropId) params.cropId = filters.cropId;
      if (filters.activityType) params.activityType = filters.activityType;
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;

      const [activityResponse, summaryResponse, cropResponse] = await Promise.all([
        axios.get(`${API_BASE_URL}/activities`, {
          ...authConfig(),
          params,
        }),
        axios.get(`${API_BASE_URL}/activities/summary`, authConfig()),
        axios.get(`${API_BASE_URL}/crops`, {
          ...authConfig(),
          params: { page: 1, limit: 100 },
        }),
      ]);
      setActivities(activityResponse.data.activities || []);
      setPagination(activityResponse.data.pagination || null);
      setSummary(summaryResponse.data.summary || null);
      setCrops(cropResponse.data.crops || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load farming activities."
      );
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadActivities();
    });
    return () => {
      active = false;
    };
  }, [loadActivities]);

  const setFilter = (key, value) => {
    setLoading(true);
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
    setError("");
  };

  const openEdit = (activity) => {
    setEditingId(activity._id);
    setForm({
      ...emptyForm(),
      cropId: String(activity.cropId?._id || activity.cropId || ""),
      activityType: activity.activityType,
      title: activity.title || "",
      description: activity.description || "",
      activityDate: activity.activityDate
        ? new Date(activity.activityDate).toISOString().slice(0, 10)
        : today(),
      notes: activity.notes || "",
      cost: activity.cost ?? "",
      addToFinance: Boolean(activity.expenseId),
      waterQuantity: activity.waterQuantity ?? "",
      waterUnit: activity.waterUnit || "Litres",
      irrigationMethod: activity.irrigationMethod || "Drip",
      durationMinutes: activity.durationMinutes ?? "",
      fertilizerName: activity.fertilizerName || "",
      fertilizerType: activity.fertilizerType || "Organic",
      quantity: activity.quantity ?? "",
      quantityUnit: activity.quantityUnit || "Kg",
      applicationMethod: activity.applicationMethod || "",
      pesticideName: activity.pesticideName || "",
      pesticideType: activity.pesticideType || "Insecticide",
      targetPestOrDisease: activity.targetPestOrDisease || "",
      safetyNotes: activity.safetyNotes || "",
      harvestedQuantity: activity.harvestedQuantity ?? "",
      yieldUnit: activity.yieldUnit || "Kg",
      harvestQuality: activity.harvestQuality || "Good",
      harvestNotes: activity.harvestNotes || "",
    });
    setFormOpen(true);
    setError("");
  };

  const openDetails = async (activity) => {
    setSelectedActivity(activity);
    setSelectedExpense(null);
    setDetailsLoading(true);
    setError("");
    try {
      const response = await axios.get(
        `${API_BASE_URL}/activities/${activity._id}`,
        authConfig()
      );
      setSelectedActivity(response.data.activity);
      setSelectedExpense(response.data.expense || null);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load activity details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const submitActivity = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const payload = { ...form };
    ["cost", "waterQuantity", "durationMinutes", "quantity", "harvestedQuantity"].forEach(
      (key) => {
        if (payload[key] !== "") payload[key] = Number(payload[key]);
      }
    );
    try {
      if (editingId) {
        await axios.put(
          `${API_BASE_URL}/activities/${editingId}`,
          payload,
          authConfig()
        );
        setNotice("Farming activity updated.");
      } else {
        await axios.post(`${API_BASE_URL}/activities`, payload, authConfig());
        setNotice("Farming activity recorded.");
      }
      setFormOpen(false);
      setEditingId(null);
      await loadActivities();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to save the farming activity."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteActivity = async (activity) => {
    if (
      !window.confirm(
        `Delete "${activity.title}"? Linked finance expenses will be preserved.`
      )
    ) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await axios.delete(
        `${API_BASE_URL}/activities/${activity._id}`,
        authConfig()
      );
      setNotice("Activity deleted. Linked finance records were preserved.");
      if (selectedActivity?._id === activity._id) setSelectedActivity(null);
      await loadActivities();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to delete the farming activity."
      );
    }
  };

  const updateForm = (event) => {
    const { name, type, checked, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const cropName = (activity) =>
    cropNameById.get(String(activity.cropId?._id || activity.cropId)) ||
    "Selected crop";

  const specificDetails = (activity) => {
    if (activity.activityType === "Irrigation") {
      return [
        ["Water", `${activity.waterQuantity || "—"} ${activity.waterUnit || ""}`],
        ["Method", activity.irrigationMethod],
        ["Duration", activity.durationMinutes ? `${activity.durationMinutes} min` : "—"],
      ];
    }
    if (activity.activityType === "Fertilizer") {
      return [
        ["Fertilizer", activity.fertilizerName],
        ["Type", activity.fertilizerType],
        ["Quantity", `${activity.quantity || "—"} ${activity.quantityUnit || ""}`],
        ["Method", activity.applicationMethod || "—"],
      ];
    }
    if (activity.activityType === "Pesticide") {
      return [
        ["Pesticide", activity.pesticideName],
        ["Type", activity.pesticideType],
        ["Quantity", `${activity.quantity || "—"} ${activity.quantityUnit || ""}`],
        ["Target", activity.targetPestOrDisease || "—"],
      ];
    }
    return [
      ["Harvested", `${activity.harvestedQuantity || "—"} ${activity.yieldUnit || ""}`],
      ["Quality", activity.harvestQuality],
    ];
  };

  return (
    <main className="act-page">
      <div className="act-shell">
        <header className="act-header">
          <div>
            <Link to="/dashboard" className="act-back">← Dashboard</Link>
            <h1>Farming Activities</h1>
            <p>Record field operations and keep them linked to crops and finance.</p>
          </div>
          <button type="button" className="act-button act-button--primary" onClick={openCreate}>
            + Record Activity
          </button>
        </header>

        {error && <div className="act-alert act-alert--error" role="alert">{error}</div>}
        {notice && <div className="act-alert act-alert--success" role="status">{notice}</div>}

        {summary && (
          <section className="act-summary" aria-label="Activity summary">
            <article><span>Total activities</span><strong>{summary.total}</strong></article>
            <article><span>Irrigation</span><strong>{summary.irrigation}</strong></article>
            <article><span>Fertilizer</span><strong>{summary.fertilizer}</strong></article>
            <article><span>Pesticide</span><strong>{summary.pesticide}</strong></article>
            <article><span>Harvesting</span><strong>{summary.harvesting}</strong></article>
          </section>
        )}

        {formOpen && (
          <section className="act-panel">
            <div className="act-panel-header">
              <h2>{editingId ? "Edit farming activity" : "Record a farming activity"}</h2>
              <button type="button" className="act-text-button" onClick={() => setFormOpen(false)}>Close</button>
            </div>
            <form onSubmit={submitActivity}>
              <div className="act-form-grid">
                <label>Crop<select name="cropId" required value={form.cropId} onChange={updateForm}><option value="">Select crop</option>{crops.map((crop) => <option key={crop._id} value={crop._id}>{crop.cropName} · {crop.status}</option>)}</select></label>
                <label>Activity type<select name="activityType" value={form.activityType} onChange={updateForm}>{ACTIVITY_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
                <label>Title<input name="title" required maxLength="160" value={form.title} onChange={updateForm} /></label>
                <label>Activity date<input name="activityDate" type="date" required value={form.activityDate} onChange={updateForm} /></label>

                {form.activityType === "Irrigation" && (
                  <>
                    <label>Water quantity<input name="waterQuantity" type="number" min="0.01" step="0.01" required value={form.waterQuantity} onChange={updateForm} /></label>
                    <label>Water unit<select name="waterUnit" value={form.waterUnit} onChange={updateForm}>{WATER_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                    <label>Irrigation method<select name="irrigationMethod" value={form.irrigationMethod} onChange={updateForm}>{IRRIGATION_METHODS.map((method) => <option key={method}>{method}</option>)}</select></label>
                    <label>Duration (minutes)<input name="durationMinutes" type="number" min="1" step="1" value={form.durationMinutes} onChange={updateForm} /></label>
                  </>
                )}

                {form.activityType === "Fertilizer" && (
                  <>
                    <label>Fertilizer name<input name="fertilizerName" required value={form.fertilizerName} onChange={updateForm} /></label>
                    <label>Fertilizer type<select name="fertilizerType" value={form.fertilizerType} onChange={updateForm}>{FERTILIZER_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
                    <label>Quantity<input name="quantity" type="number" min="0.01" step="0.01" required value={form.quantity} onChange={updateForm} /></label>
                    <label>Quantity unit<select name="quantityUnit" value={form.quantityUnit} onChange={updateForm}>{QUANTITY_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                    <label>Application method<input name="applicationMethod" value={form.applicationMethod} onChange={updateForm} /></label>
                  </>
                )}

                {form.activityType === "Pesticide" && (
                  <>
                    <label>Pesticide name<input name="pesticideName" required value={form.pesticideName} onChange={updateForm} /></label>
                    <label>Pesticide type<select name="pesticideType" value={form.pesticideType} onChange={updateForm}>{PESTICIDE_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
                    <label>Quantity<input name="quantity" type="number" min="0.01" step="0.01" required value={form.quantity} onChange={updateForm} /></label>
                    <label>Quantity unit<select name="quantityUnit" value={form.quantityUnit} onChange={updateForm}>{QUANTITY_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                    <label>Application method<input name="applicationMethod" value={form.applicationMethod} onChange={updateForm} /></label>
                    <label>Target pest/disease<input name="targetPestOrDisease" value={form.targetPestOrDisease} onChange={updateForm} /></label>
                    <label className="act-form-wide">Safety notes<textarea name="safetyNotes" rows="2" value={form.safetyNotes} onChange={updateForm} /></label>
                  </>
                )}

                {form.activityType === "Harvesting" && (
                  <>
                    <label>Harvested quantity<input name="harvestedQuantity" type="number" min="0.01" step="0.01" required value={form.harvestedQuantity} onChange={updateForm} /></label>
                    <label>Yield unit<select name="yieldUnit" value={form.yieldUnit} onChange={updateForm}>{YIELD_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                    <label>Harvest quality<select name="harvestQuality" value={form.harvestQuality} onChange={updateForm}>{HARVEST_QUALITIES.map((quality) => <option key={quality}>{quality}</option>)}</select></label>
                    <label className="act-form-wide">Harvest notes<textarea name="harvestNotes" rows="2" value={form.harvestNotes} onChange={updateForm} /></label>
                  </>
                )}

                <label className="act-form-wide">Description<textarea name="description" rows="2" value={form.description} onChange={updateForm} /></label>
                <label className="act-form-wide">Notes<textarea name="notes" rows="2" value={form.notes} onChange={updateForm} /></label>
                <label>Activity cost (₹)<input name="cost" type="number" min="0" step="0.01" value={form.cost} onChange={updateForm} /></label>
                <label className="act-checkbox"><input name="addToFinance" type="checkbox" checked={form.addToFinance} onChange={updateForm} /> Add this cost to Finance as an expense</label>
              </div>
              <div className="act-form-actions">
                <button type="button" className="act-button" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="act-button act-button--primary" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Record activity"}</button>
              </div>
            </form>
          </section>
        )}

        <section className="act-panel">
          <div className="act-panel-header">
            <div><h2>Activity history</h2><p>Filter operations across your crops.</p></div>
            {pagination && <span className="act-muted">{pagination.total} records</span>}
          </div>
          <div className="act-filters">
            <input aria-label="Search activities" placeholder="Search title or description" value={filters.search} onChange={(event) => setFilter("search", event.target.value)} />
            <select aria-label="Filter by crop" value={filters.cropId} onChange={(event) => setFilter("cropId", event.target.value)}><option value="">All crops</option>{crops.map((crop) => <option key={crop._id} value={crop._id}>{crop.cropName}</option>)}</select>
            <select aria-label="Filter by activity type" value={filters.activityType} onChange={(event) => setFilter("activityType", event.target.value)}><option value="">All types</option>{ACTIVITY_TYPES.map((type) => <option key={type}>{type}</option>)}</select>
            <input aria-label="Start date" type="date" value={filters.startDate} onChange={(event) => setFilter("startDate", event.target.value)} />
            <input aria-label="End date" type="date" value={filters.endDate} onChange={(event) => setFilter("endDate", event.target.value)} />
            <button type="button" className="act-button" onClick={() => { setLoading(true); setPage(1); setFilters({ search: "", cropId: "", activityType: "", startDate: "", endDate: "" }); }}>Clear</button>
          </div>

          {loading ? <p className="act-empty">Loading activities…</p> : activities.length === 0 ? (
            <div className="act-empty"><strong>No farming activities found</strong><span>Record an activity or adjust the filters.</span></div>
          ) : (
            <div className="act-table-wrap">
              <table className="act-table">
                <thead><tr><th>Activity</th><th>Crop</th><th>Type</th><th>Date</th><th>Cost</th><th>Actions</th></tr></thead>
                <tbody>{activities.map((activity) => (
                  <tr key={activity._id}>
                    <td><strong>{activity.title}</strong></td>
                    <td>{cropName(activity)}</td>
                    <td><span className={`act-badge act-badge--${activity.activityType.toLowerCase()}`}>{activity.activityType}</span></td>
                    <td>{displayDate(activity.activityDate)}</td>
                    <td>{activity.cost != null ? currency(activity.cost) : "—"}</td>
                    <td><div className="act-row-actions"><button type="button" className="act-button act-button--sm" onClick={() => openDetails(activity)}>View</button><button type="button" className="act-button act-button--sm act-button--edit" onClick={() => openEdit(activity)}>Edit</button><button type="button" className="act-button act-button--sm act-button--danger" onClick={() => deleteActivity(activity)}>Delete</button></div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}

          {pagination?.totalPages > 1 && (
            <div className="act-pagination">
              <span>Page {pagination.page} of {pagination.totalPages}</span>
              <div><button type="button" className="act-button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Previous</button><button type="button" className="act-button" disabled={page >= pagination.totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</button></div>
            </div>
          )}
        </section>

        {selectedActivity && (
          <section className="act-panel act-details">
            <div className="act-panel-header">
              <div><span className={`act-badge act-badge--${selectedActivity.activityType.toLowerCase()}`}>{selectedActivity.activityType}</span><h2>{selectedActivity.title}</h2><p>{cropName(selectedActivity)} · {displayDate(selectedActivity.activityDate)}</p></div>
              <button type="button" className="act-text-button" onClick={() => setSelectedActivity(null)}>Close</button>
            </div>
            {detailsLoading ? <p className="act-empty">Loading details…</p> : (
              <>
                <div className="act-detail-grid">{specificDetails(selectedActivity).map(([label, value]) => <article key={label}><span>{label}</span><strong>{value || "—"}</strong></article>)}</div>
                {selectedActivity.description && <div className="act-detail-block"><h3>Description</h3><p>{selectedActivity.description}</p></div>}
                {selectedActivity.notes && <div className="act-detail-block"><h3>Notes</h3><p>{selectedActivity.notes}</p></div>}
                {selectedActivity.activityType === "Pesticide" && selectedActivity.safetyNotes && <div className="act-detail-block"><h3>Safety notes</h3><p>{selectedActivity.safetyNotes}</p></div>}
                {selectedActivity.activityType === "Harvesting" && selectedActivity.harvestNotes && <div className="act-detail-block"><h3>Harvest notes</h3><p>{selectedActivity.harvestNotes}</p></div>}
                <div className="act-detail-finance"><h3>Finance</h3>{selectedExpense ? <p><strong>{currency(selectedExpense.amount)}</strong> linked expense · {selectedExpense.category}<br /><span>{selectedExpense.description}</span></p> : selectedActivity.cost != null ? <p>Cost recorded: <strong>{currency(selectedActivity.cost)}</strong>. No linked finance expense.</p> : <p>No cost or finance expense recorded.</p>}</div>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default FarmingActivities;
