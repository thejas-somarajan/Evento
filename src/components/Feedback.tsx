"use client";

import { CircleCheck, CircleX } from "lucide-react";
import {
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { errorText } from "@/lib/api/client";

type Notice = { id: number; tone: "success" | "error"; message: string };
type Notify = (tone: Notice["tone"], message: string) => void;
const FeedbackContext = createContext<Notify>(() => {});
const DURATION = 2000;

function Banner({
  notice,
  remove,
}: {
  notice: Notice;
  remove: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => remove(notice.id), DURATION);
    return () => window.clearTimeout(timer);
  }, [notice.id, remove]);
  const success = notice.tone === "success";
  const Icon = success ? CircleCheck : CircleX;
  return (
    <div
      role={success ? "status" : "alert"}
      aria-label={success ? "Operation successful" : "Operation failed"}
      aria-atomic="true"
      data-operation-feedback={notice.tone}
      className={`flex items-start gap-3 rounded-3xl border bg-white p-4 shadow-lg ${success ? "border-ok/30 text-ok" : "border-danger/30 text-danger"}`}
    >
      <Icon size={21} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 break-words text-sm font-medium">
        {notice.message}
      </p>
    </div>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const sequence = useRef(0);
  const notify = useCallback<Notify>((tone, message) => {
    const id = ++sequence.current;
    setNotices((current) => [...current, { id, tone, message }]);
  }, []);
  const remove = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id));
  }, []);

  useEffect(() => {
    // Native validation can emit one event per invalid field. Announce the attempt once.
    let invalidAttempt = false;
    let timer: ReturnType<typeof setTimeout>;
    const invalid = () => {
      if (invalidAttempt) return;
      invalidAttempt = true;
      notify("error", "Please check the highlighted fields and try again.");
      timer = setTimeout(() => {
        invalidAttempt = false;
      }, 0);
    };
    window.addEventListener("invalid", invalid, true);
    return () => {
      window.removeEventListener("invalid", invalid, true);
      clearTimeout(timer);
    };
  }, [notify]);

  return (
    <FeedbackContext.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[100] flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-96">
        {notices.map((notice) => (
          <Banner key={notice.id} notice={notice} remove={remove} />
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export const useFeedback = () => useContext(FeedbackContext);

/** A logical action owns one result, even when it contains uploads and multiple requests. */
export function useOperation() {
  const notify = useFeedback();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run<T>(task: () => Promise<T>, success: string) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      const result = await task();
      // React Query refresh/pagination promises resolve with their error state.
      if (
        result &&
        typeof result === "object" &&
        "isError" in result &&
        result.isError &&
        "error" in result
      )
        throw result.error;
      notify("success", success);
      return result;
    } catch (error) {
      notify("error", errorText(error));
      throw error;
    } finally {
      lock.current = false;
      if (mounted.current) setPending(false);
    }
  }
  return { run, pending, isRunning: () => lock.current };
}

export function operationLabel(action: ReactNode): string {
  if (typeof action === "string" || typeof action === "number")
    return String(action);
  if (Array.isArray(action))
    return action.map(operationLabel).join("").replace(/\s+/g, " ").trim();
  if (isValidElement<{ children?: ReactNode }>(action))
    return operationLabel(action.props.children);
  return "";
}

export function successMessage(children: ReactNode): string {
  const action = operationLabel(children);
  const messages: Record<string, string> = {
    "Log in": "You’re logged in.",
    "Log out": "You’re logged out.",
    "Sign up": "Your signup request was sent.",
    "Change password": "Your password was updated.",
    "Check approval": "Approval status checked.",
    "Try again": "Information refreshed.",
    "Load more": "More results loaded.",
    "Copy link": "Link copied.",
    "Copy message": "Message copied.",
    "Check in": "You’re checked in.",
    "Check out": "You’re checked out.",
    "Confirm booking": "Booking confirmed.",
    "Cancel booking": "Booking cancelled.",
    "Archive booking": "Booking archived.",
    "Save booking": "Booking saved.",
    "Save changes": "Changes saved.",
    "Retire item": "Item retired.",
    "Restore item": "Item restored.",
    "Upload photos": "Photos uploaded.",
    "Add photos": "Photos added.",
    Remove: "Removed successfully.",
    "Publish selected": "Gallery published.",
    "Publish all": "Gallery published.",
    "Rotate link": "A new gallery link is ready.",
    "Revoke link": "Gallery link turned off.",
    "Save allocation": "Stock allocation saved.",
    "Submit return checklist": "Returns recorded.",
    "Assign or update staff": "Staff assignment saved.",
    "Assign task": "Task assigned.",
    "Request leave": "Leave request sent.",
    "Request cash": "Cash request sent.",
    "Issue cash": "Cash issue recorded.",
    "Submit for review": "Submitted for review.",
    "Approve settlement": "Settlement approved.",
    "Reopen settlement": "Settlement reopened.",
    "Add vehicle": "Vehicle added.",
    "Set salary rate": "Salary rate saved.",
    "Delete entry": "Entry deleted.",
    Dismiss: "Alert dismissed.",
  };
  return typeof action === "string" && typeof messages[action] === "string"
    ? messages[action]
    : "Changes saved.";
}

export function pendingMessage(children: ReactNode): string {
  const action = operationLabel(children);
  if (action === "Log in") return "Logging in…";
  if (action === "Log out") return "Signing out…";
  if (action === "Upload photos" || action === "Add photos")
    return "Uploading…";
  if (action === "Copy link" || action === "Copy message") return "Copying…";
  if (action === "Load more" || action === "Try again") return "Loading…";
  if (action === "Check approval") return "Checking…";
  return "Saving…";
}
