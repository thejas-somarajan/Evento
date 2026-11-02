# Evento: demo script

About 10 minutes. Sample data rebuilds each day. To start clean, log in as Owner and go to **Settings → Prototype notes → Reset demo**.

Say first: this is a frontend prototype of FRD + HLD v2.0. There is no server, data stays in this browser, and all names and amounts are invented.

## 1. Owner: the whole business (2 min)
Log in as **Owner**.
- **Home:** today's bookings, staff checked in, stock out, alerts. The bell shows the same alerts.
- **Calendar:** Tentative is outlined, Confirmed is filled, Completed is grey. Approved leave shows too. Tap a date to start a booking.
- **Wedding Reception, Sat:** the status steps and the "What to do next" card show where it stands. Then go through the six tabs.

## 2. Stock conflict (1 min)
Open **Corporate Annual Day** (Tentative) and tap **Confirm booking**.
- Confirmation is blocked. The list names the bookings holding the chairs, including the overdue wedding whose items never came back.
- This clears in step 3, once the items come back.

## 3. Team lead: event day (3 min)
Log out and log in as **Team lead** (Anil).
- **Today:** no customer name, phone or money. Two jobs today, so check-in asks which one.
- Tap **Open** on the Housewarming job and tick a dispatch line.
- Tap the **Not returned** alert, then **Return checklist**:
  - Enter Chairs 135 returned, 3 damaged, 1 missing. Submit: blocked because the count doesn't balance.
  - Change missing to 2. Submit: blocked because a photo is required.
  - Tap **Use sample**, then submit. Stock is released and the booking is Completed.
- Tap **Log petrol**: a vehicle and bill are required.

## 4. Back to the Owner (2 min)
Log in as **Owner** again.
- **Corporate Annual Day → Confirm booking** now succeeds.
- **Stock → Chairs:** 2 missing and 3 in repair in the history. **Mark repaired** returns them.
- **Reports:** income vs expense, profit per booking, damage, salary and petrol.
- **Staff → + Add user:** add a temporary worker with a password, log out, and log in as them with that phone number and password. No approval is needed.
- **Anniversary: Thomas & Reena → Photos:** select photos and share the link. **Open** shows the customer page, with no login and no personal data.

## 5. Other roles (2 min)
- **Manager:** same operations, but Entries shows only their own entries, plus temp payments. No Reports, totals or salary. Approve a temp under **Staff**.
- **Permanent worker** (Biju): own schedule and expenses, no lead powers. Own entries are editable for 24 hours.
- **Temporary worker** (Rahul): Today, Schedule and Me only.
- **Pending temp** (Akhil): sees "Approval pending" and nothing else. New temps can use **Sign up** on the login page.

## Points to raise with the client
See **Settings → Prototype notes**. The main ones: Owner-set passwords (N11), the Owner having no attendance of their own (N12), the temp balance definition (N5), the Manager's view of booking expenses (N2), and open points O1 to O6.
