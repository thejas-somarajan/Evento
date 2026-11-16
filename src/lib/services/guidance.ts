// Tells Owner and Manager what a booking needs next, following key flows 10.1 to 10.3.
import type { Booking, Db } from "../types";
import { reservationWindow } from "./availability";

export interface NextStep {
  title: string; body: string; state: "todo" | "done" | "stopped";
  label?: string; tab?: "stock" | "staff" | "money" | "checklist"; confirm?: boolean;
}

export function nextStepFor(db: Db, b: Booking, now = new Date()): NextStep {
  const lines = db.bookingItems.filter((l) => l.bookingId === b.id);
  const staff = db.bookingStaff.filter((s) => s.bookingId === b.id);
  const started = +new Date(b.startAt) <= +now || (b.type === "rental" && lines.some((line) => line.dispatchStatus === "dispatched"));
  const ended = +new Date(b.endAt) <= +now;
  const needsCrew = b.type === "event";

  if (b.status === "cancelled") return { state: "stopped", title: "This booking was cancelled", body: "Its stock has been released and nothing more is needed." };
  if (b.status === "completed") {
    const bookingIncome = b.type === "rental" ? "Rental" : "Event management";
    const income = db.ledger.some((e) => e.bookingId === b.id && e.category === bookingIncome && e.type === "income" && !e.voidedAt);
    const heldToday = b.type === "event" && Date.parse(reservationWindow(b).end) > +now && lines.length > 0;
    return income
      ? { state: "done", title: "All done", body: heldToday ? "Items are back and income is recorded. Serviceable items stay reserved through the event date." : "Items are back and income is recorded." }
      : { state: "todo", title: "Record the income received", body: "Items are back. Add what the customer paid so this booking shows in profit.", label: "Add income", tab: "money" };
  }
  if (b.status === "tentative") {
    return lines.length === 0
      ? { state: "todo", title: "Add the items this booking needs", body: "Tentative bookings don't hold stock yet, so you can plan freely.", label: "Add stock", tab: "stock" }
      : { state: "todo", title: "Confirm when the customer agrees", body: "Confirming checks that the stock is free, then holds it for this booking.", label: "Confirm booking", confirm: true };
  }
  if (ended) return { state: "todo", title: "Count the items back in", body: "Submit the return checklist to release the stock and complete this booking.", label: "Open checklist", tab: "checklist" };
  if (lines.length === 0) return { state: "todo", title: "Add the items this booking needs", body: "Available quantities are shown as you type.", label: "Add stock", tab: "stock" };
  if (needsCrew && staff.length === 0) return { state: "todo", title: "Assign the staff", body: "Pick who is working and the job each person does.", label: "Assign staff", tab: "staff" };
  if (needsCrew && !staff.some((s) => s.isLead)) return { state: "todo", title: "Choose a team lead", body: "One permanent worker leads the temps and can tick dispatch and submit the checklist.", label: "Choose lead", tab: "staff" };
  if (lines.some((l) => l.dispatchStatus === "pending")) return { state: "todo", title: "Tick items as they are loaded", body: "Mark each item as it goes out. Early pickup starts the stock hold immediately.", label: "Open dispatch", tab: "stock" };
  return started
    ? { state: "done", title: b.type === "rental" ? "Rental in progress" : "Event in progress", body: "Everything was sent. Submit the return checklist once the items are back.", label: "Open checklist", tab: "checklist" }
    : { state: "done", title: "Ready for the day", body: "Items are loaded and the team is assigned." };
}
