// Mirrors the data model in FRD + HLD v2.0, section 9. Money is integer paise; times are UTC ISO strings.
export type Role = "owner" | "manager" | "worker";
export type WorkerType = "permanent" | "temporary";
export type UserStatus = "pending" | "active" | "inactive";

export interface User {
  id: string; name: string; phone: string; /** PIN or Owner-set password (Prototype notes, N11). */ pin: string; role: Role;
  workerType?: WorkerType; status: UserStatus; monthlySalaryPaise?: number;
  salaryRateChanges?: { effectiveMonth: string; amountPaise: number }[];
  failedPins: number; lockedUntil?: string; createdAt: string;
}

export type BookingType = "event" | "rental";
export type BookingStatus = "tentative" | "confirmed" | "completed" | "cancelled";
export type RentalCategory = "Furniture" | "Lighting" | "Audio" | "Decor" | "Linen" | "Power" | "Mixed equipment" | "Other";
export type Slot = "breakfast" | "lunch" | "dinner";

export interface Booking {
  id: string; type: BookingType; status: BookingStatus; title: string; slot: Slot;
  startAt: string; endAt: string; venueName: string; venueAddress: string; mapUrl: string;
  customerName: string; customerPhone: string; headcount: number; notes: string;
  createdAt: string; createdBy: string;
  rentalCategory?: RentalCategory;
}

export interface AssignmentRole { id: string; name: string; active: boolean }
export interface BookingStaff { id: string; bookingId: string; userId: string; assignmentRoleId: string; isLead: boolean }
export interface WorkerTask {
  id: string; bookingId: string; workerId: string; text: string;
  createdBy: string; createdAt: string; updatedAt: string;
  completedBy?: string; completedAt?: string; removedBy?: string; removedAt?: string;
}

export interface StockItem {
  id: string; name: string; category: string; unit: string;
  isSerialised: boolean; lowStockThreshold: number; active: boolean;
  photos?: string[];
}
export type UnitStatus = "available" | "repair" | "retired";
export interface StockUnit { id: string; stockItemId: string; code: string; label: string; status: UnitStatus }
export type MovementReason = "purchase" | "adjust" | "missing" | "to_repair" | "repaired" | "write_off";
export interface StockMovement {
  id: string; stockItemId: string; stockUnitId?: string; qtyDelta: number; reason: MovementReason;
  fromRepair?: boolean; bookingId?: string; ledgerEntryId?: string; note?: string; createdAt: string; createdBy: string;
}

export type DispatchStatus = "pending" | "dispatched" | "returned";
export interface BookingItem {
  id: string; bookingId: string; stockItemId: string; qty: number; unitIds: string[];
  dispatchStatus: DispatchStatus; dispatchedAt?: string; dispatchedBy?: string; releasedAt?: string;
}
export interface ReturnLine { id: string; bookingItemId: string; returnedQty: number; damagedQty: number; missingQty: number; note?: string }
export interface ReturnChecklist { id: string; bookingId: string; submittedBy: string; submittedAt: string }

export interface Attendance {
  id: string; userId: string; bookingId?: string; checkInAt: string; checkOutAt?: string; editedBy?: string; editReason?: string;
}
export interface LeaveRequest {
  id: string; userId: string; fromDate: string; toDate: string; reason: string;
  status: "pending" | "approved" | "rejected"; decidedBy?: string;
}
export interface Vehicle { id: string; name: string; regNumber: string; active: boolean }
export interface CompanyAsset {
  id: string; name: string; category: string; identifier?: string; location?: string; notes?: string; active: boolean;
}

export interface TempSettlement {
  spentPaise: number; returnedPaise: number; spentOn?: string; note?: string; receipts: string[];
  submittedBy: string; submittedAt: string; approvedBy?: string; approvedAt?: string; ledgerEntryId?: string;
}
export interface TempExpense {
  id: string; bookingId: string; workerId: string; amountPaise: number; reason: string;
  status: "pending" | "rejected" | "cancelled" | "issued" | "review" | "settled";
  createdBy: string; createdAt: string; issuedBy?: string; issuedAt?: string; issuedOn?: string;
  decisionNote?: string; settlement?: TempSettlement;
}

export type LedgerType = "income" | "expense";
export type IncomeCategory = "Rental" | "Event management" | "Event advance" | "Damage payment";
export type ExpenseCategory = "Purchase" | "Petrol" | "Salary" | "Temp wage" | "Advance" | "Event expense" | "Temp expense" | "Other";
export type LedgerCategory = IncomeCategory | ExpenseCategory;
export interface LedgerEntry {
  id: string; type: LedgerType; category: LedgerCategory; amountPaise: number; entryDate: string;
  bookingId?: string; vehicleId?: string; staffUserId?: string; note?: string;
  tempExpenseId?: string;
  payrollMonth?: string;
  voidedAt?: string; voidReason?: string; createdAt: string; createdBy: string;
}
export interface PurchaseLine { id: string; ledgerEntryId: string; stockItemId: string; qty: number; ratePaise: number }

export type PhotoKind = "gallery" | "work" | "damage" | "bill";
export interface Photo {
  id: string; bookingId?: string; ledgerEntryId?: string; returnLineId?: string; kind: PhotoKind;
  src: string; uploadedBy: string; selected: boolean; createdAt: string;
}
export interface GalleryLink { bookingId: string; token: string; enabled: boolean }
export interface StoredAlert { id: string; kind: "stock_conflict"; bookingId: string; message: string; createdAt: string; resolvedAt?: string }
export interface AuditLog { id: string; userId: string; action: string; entity: string; entityId: string; summary: string; before?: string; after?: string; at: string }
export interface Settings {
  slots: Record<Slot, { start: string; end: string }>;
  notReturnedHours: number;
}

export interface Db {
  seedDay: string;
  users: User[]; bookings: Booking[]; assignmentRoles: AssignmentRole[]; bookingStaff: BookingStaff[];
  stockItems: StockItem[]; stockUnits: StockUnit[]; movements: StockMovement[]; bookingItems: BookingItem[];
  returnLines: ReturnLine[]; checklists: ReturnChecklist[]; attendance: Attendance[]; leave: LeaveRequest[];
  vehicles: Vehicle[]; ledger: LedgerEntry[]; purchaseLines: PurchaseLine[]; photos: Photo[];
  companyAssets: CompanyAsset[]; tempExpenses: TempExpense[]; workerTasks: WorkerTask[];
  galleryLinks: GalleryLink[]; alerts: StoredAlert[]; dismissedAlerts: string[]; audit: AuditLog[]; settings: Settings;
}

export interface Shortage { itemId: string; itemName: string; needed: number; free: number; holders: { bookingId: string; title: string; qty: number }[] }
export type Result = { ok: true; id?: string; warning?: string } | { ok: false; error: string; shortages?: Shortage[] };
