"use client";
import { UserInputError } from "@/lib/errors";
import { can, canMaintainStockPrices } from "@/lib/permissions";
import { pricePaise, type StockPrice } from "@/lib/invoices";
import { inr } from "@/lib/format";
import { usePermission } from "@/components/AccessContext";
import { features } from "@/lib/features";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarSearch, Package } from "lucide-react";
import { use, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  LinkButton,
  Modal,
  NotAllowed,
  PageTitle,
  Select,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import { useApi, useMe, usePages, useWrite } from "@/lib/api/hooks";
import { uploadImages, type SelectedImage } from "@/lib/api/media";
import type { Response, Schema, StockItem, Unit } from "@/lib/api/types";
import {
  Action,
  compact,
  Form,
  FormFields,
  More,
  num,
  Search,
  State,
  text,
  WriteForm,
} from "./common";
import { FilePicker, PrivateImage } from "./media";
import { fmtDateTime, isoToInput, inputToIso } from "@/lib/time";
export function StockPage() {
  const me = useMe();
  const [tab, setTab] = useState("inventory");
  const [from, setFrom] = useState(() => isoToInput(new Date().toISOString()));
  const [to, setTo] = useState(() =>
    isoToInput(new Date(Date.now() + 3600000).toISOString()),
  );
  const valid = !!from && !!to && to > from;
  const availability = usePages<Schema<"AvailabilityRow">>(
    "/stock/availability",
    valid ? { from: inputToIso(from), to: inputToIso(to) } : {},
    valid &&
      can(me, "stock.view", me?.role !== "worker") &&
      tab === "inventory",
  );
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("true");
  const [adding, setAdding] = useState(false);
  const q = usePages<StockItem>(
    "/stock/items",
    { q: search, active },
    can(me, "stock.view", me?.role !== "worker") && tab === "inventory",
  );
  if (!can(me, "stock.view", me?.role !== "worker")) return <NotAllowed />;
  return (
    <>
      <PageTitle
        title="Stock"
        sub="See what is free for any date and time."
        action={
          tab === "inventory" && (
            <Button permission="stock.create" onClick={() => setAdding(true)}>
              + Add item
            </Button>
          )
        }
      />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "inventory", label: "Inventory" },
          ...(can(me, "assets.view", true)
            ? [{ id: "assets", label: "Company assets" }]
            : []),
        ]}
      />
      {tab === "assets" ? (
        <Assets />
      ) : (
        <>
          <Card
            icon={CalendarSearch}
            title="Check availability"
            hint="Choose when you need the items."
          >
            <div className="grid gap-3 p-4 sm:grid-cols-3">
              <Field label="From">
                <Input
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </Field>
              <Field label="To">
                <Input
                  type="datetime-local"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
              <Field label="Search">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Item name"
                />
              </Field>
            </div>
            {!valid && (
              <p className="px-4 pb-4 text-sm text-danger">
                The To time must be after the From time.
              </p>
            )}
          </Card>
          <Field label="Status">
            <Select value={active} onChange={(e) => setActive(e.target.value)}>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
          </Field>
          {valid && (
            <State query={availability}>
              <More query={availability} />
            </State>
          )}
          <Card
            icon={Package}
            title="All items"
            hint="The bar shows how much is free and how much is held for bookings."
            action={
              <span className="flex gap-3 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-sm bg-chart-primary" />
                  Free
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-sm bg-chart-secondary" />
                  Held
                </span>
              </span>
            }
          >
            <State query={q}>
              <ul className="space-y-2 p-3">
                {q.data?.pages
                  .flatMap((p) => p.data)
                  .map((item) => {
                    const row = availability.data?.pages
                      .flatMap((p) => p.data)
                      .find((r) => r.stockItemId === item.id);
                    const ready = valid && !availability.isError && !!row;
                    const free = ready ? Math.max(0, row.availableQty) : 0;
                    const held = ready ? row.heldQty : 0;
                    const total = Math.max(1, free + held);
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/stock/${item.id}`}
                          className="block rounded-2xl bg-paper/70 px-4 py-4 hover:bg-mint-soft"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              {item.photos[0] && (
                                <PrivateImage
                                  src={item.photos[0].contentUrl}
                                  alt={item.name}
                                  className="size-12 shrink-0 rounded-lg object-cover"
                                />
                              )}
                              <div className="min-w-0">
                                <h2 className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                                  {item.name}
                                  {item.totalStock - item.inRepair <
                                    item.lowStockThreshold && (
                                    <Badge tone="danger">Low stock</Badge>
                                  )}
                                </h2>
                                <p className="tnum mt-0.5 text-xs text-muted">
                                  {item.category} · {item.totalStock} total
                                  stock{ready && ` · ${held} held`}
                                  {item.inRepair
                                    ? ` · ${item.inRepair} in repair`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="tnum text-lg font-semibold leading-none">
                                {ready ? free : "—"}
                              </div>
                              <div className="text-xs text-muted">
                                available
                              </div>
                            </div>
                          </div>
                          <div
                            aria-hidden
                            className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-paper"
                          >
                            {ready && free > 0 && (
                              <div
                                className="rounded-full bg-chart-primary"
                                style={{ width: `${(free / total) * 100}%` }}
                              />
                            )}
                            {ready && held > 0 && (
                              <div
                                className="rounded-full bg-chart-secondary"
                                style={{ width: `${(held / total) * 100}%` }}
                              />
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
              </ul>
              {!q.data?.pages[0].data.length && <Empty>No stock items.</Empty>}
              <More query={q} />
            </State>
          </Card>
        </>
      )}
      {adding && (
        <Modal title="Add stock item" onClose={() => setAdding(false)}>
          <ItemForm onDone={() => setAdding(false)} />
        </Modal>
      )}
    </>
  );
}
function ItemForm({ item, onDone }: { item?: StockItem; onDone: () => void }) {
  const a = useWrite();
  const me = useMe();
  const stockPricing = canMaintainStockPrices(me);
  const price = useApi<StockPrice>(
    `/pricing/stock-items/${item?.id || "new"}`,
    {},
    stockPricing && !!item,
  );
  const [files, setFiles] = useState<SelectedImage[]>([]);
  return (
    <Form
      submitDisabled={stockPricing && !!item && (!price.data || price.isError)}
      permission={item ? "stock.edit" : "stock.create"}
      onSubmit={async (data) => {
        const unit = text(data, "unit");
        if (/^[\d\s.,+-]+$/.test(unit))
          throw new UserInputError(
            "Enter a unit such as pcs or sets here. Use the quantity fields for numbers.",
          );
        const individualTracking =
          features.individualStockTracking && data.get("isSerialised") === "on";
        const body = compact({
          name: text(data, "name"),
          category: text(data, "category"),
          unit,
          lowStockThreshold: num(data, "lowStockThreshold"),
          ...(stockPricing
            ? {
                unitPricePaise: pricePaise(text(data, "unitPrice"), true),
                ...(item ? { priceRevision: price.data!.revision } : {}),
              }
            : {}),
          ...(item
            ? {}
            : {
                isSerialised: individualTracking,
                ...(!individualTracking
                  ? { openingQty: num(data, "openingQty") }
                  : {}),
              }),
        });
        const ids = files.length
          ? await uploadImages(files, {
              purpose: "stock",
              ...(item ? { stockItemId: item.id } : {}),
            })
          : [];
        if (item) {
          await a.write("PATCH", `/stock/items/${item.id}`, body);
        } else
          await a.write("POST", "/stock/items", { ...body, photoIds: ids });
        onDone();
      }}
    >
      <FormFields
        fields={[
          {
            name: "name",
            label: "Item name",
            required: true,
            value: item?.name,
            maxLength: 160,
          },
          {
            name: "category",
            label: "Category",
            required: true,
            value: item?.category,
            maxLength: 80,
          },
          {
            name: "unit",
            label: "Counted in",
            required: true,
            value: item?.unit || "pcs",
            maxLength: 40,
            hint: "For example: pcs, sets or metres. Use the quantity field for the number.",
          },
          {
            name: "lowStockThreshold",
            label: "Low-stock reminder",
            type: "number",
            min: 0,
            required: true,
            value: item?.lowStockThreshold || 0,
            hint: "Remind me when stock falls below this number.",
          },
          ...(!item
            ? [
                ...(features.individualStockTracking
                  ? [
                      {
                        name: "isSerialised",
                        label: "Track individual serialized units",
                        type: "checkbox" as const,
                      },
                    ]
                  : []),
                {
                  name: "openingQty",
                  label: "Starting quantity",
                  type: "number" as const,
                  min: 0,
                  step: 1,
                  required: true,
                  value: 0,
                  hint: "How many you already have. This becomes your starting stock total.",
                },
              ]
            : []),
        ]}
      />
      {stockPricing && (!item || price.data) && (
        <FormFields
          key={price.data?.revision || "new-price"}
          fields={[
            {
              name: "unitPrice",
              label: "Price per piece (₹)",
              type: "number",
              min: 0,
              step: 0.01,
              value:
                price.data?.unitPricePaise == null
                  ? ""
                  : price.data.unitPricePaise / 100,
              hint: "Client price charged once per booking. Leave blank for Not priced; enter 0 for free.",
            },
          ]}
        />
      )}
      {stockPricing && !!item && (
        <State query={price}>
          <span />
        </State>
      )}
      {!item && <FilePicker multiple value={files} onChange={setFiles} />}
    </Form>
  );
}
export function AddStockPage() {
  const me = useMe();
  const router = useRouter();
  if (!can(me, "stock.create", me?.role !== "worker")) return <NotAllowed />;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle
        title="Add stock item"
        sub="Enter the item, its starting quantity and any photos."
        action={
          <LinkButton href="/stock" variant="secondary">
            View stock
          </LinkButton>
        }
      />
      <Card>
        <div className="p-4">
          <ItemForm onDone={() => router.replace("/stock")} />
        </div>
      </Card>
    </div>
  );
}
export function StockDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const me = useMe();
  const q = useApi<StockItem>(
    `/stock/items/${id}`,
    {},
    can(me, "stock.view", me?.role !== "worker"),
  );
  const [edit, setEdit] = useState(false);
  if (!can(me, "stock.view", me?.role !== "worker")) return <NotAllowed />;
  return (
    <State query={q}>
      {q.data && (
        <>
          <PageTitle
            title={q.data.name}
            sub={`${q.data.category} · ${q.data.unit}`}
            action={
              <Button
                permission="stock.edit"
                variant="secondary"
                onClick={() => setEdit(true)}
              >
                Edit item
              </Button>
            }
          />
          <Card>
            <div className="p-4">
              <p className="text-lg font-semibold">
                Total {q.data.totalStock} · In repair {q.data.inRepair}
              </p>
              <StatusBadge status={q.data.active ? "active" : "inactive"} />
              <div className="mt-3">
                <Action
                  method="PATCH"
                  path={`/stock/items/${id}`}
                  body={{ active: !q.data.active }}
                >
                  {q.data.active ? "Retire item" : "Restore item"}
                </Action>
              </div>
            </div>
          </Card>
          <StockPhotos item={q.data} />
          {canMaintainStockPrices(me) && <StockClientPrice id={id} />}
          {q.data.isSerialised && features.individualStockTracking ? (
            <Units item={q.data} />
          ) : q.data.isSerialised ? (
            <Card title="Stock quantity">
              <p className="p-4 text-sm text-muted">
                Quantity updates aren’t available for this existing item. Create
                a new stock item to start recording quantities.
              </p>
            </Card>
          ) : (
            <Movements item={q.data} />
          )}
          <MovementHistory id={id} />
          {edit && (
            <Modal title="Edit stock item" onClose={() => setEdit(false)}>
              <ItemForm item={q.data} onDone={() => setEdit(false)} />
            </Modal>
          )}
        </>
      )}
    </State>
  );
}
function StockClientPrice({ id }: { id: string }) {
  const q = useApi<StockPrice>(`/pricing/stock-items/${id}`);
  const a = useWrite();
  const [editing, setEditing] = useState(false);
  return (
    <Card title="Client price">
      <State query={q}>
        {q.data && (
          <div className="space-y-3 p-4">
            <p>
              {q.data.unitPricePaise === null
                ? "Not priced"
                : `${inr(q.data.unitPricePaise)} per piece · once per booking`}
            </p>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              {q.data.unitPricePaise === null
                ? "Add stock price"
                : "Edit stock price"}
            </Button>
          </div>
        )}
      </State>
      {editing && q.data && (
        <Modal title="Stock price" onClose={() => setEditing(false)}>
          <Form
            submit="Save stock price"
            onSubmit={async (data) => {
              await a.write("PATCH", `/pricing/stock-items/${id}`, {
                unitPricePaise: pricePaise(text(data, "unitPrice"), true),
                revision: q.data!.revision,
              });
              setEditing(false);
            }}
          >
            <FormFields
              fields={[
                {
                  name: "unitPrice",
                  label: "Price per piece (₹)",
                  type: "number",
                  min: 0,
                  step: 0.01,
                  value:
                    q.data.unitPricePaise === null
                      ? ""
                      : q.data.unitPricePaise / 100,
                  hint: "Charged once per booking. Leave blank for Not priced; enter 0 for free. Issued invoices keep their original rates.",
                },
              ]}
            />
          </Form>
        </Modal>
      )}
    </Card>
  );
}
function StockPhotos({ item }: { item: StockItem }) {
  const a = useWrite();
  const [files, setFiles] = useState<SelectedImage[]>([]);
  return (
    <Card title="Photos">
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {item.photos.map((p, i) => (
            <div key={p.id}>
              <PrivateImage src={p.contentUrl} alt={item.name} />
              <div className="mt-2 flex flex-wrap gap-1">
                <Action
                  method="PUT"
                  path={`/stock/items/${item.id}/photos`}
                  body={{
                    photoIds: item.photos
                      .filter((x) => x.id !== p.id)
                      .map((x) => x.id),
                  }}
                >
                  Remove
                </Action>
                {i > 0 && (
                  <Action
                    method="PUT"
                    path={`/stock/items/${item.id}/photos`}
                    body={{
                      photoIds: [
                        p.id,
                        ...item.photos
                          .filter((x) => x.id !== p.id)
                          .map((x) => x.id),
                      ],
                    }}
                  >
                    Make first
                  </Action>
                )}
              </div>
            </div>
          ))}
        </div>
        <Form
          permission="stock.photos"
          submit="Add photos"
          onSubmit={async () => {
            if (!files.length)
              throw new UserInputError("Choose a photo before saving.");
            const ids = await uploadImages(files, {
              purpose: "stock",
              stockItemId: item.id,
            });
            await a.write("PUT", `/stock/items/${item.id}/photos`, {
              photoIds: [...item.photos.map((p) => p.id), ...ids],
            });
            setFiles([]);
          }}
        >
          <FilePicker multiple value={files} onChange={setFiles} />
        </Form>
      </div>
    </Card>
  );
}
function Units({ item }: { item: StockItem }) {
  const [status, setStatus] = useState("available");
  const q = usePages<Unit>(`/stock/items/${item.id}/units`, { status });
  return (
    <Card title="Serialized units">
      <div className="space-y-3 p-4">
        <Select
          aria-label="Unit status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["available", "repair", "retired"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <State query={q}>
          {q.data?.pages
            .flatMap((p) => p.data)
            .map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3"
              >
                <span className="text-sm">
                  {u.code} · {u.label} <StatusBadge status={u.status} />
                </span>
                <div className="flex gap-1">
                  {u.status !== "retired" &&
                    (u.status === "repair"
                      ? ["repaired", "write_off"]
                      : ["to_repair"]
                    ).map((action) => (
                      <Action
                        key={action}
                        path={`/stock/units/${u.id}/actions`}
                        body={{ action }}
                      >
                        {action.replace(/_/g, " ")}
                      </Action>
                    ))}
                </div>
              </div>
            ))}
          <More query={q} />
        </State>
        <WriteForm
          path={`/stock/items/${item.id}/units`}
          submit="Add unit"
          fields={[
            { name: "code", label: "Unit code", required: true, maxLength: 60 },
            {
              name: "label",
              label: "Unit label",
              required: true,
              maxLength: 120,
            },
          ]}
          body={(d) => ({ code: text(d, "code"), label: text(d, "label") })}
        />
      </div>
    </Card>
  );
}
function Movements({ item }: { item: StockItem }) {
  return (
    <Card title="Adjust quantity or resolve repairs">
      <div className="p-4">
        <WriteForm
          path={`/stock/items/${item.id}/movements`}
          fields={[
            {
              name: "reason",
              label: "Action",
              type: "select",
              required: true,
              value: "adjust",
              options: [
                { value: "adjust", label: "Adjust stock" },
                { value: "repaired", label: "Mark repaired" },
                { value: "write_off", label: "Write off repair stock" },
              ],
            },
            {
              name: "qty",
              label: "Quantity (signed for adjustment)",
              type: "number",
              required: true,
              step: 1,
            },
            {
              name: "note",
              label: "Note",
              type: "textarea",
              required: true,
              maxLength: 500,
            },
          ]}
          body={(d) =>
            text(d, "reason") === "adjust"
              ? {
                  reason: "adjust",
                  qtyDelta: num(d, "qty"),
                  note: text(d, "note"),
                }
              : {
                  reason: text(d, "reason"),
                  qty: num(d, "qty"),
                  note: text(d, "note"),
                }
          }
        />
      </div>
    </Card>
  );
}
function MovementHistory({ id }: { id: string }) {
  const q = usePages<Schema<"Movement">>(`/stock/items/${id}/movements`);
  return (
    <Card title="Movement history">
      <State query={q}>
        {q.data?.pages
          .flatMap((p) => p.data)
          .map((m) => (
            <div key={m.id} className="border-b border-line p-4 text-sm">
              <p className="font-semibold">
                {m.reason.replace(/_/g, " ")} · {m.qtyDelta}
              </p>
              <p className="text-xs text-muted">
                {fmtDateTime(m.createdAt)} · {m.note}
              </p>
            </div>
          ))}
        <More query={q} />
      </State>
    </Card>
  );
}
export function Assets() {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("true");
  const [category, setCategory] = useState("");
  const [edit, setEdit] = useState<Schema<"CompanyAsset"> | null | undefined>(
    undefined,
  );
  const canView = usePermission("assets.view");
  const q = usePages<Schema<"CompanyAsset">>("/infrastructure/assets", {
    q: search,
    active,
    category,
  });
  if (!canView) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button permission="assets.manage" onClick={() => setEdit(null)}>
          + Add company asset
        </Button>
        <Select
          aria-label="Asset status"
          value={active}
          onChange={(e) => setActive(e.target.value)}
        >
          <option value="true">Active</option>
          <option value="false">Retired</option>
        </Select>
      </div>
      <Search value={search} onChange={setSearch} />
      <Input
        aria-label="Asset category"
        placeholder="Filter category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      <State query={q}>
        {q.data?.pages
          .flatMap((p) => p.data)
          .map((asset) => (
            <Card key={asset.id}>
              <div className="space-y-2 p-4">
                <h2 className="font-semibold">{asset.name}</h2>
                <p className="text-sm text-muted">
                  {asset.category} · {asset.identifier} · {asset.location}
                </p>
                <p className="text-sm">{asset.notes}</p>
                <div className="flex gap-2">
                  <Button
                    permission="assets.manage"
                    variant="secondary"
                    onClick={() => setEdit(asset)}
                  >
                    Edit
                  </Button>
                  <Action
                    method="PATCH"
                    path={`/infrastructure/assets/${asset.id}`}
                    body={{ active: !asset.active }}
                  >
                    {asset.active ? "Retire" : "Restore"}
                  </Action>
                </div>
              </div>
            </Card>
          ))}
        {!q.data?.pages[0].data.length && <Empty>No company assets.</Empty>}
        <More query={q} />
      </State>
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit company asset" : "Add company asset"}
          onClose={() => setEdit(undefined)}
        >
          <WriteForm
            method={edit ? "PATCH" : "POST"}
            path={
              edit
                ? `/infrastructure/assets/${edit.id}`
                : "/infrastructure/assets"
            }
            fields={[
              {
                name: "name",
                label: "Name",
                required: true,
                maxLength: 100,
                value: edit?.name,
              },
              {
                name: "category",
                label: "Category",
                required: true,
                maxLength: 50,
                value: edit?.category,
              },
              {
                name: "identifier",
                label: "Identifier",
                maxLength: 100,
                value: edit?.identifier,
              },
              {
                name: "location",
                label: "Location",
                maxLength: 100,
                value: edit?.location,
              },
              {
                name: "notes",
                label: "Notes",
                type: "textarea",
                maxLength: 500,
                value: edit?.notes,
              },
            ]}
            body={(d) => ({
              name: text(d, "name"),
              category: text(d, "category"),
              identifier: text(d, "identifier"),
              location: text(d, "location"),
              notes: text(d, "notes"),
            })}
            onDone={() => setEdit(undefined)}
          />
        </Modal>
      )}
    </div>
  );
}
