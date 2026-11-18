"use client";

import { useState } from "react";
import { LedgerFormModal } from "@/components/LedgerForm";
import { CashForm } from "@/components/TempExpenses";
import { Field, Select } from "@/components/ui";
import { categoryLabel, ledgerCategories } from "@/lib/ledgerCategories";
import { tempExpenseRecipients } from "@/lib/services/tempExpenses";
import { useDb } from "@/lib/store";
import type { LedgerCategory, LedgerType } from "@/lib/types";

export function AccountEntryModal({ type, month, onClose }: { type: LedgerType; month: string; onClose: () => void }) {
  const db = useDb();
  const categories = [...ledgerCategories[type]];
  const [category, setCategory] = useState<LedgerCategory>(type === "income" ? "Event management" : "Other");
  if (category === "Temp expense") {
    const bookingIds = db.bookings.filter((booking) => booking.type === "event" && booking.status === "confirmed" &&
      tempExpenseRecipients(db, booking.id).length > 0).map((booking) => booking.id);
    return <CashForm bookingIds={bookingIds} intro={
      <Field label="Category">
        <Select value={category} onValueChange={(value) => setCategory(value as LedgerCategory)}>
          {categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}
        </Select>
      </Field>
    } onClose={onClose} />;
  }
  return <LedgerFormModal categories={categories} selectedCategory={category} onCategoryChange={setCategory}
    type={type} payrollPeriod={month} onClose={onClose} />;
}
