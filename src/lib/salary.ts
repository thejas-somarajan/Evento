import type { Schema } from "./api/types";
import { UserInputError } from "./errors";
import { validMonth } from "./time";

export function salaryAdvanceInput(input: {
  amount: string;
  payrollMonth: string;
  reason: string;
}): Schema<"SalaryAdvanceInput"> {
  const amount = input.amount.trim();
  const invalidAmount = () =>
    new UserInputError(
      "Enter a positive advance amount with up to two decimal places.",
    );
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) throw invalidAmount();
  const [rupees, fraction = ""] = amount.split(".");
  const exactPaise = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (exactPaise <= 0n || exactPaise > BigInt(Number.MAX_SAFE_INTEGER))
    throw invalidAmount();
  const amountPaise = Number(exactPaise);
  if (!validMonth(input.payrollMonth))
    throw new UserInputError("Choose a valid salary month.");
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000)
    throw new UserInputError("Enter a reason of up to 1,000 characters.");
  return { amountPaise, payrollMonth: input.payrollMonth, reason };
}

/** Published staging contract verified on 26 November 2026. */
export type SalaryAdvance = Schema<"SalaryAdvance">;
/** Published personal payroll response, including optional scoped payment history. */
export type MyPayroll = Schema<"MyPayroll">;
export type SalaryAlert = Schema<"AlertView">;
