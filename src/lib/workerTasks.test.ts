import { describe, expect, it } from "vitest";
import { can } from "./policy";
import { buildSeed } from "./seed";
import { assignedBookings, assignmentItemsForWorker, bookingForWorker } from "./serializers";
import { alertsFor } from "./services/alerts";
import { assignStaff, cancelBooking, deleteBooking, unassignStaff } from "./services/bookings";
import { submitChecklist } from "./services/checklist";
import {
  canManageWorkerTasks, canViewTeamTasks, createWorkerTask, editWorkerTask, removeWorkerTask,
  setWorkerTaskCompleted, workerTasksForUser,
} from "./services/workerTasks";
import type { Result } from "./types";

const now = new Date("2026-11-18T18:00:00+05:30");
function fixture() {
  const db = buildSeed(now);
  const user = (id: string) => db.users.find((row) => row.id === `u-${id}`)!;
  return { db, owner: user("owner"), manager: user("manager"), lead: user("anil"), permanent: user("biju"), temp: user("rahul"), otherTemp: user("vishnu") };
}
function idOf(result: Result) {
  if (!result.ok || !result.id) throw new Error(JSON.stringify(result));
  return result.id;
}

describe("Individual worker tasks", () => {
  it("keeps cancelled task history reachable for the assigned worker and lead", () => {
    const { db, lead, owner, temp, permanent } = fixture();
    const id = idOf(createWorkerTask(db, lead, { bookingId: "bk-today", workerId: temp.id, text: "Arrange chairs" }, now));
    expect(cancelBooking(db, owner, "bk-today", now).ok).toBe(true);
    for (const actor of [lead, temp]) {
      expect(assignedBookings(db, actor).some((booking) => booking.id === "bk-today")).toBe(true);
      expect(workerTasksForUser(db, actor, "bk-today").map((task) => task.id)).toEqual([id]);
    }
    expect(assignedBookings(db, permanent).some((booking) => booking.id === "bk-today")).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, id, true, now).ok).toBe(false);
  });
  it("authorizes management and private reads, with target, state and text validation", () => {
    const { db, lead, owner, manager, permanent, temp, otherTemp } = fixture();
    const input = { bookingId: "bk-today", workerId: temp.id, text: "  Arrange the serving area  " };
    for (const actor of [permanent, temp, otherTemp, { ...lead, status: "inactive" as const }]) {
      expect(createWorkerTask(db, actor, input, now).ok).toBe(false);
    }
    for (const workerId of ["u-suresh", "u-deepak", owner.id, "missing"]) {
      expect(createWorkerTask(db, lead, { ...input, workerId }, now).ok).toBe(false);
    }
    for (const text of [" ", "x".repeat(501)]) expect(createWorkerTask(db, owner, { ...input, text }, now).ok).toBe(false);
    for (const bookingId of ["missing", "bk-tentative", "bk-past1", "bk-cancelled"]) {
      expect(createWorkerTask(db, manager, { ...input, bookingId }, now).ok).toBe(false);
    }
    const id = idOf(createWorkerTask(db, lead, Object.assign({}, input, { completedAt: now.toISOString(), completedBy: lead.id }), now));
    const other = idOf(createWorkerTask(db, owner, { ...input, workerId: otherTemp.id, text: "Prepare the kitchen area" }, now));
    expect(db.workerTasks.find((row) => row.id === id)).toMatchObject({ text: "Arrange the serving area", createdBy: lead.id, createdAt: now.toISOString() });
    expect(db.workerTasks.find((row) => row.id === id)?.completedAt).toBeUndefined();
    expect(workerTasksForUser(db, temp, input.bookingId).map((row) => row.id)).toEqual([id]);
    expect(workerTasksForUser(db, otherTemp, input.bookingId).map((row) => row.id)).toEqual([other]);
    expect(workerTasksForUser(db, permanent, input.bookingId)).toEqual([]);
    expect(workerTasksForUser(db, temp, "bk-overdue")).toEqual([]);
    expect(workerTasksForUser(db, manager, input.bookingId)).toHaveLength(2);
    expect(workerTasksForUser(db, lead, input.bookingId)).toHaveLength(2);
    const edit = editWorkerTask(db, manager, id, "Arrange the tables", now);
    expect(edit.ok).toBe(true);
    expect(editWorkerTask(db, temp, id, "My change", now).ok).toBe(false);
    expect(removeWorkerTask(db, permanent, id, now).ok).toBe(false);
  });

  it("records worker completion once, permits undo and supervisor reopening, and preserves removed history", () => {
    const { db, lead, owner, manager, temp, otherTemp } = fixture();
    const id = idOf(createWorkerTask(db, lead, { bookingId: "bk-today", workerId: temp.id, text: "Set out glasses" }, now));
    for (const actor of [owner, manager, lead, otherTemp]) expect(setWorkerTaskCompleted(db, actor, id, true, now).ok).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, id, true, now).ok).toBe(true);
    const task = db.workerTasks[0];
    expect(task).toMatchObject({ completedBy: temp.id, completedAt: now.toISOString() });
    const auditCount = db.audit.length;
    expect(setWorkerTaskCompleted(db, temp, id, true, new Date(+now + 60000)).ok).toBe(true);
    expect(db.audit).toHaveLength(auditCount);
    expect(task.completedAt).toBe(now.toISOString());
    expect(editWorkerTask(db, lead, id, "Different work", now).ok).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, id, false, now).ok).toBe(true);
    expect(task.completedBy).toBeUndefined();
    expect(setWorkerTaskCompleted(db, temp, id, true, now).ok).toBe(true);
    expect(setWorkerTaskCompleted(db, lead, id, false, now).ok).toBe(true);
    expect(editWorkerTask(db, lead, id, "Set out water glasses", now).ok).toBe(true);
    expect(removeWorkerTask(db, temp, id, now).ok).toBe(false);
    expect(removeWorkerTask(db, manager, id, now).ok).toBe(true);
    const removedAudit = db.audit.length;
    expect(removeWorkerTask(db, manager, id, now).ok).toBe(true);
    expect(db.audit).toHaveLength(removedAudit);
    expect(workerTasksForUser(db, temp, "bk-today")).toEqual([]);
    expect(workerTasksForUser(db, owner, "bk-today")[0]).toMatchObject({ removedBy: manager.id, removedAt: now.toISOString() });
    expect(editWorkerTask(db, owner, id, "Changed", now).ok).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, id, true, now).ok).toBe(false);
    expect(db.audit.filter((row) => row.entityId === id).map((row) => row.action)).toContain("reopen_task");
    expect(deleteBooking(db, owner, "bk-today").ok).toBe(false);
  });

  it("updates authorization immediately after lead replacement, removal, deactivation and reassignment", () => {
    const { db, owner, manager, lead, permanent, temp } = fixture();
    const input = { bookingId: "bk-today", workerId: temp.id, text: "Clear the serving area" };
    const id = idOf(createWorkerTask(db, lead, input, now));
    expect(assignStaff(db, owner, input.bookingId, permanent.id, "r-service", true).ok).toBe(true);
    expect(canViewTeamTasks(db, lead, input.bookingId)).toBe(false);
    expect(editWorkerTask(db, lead, id, "Changed", now).ok).toBe(false);
    expect(editWorkerTask(db, permanent, id, "Clear the tables", now).ok).toBe(true);
    const assignment = db.bookingStaff.find((row) => row.bookingId === input.bookingId && row.userId === temp.id)!;
    expect(unassignStaff(db, manager, assignment.id).ok).toBe(true);
    expect(workerTasksForUser(db, temp, input.bookingId)).toEqual([]);
    expect(setWorkerTaskCompleted(db, temp, id, true, now).ok).toBe(false);
    expect(editWorkerTask(db, owner, id, "Changed", now).ok).toBe(false);
    expect(workerTasksForUser(db, owner, input.bookingId)).toHaveLength(1);
    expect(assignStaff(db, owner, input.bookingId, temp.id, "r-service", false).ok).toBe(true);
    expect(workerTasksForUser(db, temp, input.bookingId)).toHaveLength(1);
    const staleTemp = { ...temp };
    temp.status = "inactive";
    expect(setWorkerTaskCompleted(db, staleTemp, id, true, now).ok).toBe(false);
    temp.status = "active";
    const staleLead = { ...permanent };
    permanent.status = "inactive";
    expect(canManageWorkerTasks(db, staleLead, input.bookingId)).toBe(false);
    expect(createWorkerTask(db, staleLead, input, now).ok).toBe(false);
  });

  it("supports rental tasks without a lead, keeps closed history, and does not block stock returns", () => {
    const { db, owner, manager, lead, temp } = fixture();
    expect(assignStaff(db, owner, "bk-today-rental", temp.id, "r-service", false).ok).toBe(true);
    const rentalTask = idOf(createWorkerTask(db, manager, { bookingId: "bk-today-rental", workerId: temp.id, text: "Help unload at the venue" }, now));
    expect(canManageWorkerTasks(db, lead, "bk-today-rental")).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, rentalTask, true, now).ok).toBe(true);
    expect(cancelBooking(db, owner, "bk-today-rental", now).ok).toBe(false); // Rental is dispatched.
    db.bookingItems.filter((row) => row.bookingId === "bk-today-rental").forEach((row) => row.dispatchStatus = "pending");
    expect(cancelBooking(db, owner, "bk-today-rental", now).ok).toBe(true);
    expect(workerTasksForUser(db, temp, "bk-today-rental")).toHaveLength(1);
    expect(assignedBookings(db, temp).some((booking) => booking.id === "bk-today-rental")).toBe(true);
    expect(setWorkerTaskCompleted(db, temp, rentalTask, false, now).ok).toBe(false);
    expect(removeWorkerTask(db, owner, rentalTask, now).ok).toBe(false);
    expect(createWorkerTask(db, owner, { bookingId: "bk-today-rental", workerId: temp.id, text: "New" }, now).ok).toBe(false);
    const eventTask = idOf(createWorkerTask(db, lead, { bookingId: "bk-today", workerId: temp.id, text: "Pack the decorations" }, now));
    const lines = db.bookingItems.filter((row) => row.bookingId === "bk-today").map((row) => ({ lineId: row.id, returned: row.qty, damaged: 0, missing: 0, photos: [] }));
    expect(submitChecklist(db, lead, "bk-today", lines, now).ok).toBe(true);
    expect(db.workerTasks.find((row) => row.id === eventTask)?.completedAt).toBeUndefined();
    expect(workerTasksForUser(db, temp, "bk-today")).toHaveLength(1);
    expect(workerTasksForUser(db, lead, "bk-today")).toHaveLength(1);
    expect(editWorkerTask(db, owner, eventTask, "Changed", now).ok).toBe(false);
    expect(setWorkerTaskCompleted(db, temp, eventTask, true, now).ok).toBe(false);
  });
});

it("keeps stock and customer fields out of temporary-worker data and uses safe booking labels for every worker", () => {
  const { db, temp, permanent, lead } = fixture();
  const booking = db.bookings.find((row) => row.id === "bk-today")!;
  Object.assign(booking, { customerName: "PRIVATE CUSTOMER", customerPhone: "+919876543210", title: "PRIVATE TITLE", notes: "PRIVATE NOTES" });
  const safe = bookingForWorker(booking);
  for (const text of ["PRIVATE CUSTOMER", "+919876543210", "PRIVATE TITLE", "PRIVATE NOTES", "customerName", "customerPhone"]) expect(JSON.stringify(safe)).not.toContain(text);
  expect(safe).toMatchObject({ venueName: booking.venueName, venueAddress: booking.venueAddress, mapUrl: booking.mapUrl });
  for (const worker of [temp, permanent, lead]) expect(JSON.stringify(assignedBookings(db, worker))).not.toContain("PRIVATE");
  expect(assignmentItemsForWorker(db, temp, booking.id)).toEqual([]);
  expect(assignmentItemsForWorker(db, { ...temp, workerType: "permanent" }, booking.id)).toEqual([]);
  expect(can(db, temp, "stock.viewAssigned", booking)).toBe(false);
  expect(assignmentItemsForWorker(db, permanent, booking.id).length).toBeGreaterThan(0);
  expect(assignmentItemsForWorker(db, permanent, "bk-today-rental")).toEqual([]);
  const staleWorker = { ...permanent };
  permanent.status = "inactive";
  expect(assignedBookings(db, staleWorker)).toEqual([]);
  expect(assignmentItemsForWorker(db, staleWorker, booking.id)).toEqual([]);
  const overdue = db.bookings.find((row) => row.id === "bk-overdue")!;
  overdue.title = "PRIVATE OVERDUE CUSTOMER";
  expect(JSON.stringify(alertsFor(db, lead, now))).not.toContain("PRIVATE OVERDUE CUSTOMER");
});

it("lets assigned permanent workers and leads complete only their own tasks, including closed history", () => {
  const { db, lead, permanent, temp, manager, owner } = fixture();
  const permanentTask = idOf(createWorkerTask(db, lead, { bookingId: "bk-today", workerId: permanent.id, text: "Set up the service counter" }, now));
  const leadTask = idOf(createWorkerTask(db, manager, { bookingId: "bk-today", workerId: lead.id, text: "Brief the setup team" }, now));
  expect(workerTasksForUser(db, permanent, "bk-today").map((task) => task.id)).toEqual([permanentTask]);
  expect(workerTasksForUser(db, temp, "bk-today")).toEqual([]);
  expect(setWorkerTaskCompleted(db, lead, permanentTask, true, now).ok).toBe(false);
  expect(setWorkerTaskCompleted(db, permanent, leadTask, true, now).ok).toBe(false);
  expect(setWorkerTaskCompleted(db, permanent, permanentTask, true, now).ok).toBe(true);
  expect(setWorkerTaskCompleted(db, lead, leadTask, true, now).ok).toBe(true);
  const count = db.audit.length;
  expect(setWorkerTaskCompleted(db, permanent, permanentTask, true, now).ok).toBe(true);
  expect(db.audit).toHaveLength(count);
  expect(setWorkerTaskCompleted(db, owner, permanentTask, false, now).ok).toBe(true);
  expect(editWorkerTask(db, lead, permanentTask, "Pack the service counter", now).ok).toBe(true);
  const assignment = db.bookingStaff.find((row) => row.bookingId === "bk-today" && row.userId === permanent.id)!;
  expect(unassignStaff(db, manager, assignment.id).ok).toBe(true);
  expect(workerTasksForUser(db, permanent, "bk-today")).toEqual([]);
  expect(setWorkerTaskCompleted(db, permanent, permanentTask, true, now).ok).toBe(false);
  expect(assignStaff(db, owner, "bk-today", permanent.id, "r-service", false).ok).toBe(true);
  expect(cancelBooking(db, owner, "bk-today", now).ok).toBe(true);
  expect(assignedBookings(db, permanent).some((booking) => booking.id === "bk-today")).toBe(true);
  expect(workerTasksForUser(db, permanent, "bk-today")).toHaveLength(1);
  expect(setWorkerTaskCompleted(db, permanent, permanentTask, true, now).ok).toBe(false);
});
