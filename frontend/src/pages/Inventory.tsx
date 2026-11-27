import { useEffect, useState, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, inr, dmy, errMsg } from "../api";
import { Search, SlidersHorizontal, ChevronLeft, ChevronRight } from "lucide-react";

const STATE_BADGE: Record<string, string> = {
  expired: "badge-red",
  return_window_open: "badge-green",
  return_window_missed: "badge-amber",
  not_yet_returnable: "badge-stone",
  no_policy: "badge-stone",
};

const STATE_LABEL: Record<string, string> = {
  expired: "Expired",
  return_window_open: "Return window open",
  return_window_missed: "Return window missed",
  not_yet_returnable: "Not yet returnable",
  no_policy: "No distributor policy",
};

export function Inventory() {
  const [sp] = useSearchParams();
  const [rows, setRows] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [state, setState] = useState(sp.get("state") ?? "");
  const [dist, setDist] = useState("");
  const [dists, setDists] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const SIZE = 15;
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [retBatch, setRetBatch] = useState<any | null>(null);
  const [retCredit, setRetCredit] = useState("");
  const [confirmDelId, setConfirmDelId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(() =>
    api.get("/batches", {
      params: { q: q || undefined, status: status || undefined, state: state || undefined, distributor_id: dist || undefined, page, size: SIZE },
    }).then((r) => { setRows(r.data.items); setTotal(r.data.total); })
      .catch((e) => setErr(errMsg(e))), [q, status, state, dist, page]); // eslint-disable-line

  useEffect(() => { api.get("/distributors").then((r) => setDists(r.data)); }, []);
  useEffect(() => { load(); }, [status, state, dist, page]); // eslint-disable-line

  async function del(id: number) {
    setBusy(true); setErr("");
    try { await api.delete(`/batches/${id}`); setConfirmDelId(null); setMsg("Batch deleted"); load(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  async function submitReturn() {
    if (!retBatch) return;
    const n = Number(retCredit);
    if (retCredit.trim() === "" || isNaN(n) || n < 0) { setErr("Enter a valid credit amount (0 or more)"); return; }
    setBusy(true); setErr("");
    try { await api.post(`/batches/${retBatch.id}/return`, { credit_received: n }); setRetBatch(null); setMsg("Return recorded"); load(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  const totalPages = Math.ceil(total / SIZE);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="section-title">Inventory</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            {total > 0 ? `${total} batch${total > 1 ? "es" : ""}` : "No batches found"}
          </p>
        </div>
        <Link className="btn gap-1.5" to="/add">
          <span className="text-lg leading-none">+</span> Add
        </Link>
      </div>

      {/* Search bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-3.5 text-stone-400" />
          <input
            aria-label="Search"
            className="input pl-9"
            placeholder="Search product name…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { setPage(1); load(); } }}
          />
        </div>
        <button
          className={showFilters ? "btn gap-1.5" : "btn-ghost gap-1.5"}
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal size={15} /> Filters
        </button>
        <button className="btn" onClick={() => { setPage(1); load(); }}>Search</button>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="card space-y-3 border-forest-200 bg-forest-50 py-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Status</label>
              <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="active">Active</option>
                <option value="returned">Returned</option>
                <option value="">All</option>
              </select>
            </div>
            <div>
              <label className="label">Return state</label>
              <select className="input" value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}>
                <option value="">Any</option>
                <option value="return_window_open">Return window open</option>
                <option value="return_window_missed">Return window missed</option>
                <option value="not_yet_returnable">Not yet returnable</option>
                <option value="expired">Expired</option>
                <option value="no_policy">No policy</option>
              </select>
            </div>
            <div>
              <label className="label">Distributor</label>
              <select className="input" value={dist} onChange={(e) => { setDist(e.target.value); setPage(1); }}>
                <option value="">All distributors</option>
                {dists.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
          <button className="btn-ghost !min-h-0 !py-1.5 text-xs" onClick={() => { setStatus("active"); setState(""); setDist(""); setPage(1); }}>
            Clear filters
          </button>
        </div>
      )}

      {/* Feedback messages */}
      {msg && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{msg}</p>}
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      {/* Return form inline panel */}
      {retBatch && (
        <div className="card border-forest-300 bg-forest-50 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-semibold text-forest-900">Record return — {retBatch.product_name}</p>
              <p className="text-xs text-stone-600 mt-0.5">
                Batch {retBatch.batch_number || "—"} · Qty {retBatch.quantity} ·
                Estimated credit: <b>{inr(retBatch.estimated_credit)}</b>
              </p>
            </div>
            <button className="text-stone-400 hover:text-stone-700" onClick={() => setRetBatch(null)}>✕</button>
          </div>
          <div>
            <label className="label" htmlFor="ret-credit">Actual credit received from distributor (₹)</label>
            <input id="ret-credit" type="number" min={0} step="any" className="input" value={retCredit}
              onChange={(e) => setRetCredit(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1" disabled={busy} onClick={submitReturn}>
              {busy ? "Saving…" : "Confirm return"}
            </button>
            <button className="btn-ghost" disabled={busy} onClick={() => setRetBatch(null)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Batch list */}
      {!rows ? (
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="card h-24 bg-stone-50 animate-pulse" />)}
        </div>
      ) : rows.length === 0 ? (
        <div className="card py-12 text-center">
          <p className="text-2xl mb-2">📦</p>
          <p className="font-medium text-stone-700">No batches found</p>
          <p className="text-sm text-stone-500 mt-1">Try a different search or filter, or add your first product.</p>
          <Link className="btn mt-4 inline-flex" to="/add">Add product</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((b) => {
            const badge = STATE_BADGE[b.return_state] ?? "badge-stone";
            const label = STATE_LABEL[b.return_state] ?? b.return_state;
            const daysLeft = b.expiry_date
              ? Math.ceil((new Date(b.expiry_date).getTime() - Date.now()) / 86400000)
              : null;

            return (
              <div key={b.id}
                className={`card space-y-2 ${b.return_state === "expired" ? "border-red-200 bg-red-50/40" : b.return_state === "return_window_open" ? "border-forest-200" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{b.product_name}</p>
                    <p className="text-xs text-stone-500">
                      {b.batch_number ? `Batch ${b.batch_number}` : "No batch no."} · {b.category}
                      {b.distributor_id && dists.find(d => d.id === b.distributor_id) &&
                        ` · ${dists.find(d => d.id === b.distributor_id)?.name}`}
                    </p>
                  </div>
                  <span className={`${badge} shrink-0`}>{label}</span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="text-stone-700">Qty: <b>{b.quantity}</b></span>
                  <span className="text-stone-700">Price: <b>{inr(b.purchase_price)}</b></span>
                  <span className={`font-medium ${daysLeft !== null && daysLeft < 0 ? "text-red-700" : daysLeft !== null && daysLeft <= 15 ? "text-amber-700" : "text-stone-700"}`}>
                    Expiry: <b>{dmy(b.expiry_date)}</b>
                    {daysLeft !== null && ` (${daysLeft < 0 ? Math.abs(daysLeft) + "d ago" : daysLeft + "d left"})`}
                  </span>
                </div>

                {b.return_cutoff && (
                  <p className="text-xs text-stone-500">
                    Return window: {dmy(b.window_opens)} → <b>last date {dmy(b.return_cutoff)}</b>
                  </p>
                )}

                {b.status === "returned" && (
                  <p className="text-xs font-medium text-green-700">
                    ✓ Returned · Credit received: {inr(b.credit_received)}
                  </p>
                )}

                {b.status === "active" && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-stone-100">
                    <Link className="btn-ghost !min-h-0 !py-1.5 text-xs" to={`/edit/${b.id}`}>View / Edit</Link>
                    <button
                      className="btn-ghost !min-h-0 !py-1.5 text-xs"
                      onClick={() => { setRetBatch(b); setRetCredit(String(b.estimated_credit ?? 0)); setErr(""); setMsg(""); }}>
                      Record return
                    </button>
                    {confirmDelId === b.id ? (
                      <>
                        <button className="btn-danger !min-h-0 !py-1.5 text-xs" disabled={busy} onClick={() => del(b.id)}>
                          Confirm delete
                        </button>
                        <button className="btn-ghost !min-h-0 !py-1.5 text-xs" disabled={busy} onClick={() => setConfirmDelId(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button className="btn-ghost !min-h-0 !py-1.5 text-xs text-red-600" onClick={() => setConfirmDelId(b.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button className="btn-ghost gap-1" disabled={page === 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={16} /> Previous
          </button>
          <span className="text-sm text-stone-600">Page {page} of {totalPages}</span>
          <button className="btn-ghost gap-1" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
