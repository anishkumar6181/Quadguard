import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { config } from "./config.js";
import {
  checkInsightsApiHealth,
  fetchAwsInsights
} from "./services/insightsService.js";
import {
  getItem,
  putItem,
  listItems,
  patchItem
} from "./db.js";

import {
  newId,
  now,
  asyncHandler,
  cleanUser
} from "./utils.js";

import {
  authenticate,
  projectManagerOnly,
  adminOnly
} from "./middleware/auth.js";

const router = Router();
const table = config.tables;

// TEMPORARY LOCAL USERS
// These accounts are used for dashboard authentication.
const defaultUsers = [
  {
    id: "admin@quadguard.com",
    email: "admin@quadguard.com",
    name: "Admin",
    role: "admin",
    password: "Quad@12345"
  },
  {
    id: "projectmanager@quadguard.com",
    email: "projectmanager@quadguard.com",
    name: "Project Manager",
    role: "projectmanager",
    password: "Project@12345"
  }
];

for (const user of defaultUsers) {
  if (!(await getItem(table.users, user.id))) {
    await putItem(table.users, {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      active: true,
      passwordHash: await bcrypt.hash(user.password, 10),
      createdAt: now()
    });
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many login attempts. Please try again later." }
});

const runIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9._:-]+$/, "Invalid run_id format")
  .optional()
  .default("latest");

const scopeSchema = z
  .enum(["simulation", "run", "batch"])
  .optional()
  .default("simulation");

const insightsQuerySchema = z.object({
  run_id: runIdSchema,
  scope: scopeSchema
});

const inspectionsQuerySchema = z.object({
  run_id: runIdSchema,
  scope: scopeSchema,
  round: z.string().trim().max(64).optional(),
  round_id: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  viewpoint_id: z.string().trim().max(64).optional(),
  status: z.string().trim().max(40).optional(),
  change: z.string().trim().max(40).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(2000).optional().default(500)
});

const alertsQuerySchema = z.object({
  run_id: runIdSchema,
  scope: scopeSchema,
  type: z.string().trim().max(64).optional(),
  status: z.string().trim().max(40).optional(),
  phone_status: z.string().trim().max(40).optional(),
  round: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(500).optional().default(100)
});

const lidarQuerySchema = z.object({
  run_id: runIdSchema,
  scope: scopeSchema,
  round: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(2000).optional().default(500)
});

const captureIdParamSchema = z
  .string()
  .trim()
  .min(1, "captureId is required")
  .max(128, "captureId is too long")
  .regex(/^[a-zA-Z0-9._:#-]+$/, "Invalid captureId format");

function parseOrBadRequest(schema, input, res) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid request parameters",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "parameter",
        message: issue.message
      }))
    });
    return null;
  }
  return parsed.data;
}

function createRequestAbortSignal(req) {
  const controller = new AbortController();
  req.on("close", () => {
    if (!req.complete) {
      controller.abort();
    }
  });
  return controller.signal;
}

// HEALTH CHECK (Public)
router.get(
  "/health",
  asyncHandler(async (req, res) => {
    const awsApi = await checkInsightsApiHealth();
    res.status(200).json({
      status: "ok",
      service: "QuadGuard API",
      database: "AWS Insights API",
      region: config.awsRegion,
      awsApi,
      dynamodb: {
        connected: awsApi.connected,
        status: awsApi.status,
        siteRecordPresent: Boolean(awsApi.latestRunId),
        latencyMs: awsApi.latencyMs
      },
      timestamp: new Date().toISOString()
    });
  })
);

// LOGIN (Public)
router.post(
  "/auth/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || "").toLowerCase().trim();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password required"
      });
    }

    const user = await getItem(table.users, email);

    if (
      !user ||
      user.active === false ||
      !(await bcrypt.compare(password, user.passwordHash || ""))
    ) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    res.json({
      token,
      user: cleanUser(user)
    });
  })
);

// AUTHENTICATION FOR ALL ROUTES BELOW
router.use(authenticate);

// CURRENT USER
router.get("/auth/me", (req, res) => {
  res.json({ user: req.user });
});

// AWS INSIGHTS PROXY (Primary live/historical simulation endpoint)
router.get(
  "/insights",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const signal = createRequestAbortSignal(req);
    const data = await fetchAwsInsights(params.run_id, signal, params.scope);
    res.json(data);
  })
);

// CENTRALISED SITE OVERVIEW
router.get(
  "/site/overview",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );

    res.json({
      run_id: data.run_id,
      latest_run_id: data.latest_run_id,
      simulation_id: data.simulation_id,
      batch_count: data.batch_count,
      simulations: data.simulations,
      runs: data.runs,
      count: data.count,
      site: {
        id: "site",
        site_name: "QuadGuard Site",
        latest_round_id: data.rounds[data.rounds.length - 1]?.round_id || null,
        run_id: data.run_id,
        simulation_id: data.simulation_id,
        batch_count: data.batch_count,
        updated_at: data.fetchedAt
      },
      counters: data.counters,
      progress: data.progressSummary,
      batchComparisons: data.batchComparisons,
      tasks: data.activities,
      recentAlerts: data.alerts.slice(0, 5),
      recentInspections: data.inspections.slice(0, 5),
      fetchedAt: data.fetchedAt
    });
  })
);

// PROGRESS & TASK BREAKDOWN
router.get(
  "/progress",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );

    res.json({
      run_id: data.run_id,
      latest_run_id: data.latest_run_id,
      simulation_id: data.simulation_id,
      batch_count: data.batch_count,
      summary: data.progressSummary,
      tasks: data.activities,
      progress: data.progress,
      batch_progress: data.batch_progress,
      batchComparisons: data.batchComparisons,
      fetchedAt: data.fetchedAt
    });
  })
);

// ROUND-WISE PROGRESS HISTORY
router.get(
  "/progress/history",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );

    res.json({
      run_id: data.run_id,
      latest_run_id: data.latest_run_id,
      rounds: data.rounds,
      tasks: data.activities,
      fetchedAt: data.fetchedAt
    });
  })
);

// INSPECTIONS LIST WITH FILTERING & PAGINATION
router.get(
  "/inspections",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(inspectionsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );
    let items = [...data.inspections];

    const roundFilter = params.round || params.round_id;
    if (roundFilter) {
      const r = roundFilter.toLowerCase();
      items = items.filter((i) => String(i.round_id || "").toLowerCase() === r);
    }

    const vpFilter = params.viewpoint || params.viewpoint_id;
    if (vpFilter) {
      const v = vpFilter.toLowerCase();
      items = items.filter((i) => String(i.viewpoint_id || "").toLowerCase() === v);
    }

    if (params.status) {
      const s = params.status.toLowerCase().replace(/\s+/g, "_");
      if (s === "skipped" || s === "not_inspected") {
        items = items.filter((i) =>
          ["skipped", "not_inspected"].includes(i.normalized_status)
        );
      } else {
        items = items.filter((i) => i.normalized_status === s);
      }
    }

    if (params.change !== undefined && params.change !== "") {
      const c = params.change.toLowerCase();
      if (["true", "yes", "1", "changed"].includes(c)) {
        items = items.filter(
          (i) => i.change === true || String(i.change || "").toLowerCase() === "changed"
        );
      } else if (["false", "no", "0", "none", "unchanged"].includes(c)) {
        items = items.filter(
          (i) =>
            i.change === false ||
            String(i.change || "").toLowerCase() === "unchanged" ||
            i.change === null
        );
      }
    }

    if (params.search) {
      const q = params.search.toLowerCase();
      items = items.filter((i) =>
        [i.capture_id, i.round_id, i.viewpoint_id, i.stage_seen, i.reason, i.status]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q))
      );
    }

    if (params.sort === "asc") {
      items.reverse();
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / params.limit));
    const offset = (params.page - 1) * params.limit;

    res.json({
      run_id: data.run_id,
      latest_run_id: data.latest_run_id,
      items: items.slice(offset, offset + params.limit),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages
      },
      summary: data.counters,
      fetchedAt: data.fetchedAt
    });
  })
);

// SINGLE INSPECTION BY CAPTURE ID
router.get(
  "/inspections/:captureId",
  asyncHandler(async (req, res) => {
    const captureId = parseOrBadRequest(
      captureIdParamSchema,
      req.params.captureId,
      res
    );
    if (!captureId) return;

    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );
    const item = data.inspections.find((i) => i.capture_id === captureId);

    if (!item) {
      return res.status(404).json({ message: "Inspection not found" });
    }

    res.json({ item });
  })
);

// VIEWPOINTS
router.get(
  "/viewpoints",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );

    res.json({
      run_id: data.run_id,
      items: data.viewpoints,
      total: data.viewpoints.length,
      fetchedAt: data.fetchedAt
    });
  })
);

// ROUNDS
router.get(
  "/rounds",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );

    res.json({
      run_id: data.run_id,
      items: data.rounds,
      total: data.rounds.length,
      latestRound: data.rounds[data.rounds.length - 1]?.round_id || null,
      fetchedAt: data.fetchedAt
    });
  })
);

// ALERTS & NOTIFICATION DELIVERY STATUS
router.get(
  "/alerts",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(alertsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );
    let items = [...data.alerts];

    if (params.type) {
      const t = params.type.toLowerCase();
      items = items.filter((a) => String(a.type || "").toLowerCase() === t);
    }

    if (params.phone_status) {
      const ps = params.phone_status.toLowerCase();
      items = items.filter(
        (a) => String(a.phone_status || "").toLowerCase() === ps
      );
    }

    if (params.status) {
      const s = params.status.toLowerCase();
      if (s === "active" || s === "open") {
        items = items.filter((a) => a.is_active);
      } else {
        items = items.filter((a) => String(a.status || "").toLowerCase() === s);
      }
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / params.limit));
    const offset = (params.page - 1) * params.limit;

    const byType = {};
    const byPhoneStatus = {};
    for (const a of data.alerts) {
      byType[a.type] = (byType[a.type] || 0) + 1;
      byPhoneStatus[a.phone_status] = (byPhoneStatus[a.phone_status] || 0) + 1;
    }

    res.json({
      run_id: data.run_id,
      items: items.slice(offset, offset + params.limit),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages
      },
      summary: {
        total: data.alerts.length,
        active: data.alerts.length,
        resolved: 0,
        byType,
        byPhoneStatus
      },
      fetchedAt: data.fetchedAt
    });
  })
);

// LIDAR MONITORING TELEMETRY
router.get(
  "/lidar",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(lidarQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );
    let items = [...data.lidar.items];

    if (params.round) {
      const r = params.round.toLowerCase();
      items = items.filter((i) => String(i.round_id || "").toLowerCase() === r);
    }
    if (params.viewpoint) {
      const v = params.viewpoint.toLowerCase();
      items = items.filter((i) => String(i.viewpoint_id || "").toLowerCase() === v);
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / params.limit));
    const offset = (params.page - 1) * params.limit;

    res.json({
      run_id: data.run_id,
      summary: data.lidar.summary,
      latestByViewpoint: data.lidar.latestByViewpoint,
      items: items.slice(offset, offset + params.limit),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages
      },
      fetchedAt: data.fetchedAt
    });
  })
);

// COMPATIBLE DASHBOARD SUMMARY ENDPOINT
router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const data = await fetchAwsInsights(
      params.run_id,
      createRequestAbortSignal(req)
    );
    const localReports = await listItems(table.reports);
    const allReports = [...localReports, ...data.reports];

    res.json({
      run_id: data.run_id,
      latest_run_id: data.latest_run_id,
      sitesCount: 1,
      alertsCount: data.counters.activeAlerts,
      reportsCount: allReports.length,
      siteProgress: data.progressSummary.actualPct,
      recentAlerts: data.alerts.slice(0, 5),
      recentReports: allReports.slice(0, 5),
      overview: data
    });
  })
);

// REPORTS
router.get(
  "/reports",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const [data, localReports] = await Promise.all([
      fetchAwsInsights(params.run_id, createRequestAbortSignal(req)),
      listItems(table.reports)
    ]);

    res.json({
      run_id: data.run_id,
      items: [...localReports, ...data.reports],
      fetchedAt: data.fetchedAt
    });
  })
);

router.post(
  "/reports",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const item = {
      id: newId(),
      siteId: req.body.siteId || "site",
      title: req.body.title || "Site Inspection Report",
      summary: req.body.summary || "",
      fileKey: null,
      createdAt: now(),
      createdBy: req.user.id
    };

    await putItem(table.reports, item);
    res.status(201).json({ item });
  })
);

router.get(
  "/reports/:id/pdf",
  asyncHandler(async (req, res) => {
    const reportId = String(req.params.id || "").trim();
    const params = parseOrBadRequest(insightsQuerySchema, req.query, res);
    if (!params) return;

    const localReport = await getItem(table.reports, reportId);
    let reportData = localReport;

    if (!reportData) {
      const data = await fetchAwsInsights(
        params.run_id,
        createRequestAbortSignal(req)
      );

      if (reportId === "run-summary") {
        reportData = {
          id: `${reportId}-${data.run_id || "live"}`,
          title: `Simulation ${data.run_id || "Live"} — Full Summary Report`,
          siteId: data.run_id || "QuadGuard",
          createdAt: data.fetchedAt,
          summary: `Total: ${data.count}, Processed: ${data.counters.processedInspections}, Baseline: ${data.counters.baselineInspections}, Rejected: ${data.counters.rejectedInspections}, Not Inspected: ${data.counters.skippedInspections}, Duplicates: ${data.counters.duplicates}. Overall progress: ${data.progressSummary.actualPct}% actual vs ${data.progressSummary.plannedPct}% planned.`,
          inspections: data.inspections
        };
      } else if (reportId.startsWith("round-")) {
        const roundId = reportId.replace(/^round-/, "");
        const roundInspections = data.inspections.filter(
          (i) => i.round_id === roundId
        );
        if (roundInspections.length > 0) {
          reportData = {
            id: reportId,
            title: `Round ${String(roundId).toUpperCase()} Report (${data.run_id || ""})`,
            siteId: data.run_id || "QuadGuard",
            createdAt: roundInspections[0]?.timestamp || data.fetchedAt,
            summary: `Inspections in round: ${roundInspections.length}. Overall progress: ${data.progressSummary.actualPct}% actual vs ${data.progressSummary.plannedPct}% planned.`,
            inspections: roundInspections
          };
        }
      }
    }

    if (!reportData) {
      return res.status(404).json({ message: "Report not found" });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="quadguard-report-${reportData.id}.pdf"`
    );

    const doc = new PDFDocument();
    doc.pipe(res);

    doc.fontSize(20).text("QuadGuard - Site Inspection Report");
    doc.moveDown();
    doc.fontSize(12).text(`Title: ${reportData.title}`);
    doc.text(`Simulation Run: ${reportData.siteId}`);
    doc.text(`Generated: ${reportData.createdAt || now()}`);
    doc.moveDown();
    doc.text(reportData.summary || "No summary provided.");

    if (Array.isArray(reportData.inspections) && reportData.inspections.length > 0) {
      doc.moveDown();
      doc.fontSize(14).text("Inspections");
      doc.moveDown(0.5);
      doc.fontSize(10);
      for (const insp of reportData.inspections.slice(0, 30)) {
        doc.text(
          `${insp.capture_id} | ${insp.viewpoint_id || "-"} | ${insp.status} | Stage: ${insp.stage_seen || "-"} | Confidence: ${insp.confidence ?? "-"}`
        );
      }
    }

    doc.end();
  })
);

// USER MANAGEMENT (Preserved)
router.get(
  "/users",
  adminOnly,
  asyncHandler(async (req, res) => {
    const users = await listItems(table.users);
    res.json({ items: users.map(cleanUser) });
  })
);

router.post(
  "/users",
  adminOnly,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || "").toLowerCase().trim();

    if (
      !email ||
      !req.body.password ||
      !["admin", "projectmanager", "sitesupervisor"].includes(req.body.role)
    ) {
      return res.status(400).json({
        message: "Valid email, password and role required"
      });
    }

    if (await getItem(table.users, email)) {
      return res.status(409).json({
        message: "User already exists"
      });
    }

    const item = {
      id: email,
      email,
      name: req.body.name || email,
      role: req.body.role,
      active: true,
      passwordHash: await bcrypt.hash(req.body.password, 12),
      createdAt: now()
    };

    await putItem(table.users, item);
    res.status(201).json({ user: cleanUser(item) });
  })
);

router.patch(
  "/users/:id",
  adminOnly,
  asyncHandler(async (req, res) => {
    if (
      req.body.role &&
      !["admin", "projectmanager", "sitesupervisor"].includes(req.body.role)
    ) {
      return res.status(400).json({
        message: "Valid role required"
      });
    }

    const fields = {
      name: req.body.name,
      active: req.body.active,
      role: req.body.role,
      updatedAt: now()
    };

    if (req.body.password) {
      fields.passwordHash = await bcrypt.hash(req.body.password, 12);
    }

    const item = await patchItem(table.users, req.params.id, fields);

    if (!item) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.json({ user: cleanUser(item) });
  })
);

router.delete(
  "/users/:id",
  adminOnly,
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) {
      return res.status(400).json({
        message: "Cannot deactivate your own account"
      });
    }

    await patchItem(table.users, req.params.id, {
      active: false,
      updatedAt: now()
    });

    res.json({ message: "User deactivated" });
  })
);

// SETTINGS (Preserved)
router.get(
  "/settings",
  asyncHandler(async (req, res) => {
    const item = await getItem(table.settings, "global");

    res.json({
      item: item || {
        id: "global",
        projectName: "QuadGuard",
        tagline: "Construction Site Monitoring"
      }
    });
  })
);

router.patch(
  "/settings",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const existing = await getItem(table.settings, "global");

    const item = existing
      ? await patchItem(table.settings, "global", {
          ...req.body,
          updatedAt: now()
        })
      : {
          id: "global",
          ...req.body,
          updatedAt: now()
        };

    if (!existing) {
      await putItem(table.settings, item);
    }

    res.json({ item });
  })
);

export default router;
