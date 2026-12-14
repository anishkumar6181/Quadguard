
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Menu } from "lucide-react";

import Sidebar from "./Sidebar";

const pageNames = {
  "/": "Dashboard",
  "/site-mapping": "Site Mapping",
  "/site-progress": "Site Progress",
  "/reports": "Reports",
  "/alerts": "Alerts",
  "/users": "User Management",
};

function Layout({ user, onLogout, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const currentPage = pageNames[location.pathname] || "Dashboard";

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* Separate Sidebar Component */}
      <Sidebar
        user={user}
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onLogout={onLogout}
      />

      {/* Main Dashboard Area */}
      <div className="min-h-screen lg:ml-64">

        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 shadow-sm lg:px-8">

          <div className="flex items-center gap-3">

            {/* Mobile Menu Button */}
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu size={23} />
            </button>

            <div>
              <h2 className="text-lg font-bold text-[#101d38]">
                {currentPage}
              </h2>

              <p className="hidden text-xs text-slate-400 sm:block">
                QuadGuard / {currentPage}
              </p>
            </div>
          </div>

          {/* Header Profile */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-700">
                {user?.name}
              </p>

              <p className="text-xs text-slate-400">
                {user?.role === "admin"
                  ? "Administrator"
                  : user?.role === "sitesupervisor"
                    ? "Site Supervisor"
                    : "Project Manager"}
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">
              {(user?.name || "U").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="min-w-0 p-4 sm:p-6 lg:p-8">
          {children}
        </main>

      </div>
    </div>
  );
}

export default Layout;
