import bcrypt from "bcryptjs";
import { config } from "./config.js";
import { getItem, putItem } from "./db.js";
import { now, newId } from "./utils.js";

const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || "").toLowerCase().trim();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
if (!email || !password) throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in .env before seeding.");

if (!(await getItem(config.tables.users, email))) {
  await putItem(config.tables.users, {
    id: email, email, name: process.env.BOOTSTRAP_ADMIN_NAME || "QuadGuard Admin",
    role: "admin", active: true, passwordHash: await bcrypt.hash(password, 12), createdAt: now()
  });
  console.log(`Created bootstrap admin: ${email}`);
} else console.log("Bootstrap admin already exists; not overwriting it.");

const sites = await (await import("./db.js")).listItems(config.tables.sites);
let site = sites[0];
if (!site) {
  site = { id: newId(), name: "QuadGuard Demo Construction Site", location: "", status: "active", progressPercentage: 0, createdAt: now(), updatedAt: now() };
  await putItem(config.tables.sites, site);
  console.log("Created starter site:", site.id);
}
const materials = await (await import("./db.js")).listItems(config.tables.materials, { siteId: site.id });
if (!materials.length) {
  await putItem(config.tables.materials, { id: newId(), siteId: site.id, cementBags: 180, cementBagsTotal: 500, bricks: 7000, bricksTotal: 20000, updatedAt: now() });
  console.log("Created starter materials record.");
}
console.log("Seed complete.");
process.exit(0);
