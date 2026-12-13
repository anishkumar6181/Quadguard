import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "test-jwt-secret-for-quadguard-integration";
process.env.NODE_ENV = "test";
process.env.AWS_REGION = "ap-southeast-2";
process.env.AWS_API_BASE_URL = "https://mock-insights.example.com/insights";
process.env.FRONTEND_URL = "https://quadguard-test.netlify.app";

const { default: app } = await import("../src/app.js");

let server;
let baseUrl;
let token;
let lastUpstreamUrl = "";
let lastUpstreamHeaders = {};

function buildSimulation400Fixture() {
  const inspections = [];
  const batchIds = [];
  const batchProgress = {};
  const alerts = [
    {
      seq: 21,
      global_seq: 21,
      batch_run_id: "sim-alpha-01",
      capture_id: "sim-alpha-01-r4_vp03",
      alert: "unexpected_change",
      status: "sent",
      timestamp: null
    },
    {
      seq: 29,
      global_seq: 129,
      batch_run_id: "sim-alpha-03",
      capture_id: "sim-alpha-03-r5_vp05",
      alert: "work_stalled",
      status: "sent",
      timestamp: "2026-12-13T08:00:05"
    },
    {
      seq: 47,
      global_seq: 397,
      batch_run_id: "sim-alpha-08",
      capture_id: "sim-alpha-08-r8_vp03",
      alert: "unexpected_change",
      status: "failed",
      timestamp: "2026-12-13T09:15:30.000Z"
    }
  ];

  for (let b = 1; b <= 8; b += 1) {
    const batchRunId = `sim-alpha-0${b}`;
    batchIds.push(batchRunId);
    batchProgress[batchRunId] = {
      "east wall": { actual: b === 8 ? 90 : 30 + b * 5, planned: 70, status: "ahead", variance: 20 },
      "north wall": { actual: 70, planned: 100, status: "behind", variance: -30 }
    };

    for (let seq = 1; seq <= 50; seq += 1) {
      const globalSeq = (b - 1) * 50 + seq;
      const roundNum = Math.min(8, Math.ceil(seq / 6));
      const vpNum = ((seq - 1) % 6) + 1;
      const status =
        seq <= 6
          ? "baseline"
          : seq <= 43
            ? "processed"
            : seq <= 47
              ? "rejected"
              : seq <= 49
                ? "not_inspected"
                : "duplicate";

      inspections.push({
        capture_id: `${batchRunId}-r${roundNum}_vp0${vpNum}`,
        batch_run_id: batchRunId,
        seq,
        global_seq: globalSeq,
        round_id: `r${roundNum}`,
        viewpoint_id: `vp0${vpNum}`,
        timestamp: `2026-12-0${roundNum}T17:30:00+05:30`,
        processed_at: `2026-12-0${roundNum}T12:${String(seq).padStart(2, "0")}:00.000Z`,
        inspection_status: status,
        ai_mode: "fixture",
        change: status === "processed" ? "changed" : null,
        confidence: status === "processed" ? 0.95 : null,
        stage: status === "processed" ? "brickwork" : null,
        depth_change_m: status === "processed" ? 0.015 : null,
        lidar_moved: status === "processed" ? false : null,
        lidar_valid_pct: 98.0
      });
    }
  }

  inspections.push({ ...inspections[0] });
  alerts.push({ ...alerts[1] });

  return {
    scope: "simulation",
    simulation_id: "sim-alpha",
    run_id: "sim-alpha-08",
    latest_run_id: "sim-alpha-08",
    batch_count: 8,
    batch_ids: batchIds,
    count: 400,
    simulations: [
      { simulation_id: "sim-alpha", run_id: "sim-alpha-08", first_seen_ms: 1797144277155, batch_count: 8 },
      { simulation_id: "sim-legacy", run_id: "sim-legacy-01", first_seen_ms: 0, batch_count: 1 }
    ],
    runs: [
      { run_id: "sim-alpha-08", first_seen_ms: 1797144277155, last_seen_ms: 1797144424773 }
    ],
    progress: {
      "east wall": { actual: 90, planned: 70, status: "ahead", variance: 20 },
      "north wall": { actual: 70, planned: 100, status: "behind", variance: -30 }
    },
    batch_progress: batchProgress,
    inspections,
    alerts
  };
}

function buildLatestReplacementFixture() {
  const runId = "sim-beta-01";
  return {
    scope: "simulation",
    simulation_id: "sim-beta",
    run_id: runId,
    latest_run_id: runId,
    batch_count: 1,
    batch_ids: [runId],
    count: 1,
    simulations: [
      {
        simulation_id: "sim-beta",
        run_id: runId,
        first_seen_ms: 1797165347331,
        batch_count: 1
      }
    ],
    runs: [
      {
        run_id: runId,
        first_seen_ms: 1797165347331,
        last_seen_ms: 1797165623985
      }
    ],
    progress: {
      "east wall": { actual: 10, planned: 15, status: "behind", variance: -5 }
    },
    batch_progress: {
      [runId]: {
        "east wall": { actual: 10, planned: 15, status: "behind", variance: -5 }
      }
    },
    inspections: [
      {
        capture_id: "sim-beta-01-r1-vp01",
        batch_run_id: runId,
        seq: 1,
        global_seq: 1,
        round_id: "r1",
        viewpoint_id: "vp01",
        timestamp: "2026-12-13T17:30:00+05:30",
        processed_at: "2026-12-13T12:01:00.000Z",
        inspection_status: "processed"
      }
    ],
    alerts: []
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

    lastUpstreamUrl = urlStr;
    lastUpstreamHeaders = options.headers;

    if (upstreamMode === "error") {
      return new Response(JSON.stringify({ message: "Upstream failure" }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (upstreamMode === "empty") {
      return new Response(
        JSON.stringify({
          scope: "simulation",
          simulation_id: null,
          run_id: null,
          latest_run_id: null,
          batch_count: 0,
          batch_ids: [],
          simulations: [],
          runs: [],
          count: 0,
          progress: {},
          batch_progress: {},
          inspections: [],
          alerts: []
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (upstreamMode === "updated") {
      return new Response(JSON.stringify(buildLatestReplacementFixture()), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (upstreamMode === "invalid-json") {
      return new Response("{invalid-json", {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify(buildSimulation400Fixture()), {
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

describe("QuadGuard Complete Simulation API Integration", () => {
  it("always forwards scope=simulation and returns all 400 inspections, 8 batches, global_seq and composite IDs", async () => {
    upstreamMode = "normal";
    const res = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    assert.ok(lastUpstreamUrl.includes("scope=simulation"));
    assert.ok(lastUpstreamUrl.startsWith("https://mock-insights.example.com/insights?"));
    assert.equal(
      lastUpstreamHeaders["Cache-Control"],
      "no-cache, no-store, max-age=0"
    );

    const data = await res.json();
    assert.equal(data.simulation_id, "sim-alpha");
    assert.equal(data.batch_count, 8);
    assert.equal(data.count, 400);
    assert.equal(data.inspections.length, 400);
    assert.equal(
      new Set(data.inspections.map((item) => item.record_id)).size,
      400
    );
    assert.equal(data.alerts.length, 3);
    assert.equal(data.simulations.length, 2);
    assert.equal(data.batchComparisons.length, 8);

    // Ordered by global_seq descending
    assert.equal(data.inspections[0].global_seq, 400);
    assert.equal(data.inspections[0].record_id, "sim-alpha-08#50");
    assert.equal(
      data.inspections[0].processed_at,
      "2026-12-08T12:50:00.000Z"
    );
    assert.equal(
      data.simulations.find((item) => item.simulation_id === "sim-alpha")
        .last_seen_ms,
      1797144424773
    );
    assert.equal(data.inspections[399].global_seq, 1);
    assert.equal(data.inspections[399].record_id, "sim-alpha-01#1");
  });

  it("replaces live data when AWS reports a newly started latest simulation", async () => {
    upstreamMode = "updated";
    const res = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.run_id, "sim-beta-01");
    assert.equal(data.latest_run_id, "sim-beta-01");
    assert.equal(data.simulation_id, "sim-beta");
    assert.equal(data.count, 1);
    assert.equal(data.inspections.length, 1);
    assert.equal(data.inspections[0].record_id, "sim-beta-01#1");
    assert.equal(data.inspections[0].processed_at, "2026-12-13T12:01:00.000Z");
    upstreamMode = "normal";
  });

  it("sorts timestamped alerts newest-to-oldest and keeps missing timestamps null", async () => {
    upstreamMode = "normal";
    const res = await realFetch(`${baseUrl}/insights?run_id=latest&scope=simulation`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.alerts.length, 3);

    assert.equal(data.alerts[0].timestamp, "2026-12-13T09:15:30.000Z");
    assert.equal(
      data.alerts[0].message,
      "Unexpected structural change detected at VP05 during Round R8."
    );
    assert.equal(data.alerts[1].timestamp, "2026-12-13T08:00:05");
    assert.equal(data.alerts[2].timestamp, null);
  });

  it("supports /api/health, /api/progress, /api/inspections, validation, CORS, empty and error states", async () => {
    upstreamMode = "normal";
    const healthRes = await realFetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.awsApi.connected, true);
    assert.equal(health.awsApi.totalCount, 400);
    assert.equal(health.awsApi.batchCount, 8);

    const progRes = await realFetch(`${baseUrl}/progress?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(progRes.status, 200);
    const prog = await progRes.json();
    assert.equal(prog.batchComparisons.length, 8);

    const badRun = await realFetch(`${baseUrl}/insights?run_id=bad%20run!`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(badRun.status, 400);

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

    upstreamMode = "error";
    const errRes = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(errRes.status, 502);

    upstreamMode = "invalid-json";
    const invalidJsonRes = await realFetch(`${baseUrl}/insights?run_id=latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(invalidJsonRes.status, 502);
    upstreamMode = "normal";
  });
});
