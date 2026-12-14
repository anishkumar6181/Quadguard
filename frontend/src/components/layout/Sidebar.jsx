
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Map,
  ChartNoAxesCombined,
  FileText,
  BellRing,
  Users,
  LogOut,
  X,
} from "lucide-react";

import logo from "../../assets/logo001.png";

const adminMenuItems = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Site Progress", path: "/site-progress", icon: ChartNoAxesCombined },
  { name: "Reports", path: "/reports", icon: FileText },
  { name: "User Management", path: "/users", icon: Users },
];

const managerMenuItems = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Site Mapping", path: "/site-mapping", icon: Map },
  { name: "Site Progress", path: "/site-progress", icon: ChartNoAxesCombined },
  { name: "Reports", path: "/reports", icon: FileText },
  { name: "Alerts", path: "/alerts", icon: BellRing },
];

function Sidebar({ user, isOpen, onClose, onLogout }) {
  const isAdmin = user?.role === "admin";
  const menuItems = isAdmin ? adminMenuItems : managerMenuItems;

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50
          flex h-dvh w-64 max-w-[85vw] flex-col
          bg-[#101d38] text-white
          transition-transform duration-300 ease-in-out
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0
        `}
      >
        {/* Logo Section */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
              <img
                src={logo}
                alt="QuadGuard Logo"
                className="h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl font-extrabold tracking-wide">
                <span className="text-[#38BDF8]">QUAD</span>
                <span className="text-white">GUARD</span>
              </h1>

              <p className="text-[10px] tracking-wide text-slate-400">
                Construction Site Monitoring
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-4 py-7">
          <p className="mb-4 px-3 text-[11px] font-semibold uppercase tracking-[2px] text-slate-500">
            Main Menu
          </p>

          <nav className="space-y-2">
            {menuItems.map(({ name, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                end={path === "/"}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-950/30"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                <Icon size={19} className="shrink-0" />
                <span>{name}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* User Profile */}
        <div className="shrink-0 border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500 font-bold text-white">
              {(user?.name || "U").charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {user?.name || "User"}
              </p>

              <p className="text-xs text-slate-400">
                {isAdmin
                  ? "Administrator"
                  : user?.role === "sitesupervisor"
                    ? "Site Supervisor"
                    : "Project Manager"}
              </p>
            </div>
          </div>

          <button
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
