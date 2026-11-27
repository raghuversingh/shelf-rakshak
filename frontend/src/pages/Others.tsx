import { useEffect, useState, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
} from "recharts";
import { api, inr, dmy, errMsg } from "../api";
import { z } from "zod";
import { Link } from "react-router-dom";
import {
  Bell, ChevronDown, ChevronUp, Download, Plus, Pencil, Trash2, Check, X, AlertCircle,
} from "lucide-react";

/* ───────────────────────── shared helper hook ───────────────────────── */
function useGet<T>(url: string) {
  const [d, setD] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const reload = useCallback(
    () => api.get(url).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))),
    [url],
  );
  useEffect(() => { reload(); }, [reload]);
  return { d, err, reload };
}

/* ═══════════════════════════ REMINDERS PAGE ═══════════════════════════ */
export function Reminders() {
  const { d, err, reload } = useGet<any[]>("/reminders");
  const logs = useGet<any[]>("/notification-logs");
  const [m, setM] = useState("");
  const [runErr, setRunErr] = useState("");
  const [running, setRunning] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  async function run() {
    setRunErr(""); setM("");
    setRunning(true);
    try {
      const r = await api.post("/reminders/run-due");
      setM(`Processed ${r.data.processed} reminder${r.data.processed !== 1 ? "s" : ""} (${r.data.mode} mode — simulated, nothing was actually delivered).`);
      reload();
      logs.reload();
    } catch (x) { setRunErr(errMsg(x)); }
    finally { setRunning(false); }
  }

  const statusBadge: Record<string, string> = {
    pending: "badge-amber",
    sent: "badge-green",
    failed: "badge-red",
  };

  const byKind = (kind: string) => (d ?? []).filter((n: any) => n.kind === kind);
  const kinds = [...new Set((d ?? []).map((n: any) => n.kind))] as string[];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Reminders</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            Scheduled notifications for return deadlines and product expiry.
          </p>
        </div>
        <button className="btn-ghost gap-2" disabled={running} onClick={run}>
          <Bell size={15} /> {running ? "Running…" : "Run due reminders"}
        </button>
      </div>

      {m && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{m}</p>}
      {(err || runErr) && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err || runErr}</p>}

      {!d ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card h-16 animate-pulse bg-stone-50" />)}</div>
      ) : d.length === 0 ? (
        <div className="card py-10 text-center">
          <Bell size={28} className="mx-auto text-stone-300 mb-2" />
          <p className="font-medium text-stone-700">No reminders yet</p>
          <p className="text-sm text-stone-500 mt-1">Reminders are created automatically when you add batches.</p>
          <Link className="btn mt-4 inline-flex" to="/add">Add your first batch</Link>
        </div>
      ) : (
        <div className="space-y-5">
          {kinds.map((kind) => (
            <div key={kind}>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-stone-500 capitalize">
                {kind} reminders
              </h3>
              <div className="space-y-2">
                {byKind(kind).map((n: any) => (
                  <div key={n.id}
                    className={`card flex items-center justify-between gap-4 ${n.was_late ? "border-amber-200 bg-amber-50/40" : ""}`}>
                    <div className="min-w-0">
                      <p className="font-medium capitalize text-stone-900 text-sm">
                        {n.kind} · {n.channel}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {n.was_late ? "⚠ Reminder date had already passed — " : ""}
                        Scheduled {dmy(n.scheduled_for)}
                        {n.simulated && " · simulated (not delivered)"}
                      </p>
                      {n.batch_id && (
                        <Link to={`/edit/${n.batch_id}`} className="text-xs text-forest-600 underline">
                          View batch
                        </Link>
                      )}
                    </div>
                    <span className={statusBadge[n.status] ?? "badge-stone"}>{n.status}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notification history */}
      <div>
        <button
          className="flex w-full items-center justify-between py-2 text-left"
          onClick={() => { setShowLogs(!showLogs); if (!showLogs) logs.reload(); }}>
          <span className="font-semibold text-stone-900">Notification history</span>
          {showLogs ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showLogs && (
          <div className="mt-2 space-y-2">
            {logs.err && <p className="text-sm text-red-600">{logs.err}</p>}
            {!logs.d ? (
              <p className="text-sm text-stone-400">Loading…</p>
            ) : logs.d.length === 0 ? (
              <p className="text-sm text-stone-500">No notifications sent yet.</p>
            ) : (
              logs.d.map((l: any) => (
                <div key={l.id} className="card flex items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="font-medium capitalize">{l.channel}</span>
                    {l.simulated && <span className="ml-2 badge-stone text-xs">simulated</span>}
                    <p className="text-xs text-stone-400">{new Date(l.at).toLocaleString("en-GB")}</p>
                  </div>
                  <span className={l.status === "sent" ? "badge-green" : "badge-red"}>{l.status}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════ SETTINGS PAGE ════════════════════════════ */
export function SettingsPage() {
  const { d, err, reload } = useGet<any>("/settings");
  const [s, setS] = useState<any>(null);
  const [vc, setVc] = useState<{ ch: string; dev?: string } | null>(null);
  const [code, setCode] = useState("");
  const [m, setM] = useState("");
  const [e, setE] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (d) setS({ ...d }); }, [d]);

  if (!s) return <p className="text-sm text-stone-500">{err || "Loading settings…"}</p>;

  const set = (k: string, v: any) => setS((p: any) => ({ ...p, [k]: v }));

  async function save() {
    setE(""); setM("");
    const days = z.coerce.number().int().min(0).max(365);
    if (!days.safeParse(s.return_reminder_days).success || !days.safeParse(s.expiry_reminder_days).success) {
      return setE("Reminder days must be a whole number between 0 and 365.");
    }
    setSaving(true);
    try {
      await api.put("/settings", {
        return_reminder_days: Number(s.return_reminder_days),
        expiry_reminder_days: Number(s.expiry_reminder_days),
        email_on: s.email_on, sms_on: s.sms_on, whatsapp_on: s.whatsapp_on,
        contact_email: s.contact_email || null,
        contact_phone: s.contact_phone || null,
      });
      setM("Settings saved. Existing reminders have been rescheduled.");
    } catch (x) { setE(errMsg(x)); }
    finally { setSaving(false); }
  }

  async function reqV(ch: string) {
    setE("");
    try {
      const r = await api.post("/settings/verify/request", { channel: ch });
      setVc({ ch, dev: r.data.dev_code });
    } catch (x) { setE(errMsg(x)); }
  }

  async function confV() {
    setE("");
    try {
      await api.post("/settings/verify/confirm", { channel: vc!.ch, code });
      setM("Contact verified successfully.");
      setVc(null); setCode("");
      reload();
    } catch (x) { setE(errMsg(x)); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="section-title">Settings</h2>
        <p className="mt-0.5 text-sm text-stone-500">Configure reminder preferences and notification channels.</p>
      </div>

      {/* Reminders */}
      <div className="card space-y-4">
        <p className="font-semibold text-stone-900">Reminder timing</p>
        <div>
          <label className="label" htmlFor="r">Days before distributor return cutoff</label>
          <input id="r" type="number" min={0} className="input" value={s.return_reminder_days}
            onChange={(x) => set("return_reminder_days", x.target.value)} />
          <p className="mt-1 text-xs text-stone-400">
            E.g. 7 means you'll be reminded 7 days before the last day to return.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="x">Days before product expiry</label>
          <input id="x" type="number" min={0} className="input" value={s.expiry_reminder_days}
            onChange={(x) => set("expiry_reminder_days", x.target.value)} />
        </div>
      </div>

      {/* Channels */}
      <div className="card space-y-4">
        <p className="font-semibold text-stone-900">Notification channels</p>
        {[["email_on", "Email"], ["sms_on", "SMS"], ["whatsapp_on", "WhatsApp"]].map(([k, l]) => (
          <label key={k} className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-200 px-4 py-3 hover:bg-stone-50">
            <span className="text-sm font-medium text-stone-700">{l}</span>
            <div className={`relative h-6 w-11 rounded-full transition-colors ${s[k] ? "bg-forest-600" : "bg-stone-300"}`}
              onClick={() => set(k, !s[k])}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${s[k] ? "left-5" : "left-0.5"}`} />
            </div>
          </label>
        ))}
      </div>

      {/* Contact details */}
      <div className="card space-y-4">
        <p className="font-semibold text-stone-900">Contact details</p>
        <div>
          <label className="label" htmlFor="ce">Email address</label>
          <div className="flex gap-2">
            <input id="ce" type="email" className="input" value={s.contact_email || ""}
              onChange={(x) => set("contact_email", x.target.value)} placeholder="shopkeeper@example.com" />
            <button className="btn-ghost shrink-0" disabled={!s.contact_email} onClick={() => reqV("email")}>
              Verify
            </button>
          </div>
          <p className={`mt-1 text-xs font-medium ${s.email_verified ? "text-green-700" : "text-amber-600"}`}>
            {s.email_verified ? "✓ Verified" : "⚠ Not verified"}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="cp">Mobile number (WhatsApp / SMS)</label>
          <div className="flex gap-2">
            <input id="cp" className="input" placeholder="+919876543210" value={s.contact_phone || ""}
              onChange={(x) => set("contact_phone", x.target.value)} />
            <button className="btn-ghost shrink-0" disabled={!s.contact_phone} onClick={() => reqV("phone")}>
              Verify
            </button>
          </div>
          <p className={`mt-1 text-xs font-medium ${s.phone_verified ? "text-green-700" : "text-amber-600"}`}>
            {s.phone_verified ? "✓ Verified" : "⚠ Not verified"}
          </p>
        </div>

        {vc && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3">
            <p className="text-sm font-medium text-blue-900">Verify your {vc.ch}</p>
            {vc.dev && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                <AlertCircle size={12} className="inline mr-1" />
                Development mode — code not actually sent: <strong>{vc.dev}</strong>
              </div>
            )}
            <input aria-label="Verification code" className="input tracking-widest text-center text-xl font-bold"
              inputMode="numeric" maxLength={6} placeholder="000000"
              value={code} onChange={(x) => setCode(x.target.value)} />
            <div className="flex gap-2">
              <button className="btn flex-1" onClick={confV}>Confirm code</button>
              <button className="btn-ghost" onClick={() => { setVc(null); setCode(""); }}>Cancel</button>
            </div>
          </div>
        )}

        <p className="text-xs text-stone-400">Save your contact details first, then click Verify. In development mode, the verification code is shown here instead of being delivered.</p>
      </div>

      {m && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{m}</p>}
      {e && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{e}</p>}
      <button className="btn w-full" disabled={saving} onClick={save}>
        {saving ? "Saving…" : "Save settings"}
      </button>
    </div>
  );
}

/* ═══════════════════════════ REPORTS PAGE ═════════════════════════════ */
export function Reports() {
  const [rg, setRg] = useState({ from: "", to: "" });
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get("/reports", { params: { date_from: rg.from || undefined, date_to: rg.to || undefined } })
      .then((r) => setD(r.data))
      .catch((e) => setErr(errMsg(e)))
      .finally(() => setLoading(false));
  }, [rg]);

  function downloadCsv() {
    if (!d) return;
    const rows = [
      ["Metric", "Value (INR)"],
      ["Inventory value (at cost)", d.inventory_value],
      ["Expired stock value", d.expired_stock_value],
      ["Potential return credit (ESTIMATE)", d.potential_return_credit_estimated],
      ["Credit actually recorded (VERIFIED)", d.credit_recorded_verified],
      ["Batches returned", d.batches_returned],
      [],
      ["Category", "Stock Value (INR)"],
      ...d.value_by_category.map((c: any) => [c.category, c.value]),
    ];
    const csv = rows.map((r) => r.map((v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shelf-rakshak-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return (
    <div className="space-y-4 animate-pulse">
      {[1,2,3].map(i => <div key={i} className="card h-20 bg-stone-100" />)}
    </div>
  );
  if (err) return <p className="card text-red-700">{err}</p>;
  if (!d) return null;

  const kpis = [
    { label: "Inventory value (at cost)", value: d.inventory_value, color: "", note: "" },
    { label: "Expired stock value", value: d.expired_stock_value, color: "text-red-700", note: "Stock that cannot be returned" },
    { label: "Potential return credit", value: d.potential_return_credit_estimated, color: "text-amber-700", note: "ESTIMATE only — based on return window open batches" },
    { label: "Credit recorded (verified)", value: d.credit_recorded_verified, color: "text-green-700", note: "Only from confirmed returns in date range" },
  ];

  const pieData = d.value_by_category.filter((c: any) => c.value > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Reports</h2>
          <p className="mt-0.5 text-sm text-stone-500">Financial summary of your inventory and distributor returns.</p>
        </div>
        <button className="btn-ghost gap-2" onClick={downloadCsv}>
          <Download size={15} /> Export CSV
        </button>
      </div>

      {/* Date filter */}
      <div className="card border-stone-200">
        <p className="mb-3 text-sm font-semibold text-stone-700">Filter recorded returns by date</p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="df">From</label>
            <input id="df" type="date" className="input" value={rg.from} onChange={(x) => setRg({ ...rg, from: x.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="dt">To</label>
            <input id="dt" type="date" className="input" value={rg.to} onChange={(x) => setRg({ ...rg, to: x.target.value })} />
          </div>
          {(rg.from || rg.to) && (
            <button className="btn-ghost !min-h-0 !py-2 text-xs" onClick={() => setRg({ from: "", to: "" })}>
              Clear
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-stone-400">The date range applies to recorded returns only. Stock values are always current.</p>
      </div>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-3">
        {kpis.map(({ label, value, color, note }) => (
          <div key={label} className="card">
            <p className="text-xs font-medium text-stone-500">{label}</p>
            <p className={`mt-1 text-xl font-bold ${color}`}>{inr(value)}</p>
            {note && <p className="mt-1 text-xs text-stone-400">{note}</p>}
          </div>
        ))}
      </div>

      <p className="text-sm text-stone-700">Batches returned: <strong>{d.batches_returned}</strong></p>

      {/* Bar chart */}
      {d.value_by_category.length > 0 && (
        <div className="card">
          <p className="mb-3 font-semibold text-stone-900">Stock value by category</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.value_by_category} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => [inr(v), "Stock value"]} />
                <Bar dataKey="value" fill="#245636" radius={[6, 6, 0, 0]}>
                  {d.value_by_category.map((_: any, i: number) => (
                    <Cell key={i} fill={i % 2 === 0 ? "#245636" : "#2f6b45"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Pie chart */}
      {pieData.length > 1 && (
        <div className="card">
          <p className="mb-3 font-semibold text-stone-900">Category breakdown</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="category" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {pieData.map((_: any, i: number) => {
                    const shades = ["#245636","#2f6b45","#3d8259","#5e9f78","#8ebfa0","#b9d9c3"];
                    return <Cell key={i} fill={shades[i % shades.length]} />;
                  })}
                </Pie>
                <Tooltip formatter={(v: number) => inr(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {d.value_by_category.length === 0 && (
        <div className="card py-10 text-center">
          <p className="text-2xl mb-2">📊</p>
          <p className="text-stone-500 text-sm">No inventory data yet. Add products to see reports.</p>
          <Link className="btn mt-4 inline-flex" to="/add">Add product</Link>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════ DISTRIBUTORS PAGE ════════════════════════ */
const policySchema = z.object({
  name: z.string().trim().min(1, "Enter the distributor name"),
  open: z.coerce.number().int().min(0, "Days cannot be negative"),
  cutoff: z.coerce.number().int().min(0, "Days cannot be negative"),
}).refine((v) => v.open >= v.cutoff, "Return window must open before or on the last return day");

function DistributorForm({
  initial,
  onSave,
  onCancel,
  submitLabel,
}: {
  initial?: { name: string; open: string; cutoff: string };
  onSave: (data: { name: string; open: string; cutoff: string }) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [f, setF] = useState(initial ?? { name: "", open: "90", cutoff: "30" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr("");
    const pz = policySchema.safeParse(f);
    if (!pz.success) return setErr(pz.error.issues[0].message);
    setBusy(true);
    try { await onSave(f); }
    catch (x) { setErr(errMsg(x)); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="label">Distributor name</label>
        <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. MedPlus Pharma" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Window opens (days before expiry)</label>
          <input type="number" className="input" value={f.open} onChange={(e) => setF({ ...f, open: e.target.value })} />
          <p className="mt-1 text-xs text-stone-400">When you can start returning</p>
        </div>
        <div>
          <label className="label">Last return day (days before expiry)</label>
          <input type="number" className="input" value={f.cutoff} onChange={(e) => setF({ ...f, cutoff: e.target.value })} />
          <p className="mt-1 text-xs text-stone-400">The cutoff deadline</p>
        </div>
      </div>
      {err && <p className="field-err text-red-600">{err}</p>}
      <div className="flex gap-2">
        <button className="btn flex-1" disabled={busy} onClick={submit}>
          {busy ? "Saving…" : submitLabel ?? "Save"}
        </button>
        {onCancel && <button className="btn-ghost" disabled={busy} onClick={onCancel}><X size={15} /></button>}
      </div>
    </div>
  );
}

export function Distributors() {
  const { d, err, reload } = useGet<any[]>("/distributors");
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const [m, setM] = useState("");
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState("");

  async function add(f: { name: string; open: string; cutoff: string }) {
    await api.post("/distributors", { name: f.name.trim(), policy: { window_open_days: Number(f.open), cutoff_days: Number(f.cutoff) } });
    setAdding(false);
    setM("Distributor added");
    reload();
  }

  async function edit(id: number, f: { name: string; open: string; cutoff: string }) {
    await api.put(`/distributors/${id}`, { name: f.name.trim(), policy: { window_open_days: Number(f.open), cutoff_days: Number(f.cutoff) } });
    setEditId(null);
    setM("Distributor updated. Reminders rescheduled.");
    reload();
  }

  async function remove(id: number) {
    setDelErr(""); setDelBusy(true);
    try {
      await api.delete(`/distributors/${id}`);
      setDelId(null);
      setM("Distributor deleted. Linked batches have been unlinked.");
      reload();
    } catch (x) { setDelErr(errMsg(x)); }
    finally { setDelBusy(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="section-title">Distributors & Return Policies</h2>
          <p className="mt-0.5 text-sm text-stone-500">Configure per-distributor return windows.</p>
        </div>
        <button className="btn gap-2" onClick={() => { setAdding(true); setEditId(null); setDelId(null); }}>
          <Plus size={15} /> Add
        </button>
      </div>

      {m && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{m}</p>}
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      {adding && (
        <div className="card border-forest-300 bg-forest-50">
          <p className="mb-3 font-semibold text-forest-900">New distributor</p>
          <DistributorForm
            submitLabel="Add distributor"
            onSave={add}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {!d ? (
        <div className="space-y-3">{[1,2].map(i => <div key={i} className="card h-20 animate-pulse bg-stone-50" />)}</div>
      ) : d.length === 0 ? (
        <div className="card py-10 text-center">
          <p className="text-2xl mb-2">🏭</p>
          <p className="font-medium text-stone-700">No distributors yet</p>
          <p className="text-sm text-stone-500 mt-1">Add a distributor to track return windows for their products.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {d.map((x) => (
            <div key={x.id} className="card space-y-3">
              {editId === x.id ? (
                <>
                  <p className="font-medium text-stone-900">Edit {x.name}</p>
                  <DistributorForm
                    initial={{ name: x.name, open: String(x.window_open_days), cutoff: String(x.cutoff_days) }}
                    submitLabel="Save changes"
                    onSave={(f) => edit(x.id, f)}
                    onCancel={() => setEditId(null)}
                  />
                </>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-stone-900">{x.name}</p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Window opens <b>{x.window_open_days} days</b> before expiry ·
                        Last return <b>{x.cutoff_days} days</b> before expiry
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button className="btn-ghost !min-h-0 !py-1.5 gap-1 text-xs"
                        onClick={() => { setEditId(x.id); setDelId(null); }}>
                        <Pencil size={12} /> Edit
                      </button>
                      {delId === x.id ? (
                        <>
                          <button className="btn-danger !min-h-0 !py-1.5 gap-1 text-xs" disabled={delBusy}
                            onClick={() => remove(x.id)}>
                            <Check size={12} /> {delBusy ? "…" : "Confirm"}
                          </button>
                          <button className="btn-ghost !min-h-0 !py-1.5 gap-1 text-xs"
                            onClick={() => setDelId(null)}>
                            <X size={12} />
                          </button>
                        </>
                      ) : (
                        <button className="btn-ghost !min-h-0 !py-1.5 gap-1 text-xs text-red-600"
                          onClick={() => setDelId(x.id)}>
                          <Trash2 size={12} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                  {delErr && delId === x.id && <p className="field-err">{delErr}</p>}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
