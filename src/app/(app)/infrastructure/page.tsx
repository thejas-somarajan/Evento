"use client";

import { Building2, Car } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NotAllowed, PageTitle, Rows, Textarea, useAction } from "@/components/ui";
import { can } from "@/lib/policy";
import { saveCompanyAsset, saveVehicle } from "@/lib/services/infrastructure";
import { useDb, useMe, useStore } from "@/lib/store";
import type { CompanyAsset } from "@/lib/types";

export default function InfrastructurePage() {
  const db = useDb();
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const [editing, setEditing] = useState<CompanyAsset | "new">();
  const { error, handle } = useAction();
  if (!can(db, me, "infrastructure.manage")) return <NotAllowed />;
  return (
    <>
      <PageTitle title="Infrastructure" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Vehicles />
        <Card title="Company assets" icon={Building2} action={<Button onClick={() => setEditing("new")}>Add asset</Button>}>
          {db.companyAssets.length === 0 ? <Empty icon={Building2}>No company assets recorded.</Empty> : (
            <Rows>{db.companyAssets.map((asset) => (
              <li key={asset.id} className="space-y-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="break-words">{asset.name}</strong><Badge>{asset.category}</Badge>
                  {!asset.active && <Badge tone="gold">Retired</Badge>}
                </div>
                {(asset.identifier || asset.location) && <p className="break-words text-muted">{[asset.identifier, asset.location].filter(Boolean).join(" · ")}</p>}
                {asset.notes && <p className="break-words text-muted">{asset.notes}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditing(asset)}>Edit</Button>
                  <Button variant="ghost" onClick={() => handle(run((draft) =>
                    saveCompanyAsset(draft, me, { ...asset, active: !asset.active }), { requireStorage: true }))}>
                    {asset.active ? "Retire" : "Restore"}
                  </Button>
                </div>
              </li>
            ))}</Rows>
          )}
          {error && <div className="px-4 pb-3"><ErrorBox>{error}</ErrorBox></div>}
        </Card>
      </div>
      {editing && <AssetForm asset={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

function Vehicles() {
  const db = useDb();
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const [name, setName] = useState("");
  const [registration, setRegistration] = useState("");
  const { error, handle } = useAction();
  return (
    <Card title="Vehicles" icon={Car}>
      {db.vehicles.length === 0 ? <Empty icon={Car}>No vehicles recorded.</Empty> : (
        <Rows>{db.vehicles.map((vehicle) => (
          <li key={vehicle.id} className="flex flex-wrap items-center justify-between gap-1 px-4 py-2 text-sm">
            <div className="min-w-0 break-words">
              <strong>{vehicle.regNumber}</strong> <span className="text-muted">· {vehicle.name}</span>
              {!vehicle.active && <Badge className="ml-2">Retired</Badge>}
            </div>
            <Button variant="ghost" onClick={() => handle(run((draft) =>
              saveVehicle(draft, me, { ...vehicle, active: !vehicle.active }), { requireStorage: true }))}>
              {vehicle.active ? "Retire" : "Restore"}
            </Button>
          </li>
        ))}</Rows>
      )}
      <form className="grid gap-2 border-t border-line p-4 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        handle(run((draft) => saveVehicle(draft, me, { name, regNumber: registration }), { requireStorage: true }), () => {
          setName("");
          setRegistration("");
        });
      }}>
        <Field label="Name"><Input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Registration"><Input required value={registration} onChange={(event) => setRegistration(event.target.value)} /></Field>
        {error && <div className="sm:col-span-2"><ErrorBox>{error}</ErrorBox></div>}
        <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="secondary">Add vehicle</Button></div>
      </form>
    </Card>
  );
}

function AssetForm({ asset, onClose }: { asset?: CompanyAsset; onClose: () => void }) {
  const me = useMe()!;
  const run = useStore((state) => state.run);
  const [name, setName] = useState(asset?.name ?? "");
  const [category, setCategory] = useState(asset?.category ?? "");
  const [identifier, setIdentifier] = useState(asset?.identifier ?? "");
  const [location, setLocation] = useState(asset?.location ?? "");
  const [notes, setNotes] = useState(asset?.notes ?? "");
  const { error, handle } = useAction();
  return (
    <Modal title={asset ? "Edit company asset" : "Add company asset"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        handle(run((draft) => saveCompanyAsset(draft, me, { id: asset?.id, name, category, identifier, location, notes }), { requireStorage: true }), onClose);
      }}>
        <Field label="Name"><Input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Category"><Input required value={category} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. Office equipment" /></Field>
        <Field label="Identifier (optional)"><Input value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></Field>
        <Field label="Location (optional)"><Input value={location} onChange={(event) => setLocation(event.target.value)} /></Field>
        <Field label="Notes (optional)"><Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end"><Button type="submit">Save asset</Button></div>
      </form>
    </Modal>
  );
}
