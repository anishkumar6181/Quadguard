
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
import SettingsPage from "./pages/Settings";

// ---------------- USER MANAGEMENT ----------------

function UserManagement() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <h2 className="text-xl font-bold text-slate-800">
        User Management
      </h2>

      <p className="mt-2 text-sm text-slate-500">
        Manage platform users and access.
      </p>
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
        !["admin", "projectmanager"].includes(parsedSession.role)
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

        {/* Settings */}

        <Route
          path="/settings"
          element={
            isAdmin ? (
              <Navigate to="/" replace />
            ) : (
              <SettingsPage />
            )
          }
        />

        {/* User Management */}

        <Route
          path="/users"
          element={
            isAdmin ? (
              <Navigate to="/" replace />
            ) : (
              <UserManagement />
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
