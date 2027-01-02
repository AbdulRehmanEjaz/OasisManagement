"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type GuardPanel =
  | "survey"
  | "kpi"
  | "hr"
  | "fleet"
  | "assets"
  | "hraffairs";

const KEY_PREFIX = "advacon_tab_auth_";

export function markTabSession(panel: GuardPanel) {
  try {
    sessionStorage.setItem(`${KEY_PREFIX}${panel}`, "1");
  } catch {}
}

export function clearTabSession(panel: GuardPanel) {
  try {
    sessionStorage.removeItem(`${KEY_PREFIX}${panel}`);
  } catch {}
}

export function hasTabSession(panel: GuardPanel): boolean {
  try {
    return sessionStorage.getItem(`${KEY_PREFIX}${panel}`) === "1";
  } catch {
    return false;
  }
}

async function serverLogout(panel: GuardPanel) {
  try {
    if (panel === "hr") {
      await fetch("/api/hr/auth", { method: "DELETE", keepalive: true });
    } else if (panel === "fleet") {
      await fetch("/api/fleet/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
        keepalive: true,
      });
    } else if (panel === "assets") {
      await fetch("/api/assets/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
        keepalive: true,
      });
    } else if (panel === "hraffairs") {
      await fetch("/api/hraffairs/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
        keepalive: true,
      });
    } else {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout", dashboard: panel }),
        keepalive: true,
      });
    }
  } catch {}
}

function heartbeatEndpoint(panel: GuardPanel): string {
  if (panel === "hr") return "/api/hr/auth";
  if (panel === "fleet") return "/api/fleet/auth";
  if (panel === "assets") return "/api/assets/auth";
  if (panel === "hraffairs") return "/api/hraffairs/auth";
  return `/api/auth?dashboard=${panel}`;
}

function loginPathFor(panel: GuardPanel): string {
  return `/${panel}/login`;
}

/**
 * Enforces two strict security rules across every dashboard portal:
 * 1. Tab-scoped session: closing the tab/browser clears sessionStorage so reopening
 *    the dashboard automatically logs out and redirects to the PIN login page.
 * 2. Instant PIN-change revocation: polls the lightweight auth endpoint every 4s
 *    (and on focus/visibilitychange) and immediately logs out if the server returns 401/403.
 */
export function SessionGuard({
  panel,
  children,
}: {
  panel: GuardPanel;
  children: ReactNode;
}) {
  const [allowed, setAllowed] = useState(false);
  const kickingRef = useRef(false);

  useEffect(() => {
    const loginPath = loginPathFor(panel);

    const forceLogout = async () => {
      if (kickingRef.current) return;
      kickingRef.current = true;
      clearTabSession(panel);
      await serverLogout(panel);
      window.location.replace(loginPath);
    };

    // 1. Require active tab session (destroyed automatically when tab/browser closes)
    if (!hasTabSession(panel)) {
      void forceLogout();
      return;
    }

    setAllowed(true);

    // 2. Real-time session heartbeat to immediately kick out users on PIN change / deactivation
    const endpoint = heartbeatEndpoint(panel);
    let active = true;

    const verify = async () => {
      if (!active || kickingRef.current) return;
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          await forceLogout();
        }
      } catch {
        // Ignore transient offline network blips; next heartbeat retries
      }
    };

    void verify();
    const timer = setInterval(() => void verify(), 4000);
    const onFocus = () => void verify();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void verify();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [panel]);

  if (!allowed) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          color: "#64748b",
          fontSize: 13.5,
          fontWeight: 600,
        }}
      >
        Verifying session…
      </div>
    );
  }

  return <>{children}</>;
}
