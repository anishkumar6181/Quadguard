import dotenv from "dotenv";

dotenv.config();

const jwtSecret = process.env.JWT_SECRET;
const awsApiBaseUrl = String(
  process.env.AWS_API_BASE_URL ||
    "https://djhq8qkl1j.execute-api.ap-southeast-2.amazonaws.com"
)
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/insights$/i, "");

if (!jwtSecret) {
  throw new Error("Missing JWT_SECRET in .env file");
}

function parseAllowedOrigins(rawOrigins) {
  return String(rawOrigins || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 5000),

  nodeEnv: process.env.NODE_ENV || "development",

  clientOrigins: parseAllowedOrigins(
    process.env.FRONTEND_URL ||
      process.env.CLIENT_ORIGIN ||
      "http://localhost:5173"
  ),

  jwtSecret,

  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",

  awsRegion: process.env.AWS_REGION || "ap-southeast-2",

  awsApiBaseUrl,

  awsTimeoutMs: Math.max(1000, Number(process.env.AWS_TIMEOUT_MS || 8000)),

  requestTimeoutMs: Math.max(2000, Number(process.env.REQUEST_TIMEOUT_MS || 15000)),

  awsTables: {
    inspections: process.env.INSPECTIONS_TABLE || "qg_inspections",
    alerts: process.env.ALERTS_TABLE || "qg_alerts",
    state: process.env.STATE_TABLE || "qg_site_state"
  },

  // Local application tables for authentication, settings, and report exports
  tables: {
    users: "users",
    sites: "sites",
    viewpoints: "viewpoints",
    progress: "progress",
    materials: "materials",
    alerts: "alerts",
    reports: "reports",
    settings: "settings"
  }
};
