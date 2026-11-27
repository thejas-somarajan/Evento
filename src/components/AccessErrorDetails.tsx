"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import {
  diagnosticReport,
  diagnosticSummary,
  redactDiagnosticText,
} from "@/lib/errorDiagnostics";
import type { PermissionOverride } from "@/lib/permissions";
import { Button } from "./ui";

type Context = {
  employeeId?: string;
  revision?: string;
  overrides?: PermissionOverride[];
  operation?: string;
};
export function AccessErrorDetails({
  error,
  context,
}: {
  error: unknown;
  context?: Context;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="min-w-0 space-y-2 rounded-2xl border border-danger/25 bg-danger-soft p-3 text-danger"
      role="alert"
    >
      <p className="break-words text-sm font-semibold">
        {diagnosticSummary(error)}
      </p>
      <p className="text-xs">
        {context?.operation === "Save employee access"
          ? "Your choices are kept. "
          : ""}
        Open error details to identify the failing request.
      </p>
      <p className="break-all text-xs">
        Reference:{" "}
        {error instanceof ApiError
          ? error.requestId || `${error.code} (HTTP ${error.status})`
          : "Client error"}
      </p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        View error details
      </Button>
      {open && (
        <DiagnosticDialog
          error={error}
          context={context}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
function DiagnosticDialog({
  error,
  context,
  onClose,
}: {
  error: unknown;
  context?: Context;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const report = useMemo(
    () => diagnosticReport(error, context),
    [error, context],
  );
  const reportText = JSON.stringify(report, null, 2);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const message =
    typeof report.message === "string"
      ? report.message
      : "No error message was supplied.";
  return (
    <dialog
      ref={dialog}
      aria-labelledby="access-error-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
      className="m-auto max-h-[88dvh] w-[calc(100%-24px)] max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 text-ink shadow-xl backdrop:bg-ink/40 sm:p-6"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 id="access-error-title" className="text-lg font-semibold">
          Access error details
        </h2>
        <Button variant="secondary" onClick={onClose}>
          Close details
        </Button>
      </header>
      <p className="mt-4 rounded-xl bg-danger-soft p-3 text-sm font-semibold text-danger">
        {diagnosticSummary(error)}
      </p>
      <h3 className="mt-4 text-sm font-semibold">
        {report.source === "response" ? "Backend message" : "Error message"}
      </h3>
      <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-paper p-3 text-sm">
        {redactDiagnosticText(message)}
      </p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {[
          [
            "Request",
            `${report.method || "Unknown method"} ${report.endpoint || "Endpoint unavailable"}`,
          ],
          [
            "HTTP response",
            report.httpStatus === null
              ? "No HTTP response recorded"
              : String(report.httpStatus),
          ],
          ["Error code", report.code],
          ["Request ID", report.requestId || "Not supplied by the server"],
          ["Source", report.source],
          ["Time (UTC)", report.occurredAt || "Not recorded"],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <dt className="text-xs text-muted">{String(label)}</dt>
            <dd className="break-all">{String(value)}</dd>
          </div>
        ))}
      </dl>
      {report.source === "response" && Number(report.httpStatus) >= 500 && (
        <p className="mt-4 text-sm text-muted">
          If the backend message is generic, the backend team must look up this
          request ID in its logs. The browser cannot reveal an internal server
          exception that was not returned.
        </p>
      )}
      {!!report.validationIssues && (
        <section className="mt-4">
          <h3 className="text-sm font-semibold">Response / transport checks</h3>
          <pre className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-paper p-3 text-xs">
            {JSON.stringify(report.validationIssues, null, 2)}
          </pre>
        </section>
      )}
      {error instanceof ApiError &&
        Object.keys(error.fields || {}).length > 0 && (
          <section className="mt-4">
            <h3 className="text-sm font-semibold">Backend field errors</h3>
            <pre className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-paper p-3 text-xs">
              {JSON.stringify(report.fields, null, 2)}
            </pre>
          </section>
        )}
      {!!report.responsePreview && (
        <section className="mt-4">
          <h3 className="text-sm font-semibold">
            Response preview (text only)
          </h3>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-paper p-3 text-xs">
            {String(report.responsePreview)}
          </pre>
        </section>
      )}
      <label
        className="mt-4 block text-sm font-semibold"
        htmlFor="access-error-report"
      >
        Diagnostic report
      </label>
      <textarea
        ref={textArea}
        id="access-error-report"
        readOnly
        value={reportText}
        rows={8}
        className="mt-2 w-full rounded-xl border border-control-line p-3 font-mono text-xs"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="ui-action bg-ink px-5 text-white"
          onClick={async () => {
            try {
              if (!navigator.clipboard?.writeText)
                throw new Error("Clipboard unavailable");
              await navigator.clipboard.writeText(reportText);
              setCopyStatus("Diagnostics copied.");
            } catch {
              textArea.current?.focus();
              textArea.current?.select();
              setCopyStatus(
                "Automatic copying is unavailable. The report is selected; copy it manually.",
              );
            }
          }}
        >
          Copy diagnostics
        </button>
        <p role="status" className="text-xs text-muted">
          {copyStatus}
        </p>
      </div>
    </dialog>
  );
}
