import { useEffect, useState } from "react";
import {
  User,
  Building2,
  ShieldCheck,
  Mail,
  MapPin,
  CheckCircle2,
} from "lucide-react";

import { quadguardApi } from "../services/api";

const Settings = () => {
  const [profile, setProfile] = useState(() => {
    try {
      const savedSession = JSON.parse(
        localStorage.getItem("quadguardSession") || "{}"
      );
      return {
        name: savedSession.name || "Project Manager",
        email: savedSession.email || "projectmanager@quadguard.com",
        role:
          savedSession.role === "admin"
            ? "Administrator"
            : "Project Manager",
      };
    } catch {
      return {
        name: "Project Manager",
        email: "projectmanager@quadguard.com",
        role: "Project Manager",
      };
    }
  });

  const [site, setSite] = useState({
    name: "QuadGuard Construction Site",
    location: "ap-southeast-2",
  });

  useEffect(() => {
    let mounted = true;
    const loadSettings = async () => {
      try {
        const overviewRes = await quadguardApi.getSiteOverview();

        if (!mounted) return;

        const awsSite = overviewRes?.site;
        setSite({
          name:
            awsSite?.name ||
            awsSite?.site_name ||
            "QuadGuard Construction Site",
          location:
            awsSite?.location ||
            awsSite?.site_location ||
            "ap-southeast-2",
        });
      } catch {
        // Keep defaults if settings fetch fails
      }
    };

    loadSettings();
    return () => {
      mounted = false;
    };
  }, []);

  const updateProfile = (field, value) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  const updateSite = (field, value) => {
    setSite((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="min-h-screen w-full bg-[#f7f9fc] p-4 sm:p-6 lg:p-8">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your profile and site configuration
        </p>
      </div>

      {/* Settings Layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Main Settings */}
        <div className="space-y-6 xl:col-span-2">
          {/* Profile Settings */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <User size={21} />
              </div>

              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Profile Settings
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Manage your account information
                </p>
              </div>
            </div>

            <div className="p-5">
              <div className="mb-6 flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                  <User size={30} />
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    {profile.name}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">{profile.role}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Full Name
                  </label>

                  <input
                    type="text"
                    value={profile.name}
                    onChange={(e) => updateProfile("name", e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-400"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Email Address
                  </label>

                  <div className="relative">
                    <Mail
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      type="email"
                      value={profile.email}
                      disabled
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Account Role
                  </label>

                  <input
                    type="text"
                    value={profile.role}
                    disabled
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Site Configuration */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <div className="rounded-xl bg-green-50 p-2.5 text-green-600">
                <Building2 size={21} />
              </div>

              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Site Configuration
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Construction project information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5">
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-600">
                  Site Name
                </label>

                <input
                  type="text"
                  value={site.name}
                  onChange={(e) => updateSite("name", e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
                />
              </div>

              <div>
                <label className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <MapPin size={15} />
                  Project Location
                </label>

                <input
                  type="text"
                  value={site.location}
                  onChange={(e) => updateSite("location", e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Side Information */}
        <div className="space-y-6">
          {/* Account Overview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <ShieldCheck size={21} />
              </div>

              <h2 className="text-base font-bold text-slate-800">
                Account Overview
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-400">Account Name</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {profile.name}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-400">Account Type</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {profile.role}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-400">Project</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {site.name}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 rounded-lg bg-green-50 p-3 text-xs font-medium text-green-700">
              <CheckCircle2 size={16} />
              Connected to QuadGuard Backend
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Settings;
