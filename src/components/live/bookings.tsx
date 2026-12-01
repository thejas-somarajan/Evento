"use client";
import { BookingInvoice } from "./invoices";
import { canInvoice } from "@/lib/permissions";
import { accountDisplayName } from "@/lib/branding";
import { companyBookings, companyFinance } from "@/lib/permissions";
import { can, supportsAccess } from "@/lib/permissions";
import { UserInputError } from "@/lib/errors";
import { useOperation } from "@/components/Feedback";
import { features } from "@/lib/features";
import { Suspense, use, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useQueries } from "@tanstack/react-query";
import { getData } from "@/lib/api/client";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ExternalLink,
  ClipboardCheck,
  ClipboardList,
  Info,
  MapPin,
  Package,
  Sparkles,
  LoaderCircle,
  Star,
  Truck,
  Users,
  Wallet,
  Image as ImageIcon,
} from "lucide-react";
import { AssignmentCard } from "@/components/AssignmentCard";
import { BookingForm } from "@/components/BookingForm";
import { BookingWhatsAppPreview } from "@/components/BookingWhatsAppPreview";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  LinkButton,
  Modal,
  PageTitle,
  Select,
  StatusBadge,
  Steps,
  Tabs,
  Textarea,
  TypeBadge,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { uploadImages, type SelectedImage } from "@/lib/api/media";
import type {
  Booking,
  BookingDetail,
  Capabilities,
  Person,
  ReturnView,
  Schema,
  StockItem,
  Response,
} from "@/lib/api/types";
import { fmtDate, fmtDateTime, fmtRange } from "@/lib/time";
import { bookingWhatsAppShare } from "@/lib/bookingWhatsApp";
import {
  Action,
  compact,
  Failure,
  Loading,
  Form,
  FormFields,
  More,
  num,
  State,
  text,
  WriteForm,
} from "./common";
import { FilePicker, PrivateImage } from "./media";
import { BookingMoney, LedgerForm } from "./finance";
import { BookingPhotos } from "./galleries";
import { CashPanel } from "./cash";
export function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useApi<BookingDetail>(`/bookings/${id}`);
  const me = useMe();
  const detail =
    q.data && supportsAccess(me)
      ? {
          ...q.data,
          capabilities: {
            ...q.data.capabilities,
            ...Object.fromEntries(
              Object.entries({
                canEdit: "bookings.edit",
                canAllocate: "bookings.allocate",
                canViewStock: "bookings.items",
                canDispatch: "bookings.dispatch",
                canSubmitReturn: "bookings.return",
                canUploadGallery: "galleries.upload",
                canManageGallery: "galleries.publish",
                canViewMyTasks: "tasks.view",
                canViewTeamTasks: "tasks.view",
                canManageTasks: "tasks.manage",
                canCompleteOwnTasks: "tasks.complete",
                canRequestTempExpense: "cash.request",
              }).map(([cap, key]) => [
                cap,
                q.data!.capabilities[
                  cap as keyof BookingDetail["capabilities"]
                ] && can(me, key),
              ]),
            ),
          },
        }
      : q.data;
  return (
    <Suspense>
      <State query={q}>
        {detail && <BookingContent key={id} detail={detail} />}
      </State>
    </Suspense>
  );
}
function BookingContent({ detail }: { detail: BookingDetail }) {
  const { booking: b, capabilities: c } = detail;
  const me = useMe()!;
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("tab");
  const [tab, setTab] = useState(
    requested &&
      [
        "money",
        "stock",
        "staff",
        "photos",
        "tasks",
        "cash",
        "returns",
        "checklist",
      ].includes(requested)
      ? requested === "checklist"
        ? "returns"
        : requested
      : !companyBookings(me)
        ? me.workerType === "temporary"
          ? "my-tasks"
          : "stock"
        : "details",
  );
  const [editing, setEditing] = useState(false);
  const [whatsApp, setWhatsApp] = useState(false);
  const [advance, setAdvance] = useState(false);
  const path = usePathname();
  const office = companyBookings(me) && !path.startsWith("/assignment/");
  const open = b.status === "tentative" || b.status === "confirmed";
  const shareItems = useQueries({
    queries: detail.allocations.map((a) => ({
      queryKey: ["api", me.id, `/stock/items/${a.stockItemId}`, {}],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getData<StockItem>(`/stock/items/${a.stockItemId}`, signal),
      enabled: office && whatsApp,
    })),
  });
  const shareLoading = shareItems.some((query) => query.isPending);
  const shareError = shareItems.find((query) => query.isError)?.error;

  const share = office
    ? bookingWhatsAppShare(
        {
          bookingItems: detail.allocations,
          stockItems: detail.allocations.map((a) => ({
            id: a.stockItemId,
            name: a.itemName,
            unit:
              shareItems.find((query) => query.data?.id === a.stockItemId)?.data
                ?.unit || "",
          })),
        },
        me,
        b as Booking,
      )
    : null;
  const officeTabs = [
    { id: "details", label: "Details", icon: Info },
    ...(c.canViewStock
      ? [
          {
            id: "stock",
            label: "Stock",
            icon: Package,
            count: detail.allocations.length,
          },
        ]
      : []),
    ...(office
      ? [
          {
            id: "staff",
            label: "Staff",
            icon: Users,
            count: detail.assignments.length,
          },
          { id: "money", label: "Accounts", icon: Wallet },
          { id: "cash", label: "Event cash", icon: Wallet },
        ]
      : me.workerType === "permanent" && c.canRequestTempExpense
        ? [{ id: "cash", label: "Event cash", icon: Wallet }]
        : []),
    ...(c.canViewMyTasks || c.canViewTeamTasks
      ? [{ id: "tasks", label: "Team tasks", icon: ClipboardList }]
      : []),
    ...(c.canViewStock
      ? [{ id: "returns", label: "Checklist", icon: ClipboardCheck }]
      : []),
    ...(office || c.canUploadGallery
      ? [{ id: "photos", label: "Photos", icon: ImageIcon }]
      : []),
  ];
  const allowedTabs: Record<string, string> = {
    staff: "staff.view",
    money: "finance.view",
    cash: "cash.view",
    photos: "galleries.view",
    tasks: "tasks.view",
    "my-tasks": "tasks.view",
    stock: "bookings.items",
    returns: "bookings.items",
  };
  const mine = detail.assignments.find((a) => a.userId === me.id);
  const lead = detail.assignments.find((a) => a.isLead);
  const workerView: Schema<"WorkerAssignmentView"> = {
    booking: {
      ...b,
      venueName: b.venueName || "",
      venueAddress: b.venueAddress || "",
      mapUrl: b.mapUrl || "",
    },
    assignmentRoleName: mine?.roleName || "",
    leadName: accountDisplayName(lead?.name),
    isLead: !!mine?.isLead,
    items: detail.allocations.map((a) => ({
      stockItemId: a.stockItemId,
      name: a.itemName,
      qty: a.qty,
      unitLabels: [],
      dispatchStatus: a.dispatchStatus,
    })),
    taskProgress: { completedCount: 0, totalCount: 0 },
    capabilities: c,
  };
  const temporary =
    !office && me.workerType === "temporary" && !supportsAccess(me);
  const allTabs = office
    ? officeTabs
    : [
        ...(c.canViewStock
          ? [
              {
                id: "stock",
                label: c.canDispatch ? "1. Dispatch" : "Items",
                icon: Truck,
              },
            ]
          : []),
        ...(c.canSubmitReturn
          ? [
              {
                id: "returns",
                label: "2. Return checklist",
                icon: ClipboardCheck,
              },
            ]
          : []),
        ...(c.canViewMyTasks
          ? [{ id: "my-tasks", label: "My tasks", icon: ClipboardList }]
          : []),
        ...(c.canViewTeamTasks
          ? [{ id: "tasks", label: "Team tasks", icon: ClipboardList }]
          : []),
        ...(c.canUploadGallery || c.canDispatch
          ? [{ id: "photos", label: "Photos", icon: ImageIcon }]
          : []),
        ...(c.canRequestTempExpense
          ? [{ id: "cash", label: "Event cash", icon: Wallet }]
          : []),
      ];
  const tabs = [
    ...allTabs,
    ...(canInvoice(me)
      ? [{ id: "invoice", label: "Invoice", icon: Wallet }]
      : []),
  ].filter(
    (tab) =>
      (tab.id !== "money" || companyFinance(me)) &&
      (!allowedTabs[tab.id] || can(me, allowedTabs[tab.id], true)),
  );

  const activeTab = tabs.some((t) => t.id === tab)
    ? tab
    : tabs[0]?.id || "none";
  const next =
    b.status === "cancelled"
      ? {
          title: "This booking was cancelled",
          body: "Its stock has been released.",
        }
      : b.status === "completed"
        ? {
            title: "Booking completed",
            body: "Review the accounts and share the event photos.",
            tab: "money",
            label: "View accounts",
          }
        : b.status === "tentative"
          ? {
              title: "Review the stock and team",
              body: "Tentative bookings do not hold stock. Confirming checks availability again.",
              tab: "stock",
              label: "Review stock",
            }
          : c.canSubmitReturn
            ? {
                title: "Check the items coming back",
                body: "Record the return and any damaged or missing items.",
                tab: "returns",
                label: "Open checklist",
              }
            : {
                title: "Prepare for the booking",
                body: "Review the items, team assignments and tasks.",
                tab: "stock",
                label: "View items",
              };
  return (
    <div className={office ? "space-y-4" : "mx-auto max-w-xl space-y-4"}>
      <LinkButton
        variant="ghost"
        href={
          office ? (b.type === "rental" ? "/rentals" : "/calendar") : "/today"
        }
      >
        <ArrowLeft size={20} />
        {office ? (b.type === "rental" ? "Rentals" : "Calendar") : "Today"}
      </LinkButton>
      {office ? (
        <section className="ui-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap gap-2">
            <TypeBadge type={b.type} />
            <StatusBadge status={b.status} />
          </div>
          <PageTitle
            title={b.title}
            sub={`${fmtDate(b.startAt)} · ${fmtRange(b.startAt, b.endAt)} · ${b.venueName}`}
            action={
              <>
                {c.canEdit && open && (
                  <Button variant="secondary" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {b.type === "event" &&
                  open &&
                  me.role !== "worker" &&
                  companyFinance(me) && (
                    <Button
                      permission="finance.create"
                      variant="secondary"
                      onClick={() => setAdvance(true)}
                    >
                      <Wallet size={18} />
                      Record event advance
                    </Button>
                  )}
                {b.type === "event" &&
                  b.status === "completed" &&
                  c.canManageGallery && (
                    <LinkButton href={`/galleries/${b.id}`}>
                      Share photos
                    </LinkButton>
                  )}
                {share && (
                  <Button
                    disabled={!share.ready}
                    onClick={() => setWhatsApp(true)}
                  >
                    Share on WhatsApp
                  </Button>
                )}
              </>
            }
          />
          {share && !share.ready && (
            <p className="text-sm text-muted">{share.reason}</p>
          )}
          <Steps status={b.status} />
          {office && (
            <div className="flex flex-wrap gap-2">
              {b.status === "tentative" && (
                <Action path={`/bookings/${b.id}/confirm`}>
                  Confirm booking
                </Action>
              )}
              {open && (
                <Action path={`/bookings/${b.id}/cancel`} danger>
                  Cancel booking
                </Action>
              )}
              {me.role === "owner" && (
                <Action
                  method="DELETE"
                  path={`/bookings/${b.id}`}
                  danger
                  onDone={() => router.replace("/calendar")}
                >
                  Archive booking
                </Action>
              )}
            </div>
          )}
          {office && (
            <p className="text-xs text-muted">
              Archiving retains ledger and return history.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand">
              <Sparkles size={23} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-brand">
                What to do next
              </p>
              <p className="text-sm font-semibold">{next.title}</p>
              <p className="text-sm text-muted">{next.body}</p>
            </div>
            {next.tab && (
              <Button onClick={() => setTab(next.tab!)}>
                {next.label}
                <ArrowRight size={19} />
              </Button>
            )}
          </div>
        </section>
      ) : (
        <AssignmentCard view={workerView} link={false} />
      )}
      {!office && c.canEdit && open && (
        <Card title="Edit event location">
          <div className="p-4">
            <WriteForm
              method="PATCH"
              path={`/bookings/${b.id}`}
              fields={[
                {
                  name: "venueName",
                  label: "Venue",
                  value: b.venueName,
                  maxLength: 160,
                },
                {
                  name: "venueAddress",
                  label: "Address",
                  value: b.venueAddress,
                  maxLength: 500,
                },
                {
                  name: "mapUrl",
                  label: "Map link",
                  value: b.mapUrl,
                  type: "url",
                },
              ]}
              body={(data) =>
                compact({
                  venueName: text(data, "venueName"),
                  venueAddress: text(data, "venueAddress"),
                  mapUrl: text(data, "mapUrl"),
                })
              }
            />
          </div>
        </Card>
      )}
      {!office && supportsAccess(me) && (
        <div className="flex flex-wrap gap-2">
          {b.status === "tentative" && (
            <Action path={`/bookings/${b.id}/confirm`}>Confirm booking</Action>
          )}
          {open && (
            <Action path={`/bookings/${b.id}/cancel`} danger>
              Cancel booking
            </Action>
          )}
        </div>
      )}
      {!temporary && <Tabs tabs={tabs} active={activeTab} onChange={setTab} />}
      {temporary && can(me, "tasks.view", true) && (
        <Tasks detail={detail} view="my" />
      )}

      {activeTab === "details" && (
        <Card>
          <dl className="grid gap-4 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Venue</dt>
              <dd>{b.venueName || "Not entered"}</dd>
              <dd>{b.venueAddress}</dd>
              {b.mapUrl && /^https?:\/\//.test(b.mapUrl) && (
                <LinkButton
                  variant="soft"
                  size="compact"
                  className="mt-2"
                  href={b.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open map
                  <ExternalLink size={16} aria-hidden="true" />
                </LinkButton>
              )}
            </div>
            {office && "headcount" in b && (
              <>
                <div>
                  <dt className="text-muted">Customer</dt>
                  <dd>{b.customerName || "Not entered"}</dd>
                  <dd>
                    {b.customerPhone && (
                      <a href={`tel:${b.customerPhone}`}>{b.customerPhone}</a>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Head-count</dt>
                  <dd>{b.headcount}</dd>
                </div>
                <div>
                  <dt className="text-muted">Notes</dt>
                  <dd>{b.notes || "None"}</dd>
                </div>
              </>
            )}
            <div>
              <dt className="text-muted">Team</dt>
              <dd>
                {detail.assignments
                  .map(
                    (a) =>
                      `${accountDisplayName(a.name)}${a.isLead ? " (Lead)" : ""}`,
                  )
                  .join(", ") || "No staff assigned"}
              </dd>
            </div>
            {b.type === "rental" && (
              <div>
                <dt className="text-muted">Rental category</dt>
                <dd>
                  {b.rentalCategory?.replace(/_/g, " ") || "Uncategorized"}
                </dd>
              </div>
            )}
          </dl>
        </Card>
      )}
      {activeTab === "details" && office && b.type === "rental" && (
        <Card title="Rental category">
          <div className="p-4">
            <WriteForm
              method="PATCH"
              path={`/bookings/${b.id}/rental-category`}
              fields={[
                {
                  name: "rentalCategory",
                  label: "Category",
                  type: "select",
                  required: true,
                  value: b.rentalCategory || "",
                  options: [
                    "furniture",
                    "lighting",
                    "audio",
                    "decor",
                    "linen",
                    "power",
                    "mixed_equipment",
                    "other",
                  ].map((value) => ({
                    value,
                    label: value.replace(/_/g, " "),
                  })),
                },
              ]}
              body={(data) => ({
                rentalCategory: text(data, "rentalCategory"),
              })}
            />
          </div>
        </Card>
      )}
      {!temporary && activeTab === "stock" && (
        <AllocationPanel detail={detail} />
      )}
      {activeTab === "invoice" && <BookingInvoice booking={b} />}
      {activeTab === "staff" && (
        <div className="space-y-4">
          <StaffAssignments detail={detail} />
          {c.canViewTeamTasks && <Tasks detail={detail} view="team" />}
        </div>
      )}
      {!temporary && activeTab === "returns" && <Returns detail={detail} />}
      {!temporary && activeTab === "tasks" && (
        <Tasks detail={detail} view="team" />
      )}
      {!temporary && activeTab === "my-tasks" && (
        <Tasks detail={detail} view="my" />
      )}
      {activeTab === "money" && office && companyFinance(me) && (
        <BookingMoney booking={b as Booking} />
      )}
      {activeTab === "cash" && <CashPanel bookingId={b.id} detail={detail} />}
      {!temporary && activeTab === "photos" && (
        <BookingPhotos detail={detail} />
      )}
      {advance && (
        <Modal title="Record event advance" onClose={() => setAdvance(false)}>
          <LedgerForm
            type="income"
            booking={b as Booking}
            categories={["event_advance"]}
            onDone={() => setAdvance(false)}
          />
        </Modal>
      )}
      {editing && (
        <Modal title="Edit booking" wide onClose={() => setEditing(false)}>
          <BookingForm
            booking={b as Booking}
            onDone={() => setEditing(false)}
          />
        </Modal>
      )}
      {whatsApp && (shareLoading || shareError) && (
        <Modal title="Share on WhatsApp" onClose={() => setWhatsApp(false)}>
          {shareError ? (
            <Failure
              error={shareError}
              retry={async () => {
                const results = await Promise.all(
                  shareItems.map((query) => query.refetch()),
                );
                const failed = results.find((result) => result.isError);
                if (failed) throw failed.error;
              }}
            />
          ) : (
            <Loading />
          )}
        </Modal>
      )}
      {whatsApp && share?.ready && !shareLoading && !shareError && (
        <BookingWhatsAppPreview
          recipient={share.recipient}
          message={share.message}
          href={share.href}
          onClose={() => setWhatsApp(false)}
        />
      )}
    </div>
  );
}
function AllocationPanel({ detail }: { detail: BookingDetail }) {
  const { booking: b, capabilities: c, allocations } = detail;
  const [adding, setAdding] = useState(false);
  return (
    <Card
      icon={Package}
      title="Items for this booking"
      hint="Tick each line when it is loaded on the vehicle."
      action={
        c.canAllocate && (
          <Button onClick={() => setAdding(true)}>+ Add or update item</Button>
        )
      }
    >
      <div className="space-y-3 p-4">
        {!allocations.length && <Empty>No items allocated.</Empty>}
        {allocations.map((a) => (
          <div
            key={a.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3"
          >
            <div>
              <p className="font-semibold">
                {a.itemName} × {a.qty}
              </p>
              <StatusBadge status={a.dispatchStatus} />
              {features.individualStockTracking && a.unitIds.length > 0 && (
                <p className="text-xs text-muted">
                  {a.unitIds.length} serialized units
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {c.canDispatch && a.dispatchStatus !== "returned" && (
                <Action
                  method="PUT"
                  path={`/bookings/${b.id}/items/${a.stockItemId}/dispatch`}
                  body={{ dispatched: a.dispatchStatus !== "dispatched" }}
                >
                  {a.dispatchStatus === "dispatched"
                    ? "Mark pending"
                    : "Mark dispatched"}
                </Action>
              )}
              {c.canAllocate && a.dispatchStatus === "pending" && (
                <Action
                  method="DELETE"
                  path={`/bookings/${b.id}/items/${a.stockItemId}`}
                  danger
                >
                  Remove
                </Action>
              )}
            </div>
          </div>
        ))}
      </div>
      {adding && (
        <Modal title="Allocate stock" onClose={() => setAdding(false)}>
          <Allocate detail={detail} onDone={() => setAdding(false)} />
        </Modal>
      )}
    </Card>
  );
}
function Allocate({
  detail,
  onDone,
}: {
  detail: BookingDetail;
  onDone: () => void;
}) {
  const { booking: b } = detail;
  const items = usePages<StockItem>("/stock/items", { active: "true" });
  const [itemId, setItemId] = useState("");
  const selected = items.data?.pages
    .flatMap((p) => p.data)
    .find((i) => i.id === itemId);
  const existing = detail.allocations.find((a) => a.stockItemId === itemId);
  const [units, setUnits] = useState<string[]>([]);
  const q = usePages<Schema<"AvailabilityRow">>(
    "/stock/availability",
    { from: b.startAt, to: b.endAt, itemId, bookingId: b.id },
    !!itemId,
  );
  const availability = q.data?.pages[0].data[0];
  const a = useWrite();
  return (
    <Form
      permission="bookings.allocate"
      submit="Save allocation"
      onSubmit={async (d) => {
        if (!selected)
          throw new UserInputError("Choose a stock item before saving.");
        if (selected.isSerialised && !features.individualStockTracking)
          throw new UserInputError(
            "This stock item isn’t available to add right now. Choose another item.",
          );
        const body: Schema<"UpsertAllocationRequest"> = selected.isSerialised
          ? { unitIds: units }
          : { qty: num(d, "qty") };
        await a.write("PUT", `/bookings/${b.id}/items/${selected.id}`, body);
        onDone();
      }}
    >
      <Field label="Stock item">
        <Select
          required
          value={itemId}
          onChange={(e) => {
            setItemId(e.target.value);
            setUnits(
              detail.allocations.find((a) => a.stockItemId === e.target.value)
                ?.unitIds || [],
            );
          }}
        >
          <option value="">Choose…</option>
          {items.data?.pages
            .flatMap((p) => p.data)
            .filter(
              (item) => features.individualStockTracking || !item.isSerialised,
            )
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
        </Select>
      </Field>
      <More query={items} />
      {itemId && (
        <State query={q}>
          {availability && (
            <>
              <p className="text-sm">
                {availability.availableQty} available · {availability.inRepair}{" "}
                in repair
              </p>
              {availability.holders.map((h) => (
                <p key={h.bookingId} className="text-xs text-muted">
                  {h.title}: holds {h.qty}
                </p>
              ))}
              {features.individualStockTracking && selected?.isSerialised ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    Choose serialized units
                  </legend>
                  {availability.freeUnits.map((u) => (
                    <label
                      key={u.id}
                      className="flex min-h-11 items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={units.includes(u.id)}
                        onChange={(e) =>
                          setUnits(
                            e.target.checked
                              ? [...units, u.id]
                              : units.filter((id) => id !== u.id),
                          )
                        }
                      />
                      {u.code} · {u.label}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <Field label="Quantity">
                  <Input
                    key={itemId}
                    type="number"
                    name="qty"
                    min={1}
                    step={1}
                    required
                    defaultValue={existing?.qty || 1}
                  />
                </Field>
              )}
            </>
          )}
        </State>
      )}
    </Form>
  );
}
function StaffAssignments({ detail }: { detail: BookingDetail }) {
  const me = useMe();
  const canAssign = supportsAccess(me)
    ? detail.capabilities.canManageStaff === true && can(me, "staff.assign")
    : detail.capabilities.canEdit;
  const people = usePages<Person>("/staff", { status: "active" });
  const roles = usePages<Schema<"JobRole">>("/assignment-roles", {
    active: "true",
  });
  const id = detail.booking.id;
  const [adding, setAdding] = useState(false);
  return (
    <Card
      title="Staff"
      icon={Users}
      action={
        canAssign && (
          <Button
            permission="staff.assign"
            variant="secondary"
            onClick={() => setAdding(true)}
          >
            + Assign
          </Button>
        )
      }
    >
      <div className="space-y-4 p-4">
        {detail.assignments.map((a) => (
          <div
            key={a.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"
          >
            <Avatar name={accountDisplayName(a.name)} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                {accountDisplayName(a.name)}
                {a.isLead && (
                  <Star
                    size={18}
                    className="fill-spark text-spark"
                    aria-label="Team lead"
                  />
                )}
              </p>
              <p className="text-xs text-muted">
                {a.isLead ? "Lead · " : ""}
                {a.roleName}
              </p>
            </div>
            {canAssign && (
              <Action
                method="DELETE"
                path={`/bookings/${id}/staff/${a.userId}`}
              >
                Remove
              </Action>
            )}
          </div>
        ))}
        {canAssign && adding && (
          <Modal title="Assign staff" onClose={() => setAdding(false)}>
            <AssignmentForm
              detail={detail}
              onDone={() => setAdding(false)}
              people={people.data?.pages.flatMap((p) => p.data) || []}
              roles={roles.data?.pages.flatMap((p) => p.data) || []}
            />
            <More query={people} />
            <More query={roles} />
          </Modal>
        )}
      </div>
    </Card>
  );
}
function AssignmentForm({
  detail,
  people,
  roles,
  onDone,
}: {
  detail: BookingDetail;
  people: Person[];
  roles: Schema<"JobRole">[];
  onDone: () => void;
}) {
  const a = useWrite();
  return (
    <Form
      permission="staff.assign"
      submit="Assign or update staff"
      onSubmit={async (d) => {
        await a.write(
          "PUT",
          `/bookings/${detail.booking.id}/staff/${text(d, "userId")}`,
          {
            assignmentRoleId: text(d, "assignmentRoleId"),
            isLead: d.get("isLead") === "on",
          },
        );
        onDone();
      }}
    >
      <FormFields
        fields={[
          {
            name: "userId",
            label: "Staff member",
            type: "select",
            required: true,
            options: people
              .filter((p) => p.role !== "owner")
              .map((p) => ({ value: p.id, label: accountDisplayName(p.name) })),
          },
          {
            name: "assignmentRoleId",
            label: "Assignment role",
            type: "select",
            required: true,
            options: roles.map((r) => ({ value: r.id, label: r.name })),
          },
          {
            name: "isLead",
            label: "Make team lead (permanent workers only)",
            type: "checkbox",
          },
        ]}
      />
    </Form>
  );
}
function Returns({ detail }: { detail: BookingDetail }) {
  const id = detail.booking.id;
  const q = useApi<ReturnView>(`/bookings/${id}/return-checklist`);
  return (
    <Card title="Return checklist">
      <State query={q}>
        {q.data && (
          <>
            {q.data.checklist ? (
              <div className="space-y-3 p-4">
                <p className="text-sm font-semibold">
                  Submitted {fmtDate(q.data.checklist.submittedAt)}
                </p>
                {q.data.checklist.lines?.map((line, i) => (
                  <p key={i} className="text-sm">
                    {line.itemName || `Line ${i + 1}`}: {line.returnedQty}{" "}
                    returned · {line.damagedQty} damaged · {line.missingQty}{" "}
                    missing
                  </p>
                ))}
              </div>
            ) : detail.capabilities.canSubmitReturn ? (
              <ReturnForm key={id} detail={detail} view={q.data} />
            ) : (
              <Empty>
                The return checklist opens when the booking has ended and stock
                has been dispatched. Submission also requires permission.
              </Empty>
            )}
          </>
        )}
      </State>
    </Card>
  );
}
function ReturnForm({
  detail,
  view,
}: {
  detail: BookingDetail;
  view: ReturnView;
}) {
  const a = useWrite();
  const [lines, setLines] = useState(
    view.allocations.map((item) => ({
      allocationId: item.id,
      returnedQty: item.qty,
      damagedQty: 0,
      missingQty: 0,
      note: "",
      damagedUnitIds: [] as string[],
      missingUnitIds: [] as string[],
    })),
  );
  const [photos, setPhotos] = useState<Record<string, SelectedImage[]>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const ready = lines.every(
    (line) =>
      checked[line.allocationId] &&
      [line.returnedQty, line.damagedQty, line.missingQty].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) &&
      line.returnedQty + line.damagedQty + line.missingQty ===
        view.allocations.find((a) => a.id === line.allocationId)!.qty &&
      (!(line.damagedQty || line.missingQty) ||
        !!photos[line.allocationId]?.length),
  );
  return (
    <div className="p-4">
      <Form
        permission="bookings.return"
        submit="Submit return checklist"
        submitDisabled={!ready}
        confirmation={{
          title: "Submit checklist?",
          body:
            detail.booking.type === "rental"
              ? "Damaged items go to repair, missing items leave stock, and serviceable items become available."
              : "Damaged items go to repair, missing items leave stock, and serviceable items stay reserved through the event date.",
          confirmLabel: "Submit and release stock",
        }}
        onSubmit={async () => {
          for (const line of lines) {
            const allocation = view.allocations.find(
              (v) => v.id === line.allocationId,
            )!;
            if (
              line.returnedQty + line.damagedQty + line.missingQty !==
              allocation.qty
            )
              throw new UserInputError(
                `${allocation.itemName}: check the return counts. They need to add up to ${allocation.qty} items.`,
              );
            if (
              (line.damagedQty || line.missingQty) &&
              !photos[line.allocationId]?.length
            )
              throw new UserInputError(
                `${allocation.itemName}: add a photo of the damaged or missing items.`,
              );
            if (
              allocation.unitIds.length &&
              (line.damagedQty !== line.damagedUnitIds.length ||
                line.missingQty !== line.missingUnitIds.length)
            )
              throw new UserInputError(
                features.individualStockTracking
                  ? `${allocation.itemName}: choose which individual items were damaged or missing.`
                  : `${allocation.itemName}: only a full return can be recorded here. Ask the owner for help with damaged or missing items.`,
              );
          }
          const payload: Schema<"SubmitReturnChecklistRequest"> = {
            lines: await Promise.all(
              lines.map(async (line) => ({
                ...line,
                evidencePhotoIds: await uploadImages(
                  photos[line.allocationId] || [],
                  { purpose: "damage", bookingId: detail.booking.id },
                ),
              })),
            ),
          };
          await a.write(
            "POST",
            `/bookings/${detail.booking.id}/return-checklist`,
            payload,
          );
        }}
      >
        <p className="text-xs text-muted">
          Tick each item after checking it. Use Damaged or Missing to record
          exceptions.
        </p>
        {lines.map((line, i) => {
          const allocation = view.allocations[i];
          const fullReturnOnly =
            !features.individualStockTracking && allocation.unitIds.length > 0;
          return (
            <fieldset
              key={line.allocationId}
              className="space-y-3 rounded-xl border border-line p-3"
            >
              <legend className="px-1 font-semibold">
                {allocation.itemName} · {allocation.qty} dispatched
              </legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    required
                    aria-label={`Confirm return of ${allocation.itemName}`}
                    checked={!!checked[line.allocationId]}
                    className="size-5 accent-brand"
                    onChange={(e) =>
                      setChecked((current) => ({
                        ...current,
                        [line.allocationId]: e.target.checked,
                      }))
                    }
                  />
                  <span className="text-sm font-semibold">Item checked</span>
                </label>
                {!fullReturnOnly && (
                  <div className="flex gap-1">
                    {["damagedQty", "missingQty"].map((key) => (
                      <Button
                        key={key}
                        variant="ghost"
                        aria-label={`${allocation.itemName} ${key === "damagedQty" ? "damaged" : "missing"}`}
                        aria-expanded={
                          !!expanded[`${line.allocationId}-${key}`]
                        }
                        className="px-2 text-xs text-danger"
                        onClick={() =>
                          setExpanded((current) => ({
                            ...current,
                            [`${line.allocationId}-${key}`]:
                              !current[`${line.allocationId}-${key}`],
                          }))
                        }
                      >
                        {key === "damagedQty" ? "Damaged" : "Missing"}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(fullReturnOnly
                  ? (["returnedQty"] as const)
                  : (["returnedQty", "damagedQty", "missingQty"] as const)
                )
                  .filter(
                    (k) =>
                      k === "returnedQty" ||
                      expanded[`${line.allocationId}-${k}`] ||
                      line[k] > 0,
                  )
                  .map((k) => (
                    <Field
                      key={k}
                      label={
                        k === "returnedQty"
                          ? "Returned"
                          : k === "damagedQty"
                            ? "Damaged"
                            : "Missing"
                      }
                    >
                      <Input
                        required
                        readOnly={fullReturnOnly}
                        type="number"
                        min={0}
                        step={1}
                        value={line[k]}
                        onChange={(e) => {
                          setChecked((current) => ({
                            ...current,
                            [line.allocationId]: false,
                          }));
                          setLines((ls) =>
                            ls.map((l, j) =>
                              j === i
                                ? { ...l, [k]: Number(e.target.value) }
                                : l,
                            ),
                          );
                        }}
                      />
                    </Field>
                  ))}
              </div>
              {fullReturnOnly && (
                <p className="text-sm text-muted">
                  Only a full return can be recorded here for this existing
                  item. Ask the owner for help with damaged or missing items.
                </p>
              )}
              {features.individualStockTracking &&
                allocation.unitIds.map((unitId) => (
                  <Field key={unitId} label={`Unit ${unitId.slice(0, 8)}`}>
                    <Select
                      value={
                        line.damagedUnitIds.includes(unitId)
                          ? "damaged"
                          : line.missingUnitIds.includes(unitId)
                            ? "missing"
                            : "returned"
                      }
                      onChange={(e) =>
                        setLines((ls) =>
                          ls.map((l, j) =>
                            j === i
                              ? {
                                  ...l,
                                  damagedUnitIds: [
                                    ...l.damagedUnitIds.filter(
                                      (u) => u !== unitId,
                                    ),
                                    ...(e.target.value === "damaged"
                                      ? [unitId]
                                      : []),
                                  ],
                                  missingUnitIds: [
                                    ...l.missingUnitIds.filter(
                                      (u) => u !== unitId,
                                    ),
                                    ...(e.target.value === "missing"
                                      ? [unitId]
                                      : []),
                                  ],
                                }
                              : l,
                          ),
                        )
                      }
                    >
                      <option value="returned">Returned</option>
                      <option value="damaged">Damaged</option>
                      <option value="missing">Missing</option>
                    </Select>
                  </Field>
                ))}
              {(line.damagedQty > 0 || line.missingQty > 0) && (
                <div className="space-y-3 rounded-xl bg-paper p-3">
                  <p className="text-sm font-semibold">
                    Evidence photo required
                  </p>{" "}
                  <Field label="Note">
                    <Textarea
                      maxLength={500}
                      value={line.note}
                      onChange={(e) =>
                        setLines((ls) =>
                          ls.map((l, j) =>
                            j === i ? { ...l, note: e.target.value } : l,
                          ),
                        )
                      }
                    />
                  </Field>
                  <FilePicker
                    multiple
                    label="Add damage evidence"
                    value={photos[line.allocationId] || []}
                    onChange={(v) =>
                      setPhotos((p) => ({ ...p, [line.allocationId]: v }))
                    }
                  />
                </div>
              )}
            </fieldset>
          );
        })}
        <p className="text-xs text-muted" aria-live="polite">
          {Object.values(checked).filter(Boolean).length} of {lines.length}{" "}
          items checked
        </p>
      </Form>
    </div>
  );
}
function Tasks({
  detail,
  view: requestedView,
}: {
  detail: BookingDetail;
  view?: "my" | "team";
}) {
  const c = detail.capabilities;
  const me = useMe();
  const view = requestedView || (c.canViewTeamTasks ? "team" : "my");
  const q = usePages<Schema<"WorkerTask">>(
    `/bookings/${detail.booking.id}/tasks`,
    { view },
  );
  const [editor, setEditor] = useState<{
    workerId: string;
    task?: Schema<"WorkerTask">;
  } | null>(null);
  const meta = q.data?.pages[0] as unknown as
    { readOnly?: boolean; progress?: Schema<"TaskProgress"> } | undefined;
  const readOnly = !!meta?.readOnly || detail.booking.status !== "confirmed";
  const tasks = q.data?.pages.flatMap((p) => p.data) || [];
  const recipients =
    view === "my"
      ? [me!.id]
      : [
          ...new Set([
            ...detail.assignments.map((a) => a.userId),
            ...tasks.map((t) => t.workerId),
          ]),
        ];
  return (
    <Card
      icon={ClipboardList}
      title={view === "my" ? "My tasks" : "Team tasks"}
      hint={
        view === "team"
          ? "Give assigned workers their own checklists. Keep instructions operational and exclude customer names and phone numbers."
          : undefined
      }
      action={
        meta?.progress && (
          <Badge>
            {meta.progress.completedCount} / {meta.progress.totalCount} complete
          </Badge>
        )
      }
    >
      {readOnly && (
        <p className="border-b border-line px-4 py-3 text-xs text-muted">
          Task history is read-only. Tasks can be changed on confirmed bookings.
        </p>
      )}
      <State query={q}>
        {recipients.map((workerId) => {
          const rows = tasks.filter(
            (t) => t.workerId === workerId && !t.removedAt,
          );
          const removed = tasks.filter(
            (t) => t.workerId === workerId && t.removedAt,
          );
          const person = detail.assignments.find((a) => a.userId === workerId);
          const name =
            accountDisplayName(person?.name) ||
            accountDisplayName(
              tasks.find((t) => t.workerId === workerId)?.workerName,
            ) ||
            "Former worker";
          const manage =
            view === "team" && c.canManageTasks && !readOnly && !!person;
          return (
            <section
              key={workerId}
              aria-label={view === "team" ? `${name} tasks` : "Your checklist"}
              className="space-y-3 border-b border-line p-4"
            >
              {view === "team" && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{name}</h3>
                    <p className="text-xs text-muted">
                      {rows.filter((t) => t.completedAt).length} / {rows.length}{" "}
                      complete
                      {!person ? " · No longer assigned; history only" : ""}
                    </p>
                  </div>
                  {manage && (
                    <Button
                      variant="secondary"
                      onClick={() => setEditor({ workerId })}
                    >
                      Add task
                    </Button>
                  )}
                </div>
              )}
              {rows.length ? (
                <ul className="divide-y divide-line">
                  {rows.map((task) => (
                    <li key={task.id} className="space-y-2 py-3">
                      {view === "my" ? (
                        <TaskCompletion
                          task={task}
                          bookingId={detail.booking.id}
                          disabled={
                            readOnly ||
                            !c.canCompleteOwnTasks ||
                            !!task.completedAt ||
                            task.workerId !== me?.id
                          }
                        />
                      ) : (
                        <>
                          <div className="flex items-start gap-2">
                            <Badge tone={task.completedAt ? "ok" : "neutral"}>
                              {task.completedAt ? "Done" : "To do"}
                            </Badge>
                            <p className="min-w-0 break-words text-sm">
                              {task.text}
                            </p>
                          </div>
                          {task.completedAt && (
                            <p className="text-xs text-muted">
                              Completed {fmtDateTime(task.completedAt)}
                            </p>
                          )}
                        </>
                      )}
                      {manage && (
                        <div className="flex flex-wrap gap-1">
                          {task.completedAt ? (
                            <Action
                              method="PUT"
                              path={`/bookings/${detail.booking.id}/tasks/${task.id}/completion`}
                              body={{ completed: false }}
                            >
                              Reopen
                            </Action>
                          ) : (
                            <Button
                              variant="ghost"
                              onClick={() => setEditor({ workerId, task })}
                            >
                              Edit
                            </Button>
                          )}
                          <Action
                            method="DELETE"
                            path={`/bookings/${detail.booking.id}/tasks/${task.id}`}
                            danger
                          >
                            Remove
                          </Action>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>
                  {view === "my"
                    ? "Your team lead has not added tasks yet."
                    : "No tasks assigned yet."}
                </Empty>
              )}
              {view === "team" && removed.length > 0 && (
                <details className="text-xs text-muted">
                  <summary className="min-h-11 cursor-pointer py-3">
                    Removed tasks ({removed.length})
                  </summary>
                  <ul className="space-y-3">
                    {removed.map((task) => (
                      <li key={task.id}>
                        <p className="break-words">{task.text}</p>
                        <p>
                          Removed{" "}
                          {task.removedAt && fmtDateTime(task.removedAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
        {recipients.length === 0 && <Empty>No workers assigned.</Empty>}
        <More query={q} />
      </State>
      {editor && (
        <Modal
          title={editor.task ? "Edit task" : "Add task"}
          onClose={() => setEditor(null)}
        >
          <WriteForm
            method={editor.task ? "PATCH" : "POST"}
            path={`/bookings/${detail.booking.id}/tasks${editor.task ? `/${editor.task.id}` : ""}`}
            fields={[
              ...(!editor.task
                ? [
                    {
                      name: "workerId",
                      label: "Worker",
                      type: "select" as const,
                      required: true,
                      value: editor.workerId,
                      options: detail.assignments.map((a) => ({
                        value: a.userId,
                        label: accountDisplayName(a.name),
                      })),
                    },
                  ]
                : []),
              {
                name: "text",
                label: "Task instruction",
                type: "textarea",
                required: true,
                maxLength: 500,
                value: editor.task?.text,
                hint: "Do not include customer names or phone numbers.",
              },
            ]}
            body={(data) =>
              editor.task
                ? { text: text(data, "text") }
                : { workerId: text(data, "workerId"), text: text(data, "text") }
            }
            submit={editor.task ? "Save task" : "Assign task"}
            onDone={() => setEditor(null)}
          />
        </Modal>
      )}
    </Card>
  );
}
function TaskCompletion({
  task,
  bookingId,
  disabled,
}: {
  task: Schema<"WorkerTask">;
  bookingId: string;
  disabled: boolean;
}) {
  const a = useWrite();
  const operation = useOperation();
  const [error, setError] = useState<unknown>(null);
  return (
    <>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input
          type="checkbox"
          checked={!!task.completedAt || operation.pending}
          disabled={disabled || operation.pending}
          aria-label={`Complete task: ${task.text}`}
          className="mt-0.5 size-5 shrink-0 accent-brand"
          onChange={() => {
            setError(null);
            void operation
              .run(
                () =>
                  a.write(
                    "PUT",
                    `/bookings/${bookingId}/tasks/${task.id}/completion`,
                    { completed: true },
                  ),
                "Task marked complete.",
              )
              .catch(setError);
          }}
        />
        {operation.pending && (
          <LoaderCircle
            size={18}
            className="animate-spin"
            aria-label="Saving task"
          />
        )}
        <span className="min-w-0">
          <span
            className={`block break-words text-sm ${task.completedAt ? "text-muted line-through" : "font-semibold"}`}
          >
            {task.text}
          </span>
          {task.completedAt && (
            <span className="mt-0.5 block text-xs text-muted">
              Completed {fmtDateTime(task.completedAt)}
            </span>
          )}
        </span>
      </label>
      {error != null && <Failure error={error} />}
    </>
  );
}
