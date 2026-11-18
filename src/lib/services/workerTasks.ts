import { uid } from "../format";
import { isAssigned } from "../policy";
import type { Db, Result, User, WorkerTask } from "../types";
import { audit, denied, fail } from "./util";

const liveActor = (db: Db, actor: User) => actor.status === "active"
  ? db.users.find((user) => user.id === actor.id && user.status === "active") : undefined;
const office = (actor: User) => actor.role === "owner" || actor.role === "manager";

export function canViewTeamTasks(db: Db, actor: User, bookingId: string) {
  const user = liveActor(db, actor);
  if (!user || !db.bookings.some((booking) => booking.id === bookingId)) return false;
  return office(user) || (user.role === "worker" && user.workerType === "permanent" &&
    db.bookingStaff.some((row) => row.bookingId === bookingId && row.userId === user.id && row.isLead));
}

export function canManageWorkerTasks(db: Db, actor: User, bookingId: string) {
  return canViewTeamTasks(db, actor, bookingId) && db.bookings.some((booking) => booking.id === bookingId && booking.status === "confirmed");
}

export function taskRecipientEligible(db: Db, bookingId: string, workerId: string) {
  return db.users.some((user) => user.id === workerId && user.role === "worker" && user.status === "active") &&
    isAssigned(db, workerId, bookingId);
}

export function canViewMyTasks(db: Db, actor: User, bookingId: string) {
  const user = liveActor(db, actor);
  const booking = db.bookings.find((row) => row.id === bookingId);
  return !!user && user.role === "worker" && !!booking && booking.status !== "tentative" &&
    isAssigned(db, user.id, bookingId);
}

export function workerTasksForUser(db: Db, actor: User, bookingId: string): WorkerTask[] {
  const team = canViewTeamTasks(db, actor, bookingId);
  if (!team && !canViewMyTasks(db, actor, bookingId)) return [];
  return db.workerTasks.filter((task) => task.bookingId === bookingId && (team || (task.workerId === actor.id && !task.removedAt)))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

const validText = (text: string) => typeof text === "string" && text.trim().length > 0 && text.trim().length <= 500;
const editableTask = (db: Db, task: WorkerTask) => !task.removedAt &&
  db.bookings.some((booking) => booking.id === task.bookingId && booking.status === "confirmed") &&
  taskRecipientEligible(db, task.bookingId, task.workerId);

export function createWorkerTask(db: Db, actor: User, input: Pick<WorkerTask, "bookingId" | "workerId" | "text">, now = new Date()): Result {
  if (!canManageWorkerTasks(db, actor, input.bookingId)) return denied();
  if (!taskRecipientEligible(db, input.bookingId, input.workerId)) return fail("Choose an active worker assigned to this booking.");
  if (!validText(input.text)) return fail("Enter an instruction of 1 to 500 characters.");
  const task: WorkerTask = { id: uid("task"), bookingId: input.bookingId, workerId: input.workerId, text: input.text.trim(),
    createdBy: actor.id, createdAt: now.toISOString(), updatedAt: now.toISOString() };
  db.workerTasks.push(task);
  audit(db, actor, "create_task", "worker_task", task.id, "Added a worker task", undefined, task);
  return { ok: true, id: task.id };
}

export function editWorkerTask(db: Db, actor: User, id: string, text: string, now = new Date()): Result {
  const task = db.workerTasks.find((row) => row.id === id);
  if (!task || !canManageWorkerTasks(db, actor, task.bookingId)) return denied();
  if (!editableTask(db, task)) return fail("This task is no longer editable.");
  if (task.completedAt) return fail("Reopen this task before editing it.");
  if (!validText(text)) return fail("Enter an instruction of 1 to 500 characters.");
  if (task.text === text.trim()) return { ok: true, id };
  const before = { ...task };
  task.text = text.trim(); task.updatedAt = now.toISOString();
  audit(db, actor, "edit_task", "worker_task", id, "Edited a worker task", before, task);
  return { ok: true, id };
}

export function removeWorkerTask(db: Db, actor: User, id: string, now = new Date()): Result {
  const task = db.workerTasks.find((row) => row.id === id);
  if (!task || !canManageWorkerTasks(db, actor, task.bookingId) || !taskRecipientEligible(db, task.bookingId, task.workerId)) return denied();
  if (task.removedAt) return { ok: true, id };
  const before = { ...task };
  task.removedAt = now.toISOString(); task.removedBy = actor.id; task.updatedAt = task.removedAt;
  audit(db, actor, "remove_task", "worker_task", id, "Removed a worker task", before, task);
  return { ok: true, id };
}

export function canCompleteWorkerTask(db: Db, actor: User, task: WorkerTask) {
  return canViewMyTasks(db, actor, task.bookingId) && actor.id === task.workerId && editableTask(db, task);
}

/** Explicit desired state makes completion retries safe; supervisors may only reopen. */
export function setWorkerTaskCompleted(db: Db, actor: User, id: string, completed: boolean, now = new Date()): Result {
  const task = db.workerTasks.find((row) => row.id === id);
  if (!task || typeof completed !== "boolean") return denied();
  const worker = canCompleteWorkerTask(db, actor, task);
  const supervisor = !completed && canManageWorkerTasks(db, actor, task.bookingId) && editableTask(db, task);
  if (!worker && !supervisor) return denied();
  if (!!task.completedAt === completed) return { ok: true, id };
  const before = { ...task };
  if (completed) { task.completedAt = now.toISOString(); task.completedBy = actor.id; }
  else { delete task.completedAt; delete task.completedBy; }
  task.updatedAt = now.toISOString();
  audit(db, actor, completed ? "complete_task" : "reopen_task", "worker_task", id,
    completed ? "Completed a worker task" : "Reopened a worker task", before, task);
  return { ok: true, id };
}
