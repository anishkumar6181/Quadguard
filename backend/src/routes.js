import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { config } from "./config.js";
import { checkDynamoDbHealth } from "./aws.js";
import {
  getAlerts,
  getInspectionByCaptureId,
  getInspections,
  getLidarTelemetry,
  getProgress,
  getProgressHistory,
  getRounds,
  getSiteOverview,
  getViewpoints
} from "./services/quadguardService.js";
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
  projectManagerOnly
} from "./middleware/auth.js";

const router = Router();
const table = config.tables;

// TEMPORARY LOCAL USERS
// These accounts are created automatically in memory for dashboard authentication.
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

// Query validation schemas
const inspectionsQuerySchema = z.object({
  round: z.string().trim().max(64).optional(),
  round_id: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  viewpoint_id: z.string().trim().max(64).optional(),
  status: z.string().trim().max(40).optional(),
  change: z.string().trim().max(40).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(["asc", "desc"]).optional().default("desc"),
  sortBy: z.enum(["default", "timestamp", "capture_id"]).optional().default("default"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

const alertsQuerySchema = z.object({
  type: z.string().trim().max(64).optional(),
  status: z.string().trim().max(40).optional(),
  phone_status: z.string().trim().max(40).optional(),
  round: z.string().trim().max(64).optional(),
  round_id: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  viewpoint_id: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

const lidarQuerySchema = z.object({
  round: z.string().trim().max(64).optional(),
  round_id: z.string().trim().max(64).optional(),
  viewpoint: z.string().trim().max(64).optional(),
  viewpoint_id: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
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

function buildAwsReports(roundsData, overview, inspectionsData) {
  const reportsByRound = new Map();

  for (const round of roundsData?.items || []) {
    const actualPct =
      round.progress?.actual_pct ??
      round.progress?.overall_actual_pct ??
      round.actual_pct ??
      overview?.progress?.actualPct ??
      0;
    const roundLabel = String(round.round_id || "").toUpperCase();
    const totalInRound =
      round.counters?.total ??
      round.counters?.unique ??
      round.counters?.processed ??
      null;

    reportsByRound.set(round.round_id, {
      id: `round-${round.round_id}`,
      roundId: round.round_id,
      roundNumber: round.round_number || 0,
      title: `Round ${roundLabel} Construction Inspection Report`,
      summary:
        totalInRound !== null
          ? `Automated AWS inspection summary for ${roundLabel} (${totalInRound} captures, ${actualPct}% actual progress).`
          : `Automated AWS inspection summary for ${roundLabel}.`,
      createdAt: round.date || overview?.site?.updated_at || overview?.fetchedAt || null,
      source: "aws",
      alertCount: Array.isArray(round.alert_ids) ? round.alert_ids.length : 0
    });
  }

  // Also derive reports for rounds present in qg_inspections (e.g., r0) before round# snapshots exist
  const inspectionsByRound = new Map();
  for (const insp of inspectionsData?.items || []) {
    if (!insp.round_id) continue;
    if (!inspectionsByRound.has(insp.round_id)) {
      inspectionsByRound.set(insp.round_id, []);
    }
    inspectionsByRound.get(insp.round_id).push(insp);
  }

  for (const [roundId, list] of inspectionsByRound.entries()) {
    if (reportsByRound.has(roundId)) continue;
    const roundLabel = String(roundId).toUpperCase();
    const match = String(roundId).match(/(\d+)/);
    const roundNumber = match ? Number(match[1]) : 0;
    const latestTs = list
      .map((i) => i.timestamp || i.received_at)
      .filter(Boolean)
      .sort()
      .pop();

    reportsByRound.set(roundId, {
      id: `round-${roundId}`,
      roundId,
      roundNumber,
      title: `Round ${roundLabel} Inspection Capture Summary`,
      summary: `Live AWS DynamoDB summary for ${roundLabel}: ${list.length} capture record(s) logged (${overview?.progress?.actualPct ?? 0}% site progress).`,
      createdAt: latestTs || overview?.site?.updated_at || overview?.fetchedAt || null,
      source: "aws",
      alertCount: list.filter((i) => Boolean(i.alert_id)).length
    });
  }

  const reports = Array.from(reportsByRound.values()).sort(
    (a, b) => (b.roundNumber || 0) - (a.roundNumber || 0)
  );

  if (overview?.site) {
    const siteName =
      overview.site.site_name || overview.site.name || "QuadGuard Site";
    reports.push({
      id: "site-summary",
      roundId: overview.site.latest_round_id || overview.site.latest_round || "live",
      roundNumber: -1,
      title: `${siteName} — Live AWS Site Summary Report`,
      summary: `${overview.counters?.totalUniqueInspections ?? 0} unique inspections, ${overview.counters?.duplicates ?? 0} duplicates, ${overview.counters?.activeAlerts ?? 0} active alerts, ${overview.progress?.actualPct ?? 0}% actual progress.`,
      createdAt: overview.site.updated_at || overview.fetchedAt || null,
      source: "aws",
      alertCount: overview.counters?.activeAlerts ?? 0
    });
  }

  return reports;
}

// HEALTH CHECK (Public)
router.get(
  "/health",
  asyncHandler(async (req, res) => {
    const dynamodb = await checkDynamoDbHealth();
    res.status(200).json({
      status: "ok",
      service: "QuadGuard API",
      database: "AWS DynamoDB",
      region: config.awsRegion,
      tables: {
        inspections: config.awsTables.inspections,
        alerts: config.awsTables.alerts,
        state: config.awsTables.state
      },
      dynamodb,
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

// CENTRALISED SITE OVERVIEW (AWS DynamoDB)
router.get(
  "/site/overview",
  asyncHandler(async (req, res) => {
    const overview = await getSiteOverview();
    res.json(overview);
  })
);

// PROGRESS & TASK BREAKDOWN (AWS DynamoDB)
router.get(
  "/progress",
  asyncHandler(async (req, res) => {
    const progress = await getProgress();
    res.json(progress);
  })
);

// ROUND-WISE PROGRESS HISTORY (AWS DynamoDB)
router.get(
  "/progress/history",
  asyncHandler(async (req, res) => {
    const history = await getProgressHistory();
    res.json(history);
  })
);

// INSPECTIONS LIST WITH FILTERING & PAGINATION (AWS DynamoDB)
router.get(
  "/inspections",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(inspectionsQuerySchema, req.query, res);
    if (!params) return;

    const result = await getInspections({
      round: params.round || params.round_id,
      viewpoint: params.viewpoint || params.viewpoint_id,
      status: params.status,
      change: params.change,
      search: params.search,
      sort: params.sort,
      sortBy: params.sortBy,
      page: params.page,
      limit: params.limit
    });

    res.json(result);
  })
);

// SINGLE INSPECTION BY CAPTURE ID (AWS DynamoDB GetItem)
router.get(
  "/inspections/:captureId",
  asyncHandler(async (req, res) => {
    const captureId = parseOrBadRequest(
      captureIdParamSchema,
      req.params.captureId,
      res
    );
    if (!captureId) return;

    const item = await getInspectionByCaptureId(captureId);
    if (!item) {
      return res.status(404).json({ message: "Inspection not found" });
    }

    res.json({ item });
  })
);

// VIEWPOINTS FROM SITE STATE (AWS DynamoDB)
router.get(
  "/viewpoints",
  asyncHandler(async (req, res) => {
    const data = await getViewpoints();
    res.json(data);
  })
);

// ROUNDS FROM SITE STATE (AWS DynamoDB)
router.get(
  "/rounds",
  asyncHandler(async (req, res) => {
    const data = await getRounds();
    res.json(data);
  })
);

// ALERTS & NOTIFICATION DELIVERY STATUS (AWS DynamoDB)
router.get(
  "/alerts",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(alertsQuerySchema, req.query, res);
    if (!params) return;

    const data = await getAlerts({
      type: params.type,
      status: params.status,
      phone_status: params.phone_status,
      round: params.round || params.round_id,
      viewpoint: params.viewpoint || params.viewpoint_id,
      page: params.page,
      limit: params.limit
    });

    res.json(data);
  })
);

// LIDAR MONITORING TELEMETRY (AWS DynamoDB)
router.get(
  "/lidar",
  asyncHandler(async (req, res) => {
    const params = parseOrBadRequest(lidarQuerySchema, req.query, res);
    if (!params) return;

    const data = await getLidarTelemetry({
      round: params.round || params.round_id,
      viewpoint: params.viewpoint || params.viewpoint_id,
      page: params.page,
      limit: params.limit
    });

    res.json(data);
  })
);

// COMPATIBLE DASHBOARD SUMMARY ENDPOINT (AWS DynamoDB-backed)
router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const [overview, roundsData, inspectionsData, localReports] =
      await Promise.all([
        getSiteOverview(),
        getRounds(),
        getInspections({ limit: 100, page: 1 }),
        listItems(table.reports)
      ]);

    const awsReports = buildAwsReports(roundsData, overview, inspectionsData);
    const allReports = [...localReports, ...awsReports];

    res.json({
      sitesCount: overview.site ? 1 : 0,
      alertsCount: overview.counters.activeAlerts,
      reportsCount: allReports.length,
      siteProgress: overview.progress.actualPct,
      recentAlerts: overview.recentAlerts,
      recentReports: allReports.slice(0, 5),
      overview
    });
  })
);

// SITES (Preserved)
router.get(
  "/sites",
  asyncHandler(async (req, res) => {
    const overview = await getSiteOverview();
    const localSites = await listItems(table.sites);
    const items = overview.site ? [overview.site, ...localSites] : localSites;
    res.json({ items });
  })
);

router.post(
  "/sites",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const item = {
      id: newId(),
      name: req.body.name,
      location: req.body.location || "",
      status: "active",
      progressPercentage: Number(req.body.progressPercentage || 0),
      createdAt: now(),
      updatedAt: now()
    };

    if (!item.name) {
      return res.status(400).json({
        message: "Site name required"
      });
    }

    await putItem(table.sites, item);
    res.status(201).json({ item });
  })
);

router.get(
  "/sites/:id",
  asyncHandler(async (req, res) => {
    const item = await getItem(table.sites, req.params.id);

    if (!item) {
      return res.status(404).json({ message: "Site not found" });
    }

    res.json({ item });
  })
);

router.patch(
  "/sites/:id",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const item = await patchItem(table.sites, req.params.id, {
      ...req.body,
      updatedAt: now()
    });

    if (!item) {
      return res.status(404).json({ message: "Site not found" });
    }

    res.json({ item });
  })
);

// VIEWPOINT MUTATIONS (Preserved for local session annotations without modifying DynamoDB)
router.post(
  "/viewpoints",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const item = {
      id: newId(),
      siteId: req.body.siteId || "site",
      name: req.body.name,
      instructions: req.body.instructions || "",
      position: req.body.position || null,
      status: "pending",
      createdAt: now(),
      updatedAt: now()
    };

    if (!item.name) {
      return res.status(400).json({
        message: "Viewpoint name required"
      });
    }

    await putItem(table.viewpoints, item);
    res.status(201).json({ item });
  })
);

// REPORTS (Derived from AWS DynamoDB rounds, inspections, site state + local exports)
router.get(
  "/reports",
  asyncHandler(async (req, res) => {
    const [overview, roundsData, inspectionsData, localReports] =
      await Promise.all([
        getSiteOverview(),
        getRounds(),
        getInspections({ limit: 100, page: 1 }),
        listItems(table.reports)
      ]);

    const awsReports = buildAwsReports(roundsData, overview, inspectionsData);
    res.json({
      items: [...localReports, ...awsReports],
      fetchedAt: new Date().toISOString()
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
    const localReport = await getItem(table.reports, reportId);

    let reportData = localReport;
    if (!reportData && reportId === "site-summary") {
      const [overview, inspectionsData] = await Promise.all([
        getSiteOverview(),
        getInspections({ limit: 50, page: 1 })
      ]);

      if (overview.site) {
        const siteName =
          overview.site.site_name || overview.site.name || "QuadGuard Site";
        reportData = {
          id: reportId,
          title: `${siteName} — Live AWS Site Summary Report`,
          siteId: siteName,
          createdAt: overview.site.updated_at || overview.fetchedAt,
          summary: `Unique inspections: ${overview.counters.totalUniqueInspections}, Duplicates: ${overview.counters.duplicates}, Active alerts: ${overview.counters.activeAlerts}. Overall progress: ${overview.progress.actualPct}% actual vs ${overview.progress.plannedPct}% planned.`,
          inspections: inspectionsData.items
        };
      }
    } else if (!reportData && reportId.startsWith("round-")) {
      const roundId = reportId.replace(/^round-/, "");
      const [overview, roundsData, inspectionsData] = await Promise.all([
        getSiteOverview(),
        getRounds(),
        getInspections({ round: roundId, limit: 50, page: 1 })
      ]);

      const round = (roundsData.items || []).find((r) => r.round_id === roundId);
      if (round || inspectionsData.items.length > 0) {
        const siteName =
          overview.site?.site_name || overview.site?.name || "QuadGuard Site";
        reportData = {
          id: reportId,
          title: `Round ${String(roundId).toUpperCase()} Construction Inspection Report`,
          siteId: siteName,
          createdAt: round?.date || overview.site?.updated_at || overview.fetchedAt,
          summary: `Inspections in round: ${inspectionsData.pagination.total}. Overall progress: ${overview.progress.actualPct}% actual vs ${overview.progress.plannedPct}% planned.`,
          inspections: inspectionsData.items
        };
      }
    }

    if (!reportData) {
      return res.status(404).json({
        message: "Report not found"
      });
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
    doc.text(`Site: ${reportData.siteId}`);
    doc.text(`Generated: ${reportData.createdAt || now()}`);
    doc.moveDown();
    doc.text(reportData.summary || "No summary provided.");

    if (Array.isArray(reportData.inspections) && reportData.inspections.length > 0) {
      doc.moveDown();
      doc.fontSize(14).text("Inspections");
      doc.moveDown(0.5);
      doc.fontSize(10);
      for (const insp of reportData.inspections.slice(0, 25)) {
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
  asyncHandler(async (req, res) => {
    const users = await listItems(table.users);
    res.json({ items: users.map(cleanUser) });
  })
);

router.post(
  "/users",
  projectManagerOnly,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || "").toLowerCase().trim();

    if (
      !email ||
      !req.body.password ||
      !["admin", "projectmanager"].includes(req.body.role)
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
  projectManagerOnly,
  asyncHandler(async (req, res) => {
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
  projectManagerOnly,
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
