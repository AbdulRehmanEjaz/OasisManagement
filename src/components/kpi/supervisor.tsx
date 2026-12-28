"use client";
import type { FormSettings } from "@/lib/kpi/form-settings";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Globe,
  LogOut,
  Plus,
} from "lucide-react";
import type { Profile } from "@/lib/client";
import { ACTIVITY_FIELDS, type DailyKpiReport } from "@/lib/kpi/config";
import { saudiDate } from "@/lib/kpi/calculations";
import {
  AR_FIELDS,
  AR_TEXT,
  SUBMITTED,
  SUBMITTED_AR,
  type Language,
} from "@/lib/kpi/language";
import { LgHeroBanner, getInitials } from "@/components/ui/liquid-glass";
import WasteVolume from "./waste-volume";
import ReportForm from "./report-form";

export default function SupervisorPanel({
  profile,
  reports,
  loading,
  error,
  submittedToday,
  onSaved,
  settings,
}: {
  profile: Profile;
  reports: DailyKpiReport[];
  loading: boolean;
  error: string;
  submittedToday: boolean;
  settings: FormSettings;
  onSaved: () => Promise<void>;
}) {
  const [language, setLanguage] = useState<Language>("ar");
  const [view, setView] = useState<"entry" | "reports">("entry");
  const [detail, setDetail] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kpi-language");
      if (saved === "en" || saved === "ar") setLanguage(saved);
    } catch {}
  }, []);

  const ar = language === "ar";
  const t = (en: string, a: string) => (ar ? a : en);
  const today = saudiDate();
  const submitted = submittedToday;

  async function handleLogout() {
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout", dashboard: "kpi" }),
      });
      if (!r.ok) throw new Error();
      location.href = "/kpi/login";
    } catch {
      setLogoutError(true);
    }
  }

  return (
    <div className="lg-sup-shell" lang={language} dir={ar ? "rtl" : "ltr"}>
      <header className="lg-sup-topbar">
        <div className="lg-sup-topbar-inner">
          <a
            href="/"
            className="lg-sup-brand"
            aria-label={t("Back to Operations Hub", "العودة إلى مركز العمليات")}
          >
            <div className="lg-brand-mark" aria-hidden="true">
              A
            </div>
            <div className="lg-sup-brand-copy">
              <div className="lg-sup-brand-title">
                <span>{t("Daily KPIs Tracker", "مؤشرات الأداء اليومية")}</span>
                <span className="lg-live-tag">LIVE · 2.0</span>
              </div>
              <div className="lg-sup-brand-sub">
                {profile.full_name} · {t("Supervisor Portal", "بوابة المشرف")}
              </div>
            </div>
          </a>

          <div className="lg-sup-actions">
            <button
              type="button"
              className="lg-btn-glass"
              onClick={() => {
                const next = ar ? "en" : "ar";
                setLanguage(next);
                try {
                  localStorage.setItem("kpi-language", next);
                } catch {}
              }}
            >
              <Globe size={14} />
              <span>{ar ? "English" : "العربية"}</span>
            </button>

            <div
              className="lg-user-avatar lg-hide-xs"
              title={profile.full_name}
              style={{ width: 34, height: 34, fontSize: 11.5 }}
            >
              {getInitials(profile.full_name)}
            </div>

            <button
              type="button"
              className="lg-btn-glass"
              onClick={() => void handleLogout()}
              aria-label={t("Sign out", "تسجيل الخروج")}
            >
              <LogOut size={14} />
              <span className="lg-hide-xs">{t("Logout", "خروج")}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="lg-sup-main">
        <LgHeroBanner
          liveText={t(
            "LIVE · DAILY FIELD KPI SUBMISSION",
            "مباشر · إرسال مؤشرات الأداء اليومية",
          )}
          headline={
            submitted
              ? t("Today's KPI report is submitted", "تم إرسال تقرير اليوم بنجاح")
              : t(
                  "Ready to submit today's KPI report",
                  "جاهز لإرسال تقرير مؤشرات الأداء لليوم",
                )
          }
          subtitle={`${today} · ${t("Riyadh time", "بتوقيت الرياض")} · ${reports.length} ${t("total reports submitted", "إجمالي التقارير المرسلة")}`}
          rings={[
            {
              value: submitted ? 100 : 0,
              label: t("TODAY", "اليوم"),
              color: submitted ? "#16a34a" : "#f59e0b",
            },
            {
              value: Math.min(100, reports.length > 0 ? 100 : 0),
              label: `${reports.length} ${t("LOGGED", "تقارير")}`,
              color: "#044885",
              suffix: "%",
            },
            {
              value: 100,
              label: t("SYNCED", "متصل"),
              color: "#0ea5e9",
            },
          ]}
        />

        <nav
          className="lg-subtabs lg-sup-nav-full"
          aria-label={t("Supervisor navigation", "تنقل المشرف")}
        >
          <button
            type="button"
            aria-selected={view === "entry"}
            className={view === "entry" ? "active" : ""}
            onClick={() => setView("entry")}
          >
            <Plus size={16} />
            {t("Submit Daily Report", "إرسال التقرير اليومي")}
          </button>
          <button
            type="button"
            aria-selected={view === "reports"}
            className={view === "reports" ? "active" : ""}
            onClick={() => setView("reports")}
          >
            <ClipboardList size={16} />
            {t("My Reports", "تقاريري")} ({reports.length})
          </button>
        </nav>

        {(error || logoutError) && (
          <p className="notice error" role="alert">
            {t(
              "Unable to load or save. Check your connection and try again.",
              "تعذر التحميل أو الحفظ. تحقق من اتصالك وحاول مجدداً.",
            )}
          </p>
        )}

        {loading ? (
          <div className="lg-glass-card kpi-loading" role="status">
            {t("Loading your reports…", "جارٍ تحميل تقاريرك…")}
          </div>
        ) : view === "entry" ? (
          submitted ? (
            <section className="lg-glass-card kpi-submitted" role="status">
              <CheckCircle2 size={48} />
              <h2>{t("Today’s report submitted", "تم إرسال تقرير اليوم")}</h2>
              <p>{ar ? SUBMITTED_AR : SUBMITTED}</p>
              <p>
                {today} · {t("Riyadh time", "بتوقيت الرياض")}
              </p>
              <button
                type="button"
                className="lg-btn-primary"
                style={{ minHeight: 44, paddingInline: 24 }}
                onClick={() => setView("reports")}
              >
                {t("View my reports", "عرض تقاريري")}
              </button>
            </section>
          ) : (
            <ReportForm
              settings={settings}
              inline
              language={language}
              profile={profile}
              supervisors={[]}
              onClose={() => {}}
              onSaved={() => void onSaved()}
            />
          )
        ) : (
          <section className="lg-glass-card kpi-supervisor-reports">
            <h2>{t("My Daily Reports", "تقاريري اليومية")}</h2>
            <p>
              {t(
                "For changes to a submitted report, please contact your Manager.",
                "لتعديل تقرير تم إرساله، يرجى التواصل مع مديرك.",
              )}
            </p>
            {!reports.length && (
              <p className="kpi-empty">
                {t("No reports submitted yet.", "لم يتم إرسال أي تقارير بعد.")}
              </p>
            )}
            {[...reports]
              .sort((a, b) => b.report_date.localeCompare(a.report_date))
              .map((r) => (
                <article key={r.id} className="kpi-mobile-report">
                  <button
                    type="button"
                    aria-expanded={detail === r.id}
                    onClick={() => setDetail(detail === r.id ? null : r.id)}
                  >
                    <span>
                      <strong>{String(r.location)}</strong>
                      <small>{r.report_date}</small>
                    </span>
                    <span className="lg-realtime-pill">
                      {detail === r.id
                        ? t("Close", "إغلاق")
                        : t("View details", "عرض التفاصيل")}
                    </span>
                  </button>
                  {detail === r.id && (
                    <>
                      <dl>
                        {ACTIVITY_FIELDS.map((f) => (
                          <div key={f.key}>
                            <dt>
                              {ar
                                ? settings[f.key]?.ar || AR_FIELDS[f.key]
                                : settings[f.key]?.en || f.label}
                            </dt>
                            <dd>
                              {f.key === "dayna_trips" || f.key === "truck_trips" ? (
                                <WasteVolume report={r} field={f.key} ar={ar} />
                              ) : (
                                <>
                                  {Number(r[f.key] || 0).toLocaleString(
                                    ar ? "ar-SA" : "en-GB",
                                  )}{" "}
                                  {ar ? AR_TEXT[f.unit] : f.unit}
                                </>
                              )}
                            </dd>
                          </div>
                        ))}
                        {Object.entries(
                          (r.custom_fields || {}) as Record<string, string>,
                        ).map(([key, value]) => (
                          <div key={key}>
                            <dt>
                              {(settings.custom || []).find((f) => f.id === key)?.[
                                ar ? "ar" : "en"
                              ] || t("Additional field", "حقل إضافي")}
                            </dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                      {!!r.notes && (
                        <p>
                          {t("Notes", "ملاحظات")}: {String(r.notes)}
                        </p>
                      )}
                    </>
                  )}
                </article>
              ))}
          </section>
        )}

        <footer className="kpi-app-footer">
          ©AbdulRehman Ejaz - ADVACON Co. Ltd.®
        </footer>
      </main>
    </div>
  );
}
