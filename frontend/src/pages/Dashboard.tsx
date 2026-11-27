import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { api, inr, dmy, errMsg } from "../api";
import { TrendingUp, AlertTriangle, Package, Clock, IndianRupee, ArrowRight } from "lucide-react";

const ALERT_COLORS: Record<string, string> = {
  critical: "badge-red",
  high: "badge-amber",
  medium: "badge-stone",
  low: "badge-stone",
};

const ALERT_ICONS: Record<string, string> = {
  critical: "🔴",
  high: "🟠",
  medium: "🟡",
  low: "⚪",
};

export function Dashboard() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState("");

  const load = useCallback(() =>
    api.get("/dashboard").then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))), []);

  useEffect(() => { load(); }, [load]);

  async function loadDemo() {
    setSeeding(true);
    setSeedMsg("");
    setErr("");
    try {
      const r = await api.post("/demo/seed");
      setSeedMsg(r.data.seeded ? "Demo data loaded!" : r.data.message);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setSeeding(false);
    }
  }

  async function clearDemo() {
    setSeeding(true);
    setSeedMsg("");
    setErr("");
    try {
      await api.delete("/demo/seed");
      await load();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setSeeding(false);
    }
  }

  if (err) return (
    <div className="card border-red-200 bg-red-50">
      <p className="text-sm text-red-700">{err}</p>
      <button className="btn mt-3" onClick={load}>Retry</button>
    </div>
  );
  if (!d) return (
    <div className="space-y-4 animate-pulse">
      {[1,2,3].map(i => <div key={i} className="card h-20 bg-stone-100" />)}
    </div>
  );

  const kpis = [
    { label: "Batches in stock", value: d.total_batches, icon: Package, color: "text-stone-900", link: "/inventory" },
    { label: "Return window open", value: d.return_window_batches, icon: Clock, color: "text-forest-700", link: "/inventory?state=return_window_open" },
    { label: "Expiring soon", value: d.expiring_soon, icon: AlertTriangle, color: "text-amber-700", link: "/inventory" },
    { label: "Expired", value: d.expired, icon: TrendingUp, color: "text-red-700", link: "/inventory?state=expired" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">Dashboard</h2>
          <p className="mt-0.5 text-sm text-stone-500">Your shop at a glance</p>
        </div>
        <div className="flex items-center gap-2">
          {d.total_batches > 0 && (
            <button
              className="btn-ghost !min-h-0 !px-2.5 !py-1.5 text-xs text-stone-500 hover:text-red-700 hover:border-red-300"
              disabled={seeding}
              onClick={clearDemo}
              title="Clear all demo/shop data"
            >
              {seeding ? "Clearing…" : "Unload demo"}
            </button>
          )}
          <Link className="btn gap-1.5" to="/add">
            <span className="text-lg leading-none">+</span> Add product
          </Link>
        </div>
      </div>

      {/* Empty state / demo CTA */}
      {d.total_batches === 0 && (
        <div className="card border-forest-200 bg-forest-50 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-forest-900">Your inventory is empty</p>
            <p className="text-xs text-forest-700 mt-0.5">Load sample data to explore all features right away.</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <button className="btn" disabled={seeding} onClick={loadDemo}>
              {seeding ? "Loading…" : "Load demo data"}
            </button>
            {seedMsg && <p className="text-xs text-forest-700">{seedMsg}</p>}
          </div>
        </div>
      )}

      {/* KPI tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, color, link }) => (
          <Link key={label} to={link}
            className="card flex flex-col gap-2 transition hover:border-forest-300 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-stone-500">{label}</p>
              <Icon size={16} className={color} />
            </div>
            <p className={`text-3xl font-bold ${color}`}>{value}</p>
          </Link>
        ))}
      </div>

      {/* Credit estimate */}
      <div className="card flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-100">
            <IndianRupee size={18} className="text-forest-700" />
          </div>
          <div>
            <p className="text-xs text-stone-500">Estimated eligible distributor credit</p>
            <p className="text-2xl font-bold text-forest-700">{inr(d.estimated_eligible_credit)}</p>
          </div>
        </div>
        <Link to="/inventory?state=return_window_open" className="btn-ghost gap-1 !min-h-0 !py-2 text-xs">
          View <ArrowRight size={12} />
        </Link>
      </div>
      <p className="text-xs text-stone-400 -mt-3">Estimate only — not recovered until you record the actual return.</p>

      {/* Priority alerts */}
      <div className="card">
        <h3 className="mb-3 font-semibold text-stone-900">Priority alerts</h3>
        {d.priority_alerts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <span className="text-3xl">✅</span>
            <p className="text-sm text-stone-500">Nothing needs attention right now.</p>
          </div>
        ) : (
          <ul className="divide-y divide-stone-100">
            {d.priority_alerts.map((a: any, i: number) => (
              <li key={i}>
                <Link to={`/edit/${a.batch_id}`}
                  className="flex items-center gap-3 py-3 text-sm hover:bg-stone-50 rounded-lg px-2 -mx-2 transition">
                  <span className="text-base">{ALERT_ICONS[a.level]}</span>
                  <span className="flex-1">{a.message}</span>
                  <span className={ALERT_COLORS[a.level]}>{a.level}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Chart – stock value by category */}
      {d.value_by_category && d.value_by_category.length > 0 && (
        <div className="card">
          <h3 className="mb-3 font-semibold text-stone-900">Stock value by category</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.value_by_category} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => [inr(v), "Stock value"]} />
                <Bar dataKey="value" radius={[6,6,0,0]}>
                  {d.value_by_category.map((_: any, idx: number) => (
                    <Cell key={idx} fill={idx % 2 === 0 ? "#245636" : "#2f6b45"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Recent activity */}
      <div className="card">
        <h3 className="mb-3 font-semibold text-stone-900">Recent activity</h3>
        {d.recent_activity.length ? (
          <ul className="space-y-2 text-sm text-stone-600">
            {d.recent_activity.map((a: string, i: number) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-forest-400 mt-2" />
                {a}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No activity yet. Add your first product.</p>
        )}
      </div>
    </div>
  );
}
