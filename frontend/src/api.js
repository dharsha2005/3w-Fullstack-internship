export const base = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/$/, "");
export const session = () =>
  JSON.parse(sessionStorage.getItem("orbit") || "null");
export async function api(path, body, method = body ? "POST" : "GET") {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (session()) headers.Authorization = "Bearer " + session().token;
  const res = await fetch(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && !path.startsWith("/auth"))
    window.dispatchEvent(new Event("expired"));
  const data = await res
    .json()
    .catch(() => ({ error: "API unavailable. Check the server URL." }));
  if (!res.ok || data.error) throw Error(data.error || "Request failed.");
  return data;
}
