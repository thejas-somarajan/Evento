"use client";
import { useEffect, useRef } from "react";
import { Button } from "./ui";

/** Native modal top layer keeps the underlying access editor inert. */
export function AccessConfirmation({
  employee,
  labels,
  reset,
  onCancel,
  onConfirm,
}: {
  employee: string;
  labels: string[];
  reset?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-access-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
      className="m-auto max-h-[85dvh] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-ink shadow-xl backdrop:bg-ink/40"
    >
      <h2 id="confirm-access-title" className="text-lg font-semibold">
        {reset ? "Restore role defaults?" : "Confirm expanded access"}
      </h2>
      <p className="mt-3 text-sm">
        {reset
          ? `Remove all custom permissions and schedules for ${employee}? Their official role defaults will apply.`
          : `Give ${employee} the following access? This can expose company information or allow important changes.`}
      </p>
      {!!labels.length && (
        <ul className="my-4 list-disc space-y-2 pl-5 text-sm">
          {labels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      )}
      <p className="my-4 text-xs text-muted">
        This updates your draft only. Save access to apply the changes.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onConfirm}>
          {reset ? "Restore defaults" : "Enable access"}
        </Button>
      </div>
    </dialog>
  );
}
