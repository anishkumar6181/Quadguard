import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { getItem } from "../db.js";
import { cleanUser } from "../utils.js";

export async function authenticate(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await getItem(config.tables.users, payload.sub);
    if (!user || user.active === false) return res.status(401).json({ message: "Account is inactive or unavailable" });
    req.user = cleanUser(user);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}
export const allowRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: "You do not have permission for this action" });
  next();
};
export const projectManagerOnly = allowRoles("projectmanager");
export const siteSupervisorOnly = allowRoles("sitesupervisor");
export const adminOnly = allowRoles("admin");
