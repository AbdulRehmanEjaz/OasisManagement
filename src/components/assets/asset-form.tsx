"use client";
import { useState } from "react";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  getSpecMode,
  serialFieldLabel,
  type AssetCategory,
  type AssetEmployee,
  type AssetFormValues,
  type AssetStatus,
} from "@/lib/assets/helpers";

export default function AssetForm({
  mode,
  initial,
  employees,
  busy,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  initial: AssetFormValues;
  employees: AssetEmployee[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: AssetFormValues) => void;
}) {
  const [form, setForm] = useState<AssetFormValues>(initial);
  const specMode = getSpecMode(form.category);
  const isNonActive = form.status === "Non-Active";
  const matchedEmployee = form.iqama_number.trim()
    ? employees.find(
        (e) => e.iqama_number.trim() === form.iqama_number.trim(),
      ) || null
    : null;

  function update<K extends keyof AssetFormValues>(
    key: K,
    val: AssetFormValues[K],
  ) {
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === "status" && val === "Non-Active") {
        next.assigned_to = "";
        next.iqama_number = "";
        next.position = "";
      }
      if (key === "iqama_number") {
        const clean = String(val).trim();
        const found = employees.find((e) => e.iqama_number.trim() === clean);
        if (found) {
          next.assigned_to = found.full_name;
          next.position = found.position;
          if (!next.site.trim() && found.site.trim()) {
            next.site = found.site;
          }
        }
      }
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit(form);
  }

  return (
    <div className="ast-form-card">
      <button
        type="button"
        onClick={onCancel}
        style={{
          background: "transparent",
          color: "var(--muted)",
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 13,
          fontWeight: 600,
          marginBottom: 14,
          padding: 0,
        }}
      >
        <ArrowLeft size={16} /> Back to Assets
      </button>

      <div className="ast-card">
        <div className="ast-header" style={{ marginBottom: 18 }}>
          <div>
            <h1>{mode === "create" ? "Add New Asset" : "Edit Asset"}</h1>
            <p>
              {mode === "create"
                ? "Register a new IT hardware or office asset."
                : `Updating ${initial.asset_id}`}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ast-form-grid">
            <label className="ast-form-full">
              Asset Name *
              <input
                type="text"
                required
                placeholder="e.g. Dell Latitude 5540"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
              />
            </label>

            <label>
              Asset ID
              <input
                type="text"
                placeholder="ADV-AST-001"
                value={form.asset_id}
                onChange={(e) => update("asset_id", e.target.value)}
              />
            </label>

            <label>
              Category
              <select
                value={form.category}
                onChange={(e) =>
                  update("category", e.target.value as AssetCategory)
                }
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Site
              <input
                type="text"
                placeholder="e.g. HQ / AlUla Oasis / Warehouse"
                value={form.site}
                onChange={(e) => update("site", e.target.value)}
              />
            </label>

            <label>
              Status
              <select
                value={form.status}
                onChange={(e) =>
                  update("status", e.target.value as AssetStatus)
                }
              >
                {ASSET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            {!isNonActive && (
              <>
                <label>
                  Iqama No.
                  <input
                    type="text"
                    placeholder="Type Iqama No. to auto-fill Name & Position"
                    value={form.iqama_number}
                    onChange={(e) => update("iqama_number", e.target.value)}
                  />
                  {matchedEmployee && (
                    <small
                      style={{
                        color: "var(--teal)",
                        fontWeight: 600,
                        marginTop: 4,
                      }}
                    >
                      Matched HR: {matchedEmployee.full_name}
                      {matchedEmployee.position
                        ? ` · ${matchedEmployee.position}`
                        : ""}
                    </small>
                  )}
                </label>

                <label>
                  Assigned To
                  <input
                    type="text"
                    placeholder="Auto-filled from HR or enter name"
                    value={form.assigned_to}
                    onChange={(e) => update("assigned_to", e.target.value)}
                  />
                </label>

                <label className="ast-form-full">
                  Position
                  <input
                    type="text"
                    placeholder="Auto-filled from HR or enter position"
                    value={form.position}
                    onChange={(e) => update("position", e.target.value)}
                  />
                </label>
              </>
            )}

            <label className="ast-form-full">
              {serialFieldLabel(form.category)}
              <input
                type="text"
                placeholder={
                  form.category === "Tablet"
                    ? "Enter tablet IMEI"
                    : "Enter serial number"
                }
                value={form.serial_number}
                onChange={(e) => update("serial_number", e.target.value)}
              />
            </label>
          </div>

          {specMode === "system" && (
            <div className="ast-spec-block">
              <div className="ast-card-title">System Specs</div>
              <div className="ast-form-grid">
                <label>
                  CPU
                  <input
                    type="text"
                    placeholder="e.g. Intel Core i7-1365U"
                    value={form.cpu}
                    onChange={(e) => update("cpu", e.target.value)}
                  />
                </label>
                <label>
                  RAM
                  <input
                    type="text"
                    placeholder="e.g. 16 GB"
                    value={form.ram}
                    onChange={(e) => update("ram", e.target.value)}
                  />
                </label>
                <label>
                  Storage
                  <input
                    type="text"
                    placeholder="e.g. 512 GB NVMe"
                    value={form.storage}
                    onChange={(e) => update("storage", e.target.value)}
                  />
                </label>
                <label>
                  GPU
                  <input
                    type="text"
                    placeholder="e.g. Intel Iris Xe / RTX 4060"
                    value={form.gpu}
                    onChange={(e) => update("gpu", e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}

          {specMode === "tablet" && (
            <div className="ast-spec-block">
              <div className="ast-card-title">Tablet Specs</div>
              <div className="ast-form-grid">
                <label>
                  Processor
                  <input
                    type="text"
                    placeholder="e.g. Apple M2 / Snapdragon"
                    value={form.cpu}
                    onChange={(e) => update("cpu", e.target.value)}
                  />
                </label>
                <label>
                  RAM
                  <input
                    type="text"
                    placeholder="e.g. 8 GB"
                    value={form.ram}
                    onChange={(e) => update("ram", e.target.value)}
                  />
                </label>
                <label>
                  Storage
                  <input
                    type="text"
                    placeholder="e.g. 256 GB"
                    value={form.storage}
                    onChange={(e) => update("storage", e.target.value)}
                  />
                </label>
                <label>
                  Size
                  <input
                    type="text"
                    placeholder='e.g. 11"'
                    value={form.display_size}
                    onChange={(e) => update("display_size", e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}

          {specMode === "display" && (
            <div className="ast-spec-block">
              <div className="ast-card-title">Display Specs</div>
              <div className="ast-form-grid">
                <label>
                  Refresh Rate
                  <input
                    type="text"
                    placeholder="e.g. 144 Hz"
                    value={form.refresh_rate}
                    onChange={(e) => update("refresh_rate", e.target.value)}
                  />
                </label>
                <label>
                  Size
                  <input
                    type="text"
                    placeholder='e.g. 27"'
                    value={form.display_size}
                    onChange={(e) => update("display_size", e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}

          <div className="ast-spec-block">
            <label>
              Notes
              <textarea
                placeholder="Condition, warranty, accessories included, or remarks..."
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
              />
            </label>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              marginTop: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={17} className="animate-spin" /> Saving…
                </>
              ) : (
                <>
                  <Save size={17} />
                  {mode === "create" ? "Create Asset" : "Save Changes"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
