import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "test-jwt-secret-for-quadguard-integration";
process.env.NODE_ENV = "test";
process.env.AWS_REGION = "ap-southeast-2";
process.env.AWS_API_BASE_URL = "https://mock-insights.example.com";
process.env.FRONTEND_URL = "https://quadguard-test.netlify.app";

const { default: app } = await import("../src/app.js");

let server;
let baseUrl;
let token;

function buildLatestInsightsFixture() {
  const runs = [{ run_id: "registry-test-1213-v1-01", first_seen_ms: 1797141005226, last_seen_ms: 1797141015932 }];
  for (let i = 1; i <= 34; i += 1) {
    runs.push({ run_id: `hist-run-${i}`, first_seen_ms: 0, last_seen_ms: 0 });
  }

  const inspections = [];
  for (let i = 1; i <= 5; i += 1) {
    inspections.push({
      ai_mode: "fixture",
      alerts: [],
      capture_id: `registry-test-1213-v1-01-r1_vp0${i}`,
      change: null,
      confidence: null,
      depth_change_m: null,
      flags: [],
      inspection_status: "baseline",
      lidar_moved: null,
      lidar_valid_pct: 98.0,
      progress: {
        "east wall": { actual: 30, planned: 10, status: "ahead", variance: 20 },
        "north wall": { actual: 30, planned: 37.5, status: "on plan", variance: -7.5 }
      },
      reason: "",
      round_id: "r1",
      seq: i,
      stage: null,
      timestamp: `2026-12-03T17:3${i}:00+05:30`,
      viewpoint_id: `vp0${i}`
    });
  }

  return {
    run_id: "registry-test-1213-v1-01",
    latest_run_id: "registry-test-1213-v1-01",
    runs,
    count: 5,
    progress: {
      "east wall": { actual: 30, planned: 10, status: "ahead", variance: 20 },
      "north wall": { actual: 30, planned: 37.5, status: "on plan", variance: -7.5 }
    },
    inspections,
    alerts: []
  };
}

function buildHistoricalInsightsFixture() {
  const inspections = [];
  let seq = 1;

  for (let i = 1; i <= 6; i += 1) {
    inspections.push({
      capture_id: `network-test-1213-01-r1_vp0${i}`,
      seq: seq++,
      round_id: "r1",
      viewpoint_id: `vp0${i}`,
      timestamp: `2026-12-03T17:3${i}:00+05:30`,
      inspection_status: "baseline",
      ai_mode: "fixture",
      lidar_valid_pct: 98.0,
      progress: {
        "east wall": { actual: 30, planned: 10, status: "ahead", variance: 20 },
        "north wall": { actual: 30, planned: 37.5, status: "on plan", variance: -7.5 }
      }
    });
  }

  for (let i = 1; i <= 37; i += 1) {
    const r = Math.min(8, Math.floor((i - 1) / 6) + 2);
    const vp = ((i - 1) % 6) + 1;
    inspections.push({
      capture_id: `network-test-1213-01-r${r}_vp0${vp}`,
      seq: seq++,
      round_id: `r${r}`,
      viewpoint_id: `vp0${vp}`,
      timestamp: `2026-12-0${r}T17:30:00+05:30`,
      inspection_status: "processed",
      ai_mode: "fixture",
      change: i % 2 === 0 ? "changed" : "unchanged",
      confidence: 0.95,
      stage: "brickwork",
      depth_change_m: 0.016,
      lidar_moved: false,
      lidar_valid_pct: 98.0,
      progress: {
        "east wall": { actual: 90, planned: 70, status: "ahead", variance: 20 },
        "north wall": { actual: 70, planned: 100, status: "behind", variance: -30 }
      }
    });
  }

  for (let i = 1; i <= 4; i += 1) {
    inspections.push({
      capture_id: `network-test-1213-01-r7_vp0${i}`,
      seq: seq++,
      round_id: "r7",
      viewpoint_id: `vp0${i}`,
      timestamp: "2026-12-08T17:33:00+05:30",
      inspection_status: "rejected",
      flags: ["photo_unreadable"]
    });
  }

  for (let i = 1; i <= 2; i += 1) {
    inspections.push({
      capture_id: `network-test-1213-01-r3_vp0${i}`,
      seq: seq++,
      round_id: "r3",
      viewpoint_id: `vp0${i}`,
      timestamp: "2026-12-05T17:33:00+05:30",
      inspection_status: "not_inspected",
      reason: "photo unusable after 3 tries"
    });
  }

  inspections.push({
    capture_id: "network-test-1213-01-r7_vp01-dup",
    seq: seq++,
    round_id: "r7",
    viewpoint_id: "vp01",
    timestamp: "2026-12-08T17:30:40+05:30",
    inspection_status: "duplicate"
  });

  return {
    run_id: "network-test-1213-01",
    latest_run_id: "registry-test-1213-v1-01",
    runs: [
      { run_id: "registry-test-1213-v1-01", first_seen_ms: 1797141005226, last_seen_ms: 1797141015932 },
      { run_id: "network-test-1213-01", first_seen_ms: 0, last_seen_ms: 0 }
    ],
    count: 50,
    progress: {
      "east wall": { actual: 90, planned: 70, status: "ahead", variance: 20 },
      "north wall": { actual: 70, planned: 100, status: "behind", variance: -30 }
    },
    inspections,
    alerts: [
      { seq: 21, capture_id: "network-test-1213-01-r4_vp03", alert: "unexpected_change", status: "sent" },
      { seq: 29, capture_id: "network-test-1213-01-r5_vp05", alert: "work_stalled", status: "sent" },
      { seq: 47, capture_id: "network-test-1213-01-r8_vp03", alert: "unexpected_change", status: "failed" }
    ]
  };
}

let upstreamMode = "normal";
const realFetch = globalThis.fetch;

before(async () => {
  mock.method(globalThis, "fetch", async (url, options) => {
    const urlStr = String(url);
    if (!urlStr.startsWith("https://mock-insights.example.com")) {
      return realFetch(url, options);
    }

    if (upstreamMode === "error") {
      return new Response(JSON.stringify({ message: "Upstream failure" }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (upstreamMode === "empty") {
      return new Response(
        JSON.stringify({
          run_id: null,
          latest_run_id: null,
          runs: [],
          count: 0,
          progress: {},
          inspections: [],
          alerts: []
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const parsed = new URL(urlStr);
    const runId = parsed.searchParams.get("run_id") || "latest";
    const body =
      runId === "network-test-1213-01"
        ? buildHistoricalInsightsFixture()
        : buildLatestInsightsFixture();

    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  });

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });

  const loginRes = await realFetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "projectmanager@quadguard.com",
      password: "Project@12345"
    })
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  token = loginJson.token;
  assert.ok(token);
});

after(async () => {
  mock.restoreAll();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

describe("QuadGuard Insights Proxy API Integration", () => {
  it("GET /api/health reports AWS Insights API connectivity", async () => {
    const res = await realFetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.awsApi.connected, true);
    assert.equal(body.awsApi.latestRunId, "registry-test-1213-v1-01");
    assert.equal(body.awsApi.runsAvailable, 35);
  });

  it("GET /api/insights?run_id=latest returns latest simulation and runs list", async () => {
    const res = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.run_id, "registry-test-1213-v1-01");
    assert.equal(data.count, 5);
    assert.equal(data.runs.length, 35);
    assert.equal(data.alerts.length, 0);
  });

  it("GET /api/insights?run_id=network-test-1213-01 returns full historical metrics", async () => {
    const res = await realFetch(`${baseUrl}/insights?run_id=network-test-1213-01`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.run_id, "network-test-1213-01");
    assert.equal(data.count, 50);
    assert.equal(data.counters.baselineInspections, 6);
    assert.equal(data.counters.processedInspections, 37);
    assert.equal(data.counters.rejectedInspections, 4);
    assert.equal(data.counters.skippedInspections, 2);
    assert.equal(data.counters.duplicates, 1);
    assert.equal(data.alerts.length, 3);

    const east = data.activities.find((a) => a.task_id === "east wall");
    const north = data.activities.find((a) => a.task_id === "north wall");
    assert.equal(east.actual_pct, 90);
    assert.equal(east.planned_pct, 70);
    assert.equal(east.variance, 20);
    assert.equal(north.actual_pct, 70);
    assert.equal(north.planned_pct, 100);
    assert.equal(north.variance, -30);
  });

  it("supports /api/inspections filtering/detail and /api/alerts", async () => {
    const res = await realFetch(
      `${baseUrl}/inspections?run_id=network-test-1213-01&status=processed&change=true&page=1&limit=10`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(res.status, 200);
    const list = await res.json();
    assert.ok(list.items.length > 0 && list.items.length <= 10);
    assert.ok(list.items.every((i) => i.change === "changed"));

    const alertsRes = await realFetch(
      `${baseUrl}/alerts?run_id=network-test-1213-01&phone_status=failed`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(alertsRes.status, 200);
    const alerts = await alertsRes.json();
    assert.equal(alerts.items.length, 1);
    assert.equal(alerts.items[0].phone_status, "failed");
  });

  it("handles invalid parameters, missing records, CORS, empty responses, and upstream errors", async () => {
    const badRun = await realFetch(`${baseUrl}/insights?run_id=bad%20run!`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(badRun.status, 400);

    const missing = await realFetch(
      `${baseUrl}/inspections/nonexistent_cap?run_id=latest`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(missing.status, 404);

    const corsRes = await realFetch(`${baseUrl}/health`, {
      headers: { Origin: "https://evil-site.example" }
    });
    assert.equal(corsRes.status, 403);

    upstreamMode = "empty";
    const emptyRes = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(emptyRes.status, 200);
    const emptyJson = await emptyRes.json();
    assert.equal(emptyJson.count, 0);
    assert.equal(emptyJson.activities.length, 0);

    upstreamMode = "error";
    const errRes = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(errRes.status, 502);
    upstreamMode = "normal";
  });
});
