"use client";
import { useMe } from "@/lib/api/hooks";
import {
  canOperate,
  canReviewPayments,
  supportsWorkerPolicy,
} from "@/lib/permissions";
import { NotAllowed, PageTitle } from "@/components/ui";
import { SalaryAdvanceReview } from "./salary";
import { CashPanel } from "./cash";

export function ApprovalsPage() {
  const me = useMe();
  if (!supportsWorkerPolicy(me) || !canReviewPayments(me))
    return <NotAllowed />;
  return (
    <div className="space-y-4">
      <PageTitle
        title="Approvals"
        sub="Review requests and record money handovers."
      />
      <SalaryAdvanceReview />
      {(canOperate(me, "cash.issue") || canOperate(me, "cash.approve")) && (
        <CashPanel />
      )}
    </div>
  );
}
