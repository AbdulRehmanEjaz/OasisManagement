"use client";
import { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "./ui/button";
import { markTabSession, type GuardPanel } from "./ui/session-guard";

export default function Login({
  destination = "/survey",
  heading = "Welcome to Site Survey",
}: {
  destination?: "/survey" | "/kpi" | "/fleet" | "/assets" | "/hraffairs";
  heading?: string;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint =
        destination === "/fleet"
          ? "/api/fleet/auth"
          : destination === "/assets"
            ? "/api/assets/auth"
            : destination === "/hraffairs"
              ? "/api/hraffairs/auth"
              : "/api/auth";
      const payload =
        destination === "/fleet" ||
        destination === "/assets" ||
        destination === "/hraffairs"
          ? { action: "login", pin }
          : {
              action: "login",
              pin,
              dashboard: destination === "/kpi" ? "kpi" : "survey",
            };
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const panel: GuardPanel =
        destination === "/fleet"
          ? "fleet"
          : destination === "/assets"
            ? "assets"
            : destination === "/hraffairs"
              ? "hraffairs"
              : destination === "/kpi"
                ? "kpi"
                : "survey";
      markTabSession(panel);
      location.href = destination;
    } catch (e) {
      setError((e as Error).message);
      setPin("");
      setBusy(false);
    }
  }

  return (
    <main className="pin-login">
      <a className="pin-brand" href="/" aria-label="Back to Operations Hub">
        <img
          src="/branding/advacon-alula-oasis-transparent.png"
          width="300"
          height="100"
          alt="ADVACON and AlUla Oasis Management"
        />
      </a>
      <section className="pin-card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            marginBottom: 18,
          }}
        >
          <span className="pin-lock" style={{ marginBottom: 0 }}>
            <LockKeyhole size={24} />
          </span>
          <a
            href="/"
            className="lg-btn-glass"
            style={{ minHeight: 32, padding: "5px 12px", fontSize: 12 }}
          >
            <ArrowLeft size={13} /> Operations Hub
          </a>
        </div>
        <span className="lg-live-tag" style={{ marginBottom: 10 }}>
          ADVACON COMMAND CENTER
        </span>
        <h1 style={{ fontSize: "clamp(22px, 5vw, 28px)", fontWeight: 800, color: "#0f172a" }}>
          {heading}
        </h1>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 6 }}>
          Enter your 3-digit PIN to sign in to Admin, Viewer, or Supervisor portal.
        </p>
        <form onSubmit={submit}>
          <label htmlFor="panel-pin">PIN</label>
          <input
            id="panel-pin"
            className="pin-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{3}"
            minLength={3}
            maxLength={3}
            autoComplete="off"
            required
            disabled={!ready || busy}
            value={pin}
            placeholder="•••"
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <Button disabled={!ready || busy || pin.length < 3}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={18} />
          </Button>
        </form>
      </section>
    </main>
  );
}
