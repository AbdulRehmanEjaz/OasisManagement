"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { HardHat, LogIn, ArrowLeft } from "lucide-react";
import { markTabSession } from "@/components/ui/session-guard";
import "../hr.css";

export default function HrLoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length !== 3) {
      setError("Please enter a 3-digit numeric PIN.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/hr/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as { profile?: { id: string; name: string; project_id: string; role: string }; error?: string };
      if (!res.ok || !data.profile) {
        setError(data.error || "Invalid PIN");
        setPin("");
        inputRef.current?.focus();
        return;
      }
      try {
        localStorage.removeItem("advacon_hr_session");
      } catch {}
      markTabSession("hr");
      router.push("/hr");
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="hr-login-page">
      <div className="hr-login-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 18 }}>
          <span className="lg-live-tag">ADVACON COMMAND CENTER</span>
          <a href="/" className="lg-btn-glass" style={{ minHeight: 30, padding: "4px 11px", fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Hub
          </a>
        </div>
        <img
          src="/branding/advacon-alula-oasis-transparent.png"
          alt="ADVACON"
          style={{ width: 210, height: "auto", margin: "0 auto 14px", display: "block" }}
        />
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 12px", borderRadius: 999, background: "rgba(4, 72, 133, 0.09)", color: "#044885", fontSize: 12, fontWeight: 700, marginBottom: 10 }}>
          <HardHat size={14} /> Manpower &amp; Equipment Management
        </div>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", margin: "4px 0" }}>
          ADVACON Online Attendance System
        </h1>
        <p dir="rtl" style={{ fontSize: 15, color: "var(--muted)", marginBottom: 22, fontWeight: 600 }}>
          نظام الحضور الإلكتروني
        </p>

        <form onSubmit={handleSubmit}>
          <label style={{ textAlign: "center", marginBottom: 16 }}>
            <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
              Enter 3-Digit PIN | أدخل الرمز السري (3 أرقام)
            </span>
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              maxLength={3}
              value={pin}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 3);
                setPin(v);
                setError("");
              }}
              placeholder="•••"
              className={`hr-pin-input${pin.length === 3 ? " ready" : ""}`}
              autoComplete="off"
            />
          </label>

          {error && (
            <div style={{ background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5", borderRadius: 12, padding: "10px 12px", fontSize: 13, fontWeight: 600, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || pin.length !== 3}
            className="hr-btn"
            style={{ width: "100%", minHeight: 48, fontSize: 15 }}
          >
            <LogIn size={18} />
            {loading ? "Signing in..." : "Login | دخول"}
          </button>
        </form>

        <footer style={{ marginTop: 26, paddingTop: 16, borderTop: "1px solid var(--line)", fontSize: 11, color: "var(--muted)", lineHeight: 1.7 }}>
          <div>© Abdul Rehman Ejaz - ADVACON Contracting Co.</div>
          <div dir="rtl">© عبد الرحمن إعجاز - شركة أدفكون للمقاولات</div>
        </footer>
      </div>
    </main>
  );
}
