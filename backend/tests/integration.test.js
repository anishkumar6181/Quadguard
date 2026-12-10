import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "test-jwt-secret-for-quadguard-integration";
process.env.NODE_ENV = "test";
process.env.AWS_REGION = "ap-southeast-2";
process.env.INSPECTIONS_TABLE = "qg_inspections";
process.env.ALERTS_TABLE = "qg_alerts";
process.env.STATE_TABLE = "qg_site_state";
process.env.FRONTEND_URL = "https://quadguard-test.netlify.app";

const { ddb } = await import("../src/aws.js");
const { default: app } = await import("../src/app.js");

let server;
let baseUrl;
let token;

function build50RowBenchmarkFixture() {
  const inspections = [];
  let rowNo = 1;

  // 6 baseline
  for (let i = 1; i <= 6; i += 1) {
    inspections.push({
      capture_id: `cap_base_${i}`,
      row_no: rowNo++,
      robot_id: "spot-01",
      round_id: "r1",
      viewpoint_id: `vp0${i}`,
      timestamp: `2026-12-01T08:0${i}:00Z`,
      received_at: `2026-12-01T08:0${i}:02Z`,
      status: "baseline",
      nova_valid: null,
      ai_mode: "live",
      lidar_valid_pct: 99.1,
      lidar_depth_change_m: 0,
      lidar_moved: false,
      lidar_status: "ok",
      camera_lidar: "agree",
      duplicates: i === 1 ? 1 : 0, // 1 duplicate recorded on cap_base_1
      lidar_ref_array: [1.1, 2.2, 3.3], // must be stripped!
      lock_version: 7 // must be stripped!
    });
  }

  // 37 processed (35 valid Nova, 2 AI inference failure with nova_valid: false)
  for (let i = 1; i <= 37; i += 1) {
    const roundNum = Math.min(8, Math.floor((i - 1) / 6) + 2);
    const vpNum = ((i - 1) % 6) + 1;
    const novaValid = i <= 35;
    inspections.push({
      capture_id: `cap_proc_${i}`,
      row_no: rowNo++,
      robot_id: "spot-01",
      round_id: `r${roundNum}`,
      viewpoint_id: `vp0${vpNum}`,
      timestamp: `2026-12-0${roundNum}T09:${String(i).padStart(2, "0")}:00Z`,
      received_at: `2026-12-0${roundNum}T09:${String(i).padStart(2, "0")}:03Z`,
      status: "processed",
      reason: novaValid ? "Brickwork progressed" : "Nova inference timeout",
      change: i % 3 === 0,
      confidence: novaValid ? 0.92 : 0,
      stage_seen: i % 2 === 0 ? "brickwork_stage_3" : "brickwork_stage_2",
      changes: i % 3 === 0 ? ["New masonry courses added"] : [],
      ignored: [],
      image_issues: novaValid ? [] : ["blur"],
      nova_valid: novaValid,
      ai_mode: novaValid ? "live" : "fallback",
      model_id: "global.amazon.nova-2-lite-v1:0",
      prompt_version: "v2.1",
      tokens_in: 1200,
      tokens_out: 240,
      latency_ms: 850,
      lidar_valid_pct: 97.5,
      lidar_depth_change_m: 0.14,
      lidar_moved: i % 3 === 0,
      lidar_status: "ok",
      camera_lidar: "agree",
      task_id: vpNum <= 3 ? "t_brick_east_f2" : "t_brick_north_f2",
      task_pct_after: vpNum <= 3 ? 90 : 70,
      version: 3 // must be stripped!
    });
  }

  // 2 not_inspected
  for (let i = 1; i <= 2; i += 1) {
    inspections.push({
      capture_id: `cap_skip_${i}`,
      row_no: rowNo++,
      robot_id: "spot-01",
      round_id: "r7",
      viewpoint_id: `vp0${i}`,
      timestamp: `2026-12-07T11:0${i}:00Z`,
      status: "not_inspected",
      reason: "Viewpoint obstructed",
      nova_valid: null
    });
  }

  // 4 rejected
  for (let i = 1; i <= 4; i += 1) {
    inspections.push({
      capture_id: `cap_rej_${i}`,
      row_no: rowNo++,
      robot_id: "spot-01",
      round_id: "r8",
      viewpoint_id: `vp0${i}`,
      timestamp: `2026-12-08T12:0${i}:00Z`,
      status: "rejected",
      reason: "Motion blur exceeded threshold",
      image_issues: ["severe_blur"],
      nova_valid: false
    });
  }

  const alerts = [
    {
      alert_id: "alt_1",
      type: "unexpected_change",
      viewpoint_id: "vp02",
      round_id: "r5",
      capture_id: "cap_proc_18",
      title: "Unexpected structural change",
      message: "Unplanned opening detected",
      created_at: "2026-12-05T10:15:00Z",
      phone_status: "sent",
      status: "active"
    },
    {
      alert_id: "alt_2",
      type: "work_stalled",
      viewpoint_id: "vp05",
      round_id: "r7",
      capture_id: "cap_proc_33",
      title: "North wall work stalled",
      message: "No progress across consecutive rounds",
      created_at: "2026-12-07T10:20:00Z",
      phone_status: "sent_late",
      status: "active"
    },
    {
      alert_id: "alt_3",
      type: "work_stalled",
      viewpoint_id: "vp01",
      round_id: "r3",
      capture_id: "cap_proc_7",
      title: "Temporary delay",
      message: "Resolved on next round",
      created_at: "2026-12-03T10:20:00Z",
      phone_status: "sent",
      status: "resolved"
    }
  ];

  const siteStateItems = [
    {
      id: "site",
      name: "QuadGuard Demo Site",
      location: "Sydney",
      latest_round: "r8",
      updated_at: "2026-12-08T12:10:00Z",
      ddb_version: 12
    },
    {
      id: "task#t_brick_east_f2",
      task_id: "t_brick_east_f2",
      name: "East Wall Brickwork F2",
      stages: ["stage_1", "stage_2", "stage_3", "stage_4"],
      verified: ["stage_1", "stage_2", "stage_3"],
      planned_start: "2026-11-20",
      planned_finish: "2026-12-15",
      actual_pct: 90,
      planned_pct: 85,
      variance: 5,
      status: "on_track",
      history: [{ round_id: "r8", actual_pct: 90, planned_pct: 85 }]
    },
    {
      id: "task#t_brick_north_f2",
      task_id: "t_brick_north_f2",
      name: "North Wall Brickwork F2",
      stages: ["stage_1", "stage_2", "stage_3", "stage_4"],
      verified: ["stage_1", "stage_2"],
      planned_start: "2026-11-20",
      planned_finish: "2026-12-15",
      actual_pct: 70,
      planned_pct: 85,
      variance: -15,
      status: "behind",
      history: [{ round_id: "r8", actual_pct: 70, planned_pct: 85 }]
    }
  ];

  for (let i = 1; i <= 6; i += 1) {
    siteStateItems.push({
      id: `vp#vp0${i}`,
      viewpoint_id: `vp0${i}`,
      name: `Viewpoint 0${i}`,
      highest_verified_stage: i <= 3 ? "stage_3" : "stage_2",
      last_inspection: {
        capture_id: `cap_proc_${i}`,
        timestamp: "2026-12-08T09:00:00Z",
        status: "processed"
      },
      inspection_history: [{ capture_id: `cap_proc_${i}` }],
      lidar_reference_ranges: [0.5, 0.6, 0.7], // must be stripped!
      lock_version: 4 // must be stripped!
    });
  }

  for (let i = 1; i <= 8; i += 1) {
    siteStateItems.push({
      id: `round#r${i}`,
      round_id: `r${i}`,
      date: `2026-12-0${i}T12:00:00Z`,
      counters: { total: 6 },
      alert_ids: i === 5 ? ["alt_1"] : [],
      progress_snapshot: {
        actual_pct: i * 10,
        planned_pct: i * 10 + 5,
        variance: -5
      }
    });
  }

  return { inspections, alerts, siteStateItems };
}

let activeFixture = build50RowBenchmarkFixture();
let mockErrorMode = null;

before(async () => {
  mock.method(ddb, "send", async (command) => {
    if (mockErrorMode === "AccessDenied") {
      const err = new Error("User is not authorized to perform dynamodb:Scan");
      err.name = "AccessDeniedException";
      throw err;
    }

    const name = command.constructor.name;
    const input = command.input;

    if (name === "GetCommand") {
      if (input.TableName === "qg_site_state") {
        const Item = activeFixture.siteStateItems.find(
          (i) => i.id === input.Key.id
        );
        return { Item };
      }
      if (input.TableName === "qg_inspections") {
        const Item = activeFixture.inspections.find(
          (i) => i.capture_id === input.Key.capture_id
        );
        return { Item };
      }
      return {};
    }

    if (name === "BatchGetCommand") {
      const req = input.RequestItems.qg_site_state;
      const found = req.Keys.map((k) =>
        activeFixture.siteStateItems.find((i) => i.id === k.id)
      ).filter(Boolean);
      return {
        Responses: { qg_site_state: found },
        UnprocessedKeys: {}
      };
    }

    if (name === "ScanCommand") {
      if (input.TableName === "qg_inspections") {
        // Test DynamoDB Scan pagination with LastEvaluatedKey!
        const all = activeFixture.inspections;
        if (all.length > 25 && !input.ExclusiveStartKey) {
          return {
            Items: all.slice(0, 25),
            LastEvaluatedKey: { capture_id: all[24].capture_id }
          };
        }
        if (input.ExclusiveStartKey) {
          return { Items: all.slice(25) };
        }
        return { Items: all };
      }
      if (input.TableName === "qg_alerts") {
        return { Items: activeFixture.alerts };
      }
      if (input.TableName === "qg_site_state") {
        return { Items: activeFixture.siteStateItems };
      }
    }

    return {};
  });

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });

  const loginRes = await fetch(`${baseUrl}/auth/login`, {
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

describe("QuadGuard Cloud-to-Dashboard API Integration", () => {
  it("GET /api/health reports DynamoDB connectivity without secrets", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.region, "ap-southeast-2");
    assert.equal(body.dynamodb.connected, true);
  });

  it("GET /api/site/overview computes 50-row benchmark metrics accurately and strips blocked fields", async () => {
    const res = await fetch(`${baseUrl}/site/overview`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.counters.totalUniqueInspections, 49);
    assert.equal(data.counters.baselineInspections, 6);
    assert.equal(data.counters.processedInspections, 37);
    assert.equal(data.counters.skippedInspections, 2);
    assert.equal(data.counters.rejectedInspections, 4);
    assert.equal(data.counters.duplicates, 1);
    assert.equal(data.counters.activeAlerts, 2);
    assert.equal(data.counters.totalAlerts, 3);
    assert.equal(data.counters.aiValidInspections, 35);
    assert.equal(data.counters.aiFailedInspections, 2);

    assert.equal(data.site.ddb_version, undefined);
    assert.equal(data.recentInspections[0].version, undefined);
  });

  it("GET /api/progress and /api/progress/history return East 90% and North 70% and 8 rounds", async () => {
    const progRes = await fetch(`${baseUrl}/progress`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(progRes.status, 200);
    const prog = await progRes.json();

    const east = prog.tasks.find((t) => t.task_id === "t_brick_east_f2");
    const north = prog.tasks.find((t) => t.task_id === "t_brick_north_f2");
    assert.equal(east.actual_pct, 90);
    assert.equal(north.actual_pct, 70);

    const histRes = await fetch(`${baseUrl}/progress/history`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(histRes.status, 200);
    const hist = await histRes.json();
    assert.equal(hist.rounds.length, 8);
    assert.equal(hist.rounds[0].round_id, "r1");
    assert.equal(hist.rounds[7].round_id, "r8");
  });

  it("GET /api/inspections supports filtering, pagination, AI validity, and GetItem detail", async () => {
    const res = await fetch(
      `${baseUrl}/inspections?status=processed&viewpoint=vp02&page=1&limit=5`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(res.status, 200);
    const list = await res.json();
    assert.ok(list.items.length > 0 && list.items.length <= 5);
    assert.ok(list.items.every((i) => i.viewpoint_id === "vp02"));
    assert.ok(list.items.every((i) => i.prompt_version === "v2.1"));
    assert.ok(list.items.every((i) => i.version === undefined));

    const detailRes = await fetch(`${baseUrl}/inspections/cap_base_1`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.equal(detail.item.capture_id, "cap_base_1");
    assert.equal(detail.item.lidar_ref_array, undefined);
    assert.equal(detail.item.lock_version, undefined);
    assert.equal(detail.item.photoAvailable, false);
  });

  it("GET /api/viewpoints strips internal LiDAR reference arrays and lock versions", async () => {
    const res = await fetch(`${baseUrl}/viewpoints`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.items.length, 6);
    for (const vp of data.items) {
      assert.equal(vp.lidar_reference_ranges, undefined);
      assert.equal(vp.lock_version, undefined);
    }
  });

  it("GET /api/alerts and /api/lidar return expected AWS telemetry", async () => {
    const alertsRes = await fetch(`${baseUrl}/alerts?phone_status=sent_late`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(alertsRes.status, 200);
    const alerts = await alertsRes.json();
    assert.equal(alerts.items.length, 1);
    assert.equal(alerts.items[0].alert_id, "alt_2");

    const lidarRes = await fetch(`${baseUrl}/lidar`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(lidarRes.status, 200);
    const lidar = await lidarRes.json();
    assert.equal(lidar.summary.totalReadings, 49);
  });

  it("validates bad parameters, missing records, CORS, empty DB, and AWS permission errors safely", async () => {
    // Invalid query param
    const badRes = await fetch(`${baseUrl}/inspections?page=-1`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(badRes.status, 400);

    // Missing captureId
    const missingRes = await fetch(`${baseUrl}/inspections/nonexistent_cap`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(missingRes.status, 404);

    // Disallowed CORS origin
    const corsRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: "https://evil-site.example" }
    });
    assert.equal(corsRes.status, 403);

    // Empty database response
    const savedFixture = activeFixture;
    activeFixture = { inspections: [], alerts: [], siteStateItems: [] };
    const emptyOverview = await fetch(`${baseUrl}/site/overview`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(emptyOverview.status, 200);
    const emptyJson = await emptyOverview.json();
    assert.equal(emptyJson.counters.totalUniqueInspections, 0);
    assert.equal(emptyJson.progress.actualPct, 0);
    activeFixture = savedFixture;

    // AWS AccessDeniedException without leaking internal IAM details
    mockErrorMode = "AccessDenied";
    const permRes = await fetch(`${baseUrl}/site/overview`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(permRes.status, 503);
    const permJson = await permRes.json();
    assert.ok(!permJson.message.includes("dynamodb:Scan"));
    mockErrorMode = null;
  });
});
