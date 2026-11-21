import { UserInputError } from "./errors";

/** Account forms accept Indian national numbers or an explicit international prefix. */
export function accountPhone(value: string): string {
  const compact = value.trim().replace(/[\s().-]/g, "");
  if (/^[1-9]\d{9}$/.test(compact)) return `+91${compact}`;
  if (/^(?:\+)?91[1-9]\d{9}$/.test(compact))
    return `+${compact.replace(/^\+/, "")}`;
  if (!compact.startsWith("+91") && /^\+[1-9]\d{7,14}$/.test(compact))
    return compact;
  throw new UserInputError(
    "Enter your 10-digit phone number, or include the country code, such as +91.",
  );
}
