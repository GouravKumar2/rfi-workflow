import { useCallback, useEffect, useMemo, useState } from "react";

const API = "/api";

const ROLE_LABELS = {
  ADMIN: "Administrator",
  CONTRACTOR: "Contractor",
  ENGINEER: "Site Engineer",
  PM: "Project Manager",
};

const STATUS_COLORS = {
  DRAFT: "gray",
  SUBMITTED: "blue",
  SCHEDULED: "violet",
  INSPECTED: "amber",
  APPROVED: "green",
  REJECTED: "red",
  PARTLY_APPROVED: "amber",
};

function readSession() {
  try {
    return JSON.parse(localStorage.getItem("rfi-session") || "null");
  } catch {
    return null;
  }
}

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && token) {
      window.dispatchEvent(new Event("rfi-session-expired"));
    }

    const validationDetails = Array.isArray(payload.errors)
      ? payload.errors.map((item) => `${item.field ? `${item.field}: ` : ""}${item.message}`).join(" ")
      : "";
    const message = [payload.message, validationDetails].filter(Boolean).join(" ");
    throw new Error(message || `Request failed (${response.status}).`);
  }

  return payload;
}

function formatChainage(value) {
  const km = Math.floor(value / 1000);
  const metres = value % 1000;
  return `${km}+${String(metres).padStart(3, "0")}`;
}

function parseChainage(value) {
  const input = String(value ?? "").trim().replace(/\s+/g, "");
  if (!input) return null;
  if (/^\d+$/.test(input)) {
    const metres = Number(input);
    return Number.isSafeInteger(metres) ? metres : null;
  }
  const match = input.match(/^(\d+)\+(\d{1,3})$/);
  if (!match) return null;
  const kilometres = Number(match[1]);
  const metres = Number(match[2]);
  if (!Number.isSafeInteger(kilometres) || metres > 999) return null;
  const result = kilometres * 1000 + metres;
  return Number.isSafeInteger(result) ? result : null;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function Status({ value }) {
  const color = STATUS_COLORS[value] || "gray";
  return <span className={`status status-${color}`}>{value?.replaceAll("_", " ") || "UNKNOWN"}</span>;
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Button({ children, variant = "primary", ...props }) {
  return <button className={`button button-${variant}`} {...props}>{children}</button>;
}

function Login({ onLogin, notice }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      await onLogin(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="brand-mark">R</div>
        <p className="eyebrow">PROJECT OPERATIONS</p>
        <h1>RFI Workspace</h1>
        <p className="muted">Sign in to manage requests for inspection and construction progress.</p>
        {notice && <div className="alert alert-error">{notice}</div>}
        <form onSubmit={submit} className="stack">
          <Field label="Email address">
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password">
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          {error && <div className="alert alert-error">{error}</div>}
          <Button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        </form>
      </section>
    </main>
  );
}

function Sidebar({ user, page, setPage, onLogout }) {
  const items = {
    ADMIN: [["overview", "Overview"], ["users", "User management"]],
    CONTRACTOR: [["rfis", "My RFIs"], ["create", "Create RFI"]],
    ENGINEER: [["rfis", "Inspection queue"]],
    PM: [["dashboard", "Progress dashboard"], ["plans", "Monthly planning"], ["rfis", "RFI register"]],
  }[user.role] || [];

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark small">R</div>
        <div><strong>RFI Workspace</strong><small>Construction control</small></div>
      </div>
      <div className="sidebar-section">WORKSPACE</div>
      <nav>
        {items.map(([key, label]) => (
          <button key={key} className={`nav-item ${page === key ? "active" : ""}`} onClick={() => setPage(key)}>
            <span className="nav-dot" />{label}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="user-chip">
          <div className="avatar">{user.name?.slice(0, 1).toUpperCase()}</div>
          <div className="user-meta"><strong>{user.name}</strong><small>{ROLE_LABELS[user.role]}</small></div>
        </div>
        <button className="logout-button" onClick={onLogout}>Sign out</button>
      </div>
    </aside>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ title, detail }) {
  return <div className="empty-state"><div className="empty-icon">↗</div><strong>{title}</strong><p>{detail}</p></div>;
}

function RfiTable({ rfis, user, onAction, busyId }) {
  if (!rfis.length) {
    return <EmptyState title="No RFIs found" detail="RFIs matching these filters will appear here." />;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>RFI</th><th>Package / layer</th><th>Chainage</th><th>Status</th><th>Updated</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          {rfis.map((rfi) => <RfiTableRow key={rfi.id} rfi={rfi} user={user} onAction={onAction} busy={busyId === rfi.id} />)}
        </tbody>
      </table>
    </div>
  );
}

function RfiTableRow({ rfi, user, onAction, busy }) {
  const [showDetails, setShowDetails] = useState(false);
  const revisions = Array.isArray(rfi.revisions) ? rfi.revisions : [];

  return (
    <>
      <tr>
        <td>
          <strong>{rfi.number}</strong>
          <small>{rfi.createdBy?.name || "—"}</small>
          <button className="text-button" type="button" onClick={() => setShowDetails((value) => !value)}>
            {showDetails ? "Hide details" : "Details / history"}
          </button>
        </td>
        <td>{rfi.package?.code || "—"}<small>{rfi.layer?.name || "—"}</small></td>
        <td className="chainage">{formatChainage(rfi.fromChainage)} – {formatChainage(rfi.toChainage)}</td>
        <td><Status value={rfi.status} /></td>
        <td>{formatDate(rfi.updatedAt)}</td>
        <td><RfiActions rfi={rfi} user={user} onAction={onAction} busy={busy} /></td>
      </tr>
      {showDetails && (
        <tr className="detail-row">
          <td colSpan="6">
            <div className="rfi-detail-grid">
              <div><span>Description</span><p>{rfi.description || "—"}</p></div>
              <div><span>Assigned engineer</span><p>{rfi.engineer?.name || "Not assigned"}</p></div>
              <div><span>Created</span><p>{formatDate(rfi.createdAt)}</p></div>
              <div><span>Updated</span><p>{formatDate(rfi.updatedAt)}</p></div>
              {rfi.rejectionReason && <div><span>Rejection reason</span><p>{rfi.rejectionReason}</p></div>}
              {rfi.inspectionNotes && <div><span>Inspection notes</span><p>{rfi.inspectionNotes}</p></div>}
              <div className="revision-history">
                <span>Child revisions ({revisions.length})</span>
                {revisions.length ? (
                  <ul>
                    {revisions.map((revision) => (
                      <li key={revision.id}>
                        <strong>{revision.number}</strong>
                        {" · "}<Status value={revision.status} />
                        {" · "}{formatChainage(revision.fromChainage)} – {formatChainage(revision.toChainage)}
                      </li>
                    ))}
                  </ul>
                ) : <p>No revisions linked to this RFI.</p>}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadRfiCsv(rfis) {
  const columns = [
    "RFI number", "Package", "Layer", "From chainage (m)", "To chainage (m)",
    "Status", "Created by", "Assigned engineer", "Description", "Rejection reason",
    "Created at", "Updated at",
  ];
  const rows = rfis.map((rfi) => [
    rfi.number,
    rfi.package?.code,
    rfi.layer?.name,
    rfi.fromChainage,
    rfi.toChainage,
    rfi.status,
    rfi.createdBy?.name,
    rfi.engineer?.name,
    rfi.description,
    rfi.rejectionReason,
    rfi.createdAt,
    rfi.updatedAt,
  ]);
  const csv = [columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `rfi-register-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function RfiActions({ rfi, user, onAction, busy }) {
  const [expanded, setExpanded] = useState(false);
  const [scheduledFor, setScheduledFor] = useState("");
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [approvedFrom, setApprovedFrom] = useState(formatChainage(rfi.fromChainage));
  const [approvedTo, setApprovedTo] = useState(formatChainage(rfi.toChainage));
  const approvedFromMetres = parseChainage(approvedFrom);
  const approvedToMetres = parseChainage(approvedTo);
  const validPartialRange = approvedFromMetres !== null
    && approvedToMetres !== null
    && approvedFromMetres >= rfi.fromChainage
    && approvedToMetres <= rfi.toChainage
    && approvedFromMetres < approvedToMetres;

  const action = (name, payload = {}) => onAction(rfi, name, payload);

  if (user.role === "CONTRACTOR") {
    if (rfi.status === "DRAFT") {
      return <Button variant="small" disabled={busy} onClick={() => action("submit")}>Submit</Button>;
    }
    if (rfi.status === "REJECTED") {
      return <Button variant="small" disabled={busy} onClick={() => action("resubmit")}>Resubmit</Button>;
    }
    return <span className="muted">—</span>;
  }

  if (user.role !== "ENGINEER") return <span className="muted">—</span>;

  if (["SUBMITTED", "SCHEDULED", "INSPECTED"].includes(rfi.status)) {
    return (
      <div className="action-area">
        {!expanded ? (
          <Button variant="small" disabled={busy} onClick={() => setExpanded(true)}>Review</Button>
        ) : (
          <div className="action-panel">
            {rfi.status === "SUBMITTED" && (
              <Field label="Schedule inspection">
                <input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
              </Field>
            )}
            {rfi.status === "SCHEDULED" && (
              <Field label="Inspection notes">
                <textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            )}
            {rfi.status === "INSPECTED" && (
              <>
                <Field label="Approved from (metres)">
                  <input type="text" inputMode="numeric" placeholder="e.g. 10+000 or 10000" value={approvedFrom} onChange={(e) => setApprovedFrom(e.target.value)} />
                </Field>
                <Field label="Approved to (metres)">
                  <input type="text" inputMode="numeric" placeholder="e.g. 10+300 or 10300" value={approvedTo} onChange={(e) => setApprovedTo(e.target.value)} />
                </Field>
              </>
            )}
            {rfi.status === "INSPECTED" && (
              <div className="action-buttons">
                <Button variant="small" disabled={busy} onClick={() => action("approve")}>Approve all</Button>
                <Button variant="small" disabled={busy || !validPartialRange} onClick={() => action("partial", {
                  approvedFromChainage: approvedFromMetres,
                  approvedToChainage: approvedToMetres,
                })}>Partial approve</Button>
              </div>
            )}
            {rfi.status === "INSPECTED" && (
              <Field label="Rejection reason">
                <textarea rows="2" value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
            {rfi.status === "INSPECTED" && (
              <Button variant="danger small" disabled={busy || reason.trim().length < 10} onClick={() => action("reject", { rejectionReason: reason })}>Reject</Button>
            )}
            {rfi.status === "SUBMITTED" && (
              <Button variant="small" disabled={busy || !scheduledFor} onClick={() => action("schedule", { scheduledFor: new Date(scheduledFor).toISOString() })}>Confirm schedule</Button>
            )}
            {rfi.status === "SCHEDULED" && (
              <Button variant="small" disabled={busy} onClick={() => action("inspect", { inspectionNotes: notes })}>Mark inspected</Button>
            )}
            <Button variant="ghost small" disabled={busy} onClick={() => setExpanded(false)}>Cancel</Button>
          </div>
        )}
      </div>
    );
  }

  return <span className="muted">—</span>;
}

function RfiRegister({ user, rfis, loading, error, refresh, onAction, busyId, packages, layers }) {
  const [packageId, setPackageId] = useState("");
  const [layerId, setLayerId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rfis.filter((rfi) => {
      if (packageId && rfi.packageId !== packageId) return false;
      if (layerId && rfi.layerId !== layerId) return false;
      if (status && rfi.status !== status) return false;
      if (term) {
        const searchable = [
          rfi.number, rfi.package?.code, rfi.layer?.name, rfi.description,
          rfi.createdBy?.name, rfi.engineer?.name,
        ].join(" ").toLowerCase();
        if (!searchable.includes(term)) return false;
      }
      return true;
    });
  }, [rfis, packageId, layerId, status, search]);

  return (
    <>
      <PageHeading
        eyebrow="FIELD OPERATIONS"
        title={user.role === "ENGINEER" ? "Inspection queue" : user.role === "CONTRACTOR" ? "My RFIs" : "RFI register"}
        description="Track requests, review current status, and take the next workflow action."
        action={<Button variant="secondary" disabled={loading} onClick={refresh}>{loading ? "Refreshing…" : "Refresh"}</Button>}
      />
      <section className="panel">
        <div className="panel-toolbar register-toolbar">
          <div><strong>Requests for inspection</strong><small>{filtered.length} of {rfis.length} records</small></div>
          <div className="register-filters">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search RFI, description, person…" aria-label="Search RFIs" />
            <select value={packageId} onChange={(e) => setPackageId(e.target.value)} aria-label="Filter by package">
              <option value="">All packages</option>
              {packages.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
            </select>
            <select value={layerId} onChange={(e) => setLayerId(e.target.value)} aria-label="Filter by layer">
              <option value="">All layers</option>
              {layers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {Object.keys(STATUS_COLORS).map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
            </select>
            <Button variant="secondary" disabled={!filtered.length} onClick={() => downloadRfiCsv(filtered)}>Export CSV</Button>
          </div>
        </div>
        {loading ? <div className="loading">Loading RFIs…</div> : error ? <div className="alert alert-error">{error}</div> : (
          <RfiTable rfis={filtered} user={user} onAction={onAction} busyId={busyId} />
        )}
      </section>
    </>
  );
}

function CreateRfi({ packages, layers, onCreated }) {
  const [form, setForm] = useState({
    packageId: packages[0]?.id || "",
    layerId: layers[0]?.id || "",
    fromChainage: "",
    toChainage: "",
    description: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm((current) => ({
      ...current,
      packageId: current.packageId || packages[0]?.id || "",
      layerId: current.layerId || layers[0]?.id || "",
    }));
  }, [packages, layers]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const fromChainage = parseChainage(form.fromChainage);
    const toChainage = parseChainage(form.toChainage);

    if (fromChainage === null || toChainage === null) {
      setError("Enter chainage as metres (11100) or chainage notation (11+100).");
      return;
    }
    if (fromChainage < 0 || toChainage <= fromChainage) {
      setError("To chainage must be greater than from chainage.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await onCreated({
        ...form,
        fromChainage,
        toChainage,
      });
      setForm((current) => ({ ...current, fromChainage: "", toChainage: "", description: "" }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading eyebrow="FIELD OPERATIONS" title="Create an RFI" description="Create a draft request for a specific package, layer, and chainage range." />
      <section className="panel form-panel">
        <form onSubmit={submit} className="stack">
          <div className="form-grid">
            <Field label="Road package">
              <select value={form.packageId} onChange={(e) => update("packageId", e.target.value)} required>
                <option value="">Select package</option>
                {packages.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
              </select>
            </Field>
            <Field label="Construction layer">
              <select value={form.layerId} onChange={(e) => update("layerId", e.target.value)} required>
                <option value="">Select layer</option>
                {layers.map((item) => <option key={item.id} value={item.id}>{item.order}. {item.name}</option>)}
              </select>
            </Field>
            <Field label="From chainage (metres)">
              <input type="text" inputMode="numeric" placeholder="e.g. 11+000 or 11000" value={form.fromChainage} onChange={(e) => update("fromChainage", e.target.value)} required />
            </Field>
            <Field label="To chainage (metres)">
              <input type="text" inputMode="numeric" placeholder="e.g. 11+100 or 11100" value={form.toChainage} onChange={(e) => update("toChainage", e.target.value)} required />
            </Field>
          </div>
          <Field label="Work description">
            <textarea rows="5" minLength="10" maxLength="5000" value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Describe the completed work and request for inspection…" required />
          </Field>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-footer"><span className="muted">The request will be saved as a draft.</span><Button disabled={busy}>{busy ? "Creating…" : "Create draft RFI"}</Button></div>
        </form>
      </section>
    </>
  );
}

function StatCard({ label, value, detail }) {
  return <div className="stat-card"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function Dashboard({ packages, token }) {
  const [packageId, setPackageId] = useState(packages[0]?.id || "");
  const [dashboard, setDashboard] = useState(null);
  const [strip, setStrip] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!packageId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [dashboardResult, stripResult] = await Promise.all([
          request(`/rfis/packages/${packageId}/dashboard`, token),
          request(`/rfis/packages/${packageId}/strip`, token),
        ]);
        if (active) {
          setDashboard(dashboardResult);
          setStrip(stripResult);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [packageId, token]);

  useEffect(() => {
    if (!packageId && packages[0]) setPackageId(packages[0].id);
  }, [packageId, packages]);

  const layers = dashboard?.layers || [];
  const totals = layers.reduce((acc, item) => ({
    planned: acc.planned + Number(item.totalPlannedKm || 0),
    actual: acc.actual + Number(item.actualTodayKm || 0),
  }), { planned: 0, actual: 0 });
  const stuckApprovals = dashboard?.stuck?.stuckApprovals || [];
  const waitingInspections = dashboard?.stuck?.waitingInspections || [];
  const stripLayers = strip?.layers || [];
  const monthRows = [...new Set(layers.flatMap((item) => (item.series || []).map((point) => point.month)))].sort();
  const latestMonth = new Date().toISOString().slice(0, 7);

  return (
    <>
      <PageHeading eyebrow="PROJECT CONTROL" title="Progress dashboard" description="Compare approved construction progress against the monthly plan." />
      <section className="panel">
        <div className="panel-toolbar">
          <div><strong>Package performance</strong><small>Approved quantities are calculated from RFI intervals.</small></div>
          <select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
            {packages.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
          </select>
        </div>
        {!packages.length ? <EmptyState title="No assigned packages" detail="Ask an administrator to assign a road package to this account." /> : loading ? <div className="loading">Loading project metrics…</div> : error ? <div className="alert alert-error">{error}</div> : dashboard && (
          <div style={{ padding: 22 }}>
            <div className="stats-grid">
              <StatCard label="Total planned" value={`${totals.planned.toFixed(2)} km`} detail="Sum of monthly layer plans" />
              <StatCard label="Approved progress" value={`${totals.actual.toFixed(2)} km`} detail="Approved RFI quantities" />
              <StatCard label="Plan variance" value={`${(totals.actual - totals.planned).toFixed(2)} km`} detail="Approved minus planned" />
              <StatCard label="Layers tracked" value={layers.length} detail="Active construction layers" />
            </div>

            <div className="section-title"><h2>Layer-wise progress</h2><span className="muted">Cumulative kilometres</span></div>
            {layers.length ? layers.map((item) => {
              const actual = Number(item.actualTodayKm || 0);
              const planned = Number(item.totalPlannedKm || 0);
              const max = Math.max(actual, planned, 0.1);
              const latest = [...(item.series || [])].sort((a, b) => a.month.localeCompare(b.month)).at(-1);
              const behind = item.daysBehind;
              return (
                <div className="progress-row" key={item.layer.id}>
                  <div className="progress-label">
                    <strong>{item.layer.name} <span className="muted">({item.layer.code})</span></strong>
                    <span>{actual.toFixed(2)} / {planned.toFixed(2)} km{behind !== null && behind !== undefined ? ` · ${Math.max(0, behind)} days behind` : ""}</span>
                  </div>
                  <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, actual / max * 100)}%` }} /></div>
                  {latest && <small className="muted">Latest month {latest.month}: planned {Number(latest.plannedCumulativeKm).toFixed(2)} km · actual {Number(latest.actualCumulativeKm).toFixed(2)} km</small>}
                </div>
              );
            }) : <EmptyState title="No active layers" detail="Configure active construction layers to see progress." />}

            <div className="section-title"><h2>Monthly planned vs actual</h2><span className="muted">Cumulative kilometres by layer</span></div>
            {monthRows.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Layer</th><th>Month</th><th>Monthly plan</th><th>Monthly actual</th><th>Cumulative plan</th><th>Cumulative actual</th></tr></thead>
                  <tbody>
                    {layers.flatMap((item) => (item.series || []).map((point) => (
                      <tr key={`${item.layer.id}-${point.month}`}>
                        <td><strong>{item.layer.code}</strong><small>{item.layer.name}</small></td>
                        <td>{point.month}</td>
                        <td>{Number(point.plannedMonthlyKm).toFixed(3)} km</td>
                        <td>{Number(point.actualMonthlyKm).toFixed(3)} km</td>
                        <td>{Number(point.plannedCumulativeKm).toFixed(3)} km</td>
                        <td>{Number(point.actualCumulativeKm).toFixed(3)} km</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="No monthly plan data" detail="Upload monthly planned quantities to compare planned and actual progress." />}

            <div className="section-title"><h2>Chainage strip</h2><span className="muted">Segment widths are proportional to chainage length</span></div>
            <div className="strip-list">
              {stripLayers.map((layer) => (
                <div className="strip-row" key={layer.layerId}>
                  <strong>{layer.layerName}</strong>
                  <div className="strip-track" title={`${layer.layerName} chainage coverage`}>
                    {(layer.segments || []).map((segment, index) => (
                      <span
                        key={`${segment.fromChainage}-${segment.toChainage}-${index}`}
                        className={`strip-segment ${String(segment.status || "").toLowerCase()}`}
                        style={{ flexGrow: Math.max(1, segment.lengthMetres || segment.toChainage - segment.fromChainage), flexBasis: 0 }}
                        title={`${segment.fromLabel || formatChainage(segment.fromChainage)} – ${segment.toLabel || formatChainage(segment.toChainage)} · ${segment.status}${segment.rfis?.length ? ` · ${segment.rfis.map((rfi) => rfi.number).join(", ")}` : " · No RFI"}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="muted" style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 12 }}>
              <span>🟩 Approved</span><span>🟦 Submitted / scheduled / inspected</span><span>🟥 Rejected</span><span>⬜ Draft / no RFI</span>
            </div>

            <div className="section-title"><h2>Attention required</h2><span className="muted">Automatically identified workflow delays</span></div>
            {stuckApprovals.length === 0 && waitingInspections.length === 0 ? (
              <div className="alert alert-success">No stuck construction stretches or overdue inspections were identified.</div>
            ) : (
              <div className="stack">
                {stuckApprovals.map((item) => (
                  <div className="alert alert-error" key={`stuck-${item.rfiId}`}>
                    <strong>{item.rfiNumber}</strong> · {item.layerName} approved {item.ageDays} days ago, but {item.nextLayerName} has not started on {formatChainage(item.fromChainage)}–{formatChainage(item.toChainage)}.
                  </div>
                ))}
                {waitingInspections.map((item) => (
                  <div className="alert alert-error" key={`waiting-${item.rfiId}`}>
                    <strong>{item.rfiNumber}</strong> · {item.status} for {item.waitingHours} hours; inspection is waiting for attention ({formatChainage(item.fromChainage)}–{formatChainage(item.toChainage)}).
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function Plans({ packages, layers, token }) {
  const [packageId, setPackageId] = useState(packages[0]?.id || "");
  const [layerId, setLayerId] = useState(layers[0]?.id || "");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [plannedKm, setPlannedKm] = useState("");
  const [csv, setCsv] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!packageId && packages[0]) setPackageId(packages[0].id);
    if (!layerId && layers[0]) setLayerId(layers[0].id);
  }, [packages, layers, packageId, layerId]);

  async function submitEntry(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const result = await request(`/rfis/packages/${packageId}/plans`, token, {
        method: "POST",
        body: JSON.stringify({ layerId, month, plannedKm: Number(plannedKm) }),
      });
      setMessage(result.message || "Monthly plan saved.");
      setPlannedKm("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCsv(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const result = await request(`/rfis/packages/${packageId}/plans/csv`, token, {
        method: "POST",
        body: JSON.stringify({ csvText: csv }),
      });
      setMessage(result.message || "CSV plan uploaded.");
      setCsv("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading eyebrow="PROJECT CONTROL" title="Monthly planning" description="Enter planned quantities by layer or upload a CSV plan." />
      <section className="panel form-panel">
        <form className="stack" onSubmit={submitEntry}>
          <h2>Plan entry</h2>
          <div className="form-grid">
            <Field label="Package">
              <select value={packageId} onChange={(e) => setPackageId(e.target.value)} required>
                {packages.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
              </select>
            </Field>
            <Field label="Layer">
              <select value={layerId} onChange={(e) => setLayerId(e.target.value)} required>
                {layers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Month">
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
            </Field>
            <Field label="Planned kilometres">
              <input type="number" min="0.001" max="20" step="0.001" value={plannedKm} onChange={(e) => setPlannedKm(e.target.value)} required />
            </Field>
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}
          <div className="form-footer"><span className="muted">Saving an existing month/layer updates its plan.</span><Button disabled={busy}>Save plan</Button></div>
        </form>
      </section>
      <section className="panel form-panel">
        <form className="stack" onSubmit={submitCsv}>
          <h2>CSV upload</h2>
          <p className="muted">Paste CSV content using exactly these columns: month, layerCode, plannedKm.</p>
          <Field label="CSV content">
            <textarea rows="7" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"month,layerCode,plannedKm\n2026-12,GSB,1.5"} required />
          </Field>
          <div className="form-footer"><span className="muted">Upload is validated by the API.</span><Button disabled={busy || !csv.trim()}>Upload CSV</Button></div>
        </form>
      </section>
    </>
  );
}

function Users({ packages, token }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    name: "", email: "", password: "", role: "CONTRACTOR", packageIds: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request("/admin/users", token);
      setUsers(result.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function togglePackage(id) {
    setForm((current) => ({
      ...current,
      packageIds: current.packageIds.includes(id)
        ? current.packageIds.filter((item) => item !== id)
        : [...current.packageIds, id],
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/admin/users", token, {
        method: "POST",
        body: JSON.stringify(form),
      });
      setMessage(result.message || "User created.");
      setForm({ name: "", email: "", password: "", role: "CONTRACTOR", packageIds: [] });
      await loadUsers();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading eyebrow="ADMINISTRATION" title="User management" description="Create accounts and assign users to road packages." />
      <section className="panel form-panel">
        <form onSubmit={submit} className="stack">
          <h2>Create user</h2>
          <div className="form-grid">
            <Field label="Full name"><input value={form.name} onChange={(e) => update("name", e.target.value)} minLength="2" maxLength="120" required /></Field>
            <Field label="Email"><input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} required /></Field>
            <Field label="Temporary password"><input type="password" value={form.password} onChange={(e) => update("password", e.target.value)} minLength="8" required /></Field>
            <Field label="Role">
              <select value={form.role} onChange={(e) => update("role", e.target.value)}>
                <option value="CONTRACTOR">Contractor</option>
                <option value="ENGINEER">Engineer</option>
                <option value="PM">Project Manager</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </Field>
          </div>
          <div className="field">
            <span>Package assignments</span>
            <div className="checkbox-grid">
              {packages.map((item) => (
                <label key={item.id} className="checkbox-item">
                  <input type="checkbox" checked={form.packageIds.includes(item.id)} onChange={() => togglePackage(item.id)} />
                  {item.code} — {item.name}
                </label>
              ))}
            </div>
            {form.role === "CONTRACTOR" && <small className="muted">At least one package is required for contractors.</small>}
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}
          <div className="form-footer"><span className="muted">Passwords are stored using scrypt hashing.</span><Button disabled={busy}>{busy ? "Creating…" : "Create account"}</Button></div>
        </form>
      </section>
      <section className="panel">
        <div className="panel-toolbar"><div><strong>Existing users</strong><small>{users.length} accounts</small></div><Button variant="secondary" onClick={loadUsers}>Refresh</Button></div>
        {loading ? <div className="loading">Loading users…</div> : error ? <div className="alert alert-error">{error}</div> : (
          <div className="table-wrap"><table>
            <thead><tr><th>User</th><th>Role</th><th>Packages</th><th>State</th></tr></thead>
            <tbody>{users.map((item) => (
              <tr key={item.id}>
                <td><strong>{item.name}</strong><small>{item.email}</small></td>
                <td>{ROLE_LABELS[item.role] || item.role}</td>
                <td>{item.packageAssignments.map((assignment) => assignment.package.code).join(", ") || "—"}</td>
                <td><Status value={item.active ? "APPROVED" : "REJECTED"} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}

function Overview({ user, packages, rfis }) {
  const counts = rfis.reduce((result, item) => {
    result[item.status] = (result[item.status] || 0) + 1;
    return result;
  }, {});

  return (
    <>
      <PageHeading eyebrow="ADMINISTRATION" title="Workspace overview" description="A snapshot of the RFI workflow across configured road packages." />
      <div className="stats-grid">
        <StatCard label="Road packages" value={packages.length} detail="Active packages" />
        <StatCard label="Total RFIs" value={rfis.length} detail="Visible requests" />
        <StatCard label="Awaiting action" value={(counts.SUBMITTED || 0) + (counts.INSPECTED || 0)} detail="Submitted or inspected" />
        <StatCard label="Approved" value={counts.APPROVED || 0} detail="Approved RFIs" />
      </div>
      <section className="panel">
        <div className="panel-toolbar"><div><strong>Workflow status</strong><small>Current RFI distribution</small></div></div>
        <div className="status-summary">
          {Object.entries(counts).map(([status, count]) => <div key={status}><Status value={status} /><strong>{count}</strong></div>)}
          {!Object.keys(counts).length && <EmptyState title="No RFIs yet" detail="Requests will appear when contractors create them." />}
        </div>
      </section>
      <section className="panel">
        <div className="panel-toolbar"><div><strong>Signed in as</strong><small>{ROLE_LABELS[user.role]}</small></div></div>
        <p>{user.name} · {user.email}</p>
      </section>
    </>
  );
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [page, setPage] = useState("");
  const [packages, setPackages] = useState([]);
  const [layers, setLayers] = useState([]);
  const [rfis, setRfis] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const token = session?.token;
  const user = session?.user;

  useEffect(() => {
    function handleSessionExpired() {
      localStorage.removeItem("rfi-session");
      setSession(null);
      setPackages([]);
      setLayers([]);
      setRfis([]);
      setPage("");
      setError("Your session has expired. Please sign in again.");
    }

    window.addEventListener("rfi-session-expired", handleSessionExpired);
    return () => window.removeEventListener("rfi-session-expired", handleSessionExpired);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    setError("");

    try {
      const [metadata, rfiResult] = await Promise.all([
        request("/meta", token),
        request("/rfis", token),
      ]);
      setPackages(metadata.packages || []);
      setLayers(metadata.layers || []);
      setRfis(rfiResult.rfis || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    if (session?.user) {
      const defaults = {
        ADMIN: "overview",
        CONTRACTOR: "rfis",
        ENGINEER: "rfis",
        PM: "dashboard",
      };
      setPage(defaults[session.user.role] || "rfis");
      loadWorkspace();
    }
  }, [session?.user?.id, loadWorkspace]);

  async function login(email, password) {
    const result = await request("/auth/login", null, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const next = { token: result.token, user: result.user };
    localStorage.setItem("rfi-session", JSON.stringify(next));
    setSession(next);
  }

  function logout() {
    localStorage.removeItem("rfi-session");
    setSession(null);
    setPackages([]);
    setLayers([]);
    setRfis([]);
    setPage("");
  }

  async function createRfi(payload) {
    await request("/rfis", token, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadWorkspace();
    setPage("rfis");
  }

  async function handleAction(rfi, action, payload = {}) {
    const paths = {
      submit: "submit",
      schedule: "schedule",
      inspect: "inspect",
      approve: "approve",
      reject: "reject",
      partial: "partially-approve",
      resubmit: "resubmit",
    };

    const body = { expectedVersion: rfi.version, ...payload };

    setBusyId(rfi.id);
    setError("");

    try {
      await request(`/rfis/${rfi.id}/${paths[action]}`, token, {
        method: "POST",
        body: JSON.stringify(body),
      });
      await loadWorkspace();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  }

  if (!session?.token || !session?.user) {
    return <Login onLogin={login} notice={error} />;
  }

  let content;

  if (page === "overview" && user.role === "ADMIN") {
    content = <Overview user={user} packages={packages} rfis={rfis} />;
  } else if (page === "users" && user.role === "ADMIN") {
    content = <Users packages={packages} token={token} />;
  } else if (page === "create" && user.role === "CONTRACTOR") {
    content = <CreateRfi packages={packages} layers={layers} onCreated={createRfi} />;
  } else if (page === "dashboard" && user.role === "PM") {
    content = <Dashboard packages={packages} token={token} />;
  } else if (page === "plans" && user.role === "PM") {
    content = <Plans packages={packages} layers={layers} token={token} />;
  } else {
    content = (
      <RfiRegister
        user={user}
        rfis={rfis}
        loading={loading}
        error={error}
        refresh={loadWorkspace}
        onAction={handleAction}
        busyId={busyId}
        packages={packages}
        layers={layers}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar user={user} page={page} setPage={setPage} onLogout={logout} />
      <main className="main-area">
        <header className="topbar">
          <div><span className="online-dot" /> Project workspace <span className="topbar-divider">/</span> {ROLE_LABELS[user.role]}</div>
          <button className="topbar-refresh" disabled={loading} onClick={loadWorkspace}>{loading ? "Refreshing…" : "↻ Refresh data"}</button>
        </header>
        <div className="content-area">
          {error && page !== "rfis" && <div className="alert alert-error global-error">{error}</div>}
          {content}
        </div>
        <footer className="footer">RFI Workflow · Layer-wise construction progress monitoring</footer>
      </main>
    </div>
  );
}