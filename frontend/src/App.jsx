
import { useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";

import api from "./services/api";

import Layout from "./components/layout/MainLayout";
import { SimulationProvider } from "./context/SimulationContext";
import Login from "./pages/Login";

import AdminDashboard from "./pages/AdminDashboard";
import ProjectManagerDashboard from "./pages/ProjectManagerDashboard";
import SiteMapping from "./pages/SiteMapping";
import SiteProgress from "./pages/SiteProgress";
import Reports from "./pages/Reports";
import Alerts from "./pages/Alerts";

// ---------------- USER MANAGEMENT ----------------

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "projectmanager",
  });

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get("/users");
      setUsers(response.data.items || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreate = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      await api.post("/users", form);
      setForm({ name: "", email: "", password: "", role: "projectmanager" });
      await loadUsers();
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to add user.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">User Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage platform users and site access.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-800">Add User</h2>
          <p className="mt-1 text-xs text-slate-500">
            Create a profile and grant site access.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                Full Name
              </label>
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                Email Address
              </label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                Password
              </label>
              <input
                required
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                Site Access
              </label>
              <select
                value={form.role}
                onChange={(event) =>
                  setForm((current) => ({ ...current, role: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
              >
                <option value="projectmanager">Project Manager</option>
                <option value="sitesupervisor">Site Supervisor</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? "Adding User..." : "Add User"}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-2">
          <h2 className="text-lg font-bold text-slate-800">Platform Profiles</h2>

          {loading ? (
            <p className="mt-6 text-sm text-slate-500">Loading users...</p>
          ) : users.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No users found.
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {users.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {item.name || item.email}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{item.email}</p>
                  </div>
                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                      item.role === "admin"
                        ? "bg-blue-50 text-blue-700"
                        : item.role === "sitesupervisor"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-green-50 text-green-700"
                    }`}
                  >
                    {item.role === "admin"
                      ? "Administrator"
                      : item.role === "sitesupervisor"
                        ? "Site Supervisor"
                        : "Project Manager"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- MAIN APPLICATION ----------------

function AppContent() {
  const navigate = useNavigate();

  // Restore existing session only when a backend token exists
  const [session, setSession] = useState(() => {
    try {
      const savedSession = localStorage.getItem("quadguardSession");
      const savedToken = localStorage.getItem("quadguardToken");

      if (!savedSession || !savedToken) {
        localStorage.removeItem("quadguardSession");
        localStorage.removeItem("quadguardToken");
        return null;
      }

      const parsedSession = JSON.parse(savedSession);

      if (
        !parsedSession.email ||
        !["admin", "projectmanager", "sitesupervisor"].includes(parsedSession.role)
      ) {
        localStorage.removeItem("quadguardSession");
        localStorage.removeItem("quadguardToken");
        return null;
      }

      return parsedSession;
    } catch {
      localStorage.removeItem("quadguardSession");
      localStorage.removeItem("quadguardToken");
      return null;
    }
  });

  // ---------------- BACKEND LOGIN ----------------

  const handleLogin = async (email, password) => {
    try {
      const response = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      const { token, user } = response.data;

      if (!token || !user) {
        return "Invalid response received from server.";
      }

      const userSession = {
        email: user.email,
        role: user.role,
        name: user.name,
      };

      localStorage.setItem("quadguardToken", token);

      localStorage.setItem(
        "quadguardSession",
        JSON.stringify(userSession)
      );

      setSession(userSession);

      navigate("/", { replace: true });

      return "";
    } catch (error) {
      console.error("Login error:", error);

      return (
        error.response?.data?.message ||
        "Unable to connect to backend. Please try again."
      );
    }
  };

  // ---------------- LOGOUT ----------------

  const handleLogout = () => {
    localStorage.removeItem("quadguardToken");
    localStorage.removeItem("quadguardSession");

    setSession(null);

    navigate("/", { replace: true });
  };

  useEffect(() => {
    const onUnauthorized = () => {
      setSession(null);
      navigate("/", { replace: true });
    };

    window.addEventListener("quadguard:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("quadguard:unauthorized", onUnauthorized);
    };
  }, [navigate]);

  // ---------------- LOGIN PAGE ----------------

  if (!session) {
    return <Login onLogin={handleLogin} />;
  }

  const isAdmin = session.role === "admin";

  // ---------------- APPLICATION ROUTES ----------------

  return (
    <SimulationProvider>
      <Layout user={session} onLogout={handleLogout}>
        <Routes>

        {/* Dashboard */}

        <Route
          path="/"
          element={
            isAdmin ? (
              <AdminDashboard />
            ) : (
              <ProjectManagerDashboard />
            )
          }
        />

        {/* Site Mapping */}

        <Route
          path="/site-mapping"
          element={
            isAdmin ? (
              <Navigate to="/" replace />
            ) : (
              <SiteMapping />
            )
          }
        />

        {/* Site Progress */}

        <Route
          path="/site-progress"
          element={<SiteProgress />}
        />

        {/* Reports */}

        <Route
          path="/reports"
          element={<Reports />}
        />

        {/* Alerts */}

        <Route
          path="/alerts"
          element={
            isAdmin ? (
              <Navigate to="/" replace />
            ) : (
              <Alerts />
            )
          }
        />


        {/* User Management */}

        <Route
          path="/users"
          element={
            isAdmin ? (
              <UserManagement />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />

        {/* Invalid Routes */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
      </Layout>
    </SimulationProvider>
  );
}

// ---------------- APP ENTRY ----------------

export default function App() {
  return <AppContent />;
}
