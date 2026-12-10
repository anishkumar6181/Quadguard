// Adapt into your React app, e.g. src/lib/api.js
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export function getToken() {
  return sessionStorage.getItem("quadguardToken");
}
export async function apiRequest(path, options = {}) {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  if (response.status === 401) sessionStorage.removeItem("quadguardToken");
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : await response.blob();
  if (!response.ok) throw new Error(data.message || "API request failed");
  return data;
}
export async function login(email, password) {
  const result = await apiRequest("/auth/login", { method:"POST", body:JSON.stringify({email,password}) });
  sessionStorage.setItem("quadguardToken", result.token);
  return result.user;
}
export function logout() { sessionStorage.removeItem("quadguardToken"); }
export async function uploadFileToS3(file) {
  const { uploadUrl, key } = await apiRequest("/storage/presign", {
    method:"POST", body:JSON.stringify({ fileName:file.name, contentType:file.type || "application/octet-stream" })
  });
  const response = await fetch(uploadUrl, { method:"PUT", headers:{"Content-Type":file.type || "application/octet-stream"}, body:file });
  if (!response.ok) throw new Error("S3 upload failed");
  return key;
}
