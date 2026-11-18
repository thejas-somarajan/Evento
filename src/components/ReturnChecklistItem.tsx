"use client";

import { useId } from "react";
import { Button, ErrorBox, Field, Input, PhotoPicker } from "@/components/ui";
import type { ChecklistLineInput } from "@/lib/services/checklist";
import { useDb } from "@/lib/store";
import type { BookingItem } from "@/lib/types";

type UnitOutcome = "returned" | "damaged" | "missing";
export interface ReturnDraft {
  checked: boolean;
  damaged: string;
  missing: string;
  damagedOpen: boolean;
  missingOpen: boolean;
  note: string;
  photos: string[];
  photosBusy: boolean;
  units: Record<string, UnitOutcome>;
}

export function createReturnDraft(line: BookingItem): ReturnDraft {
  return {
    checked: false, damaged: "0", missing: "0", damagedOpen: false, missingOpen: false,
    note: "", photos: [], photosBusy: false,
    units: Object.fromEntries(line.unitIds.map((id) => [id, "returned" as const])),
  };
}

export function returnLineInput(line: BookingItem, draft: ReturnDraft): ChecklistLineInput {
  const damagedUnitIds = line.unitIds.filter((id) => draft.units[id] === "damaged");
  const missingUnitIds = line.unitIds.filter((id) => draft.units[id] === "missing");
  const damaged = line.unitIds.length ? damagedUnitIds.length : draft.damaged.trim() ? Number(draft.damaged) : NaN;
  const missing = line.unitIds.length ? missingUnitIds.length : draft.missing.trim() ? Number(draft.missing) : NaN;
  return {
    lineId: line.id, returned: line.qty - damaged - missing, damaged, missing,
    note: damaged + missing > 0 ? draft.note : undefined,
    photos: damaged + missing > 0 ? draft.photos : [],
    damagedUnitIds, missingUnitIds,
  };
}

export function validReturnCounts(input: ChecklistLineInput) {
  return [input.returned, input.damaged, input.missing].every((count) => Number.isSafeInteger(count) && count >= 0);
}

export function ReturnChecklistItem({ line, draft, onChange }: {
  line: BookingItem; draft: ReturnDraft; onChange: (patch: Partial<ReturnDraft>) => void;
}) {
  const db = useDb();
  const id = useId();
  const item = db.stockItems.find((entry) => entry.id === line.stockItemId);
  const name = item?.name ?? "Item";
  const input = returnLineInput(line, draft);
  const valid = validReturnCounts(input);
  const needsEvidence = input.damaged + input.missing > 0;

  function edit(patch: Partial<ReturnDraft>) {
    onChange({ ...patch, checked: false });
  }

  return (
    <li className="px-3 py-3 sm:px-4">
      <div className="flex items-center justify-between gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input type="checkbox" aria-label={`Confirm return of ${name}`} checked={draft.checked}
            onChange={(event) => onChange({ checked: event.target.checked })}
            className="size-5 shrink-0 accent-brand" />
          <span className="min-w-0">
            <span className="block break-words text-sm font-bold">{name}</span>
            <span className="tnum block text-xs text-muted">{line.qty} {item?.unit ?? "items"} sent</span>
          </span>
        </label>
        <div className="flex shrink-0 flex-col gap-0.5 min-[420px]:flex-row min-[420px]:gap-1">
          {(["damaged", "missing"] as const).map((kind) => {
            const expanded = kind === "damaged" ? draft.damagedOpen : draft.missingOpen;
            const count = input[kind];
            return <Button key={kind} variant="ghost" className={`px-2 text-xs ${count > 0 || expanded ? "bg-danger-soft text-danger" : "text-muted"}`}
              aria-label={`${name} ${kind}`} aria-expanded={expanded} aria-controls={`${id}-${kind}`}
              onClick={() => onChange(kind === "damaged" ? { damagedOpen: !expanded } : { missingOpen: !expanded })}>
              {kind === "damaged" ? "Damaged" : "Missing"}{count > 0 ? ` (${count})` : ""}
            </Button>;
          })}
        </div>
      </div>
      {(["damaged", "missing"] as const).map((kind) => {
        const expanded = kind === "damaged" ? draft.damagedOpen : draft.missingOpen;
        if (!expanded) return null;
        const title = kind === "damaged" ? "Damaged" : "Missing";
        return (
          <div key={kind} id={`${id}-${kind}`} className="mt-2 rounded-xl border border-line bg-paper p-3">
            {line.unitIds.length ? (
              <fieldset className="space-y-1">
                <legend className="mb-1 text-sm font-semibold">{title} units</legend>
                {line.unitIds.map((unitId) => {
                  const unit = db.stockUnits.find((entry) => entry.id === unitId);
                  const outcome = draft.units[unitId];
                  const otherOutcome = outcome !== "returned" && outcome !== kind;
                  return (
                    <label key={unitId} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" className="size-5 shrink-0 accent-brand" aria-label={`${unit?.label ?? unitId} ${kind}`}
                        checked={outcome === kind} disabled={otherOutcome}
                        onChange={(event) => edit({ units: { ...draft.units, [unitId]: event.target.checked ? kind : "returned" } })} />
                      <span>{unit?.label ?? unitId}{otherOutcome ? ` · marked ${outcome}` : ""}</span>
                    </label>
                  );
                })}
              </fieldset>
            ) : (
              <Field label={`${title} quantity`}>
                <Input aria-label={`${name} ${kind} quantity`} type="number" inputMode="numeric" min={0} max={line.qty} step={1}
                  value={draft[kind]} onChange={(event) => edit({ [kind]: event.target.value })} />
              </Field>
            )}
          </div>
        );
      })}
      {!valid && <div className="mt-2"><ErrorBox>Enter whole damaged and missing counts totalling no more than {line.qty} sent.</ErrorBox></div>}
      {valid && (needsEvidence || draft.checked) && <p className="tnum mt-2 text-xs text-muted">
        {input.returned} returned{input.damaged > 0 ? ` · ${input.damaged} damaged` : ""}{input.missing > 0 ? ` · ${input.missing} missing` : ""}
      </p>}
      {needsEvidence && (
        <div className="mt-2 space-y-2 rounded-xl bg-paper p-3">
          <p className="text-sm font-semibold">Evidence photo required</p>
          <PhotoPicker value={draft.photos} multiple sampleLabel={`${name} return evidence`}
            onChange={(photos) => edit({ photos })} onBusyChange={(photosBusy) => onChange({ photosBusy })} />
          <Field label="Note (optional)"><Input value={draft.note} onChange={(event) => edit({ note: event.target.value })} /></Field>
        </div>
      )}
    </li>
  );
}
