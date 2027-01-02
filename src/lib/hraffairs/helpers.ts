export const VACATION_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Draft",
] as const;

export type VacationStatus = (typeof VACATION_STATUSES)[number];

export const LEAVE_TYPE_IDS = [
  "emergency",
  "vacation_with_pay",
  "vacation_without_pay",
  "sick_with_pay",
  "personal",
  "annual",
  "business",
  "other",
] as const;

export type LeaveTypeId = (typeof LEAVE_TYPE_IDS)[number];

export const LEAVE_TYPE_OPTIONS: ReadonlyArray<{
  id: LeaveTypeId;
  en: string;
  ar: string;
  col: 1 | 2 | 3;
}> = [
  { id: "emergency", en: "Emergency Leave", ar: "طارئة", col: 1 },
  {
    id: "vacation_with_pay",
    en: "Vacation with pay",
    ar: "إجازة مدفوعة الراتب",
    col: 1,
  },
  {
    id: "vacation_without_pay",
    en: "Vacation without pay",
    ar: "اجازة بدون راتب",
    col: 1,
  },
  { id: "sick_with_pay", en: "Sick leave with pay", ar: "مرضية", col: 2 },
  { id: "personal", en: "Personal", ar: "شخصية", col: 2 },
  { id: "annual", en: "Annual Leave", ar: "سنوية", col: 2 },
  { id: "business", en: "Business", ar: "عمل", col: 2 },
  { id: "other", en: "Other (specify type)", ar: "أخرى", col: 3 },
];

export type TravelSectorRow = {
  from: string;
  to: string;
  date: string;
  flight_number: string;
};

export type VacationRequestFormValues = {
  request_code: string;
  status: VacationStatus;

  employee_name: string;
  employee_name_ar: string;
  employee_id: string;
  employee_id_ar: string;
  job_title: string;
  job_title_ar: string;
  department_site: string;
  department_site_ar: string;
  contract_start_date: string;
  contract_end_date: string;

  leave_start_date: string;
  leave_end_date: string;
  number_of_days: string;

  reason_for_leave: string;
  notes: string;

  leave_types: LeaveTypeId[];
  other_leave_type: string;

  accompanied_by: string;
  accompanied_age: string;

  travel_sector_note: string;
  travel_rows: [TravelSectorRow, TravelSectorRow, TravelSectorRow];

  contact_address: string;
  contact_tel_1: string;
  contact_tel_2: string;
  contact_tel_3: string;
  last_working_day: string;
  first_day_back: string;
  unpaid_vacation_amount: string;

  employee_sign: string;
  employee_sign_img: string;
  employee_sign_date: string;
  supervisor_sign: string;
  supervisor_sign_img: string;
  supervisor_sign_date: string;
  manager_approval: string;
  manager_approval_img: string;
  manager_approval_date: string;

  account_departure_date: string;
  account_arrival_date: string;
  account_days_benefit: string;
  account_entitled_amount: string;
  account_other_benefit: string;

  admin_travel_coordinator: string;
  admin_govt_relation_coordinator: string;
  admin_regional_manager_sign: string;
  admin_administration_sign: string;
  admin_date: string;
};

export type VacationRequestItem = VacationRequestFormValues & {
  id: string;
  created_at: string;
  updated_at: string;
};

export type DirectoryEmployee = {
  employee_id: string;
  full_name: string;
  position: string;
  site: string;
  contract_end_date: string;
  contract_status?: string;
  nationality?: string;
  project_no?: string;
  staff_group?: string;
  source: "directory" | "workforce";
};

export function emptyTravelRows(): [
  TravelSectorRow,
  TravelSectorRow,
  TravelSectorRow,
] {
  return [
    { from: "", to: "", date: "", flight_number: "" },
    { from: "", to: "", date: "", flight_number: "" },
    { from: "", to: "", date: "", flight_number: "" },
  ];
}

export function normalizeTravelRows(
  rows?: Array<Partial<TravelSectorRow>> | null,
): [TravelSectorRow, TravelSectorRow, TravelSectorRow] {
  const base = emptyTravelRows();
  if (!Array.isArray(rows)) return base;
  for (let i = 0; i < 3; i++) {
    const r = rows[i];
    if (r && typeof r === "object") {
      base[i] = {
        from: String(r.from ?? ""),
        to: String(r.to ?? ""),
        date: String(r.date ?? ""),
        flight_number: String(r.flight_number ?? ""),
      };
    }
  }
  return base;
}

export function emptyVacationForm(nextCode = ""): VacationRequestFormValues {
  return {
    request_code: nextCode,
    status: "Pending",

    employee_name: "",
    employee_name_ar: "",
    employee_id: "",
    employee_id_ar: "",
    job_title: "",
    job_title_ar: "",
    department_site: "",
    department_site_ar: "",
    contract_start_date: "",
    contract_end_date: "",

    leave_start_date: "",
    leave_end_date: "",
    number_of_days: "",

    reason_for_leave: "",
    notes: "",

    leave_types: [],
    other_leave_type: "",

    accompanied_by: "",
    accompanied_age: "",

    travel_sector_note: "",
    travel_rows: emptyTravelRows(),

    contact_address: "",
    contact_tel_1: "",
    contact_tel_2: "",
    contact_tel_3: "",
    last_working_day: "",
    first_day_back: "",
    unpaid_vacation_amount: "",

    employee_sign: "",
    employee_sign_img: "",
    employee_sign_date: "",
    supervisor_sign: "",
    supervisor_sign_img: "",
    supervisor_sign_date: "",
    manager_approval: "",
    manager_approval_img: "",
    manager_approval_date: "",

    account_departure_date: "",
    account_arrival_date: "",
    account_days_benefit: "",
    account_entitled_amount: "",
    account_other_benefit: "",

    admin_travel_coordinator: "",
    admin_govt_relation_coordinator: "",
    admin_regional_manager_sign: "",
    admin_administration_sign: "",
    admin_date: "",
  };
}

export function nextVacationCode(items: Array<{ request_code: string }>): string {
  let max = 0;
  for (const item of items) {
    const m = /^VAC-(\d+)$/i.exec(item.request_code.trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `VAC-${String(max + 1).padStart(3, "0")}`;
}

const MONTH_ABBR = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

const MONTH_NAME_TO_NUM: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function makeValidYmd(year: number, month: number, day: number): string {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2199 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return "";
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return "";
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeYear(rawYear: string): number {
  const n = Number(rawYear);
  if (rawYear.length === 2) {
    return n >= 70 ? 1900 + n : 2000 + n;
  }
  return n;
}

/**
 * Parses common calendar date strings into canonical YYYY-MM-DD:
 * - YYYY-MM-DD / YYYY/MM/DD (ISO)
 * - DD-MMM-YYYY / DD MMM YYYY / DD/MMM/YYYY / DD:MMM:YYYY (e.g. 30-JAN-2027, 15 Feb 2027)
 * - MMM DD, YYYY (e.g. Feb 15, 2027)
 * - DD/MM/YYYY / DD-MM-YYYY (Saudi/international day-first order)
 */
export function parseDateToYmd(val: string): string {
  const s = val.trim();
  if (!s) return "";

  // ISO: YYYY-MM-DD or YYYY/MM/DD (optionally with trailing T... timestamp)
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) {
    return makeValidYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // DD-MMM-YYYY, DD MMM YYYY, DD/MMM/YYYY, DD:MMM:YYYY
  m = /^(\d{1,2})[\s:/-]+([A-Za-z]{3,9})[\s:/-]+(\d{2,4})$/.exec(s);
  if (m) {
    const mon = MONTH_NAME_TO_NUM[m[2].toLowerCase()];
    if (mon) {
      return makeValidYmd(normalizeYear(m[3]), mon, Number(m[1]));
    }
  }

  // MMM DD, YYYY or MMM-DD-YYYY
  m = /^([A-Za-z]{3,9})[\s:/-]+(\d{1,2}),?[\s:/-]+(\d{2,4})$/.exec(s);
  if (m) {
    const mon = MONTH_NAME_TO_NUM[m[1].toLowerCase()];
    if (mon) {
      return makeValidYmd(normalizeYear(m[3]), mon, Number(m[2]));
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = normalizeYear(m[3]);
    // Day-first (DD/MM/YYYY) by default; fall back to MM/DD/YYYY only if b > 12 and a <= 12
    if (b > 12 && a <= 12) {
      return makeValidYmd(y, a, b);
    }
    return makeValidYmd(y, b, a);
  }

  return "";
}

export function getLocalTodayYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns the canonical YYYY-MM-DD contract end date if it is still active
 * (today or in the future). If the contract is already expired as per today
 * (or blank/unparseable), returns "" so the user can fill it manually.
 */
export function getActiveContractEndDate(
  contractEndDate: string,
  todayYmd: string = getLocalTodayYmd(),
): string {
  const ymd = parseDateToYmd(contractEndDate);
  if (!ymd) return "";
  if (ymd < todayYmd) return "";
  return ymd;
}

export function isDateExpired(
  dateStr: string,
  todayYmd: string = getLocalTodayYmd(),
): boolean {
  const ymd = parseDateToYmd(dateStr);
  return Boolean(ymd && ymd < todayYmd);
}

export function calculateInclusiveDays(startVal: string, endVal: string): string {
  const startYmd = parseDateToYmd(startVal);
  const endYmd = parseDateToYmd(endVal);
  if (!startYmd || !endYmd) return "";
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startYmd)!;
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endYmd)!;
  const d1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const d2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  if (d2 < d1) return "";
  const diff = Math.round((d2 - d1) / 86400000) + 1;
  return String(diff);
}

export function leaveTypeSummary(
  types: LeaveTypeId[],
  otherText = "",
): string {
  if (!types || types.length === 0) return "Unspecified";
  return types
    .map((id) => {
      if (id === "other" && otherText.trim()) return `Other: ${otherText.trim()}`;
      return LEAVE_TYPE_OPTIONS.find((o) => o.id === id)?.en || id;
    })
    .join(", ");
}

export function formatDisplayDate(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return "";
  const ymd = parseDateToYmd(trimmed);
  if (!ymd) return trimmed;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return trimmed;
  const mon = MONTH_ABBR[Number(m[2]) - 1];
  if (!mon) return trimmed;
  return `${m[3]}-${mon}-${m[1]}`;
}
