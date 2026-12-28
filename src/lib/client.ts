export type Row = { id: string; [key: string]: any };
export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: "admin" | "viewer" | "supervisor";
  is_active: boolean;
};
export async function api(action: string, body: Record<string, unknown> = {}, signal?: AbortSignal) {
  const response = await fetch(
    action.startsWith("user.") ? "/api/access" : "/api/operations",
    {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...body }),
    },
  );
  if (response.status === 401 && typeof window !== "undefined") {
    const isKpi = window.location.pathname.startsWith("/kpi");
    try { sessionStorage.removeItem(isKpi ? "advacon_tab_auth_kpi" : "advacon_tab_auth_survey"); } catch {}
    window.location.replace(isKpi ? "/kpi/login" : "/survey/login");
    throw new Error("Session expired. Signing out…");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
export async function read(type: string, params: Record<string, string> = {}) {
  const r = await fetch(
    `${type === "users" ? "/api/access" : "/api/operations"}?${new URLSearchParams({ type, ...params })}`,
    { cache: "no-store" },
  );
  if (r.status === 401 && typeof window !== "undefined") {
    const isKpi = window.location.pathname.startsWith("/kpi");
    try { sessionStorage.removeItem(isKpi ? "advacon_tab_auth_kpi" : "advacon_tab_auth_survey"); } catch {}
    window.location.replace(isKpi ? "/kpi/login" : "/survey/login");
    throw new Error("Session expired. Signing out…");
  }
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Could not load records.");
  return d;
}
export function formatDate(value: string, tz = "Asia/Riyadh", short = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "2-digit",
    month: "short",
    year: short ? undefined : "numeric",
    hour: short ? undefined : "2-digit",
    minute: short ? undefined : "2-digit",
  }).format(new Date(value));
}
