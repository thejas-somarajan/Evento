"use client";
import { Building2 } from "lucide-react";
import { Card, NotAllowed, PageTitle } from "@/components/ui";
import { useMe } from "@/lib/api/hooks";
import { Vehicles } from "@/components/live/finance";
import { Assets } from "@/components/live/stock";
export default function InfrastructurePage() {
  const me = useMe();
  if (me?.role === "worker") return <NotAllowed />;
  return (
    <>
      <PageTitle title="Infrastructure" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Vehicles />
        <Card title="Company assets" icon={Building2}>
          <div className="p-4">
            <Assets />
          </div>
        </Card>
      </div>
    </>
  );
}
