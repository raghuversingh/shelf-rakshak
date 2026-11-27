import { useEffect, useState } from "react";
import { Routes, Route, Navigate, NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard, Package, PlusCircle, Bell, Settings as Cog,
  BarChart3, Truck, ChevronRight, Store,
} from "lucide-react";
import { api } from "./api";
import { Dashboard } from "./pages/Dashboard";
import { Inventory } from "./pages/Inventory";
import { AddProduct } from "./pages/AddProduct";
import { Reminders, SettingsPage, Reports, Distributors } from "./pages/Others";

const SIDE_NAV = [
  { to: "/", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/inventory", label: "Inventory", Icon: Package },
  { to: "/add", label: "Add product", Icon: PlusCircle },
  { to: "/reminders", label: "Reminders", Icon: Bell },
  { to: "/reports", label: "Reports", Icon: BarChart3 },
  { to: "/distributors", label: "Distributors", Icon: Truck },
  { to: "/settings", label: "Settings", Icon: Cog },
] as const;

const BOTTOM_NAV = [
  { to: "/", label: "Home", Icon: LayoutDashboard },
  { to: "/inventory", label: "Stock", Icon: Package },
  { to: "/add", label: "Add", Icon: PlusCircle },
  { to: "/reminders", label: "Alerts", Icon: Bell },
  { to: "/more", label: "More", Icon: Cog },
] as const;

function Shell() {
  const [ready, setReady] = useState(Boolean(localStorage.getItem("token")));

  useEffect(() => {
    if (!ready) {
      api.post("/auth/guest").then((r) => {
        localStorage.setItem("token", r.data.access_token);
        setReady(true);
      });
    }
  }, [ready]);

  const cls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? "bg-forest-100 text-forest-800 font-semibold"
        : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
    }`;

  return (
    <div className="min-h-screen bg-stone-50 md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-stone-200 bg-white md:flex md:flex-col">
        <div className="flex items-center gap-2.5 border-b border-stone-100 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-700">
            <Store size={16} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-stone-900">Shelf-Rakshak</h1>
            <p className="text-xs text-stone-400 leading-none">Expiry tracker</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 p-3">
          {SIDE_NAV.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} className={cls}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-stone-100 p-3">
          <p className="px-3 text-xs text-stone-400">© 2024 Shelf-Rakshak</p>
        </div>
      </aside>

      {/* Skip to content */}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2 focus:shadow-lg">
        Skip to content
      </a>

      {/* Main content */}
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-2xl flex-1 p-4 pb-28 md:max-w-3xl md:p-8">
        {ready ? (
          <Outlet />
        ) : (
          <div className="flex h-64 items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-forest-600 border-t-transparent" />
              <p className="text-sm text-stone-500">Loading store…</p>
            </div>
          </div>
        )}
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden">
        {BOTTOM_NAV.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center py-2.5 text-xs font-medium transition-colors ${
                isActive ? "text-forest-700" : "text-stone-500 hover:text-stone-900"
              }`
            }
          >
            <Icon size={22} />
            <span className="mt-0.5">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function More() {
  const links = SIDE_NAV.slice(4);
  return (
    <div className="space-y-2">
      <h2 className="section-title">More</h2>
      {links.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className="card flex items-center justify-between gap-3 transition hover:border-forest-300"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50">
              <Icon size={18} className="text-forest-700" />
            </div>
            <span className="font-medium text-stone-900">{label}</span>
          </div>
          <ChevronRight size={16} className="text-stone-400" />
        </NavLink>
      ))}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="add" element={<AddProduct />} />
        <Route path="edit/:id" element={<AddProduct />} />
        <Route path="reminders" element={<Reminders />} />
        <Route path="reports" element={<Reports />} />
        <Route path="distributors" element={<Distributors />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="more" element={<More />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
