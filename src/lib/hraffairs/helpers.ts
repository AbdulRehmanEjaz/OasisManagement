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

export function calculateInclusiveDays(startYmd: string, endYmd: string): string {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startYmd.trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endYmd.trim());
  if (!m1 || !m2) return "";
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
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return val;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
