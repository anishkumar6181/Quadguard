import crypto from "node:crypto";
export const newId = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const cleanUser = ({ passwordHash, ...user }) => user;
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
