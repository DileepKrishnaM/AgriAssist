import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { API_BASE_URL } from "../config/api";
import "./CropManagement.css";

const STAGES = [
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
const SEASONS = ["Kharif", "Rabi", "Zaid", "Perennial", "Other"];
const AREA_UNITS = ["Acre", "Hectare", "Cent"];
const YIELD_UNITS = ["Kg", "Quintal", "Ton"];
const PAGE_SIZE = 12;

const authConfig = () => {
  const token = localStorage.getItem("token");
  return {
    withCredentials: false,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };
};

const today = () => new Date().toISOString().slice(0, 10);
const dateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");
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

const emptyCropForm = () => ({
  cropName: "",
  cropType: "",
  variety: "",
  season: "Other",
  description: "",
  landArea: "",
  areaUnit: "Acre",
  location: "",
  soilType: "",
  irrigationType: "",
  sowingDate: today(),
  expectedHarvestDate: "",
  actualHarvestDate: "",
  currentStage: "Planned",
  status: "Active",
  estimatedYield: "",
  yieldUnit: "",
  notes: "",
});

function CropManagement() {
  const [crops, setCrops] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    cropName: "",
    season: "",
    currentStage: "",
    status: "",
    sortBy: "sowingDate",
    sortOrder: "desc",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyCropForm);
  const [selectedCrop, setSelectedCrop] = useState(null);
  const [details, setDetails] = useState(null);
  const [history, setHistory] = useState([]);
  const [cropFinance, setCropFinance] = useState(null);
  const [cropTransactions, setCropTransactions] = useState({
    expenses: [],
    revenues: [],
  });
  const [cropActivities, setCropActivities] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [stageDraft, setStageDraft] = useState("");
  const [harvestDateDraft, setHarvestDateDraft] = useState("");
  const [historyNote, setHistoryNote] = useState("");

  const loadCrops = useCallback(async () => {
    setError("");
    try {
      const params = { page, limit: PAGE_SIZE, ...filters };
      Object.keys(params).forEach((key) => {
        if (params[key] === "") delete params[key];
      });
      const [listResponse, summaryResponse] = await Promise.all([
        axios.get(`${API_BASE_URL}/crops`, { ...authConfig(), params }),
        axios.get(`${API_BASE_URL}/crops/summary`, authConfig()),
      ]);
      setCrops(listResponse.data.crops || []);
      setPagination(listResponse.data.pagination || null);
      setSummary(summaryResponse.data.summary || null);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || "Unable to load your crops."
      );
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadCrops();
    });
    return () => {
      active = false;
    };
  }, [loadCrops]);

  const cultivatedLand = useMemo(
    () =>
      Object.entries(summary?.cultivatedLandByUnit || {})
        .map(([unit, area]) => `${area} ${unit}`)
        .join(" · ") || "0",
    [summary]
  );

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyCropForm());
    setFormOpen(true);
    setError("");
  };

  const openEditForm = (crop) => {
    setEditingId(crop._id);
    setForm({
      ...emptyCropForm(),
      cropName: crop.cropName || "",
      cropType: crop.cropType || "",
      variety: crop.variety || "",
      season: crop.season || "Other",
      description: crop.description || "",
      landArea: crop.landArea ?? "",
      areaUnit: crop.areaUnit || "Acre",
      location: crop.location || "",
      soilType: crop.soilType || "",
      irrigationType: crop.irrigationType || "",
      sowingDate: dateInput(crop.sowingDate),
      expectedHarvestDate: dateInput(crop.expectedHarvestDate),
      actualHarvestDate: dateInput(crop.actualHarvestDate),
      currentStage: crop.currentStage || "Planned",
      status: crop.status || "Active",
      estimatedYield: crop.estimatedYield ?? "",
      yieldUnit: crop.yieldUnit || "",
      notes: crop.notes || "",
    });
    setFormOpen(true);
    setError("");
  };

  const openCrop = async (crop) => {
    setSelectedCrop(crop);
    setDetails(null);
    setHistory([]);
    setCropFinance(null);
    setCropTransactions({ expenses: [], revenues: [] });
    setCropActivities([]);
    setStageDraft(crop.currentStage);
    setHarvestDateDraft(dateInput(crop.actualHarvestDate) || today());
    setHistoryNote("");
    setDetailsLoading(true);
    setError("");
    try {
      const config = authConfig();
      const [cropResponse, historyResponse, financeResponse, expenseResponse, revenueResponse, activityResponse] =
        await Promise.all([
          axios.get(`${API_BASE_URL}/crops/${crop._id}`, config),
          axios.get(`${API_BASE_URL}/crops/${crop._id}/history`, config),
          axios.get(`${API_BASE_URL}/finance/summary`, {
            ...config,
            params: { cropId: crop._id },
          }),
          axios.get(`${API_BASE_URL}/expenses`, {
            ...config,
            params: { cropId: crop._id, limit: 5, page: 1 },
          }),
          axios.get(`${API_BASE_URL}/revenues`, {
            ...config,
            params: { cropId: crop._id, limit: 5, page: 1 },
          }),
          axios.get(`${API_BASE_URL}/activities/crop/${crop._id}`, {
            ...config,
            params: { limit: 5, page: 1 },
          }),
        ]);
      setDetails(cropResponse.data.crop);
      setSelectedCrop(cropResponse.data.crop);
      setHistory(historyResponse.data.history || []);
      setCropFinance(financeResponse.data.summary || null);
      setCropTransactions({
        expenses: expenseResponse.data.expenses || [],
        revenues: revenueResponse.data.revenues || [],
      });
      setCropActivities(activityResponse.data.activities || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load crop details and financial records."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const submitCrop = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const editableFields = { ...form };
    delete editableFields.status;
    const payload = {
      ...editableFields,
      landArea: Number(form.landArea),
      estimatedYield: form.estimatedYield ? Number(form.estimatedYield) : null,
      expectedHarvestDate: form.expectedHarvestDate || null,
      actualHarvestDate: form.actualHarvestDate || null,
      yieldUnit: form.yieldUnit || null,
    };
    try {
      if (editingId) {
        await axios.put(`${API_BASE_URL}/crops/${editingId}`, payload, authConfig());
        setNotice("Crop details updated.");
      } else {
        await axios.post(`${API_BASE_URL}/crops`, payload, authConfig());
        setNotice("Crop registered.");
      }
      setFormOpen(false);
      setEditingId(null);
      await loadCrops();
      if (selectedCrop?._id === editingId) {
        const updated = crops.find((crop) => crop._id === editingId);
        if (updated) await openCrop(updated);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save crop.");
    } finally {
      setSaving(false);
    }
  };

  const updateStage = async (event) => {
    event.preventDefault();
    if (!selectedCrop) return;
    setError("");
    setNotice("");
    const payload = { currentStage: stageDraft, historyNote };
    if (stageDraft === "Harvested") {
      if (!harvestDateDraft) {
        setError("Enter the actual harvest date before completing this crop.");
        return;
      }
      payload.actualHarvestDate = harvestDateDraft;
    }
    try {
      const response = await axios.patch(
        `${API_BASE_URL}/crops/${selectedCrop._id}/stage`,
        payload,
        authConfig()
      );
      setNotice("Crop lifecycle updated.");
      setHistoryNote("");
      await openCrop(response.data.crop);
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to update crop stage.");
    }
  };

  const updateStatus = async (status) => {
    if (!selectedCrop) return;
    if (status === "Archived" && !window.confirm("Archive this crop?")) return;
    setError("");
    setNotice("");
    try {
      const response = await axios.patch(
        `${API_BASE_URL}/crops/${selectedCrop._id}/status`,
        { status, historyNote },
        authConfig()
      );
      setNotice(status === "Archived" ? "Crop archived." : "Crop status updated.");
      setHistoryNote("");
      await openCrop(response.data.crop);
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to update crop status.");
    }
  };

  const deleteCrop = async () => {
    if (!selectedCrop || !window.confirm(`Delete ${selectedCrop.cropName}?`)) return;
    setError("");
    try {
      await axios.delete(`${API_BASE_URL}/crops/${selectedCrop._id}`, authConfig());
      setNotice("Crop deleted.");
      setSelectedCrop(null);
      setDetails(null);
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete crop.");
    }
  };

  const setFilter = (key, value) => {
    setLoading(true);
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const currentCrop = details || selectedCrop;
  const isTerminal = currentCrop && ["Harvested", "Failed"].includes(currentCrop.currentStage);
  const visibleStages = STAGES.slice(0, STAGES.indexOf("Failed"));

  return (
    <main className="crop-page">
      <div className="crop-shell">
        <header className="crop-header">
          <div>
            <Link to="/dashboard" className="crop-back">← Dashboard</Link>
            <h1>Crop Management</h1>
            <p>Track each crop from sowing through harvest, with its linked finances.</p>
          </div>
          <button type="button" className="crop-button crop-button--primary" onClick={openCreateForm}>
            + Register Crop
          </button>
        </header>

        {error && <div className="crop-alert crop-alert--error" role="alert">{error}</div>}
        {notice && <div className="crop-alert crop-alert--success" role="status">{notice}</div>}

        {summary && (
          <section className="crop-summary" aria-label="Crop summary">
            <article><span>Total crops</span><strong>{summary.totalCrops}</strong></article>
            <article><span>Active</span><strong>{summary.activeCrops}</strong></article>
            <article><span>Harvested</span><strong>{summary.harvestedCrops}</strong></article>
            <article><span>Failed</span><strong>{summary.failedCrops}</strong></article>
            <article><span>Cultivated land</span><strong className="crop-summary-area">{cultivatedLand}</strong></article>
            <article><span>Upcoming harvests</span><strong>{summary.upcomingHarvests}</strong></article>
          </section>
        )}

        {summary?.upcomingHarvestCrops?.length > 0 && (
          <section className="crop-upcoming">
            <strong>Upcoming harvests</strong>
            <div>
              {summary.upcomingHarvestCrops.map((crop) => (
                <span key={crop._id}>{crop.cropName} · {displayDate(crop.expectedHarvestDate)}</span>
              ))}
            </div>
          </section>
        )}

        {formOpen && (
          <section className="crop-panel">
            <div className="crop-panel-header">
              <h2>{editingId ? "Edit crop details" : "Register a crop"}</h2>
              <button type="button" className="crop-text-button" onClick={() => setFormOpen(false)}>Close</button>
            </div>
            <form onSubmit={submitCrop}>
              <div className="crop-form-grid">
                <label>Crop name<input name="cropName" required maxLength="120" value={form.cropName} onChange={updateField} /></label>
                <label>Crop type<input name="cropType" maxLength="80" value={form.cropType} onChange={updateField} /></label>
                <label>Variety<input name="variety" maxLength="120" value={form.variety} onChange={updateField} /></label>
                <label>Season<select name="season" value={form.season} onChange={updateField}>{SEASONS.map((season) => <option key={season}>{season}</option>)}</select></label>
                <label>Land area<input name="landArea" type="number" min="0.01" step="0.01" required value={form.landArea} onChange={updateField} /></label>
                <label>Area unit<select name="areaUnit" value={form.areaUnit} onChange={updateField}>{AREA_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                <label>Location<input name="location" maxLength="200" value={form.location} onChange={updateField} /></label>
                <label>Soil type<input name="soilType" maxLength="100" value={form.soilType} onChange={updateField} /></label>
                <label>Irrigation type<input name="irrigationType" maxLength="100" value={form.irrigationType} onChange={updateField} /></label>
                <label>Sowing date<input name="sowingDate" type="date" required value={form.sowingDate} onChange={updateField} /></label>
                <label>Expected harvest<input name="expectedHarvestDate" type="date" value={form.expectedHarvestDate} onChange={updateField} /></label>
                <label>Current stage<select name="currentStage" value={form.currentStage} onChange={updateField}>{STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
                {form.currentStage === "Harvested" && <label>Actual harvest date<input name="actualHarvestDate" type="date" required value={form.actualHarvestDate} onChange={updateField} /></label>}
                <label>Estimated yield<input name="estimatedYield" type="number" min="0.01" step="0.01" value={form.estimatedYield} onChange={updateField} /></label>
                <label>Yield unit<select name="yieldUnit" value={form.yieldUnit} onChange={updateField}><option value="">Select unit</option>{YIELD_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                <label className="crop-form-wide">Description<textarea name="description" rows="2" maxLength="1000" value={form.description} onChange={updateField} /></label>
                <label className="crop-form-wide">Notes<textarea name="notes" rows="2" maxLength="2000" value={form.notes} onChange={updateField} /></label>
              </div>
              <div className="crop-form-actions">
                <button type="button" className="crop-button" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="crop-button crop-button--primary" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Register crop"}</button>
              </div>
            </form>
          </section>
        )}

        <section className="crop-panel">
          <div className="crop-panel-header">
            <div><h2>Your crops</h2><p>Search, filter, and open a crop for lifecycle and finance details.</p></div>
            {pagination && <span className="crop-muted">{pagination.total} records</span>}
          </div>
          <div className="crop-filters">
            <input aria-label="Search crop name" placeholder="Search crop name" value={filters.cropName} onChange={(event) => setFilter("cropName", event.target.value)} />
            <select aria-label="Filter by season" value={filters.season} onChange={(event) => setFilter("season", event.target.value)}><option value="">All seasons</option>{SEASONS.map((season) => <option key={season}>{season}</option>)}</select>
            <select aria-label="Filter by stage" value={filters.currentStage} onChange={(event) => setFilter("currentStage", event.target.value)}><option value="">All stages</option>{STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select>
            <select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilter("status", event.target.value)}><option value="">All statuses</option>{["Active", "Completed", "Failed", "Archived"].map((status) => <option key={status}>{status}</option>)}</select>
            <select aria-label="Sort crops by" value={`${filters.sortBy}:${filters.sortOrder}`} onChange={(event) => { const [sortBy, sortOrder] = event.target.value.split(":"); setFilter("sortBy", sortBy); setFilter("sortOrder", sortOrder); }}><option value="sowingDate:desc">Newest sowing</option><option value="sowingDate:asc">Oldest sowing</option><option value="expectedHarvestDate:asc">Harvest date</option><option value="cropName:asc">Name A–Z</option></select>
          </div>

          {loading ? <p className="crop-empty">Loading crops…</p> : crops.length === 0 ? (
            <div className="crop-empty"><strong>No crops found</strong><span>Register a crop or adjust your filters.</span></div>
          ) : (
            <div className="crop-grid">
              {crops.map((crop) => (
                <article className={`crop-card ${selectedCrop?._id === crop._id ? "is-selected" : ""}`} key={crop._id}>
                  <div className="crop-card-top">
                    <div><span className="crop-season">{crop.season}</span><h3>{crop.cropName}</h3></div>
                    <span className={`crop-status crop-status--${crop.status.toLowerCase()}`}>{crop.status}</span>
                  </div>
                  <p className="crop-card-variety">{[crop.cropType, crop.variety].filter(Boolean).join(" · ") || "Crop details not specified"}</p>
                  <div className="crop-card-facts">
                    <span><b>Area</b>{crop.landArea} {crop.areaUnit}</span>
                    <span><b>Stage</b>{crop.currentStage}</span>
                    <span><b>Sown</b>{displayDate(crop.sowingDate)}</span>
                    <span><b>Expected harvest</b>{displayDate(crop.expectedHarvestDate)}</span>
                  </div>
                  <div className="crop-card-actions">
                    <button type="button" className="crop-button crop-button--primary" onClick={() => openCrop(crop)}>Details &amp; finances</button>
                    <button type="button" className="crop-button" onClick={() => openEditForm(crop)}>Edit</button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {pagination?.totalPages > 1 && (
            <div className="crop-pagination">
              <span>Page {pagination.page} of {pagination.totalPages}</span>
              <div>
                <button type="button" className="crop-button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Previous</button>
                <button type="button" className="crop-button" disabled={page >= pagination.totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</button>
              </div>
            </div>
          )}
        </section>

        {selectedCrop && (
          <section className="crop-panel crop-details" aria-label={`${selectedCrop.cropName} details`}>
            <div className="crop-panel-header">
              <div><span className={`crop-status crop-status--${currentCrop?.status?.toLowerCase()}`}>{currentCrop?.status}</span><h2>{currentCrop?.cropName}</h2><p>{currentCrop?.cropType} {currentCrop?.variety && `· ${currentCrop.variety}`}</p></div>
              <button type="button" className="crop-text-button" onClick={() => { setSelectedCrop(null); setDetails(null); }}>Close details</button>
            </div>
            {detailsLoading ? <p className="crop-empty">Loading crop details and financial records…</p> : currentCrop && (
              <>
                <div className="crop-detail-facts">
                  <span><b>Season</b>{currentCrop.season}</span><span><b>Area</b>{currentCrop.landArea} {currentCrop.areaUnit}</span><span><b>Location</b>{currentCrop.location || "—"}</span><span><b>Soil / irrigation</b>{[currentCrop.soilType, currentCrop.irrigationType].filter(Boolean).join(" · ") || "—"}</span><span><b>Sowing</b>{displayDate(currentCrop.sowingDate)}</span><span><b>Expected harvest</b>{displayDate(currentCrop.expectedHarvestDate)}</span><span><b>Actual harvest</b>{displayDate(currentCrop.actualHarvestDate)}</span><span><b>Estimated yield</b>{currentCrop.estimatedYield ? `${currentCrop.estimatedYield} ${currentCrop.yieldUnit || ""}` : "—"}</span>
                </div>
                <div className="crop-lifecycle">
                  <h3>Lifecycle</h3>
                  {currentCrop.currentStage === "Failed" ? <p className="crop-failed-note">This crop is marked as failed.</p> : (
                    <div className="crop-stage-track">
                      {visibleStages.map((stage, index) => {
                        const activeIndex = visibleStages.indexOf(currentCrop.currentStage);
                        return <span className={`crop-stage ${index <= activeIndex ? "is-complete" : ""} ${stage === currentCrop.currentStage ? "is-current" : ""}`} key={stage}><i>{index + 1}</i>{stage}</span>;
                      })}
                    </div>
                  )}
                  {currentCrop.status === "Active" && (
                    <form className="crop-stage-form" onSubmit={updateStage}>
                      <label>Update stage<select value={stageDraft} onChange={(event) => setStageDraft(event.target.value)}>{STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
                      {stageDraft === "Harvested" && <label>Actual harvest date<input type="date" value={harvestDateDraft} onChange={(event) => setHarvestDateDraft(event.target.value)} /></label>}
                      <label>History note<input value={historyNote} maxLength="500" onChange={(event) => setHistoryNote(event.target.value)} placeholder="Optional update note" /></label>
                      <button type="submit" className="crop-button crop-button--primary">Update lifecycle</button>
                    </form>
                  )}
                  <div className="crop-status-actions">
                    {currentCrop.status === "Active" && <button type="button" className="crop-button" onClick={() => updateStatus("Failed")}>Mark failed</button>}
                    {isTerminal && currentCrop.status !== "Archived" && <button type="button" className="crop-button" onClick={() => updateStatus("Archived")}>Archive crop</button>}
                    {currentCrop.status === "Archived" && <span className="crop-muted">Archived crops are read-only for lifecycle updates.</span>}
                    <button type="button" className="crop-button crop-button--danger" onClick={deleteCrop}>Delete crop</button>
                  </div>
                </div>

                <div className="crop-finance">
                  <h3>Linked financial performance</h3>
                  {cropFinance ? <div className="crop-finance-grid">
                    <article><span>Revenue</span><strong>{currency(cropFinance.totalRevenue)}</strong></article>
                    <article><span>Expenses</span><strong>{currency(cropFinance.totalExpenses)}</strong></article>
                    <article><span>Net profit / loss</span><strong className={cropFinance.netProfit >= 0 ? "is-positive" : "is-negative"}>{currency(cropFinance.netProfit)}</strong></article>
                    <article><span>Profit margin</span><strong>{cropFinance.profitMargin}%</strong></article>
                  </div> : <p className="crop-muted">No financial summary available.</p>}
                  <div className="crop-linked-transactions">
                    <div><h4>Recent expenses</h4>{cropTransactions.expenses.length ? cropTransactions.expenses.map((expense) => <p key={expense._id}>{displayDate(expense.date)} · {expense.description} <b>{currency(expense.amount)}</b></p>) : <p className="crop-muted">No expenses linked.</p>}</div>
                    <div><h4>Recent sales</h4>{cropTransactions.revenues.length ? cropTransactions.revenues.map((revenue) => <p key={revenue._id}>{displayDate(revenue.saleDate)} · {revenue.quantity} {revenue.quantityUnit} <b>{currency(revenue.totalAmount)}</b></p>) : <p className="crop-muted">No sales linked.</p>}</div>
                  </div>
                </div>

                <div className="crop-history">
                  <div className="crop-panel-header">
                    <h3>Farming activities</h3>
                    <Link className="crop-text-button" to={`/activities?cropId=${currentCrop._id}`}>
                      View all
                    </Link>
                  </div>
                  {cropActivities.length ? (
                    <ol>
                      {cropActivities.map((activity) => (
                        <li key={activity._id}>
                          <span>{displayDate(activity.activityDate)}</span>
                          <div>
                            <strong>{activity.activityType}: {activity.title}</strong>
                            {activity.description && <p>{activity.description}</p>}
                            {activity.cost != null && <p>{currency(activity.cost)}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="crop-muted">No farming activities recorded for this crop.</p>
                  )}
                </div>

                <div className="crop-history">
                  <h3>Activity history</h3>
                  {history.length ? <ol>{history.map((event) => <li key={event._id || `${event.eventType}-${event.date}`}><span>{displayDate(event.date)}</span><div><strong>{event.eventType.replaceAll("_", " ")}</strong><p>{event.currentStage} · {event.status}{event.notes ? ` · ${event.notes}` : ""}</p></div></li>)}</ol> : <p className="crop-muted">No lifecycle history recorded.</p>}
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default CropManagement;
