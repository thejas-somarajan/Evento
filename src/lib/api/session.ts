import type { Session } from "./types";
export function destination(session: Session | null | undefined) {
  return !session || session.user.status === "inactive"
    ? "/login"
    : session.user.mustChangePassword
      ? "/change-password"
      : session.user.status === "pending"
        ? "/pending"
        : session.user.role === "worker"
          ? "/today"
          : "/dashboard";
}
