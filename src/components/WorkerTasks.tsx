"use client";

import { ClipboardList, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorBox, Field, Modal, NotAllowed, Textarea, useAction } from "@/components/ui";
import {
  canCompleteWorkerTask, canManageWorkerTasks, canViewMyTasks, canViewTeamTasks,
  createWorkerTask, editWorkerTask, removeWorkerTask, setWorkerTaskCompleted, taskRecipientEligible, workerTasksForUser,
} from "@/lib/services/workerTasks";
import { useDb, useMe, useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/time";
import type { WorkerTask } from "@/lib/types";

export function MyTasks({ bookingId }: { bookingId: string }) {
  const db = useDb(), me = useMe()!;
  const run = useStore((state) => state.run);
  const { error, handle } = useAction();
  if (!canViewMyTasks(db, me, bookingId)) return <NotAllowed />;
  const tasks = workerTasksForUser(db, me, bookingId).filter((task) => task.workerId === me.id && !task.removedAt);
  const booking = db.bookings.find((row) => row.id === bookingId)!;
  return <Card icon={ClipboardList} title="My tasks" action={<Badge>{tasks.filter((task) => task.completedAt).length} / {tasks.length} complete</Badge>}>
    {booking.status !== "confirmed" && <p className="border-b border-line px-4 py-3 text-xs text-muted">This booking is {booking.status}. Task history is read-only.</p>}
    {tasks.length ? <ul className="divide-y divide-line">
      {tasks.map((task) => <li key={task.id} className="px-4 py-2">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" checked={!!task.completedAt} disabled={!canCompleteWorkerTask(db, me, task)}
            aria-label={`Complete task: ${task.text}`} className="mt-0.5 size-5 shrink-0 accent-brand"
            onChange={(event) => handle(run((draft) => setWorkerTaskCompleted(draft, me, task.id, event.target.checked), { requireStorage: true }))} />
          <span className="min-w-0"><span className={`block break-words text-sm ${task.completedAt ? "text-muted line-through" : "font-semibold"}`}>{task.text}</span>
            {task.completedAt && <span className="mt-0.5 block text-xs text-muted">Completed {fmtDateTime(task.completedAt)}</span>}</span>
        </label>
      </li>)}
    </ul> : <Empty>Your team lead has not added tasks yet.</Empty>}
    {error && <div className="px-4 pb-3"><ErrorBox>{error}</ErrorBox></div>}
  </Card>;
}

export function TeamTasks({ bookingId }: { bookingId: string }) {
  const db = useDb(), me = useMe()!;
  const run = useStore((state) => state.run);
  const [editor, setEditor] = useState<{ workerId: string; task?: WorkerTask }>();
  const [removing, setRemoving] = useState<WorkerTask>();
  const { error, handle } = useAction();
  if (!canViewTeamTasks(db, me, bookingId)) return <NotAllowed />;
  const tasks = workerTasksForUser(db, me, bookingId);
  const recipients = new Set([
    ...db.bookingStaff.filter((row) => row.bookingId === bookingId && db.users.some((user) => user.id === row.userId && user.role === "worker")).map((row) => row.userId),
    ...tasks.map((task) => task.workerId),
  ]);
  const manage = canManageWorkerTasks(db, me, bookingId);
  return <>
    <Card icon={ClipboardList} title="Team tasks" hint="Give assigned permanent and temporary workers their own checklists. Keep instructions operational and exclude customer names and phone numbers.">
      {!manage && <p className="border-b border-line px-4 py-3 text-xs text-muted">Task history is read-only. Tasks can be changed on confirmed bookings.</p>}
      {!recipients.size ? <Empty>No workers assigned.</Empty> : <div className="divide-y divide-line">
        {[...recipients].map((workerId) => {
          const worker = db.users.find((user) => user.id === workerId);
          const eligible = taskRecipientEligible(db, bookingId, workerId);
          const editable = manage && eligible;
          const rows = tasks.filter((task) => task.workerId === workerId && !task.removedAt);
          const removed = tasks.filter((task) => task.workerId === workerId && task.removedAt);
          return <section key={workerId} aria-label={`${worker?.name ?? "Former worker"} tasks`} className="p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-sm font-bold">{worker?.name ?? "Former worker"}</h3>
                <p className="text-xs text-muted">{worker?.workerType === "permanent" ? "Permanent" : "Temporary"} · {rows.filter((task) => task.completedAt).length} / {rows.length} complete{!eligible ? " · No longer active or assigned; history only" : ""}</p></div>
              {editable && <Button variant="secondary" onClick={() => setEditor({ workerId })}><Plus size={16} />Add task</Button>}
            </div>
            {!rows.length ? <p className="py-2 text-xs text-muted">No tasks assigned yet.</p> : <ul className="divide-y divide-line">
              {rows.map((task) => <li key={task.id} className="py-3">
                <div className="flex items-start gap-2"><Badge tone={task.completedAt ? "ok" : "neutral"}>{task.completedAt ? "Done" : "To do"}</Badge><p className="min-w-0 break-words text-sm">{task.text}</p></div>
                {task.completedAt && <p className="mt-1 text-xs text-muted">Completed by {db.users.find((user) => user.id === task.completedBy)?.name ?? "Worker"} · {fmtDateTime(task.completedAt)}</p>}
                {editable && <div className="mt-1 flex flex-wrap gap-1">
                  {task.completedAt ? <Button variant="ghost" onClick={() => handle(run((draft) => setWorkerTaskCompleted(draft, me, task.id, false), { requireStorage: true }))}><RotateCcw size={15} />Reopen</Button>
                    : <Button variant="ghost" onClick={() => setEditor({ workerId, task })}><Pencil size={15} />Edit</Button>}
                  <Button variant="ghost" onClick={() => setRemoving(task)}><Trash2 size={15} />Remove</Button>
                </div>}
              </li>)}
            </ul>}
            {!!removed.length && <details className="mt-2 text-xs text-muted"><summary className="min-h-11 cursor-pointer py-3">Removed tasks ({removed.length})</summary>
              <ul className="space-y-3">{removed.map((task) => <li key={task.id}><p className="break-words">{task.text}</p>
                <p>Removed by {db.users.find((user) => user.id === task.removedBy)?.name ?? "Staff"} · {fmtDateTime(task.removedAt!)}</p></li>)}</ul>
            </details>}
          </section>;
        })}
      </div>}
      {error && <div className="px-4 pb-3"><ErrorBox>{error}</ErrorBox></div>}
    </Card>
    {editor && <TaskEditor bookingId={bookingId} {...editor} onClose={() => setEditor(undefined)} />}
    {removing && <ConfirmModal title="Remove task?" body="The task leaves the worker’s checklist and stays in the task history." confirmLabel="Remove task" danger onClose={() => setRemoving(undefined)} error={error}
      onConfirm={() => handle(run((draft) => removeWorkerTask(draft, me, removing.id), { requireStorage: true }), () => setRemoving(undefined))} />}
  </>;
}

function TaskEditor({ bookingId, workerId, task, onClose }: { bookingId: string; workerId: string; task?: WorkerTask; onClose: () => void }) {
  const db = useDb(), me = useMe()!;
  const run = useStore((state) => state.run);
  const [text, setText] = useState(task?.text ?? "");
  const { error, handle } = useAction();
  return <Modal title={`${task ? "Edit" : "Add"} task · ${db.users.find((user) => user.id === workerId)?.name ?? "Worker"}`} onClose={onClose}>
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); handle(run((draft) => task
      ? editWorkerTask(draft, me, task.id, text) : createWorkerTask(draft, me, { bookingId, workerId, text }), { requireStorage: true }), onClose); }}>
      <Field label="Task instruction" hint="Do not include customer names or phone numbers."><Textarea value={text} required maxLength={500} rows={3} onChange={(event) => setText(event.target.value)} /></Field>
      <ErrorBox>{error}</ErrorBox><div className="flex justify-end"><Button type="submit">{task ? "Save task" : "Add task"}</Button></div>
    </form>
  </Modal>;
}
