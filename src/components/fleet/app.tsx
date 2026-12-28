"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Car,
  Plus,
  RefreshCw,
  LogOut,
  Pencil,
  Trash2,
  Eye,
  Fuel,
  Wallet,
  CreditCard,
  Download,
  Package,
  UserCheck,
} from "lucide-react";
import type {
  FleetFuelCard,
  FleetProfile,
  FleetVehicle,
} from "@/lib/fleet/store";
import Modal from "../modal";
import { Button } from "../ui/button";
import FleetImport from "./import";
import {
  LgHeroBanner,
  LgShell,
  LgSparkCard,
  type LgNavGroup,
} from "@/components/ui/liquid-glass";
import { SessionGuard, clearTabSession } from "@/components/ui/session-guard";

type Tab = "vehicles" | "cards";

type FormState = {
  vehicle_name: string;
  model: string;
  plate_number: string;
  fuel_type: string;
  gear: "" | "Manual" | "Automatic";
  drive_option: "" | "2 Wheels Drive" | "4 Wheels Drive";
  status: "Active" | "Non-Active";
  owner: string;
  monthly_rent_type: "N/A" | "amount";
  monthly_rent: string;
  driver_name: string;
  driver_id_no: string;
  project_number: string;
  project_location: string;
  fuel_card_no: string;
  fuel_card_limit: string;
  phone_number: string;
  notes: string;
};

type CardFormState = {
  card_no: string;
  card_limit: string;
  assign_mode: "Not Assigned" | "Driver" | "Other";
  selected_driver: string;
  driver_name: string;
  assigned_id_no: string;
  notes: string;
};

type UnifiedFuelCard = {
  key: string;
  source: "vehicle" | "standalone";
  card_no: string;
  card_limit: number | null;
  assigned_to: string;
  assigned_id_no: string;
  vehicle_name: string;
  plate_number: string;
  project_number: string;
  project_location: string;
  status: "Assigned" | "Inventory";
  notes: string;
  rawCard?: FleetFuelCard;
};

const EMPTY_FORM: FormState = {
  vehicle_name: "",
  model: "",
  plate_number: "",
  fuel_type: "N/A",
  gear: "",
  drive_option: "",
  status: "Active",
  owner: "",
  monthly_rent_type: "N/A",
  monthly_rent: "",
  driver_name: "",
  driver_id_no: "",
  project_number: "",
  project_location: "",
  fuel_card_no: "",
  fuel_card_limit: "",
  phone_number: "",
  notes: "",
};

const EMPTY_CARD_FORM: CardFormState = {
  card_no: "",
  card_limit: "",
  assign_mode: "Not Assigned",
  selected_driver: "",
  driver_name: "",
  assigned_id_no: "",
  notes: "",
};

function toFormState(v?: FleetVehicle): FormState {
  if (!v) return { ...EMPTY_FORM };
  return {
    vehicle_name: v.vehicle_name || "",
    model: v.model || "",
    plate_number: v.plate_number || "",
    fuel_type: v.fuel_type || "N/A",
    gear:
      v.gear === "Manual" || v.gear === "Automatic" ? v.gear : "",
    drive_option:
      v.drive_option === "2 Wheels Drive" || v.drive_option === "4 Wheels Drive"
        ? v.drive_option
        : "",
    status: v.status === "Non-Active" ? "Non-Active" : "Active",
    owner: v.owner || "",
    monthly_rent_type: v.monthly_rent_type === "amount" ? "amount" : "N/A",
    monthly_rent:
      v.monthly_rent_type === "amount" && v.monthly_rent !== null
        ? String(v.monthly_rent)
        : "",
    driver_name: v.driver_name || "",
    driver_id_no: v.driver_id_no || "",
    project_number: v.project_number || "",
    project_location: v.project_location || "",
    fuel_card_no: v.fuel_card_no || "",
    fuel_card_limit:
      v.fuel_card_limit !== null && v.fuel_card_limit !== undefined
        ? String(v.fuel_card_limit)
        : "",
    phone_number: v.phone_number || "",
    notes: v.notes || "",
  };
}

function isUnassigned(val: string) {
  const s = (val || "").trim().toLowerCase();
  return !s || s === "inventory" || s === "not assigned";
}

function toCardFormState(c?: FleetFuelCard): CardFormState {
  if (!c) return { ...EMPTY_CARD_FORM };
  const unassigned = isUnassigned(c.assigned_to);
  return {
    card_no: c.card_no || "",
    card_limit:
      c.card_limit !== null && c.card_limit !== undefined
        ? String(c.card_limit)
        : "",
    assign_mode: unassigned ? "Not Assigned" : "Other",
    selected_driver: "",
    driver_name: unassigned ? "" : c.assigned_to,
    assigned_id_no: unassigned ? "" : c.assigned_id_no || "",
    notes: c.notes || "",
  };
}

function formatNumber(n: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}

function formatRent(v: FleetVehicle) {
  if (v.monthly_rent_type === "N/A" || v.monthly_rent === null) return "N/A";
  return `${formatNumber(v.monthly_rent)} SAR`;
}

function formatLimit(limit: number | null) {
  if (limit === null || limit === undefined) return "N/A";
  return `${formatNumber(limit)} SAR`;
}

function parseOptionalLimit(raw: string): number | null {
  const s = raw.trim();
  if (!s || /^(n\/?a|-|—|none)$/i.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Card Limit must be a non-negative number or N/A.");
  }
  return n;
}

function normDup(val: string | null | undefined) {
  const s = (val || "").trim();
  if (!s || /^(-|—|n\/?a|none|missing(\s+id)?|unknown|tbd|pending|no\s+id)$/i.test(s)) return "";
  return s.toLowerCase();
}

function ordinalTag(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `(${n}th)`;
  const mod10 = n % 10;
  if (mod10 === 1) return `(${n}st)`;
  if (mod10 === 2) return `(${n}nd)`;
  if (mod10 === 3) return `(${n}rd)`;
  return `(${n}th)`;
}

function fuelBadgeClass(fuel: string) {
  const f = (fuel || "").toLowerCase();
  if (f === "diesel") return "fleet-badge fleet-badge-diesel";
  if (f === "petrol") return "fleet-badge fleet-badge-petrol";
  return "fleet-badge fleet-badge-na";
}

export default function FleetApp({ profile }: { profile: FleetProfile }) {
  const admin = profile.role === "admin";
  const [tab, setTab] = useState<Tab>("vehicles");
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [standaloneCards, setStandaloneCards] = useState<FleetFuelCard[]>([]);
  const [hrEmployees, setHrEmployees] = useState<
    { iqama_number: string; full_name: string; position: string; site: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  // Vehicle filters & modals
  const [search, setSearch] = useState("");
  const [fuelFilter, setFuelFilter] = useState("");
  const [rentFilter, setRentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number | "all">(15);
  const [editing, setEditing] = useState<FleetVehicle | "new" | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [formError, setFormError] = useState("");
  const [detail, setDetail] = useState<FleetVehicle | null>(null);
  const [deleting, setDeleting] = useState<FleetVehicle | null>(null);

  // Fuel Card filters & modals
  const [cardSearch, setCardSearch] = useState("");
  const [cardStatusFilter, setCardStatusFilter] = useState("");
  const [cardPage, setCardPage] = useState(0);
  const [cardPageSize, setCardPageSize] = useState<number | "all">(15);
  const [editingCard, setEditingCard] = useState<FleetFuelCard | "new" | null>(
    null,
  );
  const [cardForm, setCardForm] = useState<CardFormState>({
    ...EMPTY_CARD_FORM,
  });
  const [cardFormError, setCardFormError] = useState("");
  const [deletingCard, setDeletingCard] = useState<FleetFuelCard | null>(null);

  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [vRes, cRes, eRes] = await Promise.all([
        fetch("/api/fleet", { cache: "no-store", signal }),
        fetch("/api/fleet/cards", { cache: "no-store", signal }),
        fetch("/api/fleet/employees", { cache: "no-store", signal }),
      ]);
      if (vRes.status === 401 || cRes.status === 401) {
        location.href = "/fleet/login";
        return;
      }
      const [vData, cData] = await Promise.all([vRes.json(), cRes.json()]);
      if (!vRes.ok) throw new Error(vData.error || "Failed to load vehicles.");
      if (!cRes.ok) throw new Error(cData.error || "Failed to load fuel cards.");
      const eData = eRes.ok ? await eRes.json() : { employees: [] };
      if (!signal?.aborted) {
        setVehicles(vData.vehicles || []);
        setStandaloneCards(cData.cards || []);
        setHrEmployees(eData.employees || []);
        setError("");
      }
    } catch (e) {
      if (!signal?.aborted) setError((e as Error).message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    return () => abort.abort();
  }, [load]);

  const fuelTypes = useMemo(() => {
    const set = new Set<string>();
    for (const v of vehicles) {
      if (v.fuel_type) set.add(v.fuel_type);
    }
    return Array.from(set).sort();
  }, [vehicles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (fuelFilter && v.fuel_type !== fuelFilter) return false;
      if (rentFilter === "rented" && v.monthly_rent_type !== "amount")
        return false;
      if (rentFilter === "na" && v.monthly_rent_type !== "N/A") return false;
      if (statusFilter && (v.status || "Active") !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        v.vehicle_name,
        v.model,
        v.plate_number,
        v.fuel_type,
        v.gear,
        v.drive_option,
        v.status,
        v.owner,
        v.driver_name,
        v.driver_id_no,
        v.project_number,
        v.project_location,
        v.fuel_card_no,
        v.phone_number,
        v.notes,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, search, fuelFilter, rentFilter, statusFilter]);

  const stats = useMemo(() => {
    let advaconCount = 0;
    let rocksCount = 0;
    let totalRent = 0;
    for (const v of vehicles) {
      const owner = (v.owner || "").trim().toLowerCase();
      if (owner.includes("advacon")) advaconCount += 1;
      if (owner.includes("rocks")) rocksCount += 1;
      if (v.monthly_rent_type === "amount" && v.monthly_rent !== null) {
        totalRent += Number(v.monthly_rent) || 0;
      }
    }
    return { total: vehicles.length, advaconCount, rocksCount, totalRent };
  }, [vehicles]);

  const duplicates = useMemo(() => {
    const plates = new Map<string, number>();
    const driverIds = new Map<string, number>();
    const cards = new Map<string, number>();
    const phones = new Map<string, number>();
    const bump = (m: Map<string, number>, v: string | null | undefined) => {
      const k = normDup(v);
      if (k) m.set(k, (m.get(k) || 0) + 1);
    };
    for (const v of vehicles) {
      bump(plates, v.plate_number);
      bump(driverIds, v.driver_id_no);
      bump(cards, v.fuel_card_no);
      bump(phones, v.phone_number);
    }
    for (const c of standaloneCards) {
      bump(cards, c.card_no);
      if (!isUnassigned(c.assigned_to)) bump(driverIds, c.assigned_id_no);
    }
    return {
      plate: (v: string) => (plates.get(normDup(v)) || 0) > 1,
      driverId: (v: string) => (driverIds.get(normDup(v)) || 0) > 1,
      card: (v: string) => (cards.get(normDup(v)) || 0) > 1,
      phone: (v: string) => (phones.get(normDup(v)) || 0) > 1,
    };
  }, [vehicles, standaloneCards]);

  const driverDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        idNo: string;
        vehicleName: string;
        plateNumber: string;
        projectNumber: string;
        projectLocation: string;
        existingCardNo: string;
      }
    >();
    for (const v of vehicles) {
      if (v.status !== "Active") continue;
      const name = (v.driver_name || "").trim();
      if (!name || name === "-") continue;
      if (!map.has(name)) {
        map.set(name, {
          name,
          idNo: (v.driver_id_no || "").trim(),
          vehicleName: (v.vehicle_name || "").trim(),
          plateNumber: (v.plate_number || "").trim(),
          projectNumber: (v.project_number || "").trim(),
          projectLocation: (v.project_location || "").trim(),
          existingCardNo: normDup(v.fuel_card_no) ? v.fuel_card_no.trim() : "",
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [vehicles]);

  const matchedDriverVehicle = useMemo(() => {
    if (cardForm.assign_mode === "Not Assigned") return null;
    const targetId = normDup(cardForm.assigned_id_no);
    const targetName = normDup(
      cardForm.assign_mode === "Driver"
        ? cardForm.selected_driver
        : cardForm.driver_name,
    );
    if (!targetId && !targetName) return null;
    if (targetId) {
      const byId = vehicles.find(
        (v) =>
          v.status === "Active" &&
          normDup(v.driver_id_no) === targetId &&
          !normDup(v.fuel_card_no),
      );
      if (byId) return byId;
    }
    if (targetName) {
      const byName = vehicles.find(
        (v) =>
          v.status === "Active" &&
          normDup(v.driver_name) === targetName &&
          !normDup(v.fuel_card_no),
      );
      if (byName) return byName;
    }
    return null;
  }, [vehicles, cardForm]);

  const vehicleOrdinal = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const v of vehicles) {
      if (v.status !== "Active") continue;
      const key = normDup(v.driver_id_no) || normDup(v.driver_name);
      if (!key) continue;
      const list = groups.get(key) || [];
      list.push(v.id);
      groups.set(key, list);
    }
    const map = new Map<string, string>();
    for (const ids of groups.values()) {
      if (ids.length > 1) {
        ids.forEach((id, idx) => map.set(id, ordinalTag(idx + 1)));
      }
    }
    return map;
  }, [vehicles]);

  // Unified fuel cards list (assigned via vehicles + standalone/inventory cards)
  const allFuelCards = useMemo<UnifiedFuelCard[]>(() => {
    const list: UnifiedFuelCard[] = [];
    for (const v of vehicles) {
      const cardNo = (v.fuel_card_no || "").trim();
      if (!cardNo || /^(-|—|n\/?a)$/i.test(cardNo)) continue;
      list.push({
        key: `v-${v.id}`,
        source: "vehicle",
        card_no: cardNo,
        card_limit: v.fuel_card_limit,
        assigned_to: v.driver_name || v.vehicle_name,
        assigned_id_no: v.driver_id_no || "",
        vehicle_name: v.vehicle_name || "",
        plate_number: v.plate_number || "",
        project_number: v.project_number || "",
        project_location: v.project_location || "",
        status: "Assigned",
        notes: v.notes || "",
      });
    }
    for (const c of standaloneCards) {
      const isInv = isUnassigned(c.assigned_to);
      list.push({
        key: `c-${c.id}`,
        source: "standalone",
        card_no: c.card_no,
        card_limit: c.card_limit,
        assigned_to: isInv ? "Not Assigned (Inventory)" : c.assigned_to,
        assigned_id_no: isInv ? "" : c.assigned_id_no || "",
        vehicle_name: isInv ? "Inventory" : "Standalone",
        plate_number: "",
        project_number: "",
        project_location: "",
        status: isInv ? "Inventory" : "Assigned",
        notes: c.notes || "",
        rawCard: c,
      });
    }
    return list;
  }, [vehicles, standaloneCards]);

  const cardOrdinal = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const c of allFuelCards) {
      if (c.status !== "Assigned") continue;
      const key = normDup(c.assigned_id_no) || normDup(c.assigned_to);
      if (!key) continue;
      const list = groups.get(key) || [];
      list.push(c.key);
      groups.set(key, list);
    }
    const map = new Map<string, string>();
    for (const keys of groups.values()) {
      if (keys.length > 1) {
        keys.forEach((k, idx) => map.set(k, ordinalTag(idx + 1)));
      }
    }
    return map;
  }, [allFuelCards]);

  const cardStats = useMemo(() => {
    let assigned = 0;
    let inventory = 0;
    let totalLimit = 0;
    for (const c of allFuelCards) {
      if (c.status === "Inventory") inventory += 1;
      else assigned += 1;
      if (c.card_limit !== null && c.card_limit !== undefined) {
        totalLimit += Number(c.card_limit) || 0;
      }
    }
    return { total: allFuelCards.length, assigned, inventory, totalLimit };
  }, [allFuelCards]);

  const filteredCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return allFuelCards.filter((c) => {
      if (cardStatusFilter && c.status !== cardStatusFilter) return false;
      if (!q) return true;
      return [
        c.card_no,
        c.assigned_to,
        c.assigned_id_no,
        c.vehicle_name,
        c.plate_number,
        c.project_number,
        c.project_location,
        c.notes,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [allFuelCards, cardSearch, cardStatusFilter]);

  const effectivePageSize = pageSize === "all" ? Math.max(1, filtered.length) : pageSize;
  const pageCount = pageSize === "all" ? 1 : Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const display =
    pageSize === "all"
      ? filtered
      : filtered.slice(
          currentPage * effectivePageSize,
          currentPage * effectivePageSize + effectivePageSize,
        );

  const effectiveCardPageSize =
    cardPageSize === "all" ? Math.max(1, filteredCards.length) : cardPageSize;
  const cardPageCount =
    cardPageSize === "all"
      ? 1
      : Math.max(1, Math.ceil(filteredCards.length / effectiveCardPageSize));
  const currentCardPage = Math.min(cardPage, cardPageCount - 1);
  const displayCards =
    cardPageSize === "all"
      ? filteredCards
      : filteredCards.slice(
          currentCardPage * effectiveCardPageSize,
          currentCardPage * effectiveCardPageSize + effectiveCardPageSize,
        );

  function openNew() {
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setEditing("new");
  }

  function openEdit(v: FleetVehicle) {
    setForm(toFormState(v));
    setFormError("");
    setEditing(v);
  }

  function openNewCard() {
    setCardForm({ ...EMPTY_CARD_FORM });
    setCardFormError("");
    setEditingCard("new");
  }

  function openEditCard(c: FleetFuelCard) {
    setCardForm(toCardFormState(c));
    setCardFormError("");
    setEditingCard(c);
  }

  async function saveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const isNonActive = form.status === "Non-Active";
      const payload = {
        action: editing === "new" ? "create" : "update",
        id: editing && editing !== "new" ? editing.id : undefined,
        vehicle: {
          vehicle_name: form.vehicle_name,
          model: form.model,
          plate_number: form.plate_number,
          fuel_type: form.fuel_type || "N/A",
          gear: form.gear,
          drive_option: form.drive_option,
          status: form.status,
          owner: form.owner,
          monthly_rent_type: form.monthly_rent_type,
          monthly_rent:
            form.monthly_rent_type === "N/A"
              ? null
              : form.monthly_rent === ""
                ? null
                : Number(form.monthly_rent),
          driver_name: isNonActive ? "" : form.driver_name,
          driver_id_no: isNonActive ? "" : form.driver_id_no,
          project_number: form.project_number,
          project_location: form.project_location,
          fuel_card_no: isNonActive ? "" : form.fuel_card_no,
          fuel_card_limit: isNonActive
            ? null
            : parseOptionalLimit(form.fuel_card_limit),
          phone_number: isNonActive ? "" : form.phone_number,
          notes: form.notes,
        },
      };
      const response = await fetch("/api/fleet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to save vehicle.");
      const movedFuelCard =
        editing &&
        editing !== "new" &&
        isNonActive &&
        normDup(editing.fuel_card_no)
          ? editing.fuel_card_no.trim()
          : "";
      setEditing(null);
      setSaved(
        editing === "new"
          ? "Vehicle record added."
          : movedFuelCard
            ? `Vehicle set to Non-Active. Fuel card "${movedFuelCard}" saved in Fuel Cards (Inactive / Inventory).`
            : "Vehicle record updated.",
      );
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/fleet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: deleting.id }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Failed to delete vehicle.");
      setDeleting(null);
      setSaved("Vehicle record removed.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCard(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCardFormError("");
    try {
      const isInv = cardForm.assign_mode === "Not Assigned";
      const assigned_to = isInv
        ? "Not Assigned"
        : cardForm.assign_mode === "Driver"
          ? cardForm.selected_driver.trim()
          : cardForm.driver_name.trim();
      if (!assigned_to) {
        throw new Error("Select a driver, enter a name, or choose Not Assigned.");
      }
      const payload = {
        action: editingCard === "new" ? "create" : "update",
        id: editingCard && editingCard !== "new" ? editingCard.id : undefined,
        card: {
          card_no: cardForm.card_no,
          card_limit: parseOptionalLimit(cardForm.card_limit),
          assigned_to,
          assigned_id_no: isInv ? "" : cardForm.assigned_id_no,
          notes: cardForm.notes,
        },
      };
      const response = await fetch("/api/fleet/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Failed to save fuel card.");
      setEditingCard(null);
      setSaved(
        data.attachedVehicle
          ? `Fuel card "${cardForm.card_no.trim()}" attached to ${data.attachedVehicle.driver_name || assigned_to} and vehicle ${data.attachedVehicle.vehicle_name} (${data.attachedVehicle.plate_number}).`
          : editingCard === "new"
            ? "Fuel card added."
            : "Fuel card updated.",
      );
      await load();
    } catch (err) {
      setCardFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteCard() {
    if (!deletingCard) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/fleet/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: deletingCard.id }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Failed to delete fuel card.");
      setDeletingCard(null);
      setSaved("Fuel card removed.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const fleetNavGroups: LgNavGroup[] = useMemo(
    () => [
      {
        title: "FLEET OPERATIONS",
        items: [
          { id: "vehicles", label: `Fleet Registry (${vehicles.length})`, icon: Car },
          { id: "cards", label: `Fuel Cards (${allFuelCards.length})`, icon: CreditCard },
        ],
      },
    ],
    [vehicles.length, allFuelCards.length],
  );

  const activeVehiclesCount = useMemo(
    () => vehicles.filter((v) => v.status === "Active").length,
    [vehicles],
  );
  const fleetActivePct =
    vehicles.length > 0 ? Math.round((activeVehiclesCount / vehicles.length) * 100) : 0;
  const advaconPct =
    stats.total > 0 ? Math.round((stats.advaconCount / stats.total) * 100) : 0;
  const cardAssignedPct =
    cardStats.total > 0 ? Math.round((cardStats.assigned / cardStats.total) * 100) : 0;

  async function handleFleetLogout() {
    try {
      clearTabSession("fleet");
      await fetch("/api/fleet/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      location.href = "/fleet/login";
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <SessionGuard panel="fleet">
    <LgShell
      activePanel="fleet"
      brandTitle="ADVACON Fleet"
      brandSub="VEHICLES & FUEL CARDS"
      navGroups={fleetNavGroups}
      activeNavId={tab}
      onSelectNav={(id) => setTab(id as Tab)}
      userName={profile.full_name}
      userRole={admin ? "Fleet Admin" : "Viewer"}
      onLogout={() => void handleFleetLogout()}
      searchPlaceholder={
        tab === "vehicles"
          ? "Search plate, vehicle, driver, card…"
          : "Search fuel card, assignee, vehicle…"
      }
      searchValue={tab === "vehicles" ? search : cardSearch}
      onSearchChange={(val) => {
        if (tab === "vehicles") {
          setSearch(val);
          setPage(0);
        } else {
          setCardSearch(val);
        }
      }}
      promoEyebrow="FLEET TELEMETRY"
      promoTitle={`${vehicles.length} Vehicles · ${allFuelCards.length} Cards`}
      promoActionLabel="Back to Operations Hub"
      promoHref="/"
    >
      <div className="lg-page-bar">
        <div className="lg-page-heading">
          <div className="lg-page-title-row">
            <h1>
              {tab === "vehicles"
                ? "Vehicles Management · Command Center"
                : "Fuel Cards · Inventory Control"}
            </h1>
            <span className="lg-live-tag">LIVE · 2.0</span>
          </div>
          <p className="lg-page-subtitle">
            Fleet registry, driver assignments, monthly rent &amp; fuel card inventory
          </p>
        </div>
        <div className="lg-page-actions">
          <button type="button" className="lg-btn-glass" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
          <a href="/api/fleet/export" className="lg-btn-glass">
            <Download size={14} /> Export
          </a>
          {admin && (
            <button
              type="button"
              className="lg-btn-primary"
              onClick={() => (tab === "vehicles" ? openNew() : openNewCard())}
            >
              <Plus size={15} /> {tab === "vehicles" ? "Add Vehicle" : "Add Fuel Card"}
            </button>
          )}
        </div>
      </div>

      {!loading && (
        <LgHeroBanner
          liveText="LIVE · ADVACON FLEET INTELLIGENCE"
          headline={`${activeVehiclesCount} of ${vehicles.length} fleet vehicles active right now`}
          subtitle={`${stats.advaconCount} ADVACON · ${stats.rocksCount} ROCKS · ${formatNumber(stats.totalRent)} SAR monthly rent · ${cardStats.assigned} of ${cardStats.total} fuel cards assigned`}
          rings={[
            { value: fleetActivePct, label: "ACTIVE", color: "#16a34a" },
            { value: advaconPct, label: "ADVACON", color: "#044885" },
            { value: cardAssignedPct, label: "FUEL CARDS", color: "#f59e0b" },
          ]}
        />
      )}

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="notice" role="status">
          {saved}
          <button
            className="kpi-notice-dismiss"
            aria-label="Dismiss saved message"
            onClick={() => setSaved("")}
          >
            ×
          </button>
        </p>
      )}

      {loading ? (
        <div className="kpi-loading" role="status">
          Loading fleet data…
        </div>
      ) : tab === "vehicles" ? (
        <>
          <section className="lg-spark-grid cols-4" aria-label="Fleet summary">
            <LgSparkCard
              label="TOTAL FLEET"
              value={formatNumber(stats.total)}
              subtitle={`${activeVehiclesCount} active`}
              tone="blue"
              icon={Car}
            />
            <LgSparkCard
              label="ADVACON CARS"
              value={formatNumber(stats.advaconCount)}
              subtitle={`${advaconPct}% of fleet`}
              tone="emerald"
              icon={Car}
            />
            <LgSparkCard
              label="ROCKS CARS"
              value={formatNumber(stats.rocksCount)}
              subtitle="Partner fleet"
              tone="indigo"
              icon={Car}
            />
            <LgSparkCard
              label="MONTHLY RENT"
              value={`${formatNumber(stats.totalRent)}`}
              subtitle="SAR / month"
              tone="amber"
              icon={Wallet}
            />
          </section>

          <section className="fleet-panel">
            <div className="fleet-topbar">
              <div className="fleet-tabs" role="tablist" aria-label="Fleet sections">
                <button
                  aria-current="page"
                  type="button"
                  onClick={() => setTab("vehicles")}
                >
                  <Car size={16} />
                  Fleet Registry ({vehicles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("cards")}
                >
                  <CreditCard size={16} />
                  Fuel Cards ({allFuelCards.length})
                </button>
              </div>
              <div className="fleet-topbar-actions">
                <input
                  type="search"
                  aria-label="Search vehicles"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search plate, name, driver, card…"
                />
                <select
                  aria-label="Filter by fuel type"
                  value={fuelFilter}
                  onChange={(e) => {
                    setFuelFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All fuel</option>
                  {fuelTypes.map((ft) => (
                    <option key={ft} value={ft}>
                      {ft}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by monthly rent"
                  value={rentFilter}
                  onChange={(e) => {
                    setRentFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All rent</option>
                  <option value="rented">Rented</option>
                  <option value="na">N/A</option>
                </select>
                <select
                  aria-label="Filter by vehicle status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All status</option>
                  <option value="Active">Active</option>
                  <option value="Non-Active">Non-Active</option>
                </select>
                <select
                  aria-label="Rows per page"
                  value={String(pageSize)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPageSize(val === "all" ? "all" : Number(val));
                    setPage(0);
                  }}
                >
                  <option value="15">Show 15</option>
                  <option value="30">Show 30</option>
                  <option value="50">Show 50</option>
                  <option value="all">Show All</option>
                </select>
                {(search || fuelFilter || rentFilter || statusFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setFuelFilter("");
                      setRentFilter("");
                      setStatusFilter("");
                      setPage(0);
                    }}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void load()}
                  aria-label="Refresh fleet data"
                >
                  <RefreshCw size={15} />
                </button>
                <a
                  className="fleet-export-btn"
                  href="/api/fleet/export"
                  download
                >
                  <Download size={15} />
                  Export
                </a>
                {admin && <FleetImport onImported={load} />}
                {admin && (
                  <button
                    type="button"
                    className="fleet-primary-btn"
                    onClick={openNew}
                  >
                    <Plus size={16} />
                    Add Vehicle
                  </button>
                )}
              </div>
            </div>

            <div className="fleet-table-wrap">
              <table className="fleet-table">
                <thead>
                  <tr>
                    <th className="col-fit">#</th>
                    <th>Car Name</th>
                    <th className="col-fit">Model</th>
                    <th className="col-fit">Plate No. (AR)</th>
                    <th className="col-fit">Fuel</th>
                    <th className="col-fit">Gear</th>
                    <th className="col-fit">Drive Option</th>
                    <th className="col-fit">Status</th>
                    <th className="col-fit">Owner</th>
                    <th>Driver Name</th>
                    <th className="col-fit">Driver ID</th>
                    <th className="col-fit">Project No</th>
                    <th>Project Location</th>
                    <th className="col-fit">Fuel Card No.</th>
                    <th className="col-fit">Card Limit</th>
                    <th className="col-fit">Phone No.</th>
                    <th className="col-fit">Monthly Rent</th>
                    <th>Notes</th>
                    <th className="col-fit">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {display.map((v, idx) => (
                    <tr key={v.id}>
                      <td className="col-fit" style={{ color: "var(--muted)", fontWeight: 600 }}>
                        {currentPage * effectivePageSize + idx + 1}
                      </td>
                      <td>
                        <strong>{v.vehicle_name}</strong>
                        {vehicleOrdinal.get(v.id) && (
                          <span
                            style={{
                              marginLeft: 6,
                              padding: "1px 7px",
                              borderRadius: 999,
                              background: "#fef3c7",
                              color: "#92400e",
                              border: "1px solid #f59e0b",
                              fontSize: "11px",
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {vehicleOrdinal.get(v.id)}
                          </span>
                        )}
                      </td>
                      <td className="col-fit">{v.model || "—"}</td>
                      <td className="col-fit" dir="auto">
                        {duplicates.plate(v.plate_number) ? (
                          <span className="fleet-badge fleet-badge-dup" title="Duplicate Plate No.">
                            {v.plate_number}
                          </span>
                        ) : (
                          v.plate_number
                        )}
                      </td>
                      <td className="col-fit">
                        <span className={fuelBadgeClass(v.fuel_type)}>
                          {v.fuel_type || "N/A"}
                        </span>
                      </td>
                      <td className="col-fit">{v.gear || "—"}</td>
                      <td className="col-fit">{v.drive_option || "—"}</td>
                      <td className="col-fit">
                        <span
                          className={
                            (v.status || "Active") === "Non-Active"
                              ? "fleet-badge fleet-badge-nonactive"
                              : "fleet-badge fleet-badge-active"
                          }
                        >
                          {v.status || "Active"}
                        </span>
                      </td>
                      <td className="col-fit">{v.owner || "—"}</td>
                      <td>{v.driver_name || "—"}</td>
                      <td className="col-fit">{v.driver_id_no || "—"}</td>
                      <td className="col-fit">{v.project_number || "—"}</td>
                      <td>{v.project_location || "—"}</td>
                      <td className="col-fit">
                        {duplicates.card(v.fuel_card_no) ? (
                          <span className="fleet-badge fleet-badge-dup" title="Duplicate Fuel Card No.">
                            {v.fuel_card_no}
                          </span>
                        ) : (
                          v.fuel_card_no || "—"
                        )}
                      </td>
                      <td className="col-fit">{formatLimit(v.fuel_card_limit)}</td>
                      <td className="col-fit">
                        {duplicates.phone(v.phone_number) ? (
                          <span className="fleet-badge fleet-badge-dup" title="Duplicate Phone No.">
                            {v.phone_number}
                          </span>
                        ) : (
                          v.phone_number || "—"
                        )}
                      </td>
                      <td className="col-fit">{formatRent(v)}</td>
                      <td className="col-notes">{v.notes || "—"}</td>
                      <td className="col-fit">
                        <div className="kpi-row-actions">
                          <button
                            aria-label={`View ${v.vehicle_name}`}
                            onClick={() => setDetail(v)}
                          >
                            <Eye size={15} />
                          </button>
                          {admin && (
                            <>
                              <button
                                aria-label={`Edit ${v.vehicle_name}`}
                                onClick={() => openEdit(v)}
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                aria-label={`Delete ${v.vehicle_name}`}
                                onClick={() => setDeleting(v)}
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!filtered.length && (
              <div className="kpi-empty">
                <Car size={32} />
                <h3>
                  {vehicles.length
                    ? "No matching vehicles"
                    : "No vehicles added yet"}
                </h3>
                <p>
                  {admin
                    ? "Click Add Vehicle or Import Excel to register vehicles."
                    : "Vehicle records added by Admin will appear here."}
                </p>
              </div>
            )}

            <footer className="kpi-list-footer">
              <button
                disabled={currentPage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <span>
                Page {currentPage + 1} of {pageCount}
              </span>
              <button
                disabled={currentPage + 1 >= pageCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </footer>
          </section>
        </>
      ) : (
        <>
          <section className="fleet-kpi-grid" aria-label="Fuel cards summary">
            <article className="fleet-kpi-card">
              <div className="fleet-kpi-label">
                <CreditCard size={15} /> Total Fuel Cards
              </div>
              <div className="fleet-kpi-value">
                {formatNumber(cardStats.total)}
              </div>
            </article>
            <article className="fleet-kpi-card">
              <div className="fleet-kpi-label">
                <UserCheck size={15} /> Assigned Cards
              </div>
              <div className="fleet-kpi-value">
                {formatNumber(cardStats.assigned)}
              </div>
            </article>
            <article className="fleet-kpi-card">
              <div className="fleet-kpi-label">
                <Package size={15} /> In Inventory (Unused)
              </div>
              <div className="fleet-kpi-value">
                {formatNumber(cardStats.inventory)}
              </div>
            </article>
            <article className="fleet-kpi-card">
              <div className="fleet-kpi-label">
                <Fuel size={15} /> Total Cards Limit
              </div>
              <div className="fleet-kpi-value">
                {formatNumber(cardStats.totalLimit)}
                <span className="fleet-kpi-unit">SAR</span>
              </div>
            </article>
          </section>

          <section className="fleet-panel">
            <div className="fleet-topbar">
              <div className="fleet-tabs" role="tablist" aria-label="Fleet sections">
                <button
                  type="button"
                  onClick={() => setTab("vehicles")}
                >
                  <Car size={16} />
                  Fleet Registry ({vehicles.length})
                </button>
                <button
                  aria-current="page"
                  type="button"
                  onClick={() => setTab("cards")}
                >
                  <CreditCard size={16} />
                  Fuel Cards ({allFuelCards.length})
                </button>
              </div>
              <div className="fleet-topbar-actions">
                <input
                  type="search"
                  aria-label="Search fuel cards"
                  value={cardSearch}
                  onChange={(e) => {
                    setCardSearch(e.target.value);
                    setCardPage(0);
                  }}
                  placeholder="Search card no, driver, ID, vehicle…"
                />
                <select
                  aria-label="Filter by status"
                  value={cardStatusFilter}
                  onChange={(e) => {
                    setCardStatusFilter(e.target.value);
                    setCardPage(0);
                  }}
                >
                  <option value="">All cards</option>
                  <option value="Assigned">Assigned</option>
                  <option value="Inventory">Inventory (Unused)</option>
                </select>
                <select
                  aria-label="Fuel cards rows per page"
                  value={String(cardPageSize)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCardPageSize(val === "all" ? "all" : Number(val));
                    setCardPage(0);
                  }}
                >
                  <option value="15">Show 15</option>
                  <option value="30">Show 30</option>
                  <option value="50">Show 50</option>
                  <option value="all">Show All</option>
                </select>
                {(cardSearch || cardStatusFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCardSearch("");
                      setCardStatusFilter("");
                      setCardPage(0);
                    }}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void load()}
                  aria-label="Refresh fuel cards"
                >
                  <RefreshCw size={15} />
                </button>
                {admin && (
                  <button
                    type="button"
                    className="fleet-primary-btn"
                    onClick={openNewCard}
                  >
                    <Plus size={16} />
                    Add Fuel Card
                  </button>
                )}
              </div>
            </div>

            <div className="fleet-table-wrap">
              <table className="fleet-table">
                <thead>
                  <tr>
                    <th className="col-fit">#</th>
                    <th className="col-fit">Fuel Card No.</th>
                    <th className="col-fit">Card Limit</th>
                    <th>Assigned To</th>
                    <th className="col-fit">ID Number</th>
                    <th>Vehicle</th>
                    <th className="col-fit">Plate No. (AR)</th>
                    <th className="col-fit">Project No</th>
                    <th>Project Location</th>
                    <th className="col-fit">Status</th>
                    <th>Notes</th>
                    {admin && <th className="col-fit">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {displayCards.map((c, idx) => (
                    <tr key={c.key}>
                      <td className="col-fit" style={{ color: "var(--muted)", fontWeight: 600 }}>
                        {currentCardPage * effectiveCardPageSize + idx + 1}
                      </td>
                      <td className="col-fit">
                        {duplicates.card(c.card_no) ? (
                          <span className="fleet-badge fleet-badge-dup" title="Duplicate Fuel Card No.">
                            {cardOrdinal.get(c.key)
                              ? `${cardOrdinal.get(c.key)} `
                              : ""}
                            {c.card_no}
                          </span>
                        ) : (
                          <strong>
                            {cardOrdinal.get(c.key)
                              ? `${cardOrdinal.get(c.key)} `
                              : ""}
                            {c.card_no}
                          </strong>
                        )}
                      </td>
                      <td className="col-fit">{formatLimit(c.card_limit)}</td>
                      <td>{c.assigned_to}</td>
                      <td className="col-fit">{c.assigned_id_no || "—"}</td>
                      <td>
                        {c.vehicle_name || "—"}
                        {c.source === "vehicle" &&
                          vehicleOrdinal.get(c.key.slice(2)) && (
                            <span
                              style={{
                                marginLeft: 6,
                                padding: "1px 7px",
                                borderRadius: 999,
                                background: "#fef3c7",
                                color: "#92400e",
                                border: "1px solid #f59e0b",
                                fontSize: "11px",
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {vehicleOrdinal.get(c.key.slice(2))}
                            </span>
                          )}
                      </td>
                      <td className="col-fit" dir="auto">
                        {duplicates.plate(c.plate_number) ? (
                          <span className="fleet-badge fleet-badge-dup" title="Duplicate Plate No.">
                            {c.plate_number}
                          </span>
                        ) : (
                          c.plate_number || "—"
                        )}
                      </td>
                      <td className="col-fit">{c.project_number || "—"}</td>
                      <td>{c.project_location || "—"}</td>
                      <td className="col-fit">
                        <span
                          className={
                            c.status === "Inventory"
                              ? "fleet-badge fleet-badge-inventory"
                              : "fleet-badge fleet-badge-assigned"
                          }
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="col-notes">{c.notes || "—"}</td>
                      {admin && (
                        <td className="col-fit">
                          {c.source === "standalone" && c.rawCard ? (
                            <div className="kpi-row-actions">
                              <button
                                aria-label={`Edit card ${c.card_no}`}
                                onClick={() => openEditCard(c.rawCard!)}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                aria-label={`Delete card ${c.card_no}`}
                                onClick={() => setDeletingCard(c.rawCard!)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ) : (
                            <small style={{ color: "var(--muted)" }}>
                              Via vehicle
                            </small>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!filteredCards.length && (
              <div className="kpi-empty">
                <CreditCard size={32} />
                <h3>No fuel cards found</h3>
                <p>
                  {admin
                    ? "Click Add Fuel Card to add unused cards in Inventory."
                    : "Fuel cards assigned to vehicles or in inventory will appear here."}
                </p>
              </div>
            )}

            <footer className="kpi-list-footer">
              <button
                disabled={currentCardPage === 0}
                onClick={() => setCardPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <span>
                Page {currentCardPage + 1} of {cardPageCount}
              </span>
              <button
                disabled={currentCardPage + 1 >= cardPageCount}
                onClick={() => setCardPage((p) => p + 1)}
              >
                Next
              </button>
            </footer>
          </section>
        </>
      )}

      {editing && (
        <Modal
          title={editing === "new" ? "Add Vehicle" : "Edit Vehicle"}
          wide
          onClose={() => !busy && setEditing(null)}
        >
          <form onSubmit={saveVehicle}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "12px",
              }}
            >
              <label>
                Name of Vehicle *
                <input
                  required
                  value={form.vehicle_name}
                  onChange={(e) =>
                    setForm({ ...form, vehicle_name: e.target.value })
                  }
                  placeholder="e.g. Toyota Hilux"
                />
              </label>
              <label>
                Model Year
                <input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="e.g. 2024"
                />
              </label>
              <label>
                Plate No. (AR) *
                <input
                  required
                  dir="auto"
                  value={form.plate_number}
                  onChange={(e) =>
                    setForm({ ...form, plate_number: e.target.value })
                  }
                  placeholder="e.g. أ ب ج 1234"
                />
              </label>
              <label>
                Fuel Type
                <select
                  value={form.fuel_type || "N/A"}
                  onChange={(e) =>
                    setForm({ ...form, fuel_type: e.target.value })
                  }
                >
                  <option value="N/A">N/A</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Petrol">Petrol</option>
                </select>
              </label>
              <label>
                Gear
                <select
                  value={form.gear}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gear: e.target.value as "" | "Manual" | "Automatic",
                    })
                  }
                >
                  <option value="">Select…</option>
                  <option value="Manual">Manual</option>
                  <option value="Automatic">Automatic</option>
                </select>
              </label>
              <label>
                Drive Option
                <select
                  value={form.drive_option}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      drive_option: e.target.value as
                        | ""
                        | "2 Wheels Drive"
                        | "4 Wheels Drive",
                    })
                  }
                >
                  <option value="">Select…</option>
                  <option value="2 Wheels Drive">2 Wheels Drive</option>
                  <option value="4 Wheels Drive">4 Wheels Drive</option>
                </select>
              </label>
              <label>
                Status
                <select
                  value={form.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as
                      | "Active"
                      | "Non-Active";
                    setForm({
                      ...form,
                      status: nextStatus,
                      ...(nextStatus === "Non-Active"
                        ? {
                            driver_name: "",
                            driver_id_no: "",
                            fuel_card_no: "",
                            fuel_card_limit: "",
                            phone_number: "",
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="Active">Active (Driver Assigned)</option>
                  <option value="Non-Active">Non-Active (No Driver)</option>
                </select>
              </label>
              <label>
                Owner
                <input
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  placeholder="Company or rental owner"
                />
              </label>
              <label>
                Monthly Rent
                <select
                  value={form.monthly_rent_type}
                  onChange={(e) => {
                    const nextType = e.target.value as "N/A" | "amount";
                    setForm({
                      ...form,
                      monthly_rent_type: nextType,
                      monthly_rent: nextType === "N/A" ? "" : form.monthly_rent,
                    });
                  }}
                >
                  <option value="N/A">N/A</option>
                  <option value="amount">Monthly Amount (SAR)</option>
                </select>
              </label>
              {form.monthly_rent_type === "amount" && (
                <label>
                  Monthly Rent Amount (SAR) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.monthly_rent}
                    onChange={(e) =>
                      setForm({ ...form, monthly_rent: e.target.value })
                    }
                    placeholder="e.g. 3500"
                  />
                </label>
              )}
              {form.status === "Active" && (
                <>
                  <label>
                    Driver&apos;s Name
                    <input
                      value={form.driver_name}
                      onChange={(e) =>
                        setForm({ ...form, driver_name: e.target.value })
                      }
                      placeholder="Full name"
                    />
                  </label>
                  <label>
                    Driver&apos;s ID No
                    <input
                      value={form.driver_id_no}
                      onChange={(e) => {
                        const val = e.target.value;
                        const hrMatch = hrEmployees.find(
                          (emp) => emp.iqama_number.trim() === val.trim(),
                        );
                        setForm({
                          ...form,
                          driver_id_no: val,
                          ...(hrMatch ? { driver_name: hrMatch.full_name } : {}),
                        });
                      }}
                      placeholder="Iqama / National ID"
                    />
                  </label>
                </>
              )}
              <label>
                Project Number
                <input
                  value={form.project_number}
                  onChange={(e) =>
                    setForm({ ...form, project_number: e.target.value })
                  }
                  placeholder="e.g. S74"
                />
              </label>
              <label>
                Project Location
                <input
                  value={form.project_location}
                  onChange={(e) =>
                    setForm({ ...form, project_location: e.target.value })
                  }
                  placeholder="e.g. AlUla Oasis"
                />
              </label>
              {form.status === "Active" && (
                <>
                  <label>
                    Fuel Card No
                    <input
                      value={form.fuel_card_no}
                      onChange={(e) =>
                        setForm({ ...form, fuel_card_no: e.target.value })
                      }
                      placeholder="Card number"
                    />
                  </label>
                  <label>
                    Card Limit (SAR)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.fuel_card_limit}
                      onChange={(e) =>
                        setForm({ ...form, fuel_card_limit: e.target.value })
                      }
                      placeholder="e.g. 1500 or N/A"
                    />
                  </label>
                  <label>
                    Phone Number
                    <input
                      type="tel"
                      value={form.phone_number}
                      onChange={(e) =>
                        setForm({ ...form, phone_number: e.target.value })
                      }
                      placeholder="e.g. 05XXXXXXXX"
                    />
                  </label>
                </>
              )}
            </div>
            {editing !== "new" &&
              form.status === "Non-Active" &&
              normDup(editing.fuel_card_no) && (
                <p className="notice" role="status" style={{ marginTop: "12px" }}>
                  Fuel card <strong>{editing.fuel_card_no.trim()}</strong> will
                  not be deleted — it will be saved in the Fuel Cards tab as
                  Inactive / Inventory.
                </p>
              )}
            <label>
              Notes
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Additional vehicle notes, maintenance status, etc."
              />
            </label>
            {formError && (
              <p className="notice error" role="alert">
                {formError}
              </p>
            )}
            <div className="form-footer">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy
                  ? "Saving…"
                  : editing === "new"
                    ? "Add Vehicle"
                    : "Save Changes"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {editingCard && (
        <Modal
          title={editingCard === "new" ? "Add Fuel Card" : "Edit Fuel Card"}
          onClose={() => !busy && setEditingCard(null)}
        >
          <form onSubmit={saveCard}>
            <label>
              Fuel Card No. *
              <input
                required
                value={cardForm.card_no}
                onChange={(e) =>
                  setCardForm({ ...cardForm, card_no: e.target.value })
                }
                placeholder="Enter fuel card number"
              />
            </label>
            <label>
              Card Limit (SAR)
              <input
                type="text"
                inputMode="decimal"
                value={cardForm.card_limit}
                onChange={(e) =>
                  setCardForm({ ...cardForm, card_limit: e.target.value })
                }
                placeholder="e.g. 1500 or N/A"
              />
            </label>
            <label>
              Assigned To
              <select
                value={
                  cardForm.assign_mode === "Not Assigned"
                    ? "__not_assigned__"
                    : cardForm.assign_mode === "Other"
                      ? "__other__"
                      : cardForm.selected_driver
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__not_assigned__") {
                    setCardForm({
                      ...cardForm,
                      assign_mode: "Not Assigned",
                      selected_driver: "",
                      driver_name: "",
                      assigned_id_no: "",
                    });
                  } else if (val === "__other__") {
                    setCardForm({
                      ...cardForm,
                      assign_mode: "Other",
                      selected_driver: "",
                    });
                  } else {
                    const match = driverDirectory.find((d) => d.name === val);
                    setCardForm({
                      ...cardForm,
                      assign_mode: "Driver",
                      selected_driver: val,
                      driver_name: val,
                      assigned_id_no: match?.idNo || "",
                    });
                  }
                }}
              >
                <option value="__not_assigned__">
                  Not Assigned (Inventory)
                </option>
                {driverDirectory.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                    {d.idNo ? ` (${d.idNo})` : ""}
                    {d.vehicleName
                      ? ` — ${d.vehicleName}${d.plateNumber ? ` [${d.plateNumber}]` : ""}`
                      : ""}
                  </option>
                ))}
                <option value="__other__">Other Driver (Enter Name)…</option>
              </select>
            </label>
            {cardForm.assign_mode === "Other" && (
              <label>
                Driver Name *
                <input
                  required
                  value={cardForm.driver_name}
                  onChange={(e) =>
                    setCardForm({ ...cardForm, driver_name: e.target.value })
                  }
                  placeholder="Driver full name"
                />
              </label>
            )}
            {cardForm.assign_mode !== "Not Assigned" && (
              <label>
                Driver ID Number
                <input
                  value={cardForm.assigned_id_no}
                  onChange={(e) => {
                    const val = e.target.value;
                    const hrMatch = hrEmployees.find(
                      (emp) => emp.iqama_number.trim() === val.trim(),
                    );
                    setCardForm({
                      ...cardForm,
                      assigned_id_no: val,
                      ...(hrMatch ? { driver_name: hrMatch.full_name } : {}),
                    });
                  }}
                  placeholder="Iqama / National ID"
                />
              </label>
            )}
            {cardForm.assign_mode !== "Not Assigned" && matchedDriverVehicle && (
              <div
                className={
                  normDup(matchedDriverVehicle.fuel_card_no) &&
                  normDup(matchedDriverVehicle.fuel_card_no) !==
                    normDup(cardForm.card_no)
                    ? "notice error"
                    : "notice"
                }
                role="status"
                style={{ marginTop: "8px", display: "block" }}
              >
                <div>
                  <strong>Assigned Vehicle Found:</strong>{" "}
                  {matchedDriverVehicle.vehicle_name} (
                  {matchedDriverVehicle.plate_number})
                </div>
                <div style={{ fontSize: "0.9em", marginTop: "2px" }}>
                  Driver: {matchedDriverVehicle.driver_name || "—"}
                  {matchedDriverVehicle.driver_id_no
                    ? ` · ID: ${matchedDriverVehicle.driver_id_no}`
                    : ""}
                  {matchedDriverVehicle.project_number ||
                  matchedDriverVehicle.project_location
                    ? ` · Project: ${[matchedDriverVehicle.project_number, matchedDriverVehicle.project_location].filter(Boolean).join(" — ")}`
                    : ""}
                </div>
                {normDup(matchedDriverVehicle.fuel_card_no) &&
                normDup(matchedDriverVehicle.fuel_card_no) !==
                  normDup(cardForm.card_no) ? (
                  <div style={{ fontSize: "0.9em", marginTop: "4px" }}>
                    This vehicle already has fuel card{" "}
                    <strong>{matchedDriverVehicle.fuel_card_no}</strong>.
                  </div>
                ) : (
                  <div style={{ fontSize: "0.9em", marginTop: "4px" }}>
                    This card will be attached directly to the driver and their
                    vehicle (not standalone).
                  </div>
                )}
              </div>
            )}
            {cardForm.assign_mode === "Other" &&
              cardForm.driver_name.trim() &&
              !matchedDriverVehicle && (
                <p
                  className="notice"
                  role="status"
                  style={{ marginTop: "8px" }}
                >
                  No active vehicle is assigned to this driver — this card will
                  be saved as a standalone card.
                </p>
              )}
            <label>
              Notes
              <textarea
                value={cardForm.notes}
                onChange={(e) =>
                  setCardForm({ ...cardForm, notes: e.target.value })
                }
                placeholder="Optional notes"
              />
            </label>
            {cardFormError && (
              <p className="notice error" role="alert">
                {cardFormError}
              </p>
            )}
            <div className="form-footer">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setEditingCard(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy
                  ? "Saving…"
                  : editingCard === "new"
                    ? "Add Fuel Card"
                    : "Save Changes"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal
          title={detail.vehicle_name}
          wide
          onClose={() => setDetail(null)}
        >
          <div className="kpi-detail-meta">
            <strong dir="auto">{detail.plate_number}</strong>
            {detail.model && <span>{detail.model}</span>}
            <span>{detail.fuel_type || "N/A"}</span>
            {detail.gear && <span>{detail.gear}</span>}
            {detail.drive_option && <span>{detail.drive_option}</span>}
            <span>{detail.status || "Active"}</span>
          </div>
          <dl className="kpi-detail-grid">
            <div>
              <dt>Name of Vehicle</dt>
              <dd>{detail.vehicle_name}</dd>
            </div>
            <div>
              <dt>Model Year</dt>
              <dd>{detail.model || "—"}</dd>
            </div>
            <div>
              <dt>Plate No. (AR)</dt>
              <dd dir="auto">{detail.plate_number}</dd>
            </div>
            <div>
              <dt>Fuel Type</dt>
              <dd>{detail.fuel_type || "N/A"}</dd>
            </div>
            <div>
              <dt>Gear</dt>
              <dd>{detail.gear || "—"}</dd>
            </div>
            <div>
              <dt>Drive Option</dt>
              <dd>{detail.drive_option || "—"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{detail.status || "Active"}</dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>{detail.owner || "—"}</dd>
            </div>
            <div>
              <dt>Monthly Rent</dt>
              <dd>{formatRent(detail)}</dd>
            </div>
            <div>
              <dt>Driver&apos;s Name</dt>
              <dd>{detail.driver_name || "—"}</dd>
            </div>
            <div>
              <dt>Driver&apos;s ID No</dt>
              <dd>{detail.driver_id_no || "—"}</dd>
            </div>
            <div>
              <dt>Project Number</dt>
              <dd>{detail.project_number || "—"}</dd>
            </div>
            <div>
              <dt>Project Location</dt>
              <dd>{detail.project_location || "—"}</dd>
            </div>
            <div>
              <dt>Fuel Card No</dt>
              <dd>{detail.fuel_card_no || "—"}</dd>
            </div>
            <div>
              <dt>Card Limit (SAR)</dt>
              <dd>{formatLimit(detail.fuel_card_limit)}</dd>
            </div>
            <div>
              <dt>Phone Number</dt>
              <dd>{detail.phone_number || "—"}</dd>
            </div>
          </dl>
          <p>{detail.notes || "No notes."}</p>
          <p className="muted">
            Created: {detail.created_at}
            <br />
            Last updated: {detail.updated_at}
          </p>
          {admin && (
            <Button
              onClick={() => {
                openEdit(detail);
                setDetail(null);
              }}
            >
              Edit vehicle
            </Button>
          )}
        </Modal>
      )}

      {deleting && (
        <Modal
          title="Delete vehicle record?"
          onClose={() => !busy && setDeleting(null)}
        >
          <p>
            Remove <strong>{deleting.vehicle_name}</strong> (
            {deleting.plate_number}) from Vehicles Management?
          </p>
          <div className="form-footer">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void confirmDelete()}
            >
              {busy ? "Deleting…" : "Delete vehicle"}
            </Button>
          </div>
        </Modal>
      )}

      {deletingCard && (
        <Modal
          title="Delete fuel card?"
          onClose={() => !busy && setDeletingCard(null)}
        >
          <p>
            Remove fuel card <strong>{deletingCard.card_no}</strong> (
            {deletingCard.assigned_to})?
          </p>
          <div className="form-footer">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setDeletingCard(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void confirmDeleteCard()}
            >
              {busy ? "Deleting…" : "Delete card"}
            </Button>
          </div>
        </Modal>
      )}

      <footer className="kpi-app-footer">
        ©AbdulRehman Ejaz - ADVACON Co. Ltd.®
      </footer>
    </LgShell>
    </SessionGuard>
  );
}
