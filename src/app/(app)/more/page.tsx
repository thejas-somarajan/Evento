"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { NotAllowed, PageTitle } from "@/components/ui";
import { supportsAccess } from "@/lib/permissions";
import { moreItemsFor } from "@/lib/ownerNavigation";
import { useMe } from "@/lib/api/hooks";

export default function MorePage() {
  const me = useMe();
  if (!me || (me.role === "worker" && !supportsAccess(me)))
    return <NotAllowed />;
  return (
    <>
      <PageTitle title="More" sub="Staff, stock and company tools." />
      <nav
        aria-label="More sections"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {moreItemsFor(me).map(({ href, label, icon: Icon, description }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-20 items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Icon size={24} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{label}</span>
              <span className="block text-xs text-muted">{description}</span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-brand" />
          </Link>
        ))}
      </nav>
    </>
  );
}
