"use client";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  Loader2,
  PenTool,
  Printer,
  RotateCcw,
  Save,
  UserCheck,
} from "lucide-react";
import {
  LEAVE_TYPE_OPTIONS,
  VACATION_STATUSES,
  calculateInclusiveDays,
  formatDisplayDate,
  getActiveContractEndDate,
  parseDateToYmd,
  type DirectoryEmployee,
  type LeaveTypeId,
  type VacationRequestFormValues,
  type VacationStatus,
} from "@/lib/hraffairs/helpers";
import SignaturePadModal from "./signature-pad";

/**
 * Paper-authentic date cell:
 * - Pure blank white cell when empty (no browser dd/mm/yyyy ghost text!)
 * - Supports typing any date format OR clicking the subtle calendar icon to pick from a calendar
 * - Formats dates as crisp DD-MMM-YYYY (e.g. 30-JAN-2027) for print/display while keeping picker synchronized
 */
function FormDateCell({
  value,
  onChange,
  readOnly,
  align = "center",
  ariaLabel,
}: {
  value: string;
  onChange: (val: string) => void;
  readOnly?: boolean;
  align?: "left" | "center" | "right";
  ariaLabel: string;
}) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const isoMatch = parseDateToYmd(value);
  const displayValue = focused ? draft : formatDisplayDate(value);

  function openPicker() {
    if (readOnly) return;
    const el = pickerRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      el.focus();
    }
  }

  return (
    <div className="vac-date-wrap">
      <input
        type="text"
        value={displayValue}
        readOnly={readOnly}
        aria-label={ariaLabel}
        style={{ textAlign: align }}
        onFocus={() => {
          setFocused(true);
          setDraft(formatDisplayDate(value));
        }}
        onBlur={() => {
          setFocused(false);
          const trimmed = draft.trim();
          if (!trimmed) {
            if (value !== "") onChange("");
            return;
          }
          const ymd = parseDateToYmd(trimmed);
          onChange(ymd || trimmed);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const ymd = parseDateToYmd(next);
          onChange(ymd || next);
        }}
      />
      {!readOnly && (
        <>
          <input
            ref={pickerRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            className="vac-date-hidden"
            value={isoMatch}
            onChange={(e) => {
              const picked = e.target.value;
              setDraft(formatDisplayDate(picked));
              onChange(picked);
            }}
          />
          <button
            type="button"
            tabIndex={-1}
            className="vac-date-picker-btn no-print"
            onClick={openPicker}
            title={`Pick ${ariaLabel}`}
            aria-label={`Pick ${ariaLabel}`}
          >
            <Calendar size={12} />
          </button>
        </>
      )}
    </div>
  );
}

type SignSlot = "employee" | "supervisor" | "manager";

export default function VacationRequestForm({
  values,
  onChange,
  employees,
  isAdmin,
  isEditing,
  saving,
  onSave,
  onBack,
  onResetBlank,
}: {
  values: VacationRequestFormValues;
  onChange: (next: VacationRequestFormValues) => void;
  employees: DirectoryEmployee[];
  isAdmin: boolean;
  isEditing: boolean;
  saving: boolean;
  onSave: () => void;
  onBack: () => void;
  onResetBlank: () => void;
}) {
  const [selectedEmpKey, setSelectedEmpKey] = useState("");
  const [sigSlot, setSigSlot] = useState<SignSlot | null>(null);
  const readOnly = !isAdmin;

  function patch<K extends keyof VacationRequestFormValues>(
    key: K,
    val: VacationRequestFormValues[K],
  ) {
    if (readOnly) return;
    onChange({ ...values, [key]: val });
  }

  function handleDateRangeChange(
    field: "leave_start_date" | "leave_end_date",
    val: string,
  ) {
    if (readOnly) return;
    const next = { ...values, [field]: val };
    const autoDays = calculateInclusiveDays(
      next.leave_start_date,
      next.leave_end_date,
    );
    if (autoDays) {
      next.number_of_days = autoDays;
    }
    onChange(next);
  }

  function toggleLeaveType(id: LeaveTypeId) {
    if (readOnly) return;
    const exists = values.leave_types.includes(id);
    const nextTypes = exists
      ? values.leave_types.filter((t) => t !== id)
      : [...values.leave_types, id];
    onChange({ ...values, leave_types: nextTypes });
  }

  function patchTravelRow(
    idx: 0 | 1 | 2,
    field: "from" | "to" | "date" | "flight_number",
    val: string,
  ) {
    if (readOnly) return;
    const nextRows = [...values.travel_rows] as VacationRequestFormValues["travel_rows"];
    nextRows[idx] = { ...nextRows[idx], [field]: val };
    onChange({ ...values, travel_rows: nextRows });
  }

  function handleEmployeeSelect(key: string) {
    setSelectedEmpKey(key);
    if (!key || readOnly) return;
    const emp = employees.find((e) => `${e.employee_id}::${e.full_name}` === key);
    if (!emp) return;
    onChange({
      ...values,
      employee_name: emp.full_name || values.employee_name,
      employee_id: emp.employee_id || values.employee_id,
      job_title: emp.position || values.job_title,
      department_site: emp.site || values.department_site,
      contract_end_date: getActiveContractEndDate(emp.contract_end_date),
    });
  }

  function handlePrint() {
    window.print();
  }

  const col1Types = LEAVE_TYPE_OPTIONS.filter((o) => o.col === 1);
  const col2Types = LEAVE_TYPE_OPTIONS.filter((o) => o.col === 2);
  const col3Types = LEAVE_TYPE_OPTIONS.filter((o) => o.col === 3);

  const activeSigImg =
    sigSlot === "employee"
      ? values.employee_sign_img
      : sigSlot === "supervisor"
        ? values.supervisor_sign_img
        : sigSlot === "manager"
          ? values.manager_approval_img
          : "";

  const activeSigTitle =
    sigSlot === "employee"
      ? "Employee Sign"
      : sigSlot === "supervisor"
        ? "Project Manager Signature"
        : "Regional Manager Signature";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Screen-Only Action Toolbar */}
      <div className="vac-toolbar no-print">
        <div className="vac-toolbar-group">
          <button type="button" className="lg-btn-glass" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Requests
          </button>
          <span className="lg-live-tag">
            {isEditing
              ? `EDITING · ${values.request_code || "REQUEST"}`
              : `NEW · ${values.request_code || "VAC-NEW"}`}
          </span>
        </div>

        <div className="vac-toolbar-group">
          {isAdmin && (
            <select
              aria-label="Request Status"
              value={values.status}
              onChange={(e) => patch("status", e.target.value as VacationStatus)}
              style={{
                width: "auto",
                minHeight: 36,
                padding: "4px 12px",
                fontSize: 12.5,
                fontWeight: 700,
                borderRadius: 999,
              }}
            >
              {VACATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          )}

          {isAdmin && (
            <button
              type="button"
              className="lg-btn-glass"
              onClick={onResetBlank}
              title="Clear form to blank printable state"
            >
              <RotateCcw size={14} /> Clear Blank
            </button>
          )}

          <button
            type="button"
            className="lg-btn-glass"
            onClick={handlePrint}
            title="Print or Save Exact A4 PDF"
          >
            <Printer size={14} /> Print / Save PDF
          </button>

          {isAdmin && (
            <button
              type="button"
              className="lg-btn-primary"
              disabled={saving}
              onClick={onSave}
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="spin" /> Saving…
                </>
              ) : (
                <>
                  <Save size={14} /> {isEditing ? "Update Request" : "Save Request"}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Screen-Only Quick Employee Directory Auto-Fill Strip */}
      {isAdmin && (
        <div className="vac-autofill-bar no-print">
          <UserCheck size={16} color="#044885" />
          <label htmlFor="vac-emp-autofill">Quick Auto-Fill Employee:</label>
          <select
            id="vac-emp-autofill"
            value={selectedEmpKey}
            onChange={(e) => handleEmployeeSelect(e.target.value)}
            style={{ minWidth: 240, maxWidth: 380, flex: "1 1 240px" }}
          >
            <option value="">
              {employees.length > 0
                ? `Select from ${employees.length} employees (or type directly inside the form)…`
                : "Type directly into any cell on the digital form below…"}
            </option>
            {employees.map((emp) => {
              const key = `${emp.employee_id}::${emp.full_name}`;
              return (
                <option key={key} value={key}>
                  {emp.full_name}
                  {emp.employee_id ? ` — ID: ${emp.employee_id}` : ""}
                  {emp.position ? ` (${emp.position})` : ""}
                </option>
              );
            })}
          </select>
          <span style={{ fontSize: 11.5, color: "#475569", marginLeft: "auto" }}>
            Click directly inside any box below to fill · Prints exact 1-page A4
          </span>
        </div>
      )}

      {/* =====================================================================
          EXACT 100% DITTO DIGITAL FORM — LEAVE AND TRAVEL REQUEST (طلب إجازة)
          ===================================================================== */}
      <div className="vac-paper-stage">
        <div className="vac-paper-sheet" id="vacation-request-paper">
          <div className="vac-frame">
            {/* 1. HEADER: ADVACON CONTRACTING LOGO | LEAVE AND TRAVEL REQUEST / طلب إجازة */}
            <div className="vac-header">
              <div className="vac-header-logo">
                <img
                  src="/branding/advacon-contracting-logo.png?v=3"
                  alt="ADVACON Contracting - Advanced Concepts Contracting Co. Ltd."
                />
              </div>
              <div className="vac-header-titles">
                <div className="vac-header-en">LEAVE AND TRAVEL REQUEST</div>
                <div className="vac-header-ar" dir="rtl">
                  طلب إجازة
                </div>
              </div>
            </div>

            {/* 2. EMPLOYEE INFO ROWS (5 ROWS x 4 COLS) */}
            {/* Row 1: Name | [input] | Employee ID. | [input] */}
            <div className="vac-emp-row">
              <div className="vac-cell br lbl-l">Name</div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  aria-label="Employee Name"
                  value={values.employee_name}
                  readOnly={readOnly}
                  onChange={(e) => patch("employee_name", e.target.value)}
                />
              </div>
              <div className="vac-cell br lbl-l">Employee ID.</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Employee ID"
                  value={values.employee_id}
                  readOnly={readOnly}
                  onChange={(e) => patch("employee_id", e.target.value)}
                />
              </div>
            </div>

            {/* Row 2: الاسم | [input] | الرقم الوظيفي | [input] */}
            <div className="vac-emp-row">
              <div className="vac-cell br lbl-ar-l">
                الاسم
              </div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  dir="rtl"
                  aria-label="الاسم"
                  value={values.employee_name_ar}
                  readOnly={readOnly}
                  style={{ textAlign: "right" }}
                  onChange={(e) => patch("employee_name_ar", e.target.value)}
                />
              </div>
              <div className="vac-cell br lbl-ar-l">الرقم الوظيفي</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  dir="rtl"
                  aria-label="الرقم الوظيفي"
                  value={values.employee_id_ar}
                  readOnly={readOnly}
                  style={{ textAlign: "right" }}
                  onChange={(e) => patch("employee_id_ar", e.target.value)}
                />
              </div>
            </div>

            {/* Row 3: Job Title | [input] | Department / Site | [input] */}
            <div className="vac-emp-row">
              <div className="vac-cell br lbl-l">Job Title</div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  aria-label="Job Title"
                  value={values.job_title}
                  readOnly={readOnly}
                  onChange={(e) => patch("job_title", e.target.value)}
                />
              </div>
              <div className="vac-cell br lbl-l">Department / Site</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Department / Site"
                  value={values.department_site}
                  readOnly={readOnly}
                  onChange={(e) => patch("department_site", e.target.value)}
                />
              </div>
            </div>

            {/* Row 4: الوظيفة | [input] | القسم / المشروع | [input] */}
            <div className="vac-emp-row">
              <div className="vac-cell br lbl-ar-l">
                الوظيفة
              </div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  dir="rtl"
                  aria-label="الوظيفة"
                  value={values.job_title_ar}
                  readOnly={readOnly}
                  style={{ textAlign: "right" }}
                  onChange={(e) => patch("job_title_ar", e.target.value)}
                />
              </div>
              <div className="vac-cell br lbl-ar-l">القسم / المشروع</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  dir="rtl"
                  aria-label="القسم / المشروع"
                  value={values.department_site_ar}
                  readOnly={readOnly}
                  style={{ textAlign: "right" }}
                  onChange={(e) => patch("department_site_ar", e.target.value)}
                />
              </div>
            </div>

            {/* Row 5: Contract Start Date | [date] | Contract End Date | [date] */}
            <div className="vac-emp-row">
              <div className="vac-cell br lbl-l">Contract Start Date</div>
              <div className="vac-cell br inp">
                <FormDateCell
                  ariaLabel="Contract Start Date"
                  value={values.contract_start_date}
                  readOnly={readOnly}
                  align="left"
                  onChange={(v) => patch("contract_start_date", v)}
                />
              </div>
              <div className="vac-cell br lbl-l">Contract End Date</div>
              <div className="vac-cell inp">
                <FormDateCell
                  ariaLabel="Contract End Date"
                  value={values.contract_end_date}
                  readOnly={readOnly}
                  align="left"
                  onChange={(v) => patch("contract_end_date", v)}
                />
              </div>
            </div>

            {/* 3. LEAVE DATES ROW (6 CELLS) + ARABIC SUB-ROW */}
            <div className="vac-dates-row">
              <div className="vac-cell br lbl-l">Leave Starting Date:</div>
              <div className="vac-cell br inp">
                <FormDateCell
                  ariaLabel="Leave Starting Date"
                  value={values.leave_start_date}
                  readOnly={readOnly}
                  align="center"
                  onChange={(v) => handleDateRangeChange("leave_start_date", v)}
                />
              </div>
              <div className="vac-cell br lbl-l">Ending Date:</div>
              <div className="vac-cell br inp">
                <FormDateCell
                  ariaLabel="Ending Date"
                  value={values.leave_end_date}
                  readOnly={readOnly}
                  align="center"
                  onChange={(v) => handleDateRangeChange("leave_end_date", v)}
                />
              </div>
              <div className="vac-cell br lbl-l">Number of Days:</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Number of Days"
                  value={values.number_of_days}
                  readOnly={readOnly}
                  style={{ textAlign: "center", fontWeight: 700 }}
                  onChange={(e) => patch("number_of_days", e.target.value)}
                />
              </div>
            </div>

            <div className="vac-dates-ar-row">
              <span>تاريخ بداية الاجازة</span>
              <span>تاريخ النهاية</span>
              <span>عدد الايام</span>
            </div>

            {/* 4. REASON FOR LEAVE & NOTES */}
            <div className="vac-reason-row">
              <div className="vac-cell br lbl-l" style={{ paddingLeft: 8 }}>
                Reason for Leave:
              </div>
              <div className="vac-cell br lbl-ar-l" style={{ paddingLeft: 8 }}>
                سبب الاجازة
              </div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Reason for Leave"
                  value={values.reason_for_leave}
                  readOnly={readOnly}
                  onChange={(e) => patch("reason_for_leave", e.target.value)}
                />
              </div>
            </div>

            <div className="vac-notes-row">
              <div
                className="vac-cell br"
                style={{ justifyContent: "center", fontWeight: 700 }}
              >
                Notes
              </div>
              <div className="vac-cell inp" style={{ alignItems: "stretch" }}>
                <textarea
                  rows={2}
                  aria-label="Notes"
                  value={values.notes}
                  readOnly={readOnly}
                  onChange={(e) => patch("notes", e.target.value)}
                />
              </div>
            </div>

            {/* 5. TYPE OF LEAVE REQUESTED */}
            <div className="vac-type-section">
              <div className="vac-type-top">
                <div className="vac-type-title-box">Type of Leave Requested</div>
                <div />
              </div>

              <div className="vac-type-grid">
                {/* Column 1 */}
                <div className="vac-type-col">
                  {col1Types.map((opt) => {
                    const checked = values.leave_types.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className="vac-check-row"
                        onClick={() => toggleLeaveType(opt.id)}
                      >
                        <span className="vac-check-ar" dir="rtl">
                          {opt.ar}
                        </span>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={opt.en}
                          disabled={readOnly}
                          className={`vac-check-box${checked ? " is-checked" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLeaveType(opt.id);
                          }}
                        >
                          {checked && <Check size={14} strokeWidth={3} />}
                        </button>
                        <span className="vac-check-en">{opt.en}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Column 2 */}
                <div className="vac-type-col col-mid">
                  {col2Types.map((opt) => {
                    const checked = values.leave_types.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className="vac-check-row"
                        onClick={() => toggleLeaveType(opt.id)}
                      >
                        <span className="vac-check-ar" dir="rtl">
                          {opt.ar}
                        </span>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={opt.en}
                          disabled={readOnly}
                          className={`vac-check-box${checked ? " is-checked" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLeaveType(opt.id);
                          }}
                        >
                          {checked && <Check size={14} strokeWidth={3} />}
                        </button>
                        <span className="vac-check-en">{opt.en}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Column 3: Other (specify type) */}
                <div className="vac-type-col col-other">
                  {col3Types.map((opt) => {
                    const checked = values.leave_types.includes(opt.id);
                    return (
                      <div key={opt.id}>
                        <div
                          className="vac-check-row"
                          onClick={() => toggleLeaveType(opt.id)}
                        >
                          <span className="vac-check-ar" dir="rtl">
                            {opt.ar}
                          </span>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={opt.en}
                            disabled={readOnly}
                            className={`vac-check-box${checked ? " is-checked" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLeaveType(opt.id);
                            }}
                          >
                            {checked && <Check size={14} strokeWidth={3} />}
                          </button>
                          <span className="vac-check-en">{opt.en}</span>
                        </div>
                        <div
                          className={`vac-other-specify${
                            !checked && !values.other_leave_type.trim()
                              ? " is-empty-hidden"
                              : ""
                          }`}
                        >
                          <input
                            type="text"
                            aria-label="Other leave type specification"
                            placeholder={checked ? "Specify leave type..." : ""}
                            value={values.other_leave_type}
                            readOnly={readOnly}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              if (
                                nextText.trim() &&
                                !values.leave_types.includes("other")
                              ) {
                                onChange({
                                  ...values,
                                  other_leave_type: nextText,
                                  leave_types: [...values.leave_types, "other"],
                                });
                              } else {
                                patch("other_leave_type", nextText);
                              }
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 6. ACCOMPANIED BY & AGE */}
            <div className="vac-accomp-row">
              <div className="vac-cell br" style={{ gap: 6 }}>
                <strong style={{ whiteSpace: "nowrap" }}>Accompanied by :</strong>
                <input
                  type="text"
                  aria-label="Accompanied by"
                  value={values.accompanied_by}
                  readOnly={readOnly}
                  onChange={(e) => patch("accompanied_by", e.target.value)}
                />
              </div>
              <div className="vac-cell br lbl-l">Age:</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Age"
                  value={values.accompanied_age}
                  readOnly={readOnly}
                  onChange={(e) => patch("accompanied_age", e.target.value)}
                />
              </div>
            </div>

            <div className="vac-accomp-ar-row">
              <span>المرافقين</span>
              <span>العمر</span>
            </div>

            {/* 7. TRAVEL SECTOR TABLE */}
            <div className="vac-travel-head">
              <div className="vac-cell br lbl-l">Travel Sector</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Travel Sector"
                  value={values.travel_sector_note}
                  readOnly={readOnly}
                  onChange={(e) => patch("travel_sector_note", e.target.value)}
                />
              </div>
            </div>

            <div className="vac-travel-cols is-header">
              <div className="vac-cell br">From</div>
              <div className="vac-cell br">To</div>
              <div className="vac-cell br">Date</div>
              <div className="vac-cell">Flight Number</div>
            </div>

            {([0, 1, 2] as const).map((idx) => (
              <div key={idx} className="vac-travel-cols">
                <div className="vac-cell br inp">
                  <input
                    type="text"
                    aria-label={`Travel row ${idx + 1} From`}
                    value={values.travel_rows[idx].from}
                    readOnly={readOnly}
                    style={{ textAlign: "center" }}
                    onChange={(e) => patchTravelRow(idx, "from", e.target.value)}
                  />
                </div>
                <div className="vac-cell br inp">
                  <input
                    type="text"
                    aria-label={`Travel row ${idx + 1} To`}
                    value={values.travel_rows[idx].to}
                    readOnly={readOnly}
                    style={{ textAlign: "center" }}
                    onChange={(e) => patchTravelRow(idx, "to", e.target.value)}
                  />
                </div>
                <div className="vac-cell br inp">
                  <FormDateCell
                    ariaLabel={`Travel row ${idx + 1} Date`}
                    value={values.travel_rows[idx].date}
                    readOnly={readOnly}
                    align="center"
                    onChange={(v) => patchTravelRow(idx, "date", v)}
                  />
                </div>
                <div className="vac-cell inp">
                  <input
                    type="text"
                    aria-label={`Travel row ${idx + 1} Flight Number`}
                    value={values.travel_rows[idx].flight_number}
                    readOnly={readOnly}
                    style={{ textAlign: "center" }}
                    onChange={(e) =>
                      patchTravelRow(idx, "flight_number", e.target.value)
                    }
                  />
                </div>
              </div>
            ))}

            {/* 8. CONTACT ADDRESS / TELEPHONE NUMBER */}
            <div className="vac-contact-banner">
              <strong>Contact Address/Telephone Number:</strong>
              <span dir="rtl">العنوان خلال الاجازة</span>
            </div>

            <div className="vac-address-row">
              <div className="vac-cell br lbl-l">Address:</div>
              <div className="vac-cell inp">
                <input
                  type="text"
                  aria-label="Contact Address"
                  value={values.contact_address}
                  readOnly={readOnly}
                  onChange={(e) => patch("contact_address", e.target.value)}
                />
              </div>
            </div>

            <div className="vac-tel-row">
              <div className="vac-cell br lbl-l">Tel.</div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  aria-label="Telephone 1"
                  value={values.contact_tel_1}
                  readOnly={readOnly}
                  onChange={(e) => patch("contact_tel_1", e.target.value)}
                />
              </div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  aria-label="Telephone 2"
                  value={values.contact_tel_2}
                  readOnly={readOnly}
                  onChange={(e) => patch("contact_tel_2", e.target.value)}
                />
              </div>
              <div className="vac-cell br inp">
                <input
                  type="text"
                  aria-label="Telephone 3"
                  value={values.contact_tel_3}
                  readOnly={readOnly}
                  onChange={(e) => patch("contact_tel_3", e.target.value)}
                />
              </div>
              <div
                className="vac-cell"
                dir="rtl"
                style={{ justifyContent: "flex-end", paddingRight: 8, fontSize: 12 }}
              >
                رقم الهاتف
              </div>
            </div>

            {/* 9. LAST WORKING DAY & FIRST DAY BACK TO WORK (PARTIAL-WIDTH BOXES) */}
            <div className="vac-partial-work-row">
              <div className="vac-cell boxed">Last Working Day</div>
              <div className="vac-cell boxed inp">
                <FormDateCell
                  ariaLabel="Last Working Day"
                  value={values.last_working_day}
                  readOnly={readOnly}
                  align="center"
                  onChange={(v) => patch("last_working_day", v)}
                />
              </div>
              <div />
            </div>

            <div className="vac-partial-work-row">
              <div className="vac-cell boxed">First Day Back to Work</div>
              <div className="vac-cell boxed inp">
                <FormDateCell
                  ariaLabel="First Day Back to Work"
                  value={values.first_day_back}
                  readOnly={readOnly}
                  align="center"
                  onChange={(v) => patch("first_day_back", v)}
                />
              </div>
              <div />
            </div>

            {/* 10. SPACER + UNPAID VACATION AMOUNT (PARTIAL-WIDTH BOX) */}
            <div className="vac-spacer-gap" />

            <div className="vac-unpaid-row">
              <div className="vac-cell boxed">Unpaid Vacation Amount</div>
              <div className="vac-cell boxed inp">
                <input
                  type="text"
                  aria-label="Unpaid Vacation Amount"
                  value={values.unpaid_vacation_amount}
                  readOnly={readOnly}
                  style={{ textAlign: "center" }}
                  onChange={(e) =>
                    patch("unpaid_vacation_amount", e.target.value)
                  }
                />
              </div>
              <div
                className="vac-cell boxed"
                dir="rtl"
                style={{ justifyContent: "center", fontSize: 12 }}
              >
                تكاليف الاجازة بدون راتب
              </div>
              <div />
            </div>

            {/* 11. SIGNATURES ROW (3 COLUMNS) */}
            <div className="vac-signatures">
              {/* Employee Sign */}
              <div className="vac-sign-col">
                <div className="vac-sign-line-box">
                  {values.employee_sign_img ? (
                    <img
                      src={values.employee_sign_img}
                      alt="Employee Signature"
                      className="vac-sign-img"
                    />
                  ) : (
                    <input
                      type="text"
                      aria-label="Employee Sign"
                      value={values.employee_sign}
                      readOnly={readOnly}
                      onChange={(e) => patch("employee_sign", e.target.value)}
                    />
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className="vac-sign-pad-trigger no-print"
                      onClick={() => setSigSlot("employee")}
                      title="Draw digital signature"
                    >
                      <PenTool size={10} /> Sign
                    </button>
                  )}
                </div>
                <div className="vac-sign-labels">
                  <span>Employee Sign</span>
                  <span dir="rtl">توقيع الموظف</span>
                </div>
                <div className="vac-sign-date-row">
                  <span>Date:</span>
                  <FormDateCell
                    ariaLabel="Employee Sign Date"
                    value={values.employee_sign_date}
                    readOnly={readOnly}
                    align="left"
                    onChange={(v) => patch("employee_sign_date", v)}
                  />
                </div>
              </div>

              {/* Project Manager Signature */}
              <div className="vac-sign-col">
                <div className="vac-sign-line-box">
                  {values.supervisor_sign_img ? (
                    <img
                      src={values.supervisor_sign_img}
                      alt="Project Manager Signature"
                      className="vac-sign-img"
                    />
                  ) : (
                    <input
                      type="text"
                      aria-label="Project Manager Signature"
                      value={values.supervisor_sign}
                      readOnly={readOnly}
                      onChange={(e) => patch("supervisor_sign", e.target.value)}
                    />
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className="vac-sign-pad-trigger no-print"
                      onClick={() => setSigSlot("supervisor")}
                      title="Draw digital signature"
                    >
                      <PenTool size={10} /> Sign
                    </button>
                  )}
                </div>
                <div className="vac-sign-labels">
                  <span>Project Manager Signature</span>
                </div>
                <div className="vac-sign-date-row">
                  <span>Date:</span>
                  <FormDateCell
                    ariaLabel="Project Manager Signature Date"
                    value={values.supervisor_sign_date}
                    readOnly={readOnly}
                    align="left"
                    onChange={(v) => patch("supervisor_sign_date", v)}
                  />
                </div>
              </div>

              {/* Regional Manager Signature */}
              <div className="vac-sign-col">
                <div className="vac-sign-line-box">
                  {values.manager_approval_img ? (
                    <img
                      src={values.manager_approval_img}
                      alt="Regional Manager Signature"
                      className="vac-sign-img"
                    />
                  ) : (
                    <input
                      type="text"
                      aria-label="Regional Manager Signature"
                      value={values.manager_approval}
                      readOnly={readOnly}
                      onChange={(e) =>
                        patch("manager_approval", e.target.value)
                      }
                    />
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className="vac-sign-pad-trigger no-print"
                      onClick={() => setSigSlot("manager")}
                      title="Draw digital signature"
                    >
                      <PenTool size={10} /> Sign
                    </button>
                  )}
                </div>
                <div className="vac-sign-labels">
                  <span>Regional Manager Signature</span>
                </div>
                <div className="vac-sign-date-row">
                  <span>Date:</span>
                  <FormDateCell
                    ariaLabel="Regional Manager Signature Date"
                    value={values.manager_approval_date}
                    readOnly={readOnly}
                    align="left"
                    onChange={(v) => patch("manager_approval_date", v)}
                  />
                </div>
              </div>
            </div>

            {/* 12. BOTTOM DUAL-COLUMN OFFICIAL USE SECTION */}
            <div className="vac-official-grid">
              {/* Left: For Account use only */}
              <div className="vac-official-col">
                <div className="vac-official-heading">For Account use only</div>

                <div className="vac-official-line">
                  <span>Departure Date</span>
                  <FormDateCell
                    ariaLabel="Account Departure Date"
                    value={values.account_departure_date}
                    readOnly={readOnly}
                    align="left"
                    onChange={(v) => patch("account_departure_date", v)}
                  />
                </div>

                <div className="vac-official-line">
                  <span>Arrival Date</span>
                  <FormDateCell
                    ariaLabel="Account Arrival Date"
                    value={values.account_arrival_date}
                    readOnly={readOnly}
                    align="left"
                    onChange={(v) => patch("account_arrival_date", v)}
                  />
                </div>

                <div className="vac-official-line">
                  <span>Days Benefit</span>
                  <input
                    type="text"
                    aria-label="Days Benefit"
                    value={values.account_days_benefit}
                    readOnly={readOnly}
                    onChange={(e) => patch("account_days_benefit", e.target.value)}
                  />
                </div>

                <div className="vac-official-line">
                  <span>Entitled Amount</span>
                  <input
                    type="text"
                    aria-label="Entitled Amount"
                    value={values.account_entitled_amount}
                    readOnly={readOnly}
                    onChange={(e) =>
                      patch("account_entitled_amount", e.target.value)
                    }
                  />
                </div>

                <div className="vac-official-line-split">
                  <span>Other Benefit</span>
                  <div className="vac-inline-underline">
                    <input
                      type="text"
                      aria-label="Other Benefit"
                      value={values.account_other_benefit}
                      readOnly={readOnly}
                      onChange={(e) =>
                        patch("account_other_benefit", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Right: Personnel & Administration */}
              <div className="vac-official-col">
                <div className="vac-official-heading">
                  Personnel &amp; Administration
                </div>

                <div className="vac-official-line">
                  <span>Travel Coordinator:</span>
                  <input
                    type="text"
                    aria-label="Travel Coordinator"
                    value={values.admin_travel_coordinator}
                    readOnly={readOnly}
                    onChange={(e) =>
                      patch("admin_travel_coordinator", e.target.value)
                    }
                  />
                </div>

                <div className="vac-official-line">
                  <span>Govt. Relation Coordinator:</span>
                  <input
                    type="text"
                    aria-label="Govt. Relation Coordinator"
                    value={values.admin_govt_relation_coordinator}
                    readOnly={readOnly}
                    onChange={(e) =>
                      patch("admin_govt_relation_coordinator", e.target.value)
                    }
                  />
                </div>

                <div className="vac-official-line">
                  <span>Administration Sign :</span>
                  <input
                    type="text"
                    aria-label="Administration Sign"
                    value={values.admin_administration_sign}
                    readOnly={readOnly}
                    onChange={(e) =>
                      patch("admin_administration_sign", e.target.value)
                    }
                  />
                </div>

                <div className="vac-official-line-split">
                  <span>Date:</span>
                  <div className="vac-inline-underline">
                    <FormDateCell
                      ariaLabel="Personnel & Administration Date"
                      value={values.admin_date}
                      readOnly={readOnly}
                      align="left"
                      onChange={(v) => patch("admin_date", v)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Digital Signature Canvas Modal */}
      {sigSlot && (
        <SignaturePadModal
          title={activeSigTitle}
          initialValue={activeSigImg}
          onClose={() => setSigSlot(null)}
          onSave={(dataUrl) => {
            if (sigSlot === "employee") {
              patch("employee_sign_img", dataUrl);
            } else if (sigSlot === "supervisor") {
              patch("supervisor_sign_img", dataUrl);
            } else {
              patch("manager_approval_img", dataUrl);
            }
            setSigSlot(null);
          }}
        />
      )}
    </div>
  );
}
