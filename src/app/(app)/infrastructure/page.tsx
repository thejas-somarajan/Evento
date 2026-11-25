"use client";
import { Building2 } from "lucide-react";
import { Card, NotAllowed, PageTitle } from "@/components/ui";
import { can } from "@/lib/permissions";
import { useMe } from "@/lib/api/hooks";
import { Vehicles } from "@/components/live/finance";
import { Assets } from "@/components/live/stock";
export default function InfrastructurePage() {
  const me = useMe();
  if (
    !can(me, "vehicles.view", me?.role !== "worker") &&
    !can(me, "assets.view", me?.role !== "worker")
  )
    return <NotAllowed />;
  return (
    <>
      <PageTitle title="Infrastructure" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {can(me, "vehicles.view", true) && <Vehicles />}
        {can(me, "assets.view", true) && (
          <Card title="Company assets" icon={Building2}>
            <div className="p-4">
              <Assets />
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
