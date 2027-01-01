# MMSI Service Portal — Officer & Admin Guide

## Customer (applicant)
1. Register / log in. Verify your email (Dashboard shows the resend button).
2. **My Vessels** → add a vessel (name, registration/IMO, call sign, type).
3. **Services** → choose a service → **Apply Now** → fill the form → upload documents per SL (max 300 KB PDF/JPG/PNG; a remark like "Not applicable" is required for a missing mandatory document) → **Review and Submit**.
4. **My Dashboard** shows applications, MMSI numbers, demand notes, payments, security deposit, uploaded documents, notifications.
5. **Track Application** → enter the reference number (e.g. APP-2026-XXXXXXXX) to see the progress timeline.
6. When a Demand Note is issued: **Billing & Payments** → view demand note → **Pay Now** (simulated payment; choose bKash/Card/SSLCommerz/ekpay) → receipt ("Print / Save as PDF").
7. Complaints & queries: **Support & Queries** on the dashboard.

## Officer Dashboard (`/admin/officer.html`)
- Queue tiles (click to filter): Awaiting Verification, Under Review, Returned for Correction, Demand Note Pending, Payment Pending, Payment Verification, Completed, Rejected.
- Filters: queue, search (reference / organisation / vessel), **Only assigned to me**.
- **Officer workload** table shows assigned application count per officer.
- Open a row:
  - **Start review** (Submitted/Resubmitted → Under Review)
  - **Return for correction** / **Approve** / **Reject** (message to applicant is required for the first two)
  - **Assignment**: pick an officer (officer/admin users) → **Assign**, or **Release** (audit-logged)
  - **Internal remarks** (staff-only) and the **Application progress** timeline with officer names.

## Review Applications (`/admin/applications.html`)
Same review flow plus (admin only): **Issue Demand Note** (total from the service catalogue, breakdown shown) and, after payment, **Allocate MMSI** (9 digits starting with 405).

## MIS & Reports (`/admin/mis.html`)
- Filters: From/To date, Category, Company, search → apply to every report.
- Tabs: Overview · Category-wise (incl. service-wise) · Company-wise · MMSI Allocation · Demand Notes · Payments & Revenue · Security Deposit · Deactivation.
- Export per report: **CSV**, **Excel (.xls)**, **Print / PDF**. Tables page in 50 rows ("Show more").
- **Record security deposit refund / adjustment** (revenue/admin/superadmin) — saved to `adjustments` and listed under the Security Deposit tab.
- **Calculation rules**: deduction % (saved to `settings/mis`) — see `CALCULATIONS.md`.

## Service Management (`/admin/services.html`) — admin/superadmin
- **Load default services** once to seed `services` from the built-in catalogue.
- **Edit** any service: name, category, description, fees (application, allocation, deposit, handling), VAT %, enabled.
- **Enable/Disable** — disabled services cannot receive new applications.
- Total stored per service = application + allocation + VAT + deposit (VAT only on app + allocation). Demand notes use this stored total (rules enforce it).

## Global Search (`/admin/search.html`) — officer/admin/revenue
One box searches applications, demand notes, payments, MMSI allocations and vessels; results grouped in tables, max 50 rows per group.

## Notifications
Generated automatically: application submitted, status change (review/return/approve/reject), demand note issued, MMSI allocated, simulated payment recorded. Customers see them on the Dashboard with **Mark all as read**.


## Organization accounts (Phases A–E)

Customer:
- Register once at `/register-organization` (organization + contact details + 7 documents). Status starts as *Pending Admin Approval*; the dashboard is blocked until BTCL approves and the email is verified.
- `/pending` shows the status, remarks and the verification history; "Send verification email" / "I have verified — activate account"; when rejected or information is requested use "Update and resubmit" (`register-organization?update=1`).
- `/applicant/organization` — verified profile, change requests (admin re-verification), organization documents (preview/download/replace/remove).
- `/applicant/vessels` — add vessels (organization name prefilled, IMO, call sign, multiple Inmarsat-C serials), see verification status, documents.
- `/application.html` — choose a Verified vessel → organization + vessel details are filled automatically; reuse previously uploaded documents.
- `My Bills & Payment` (side menu / dashboard link) — open a demand note → Pay Now (simulated).

Admin (admin / superadmin):
- `/admin/organizations` — pending registrations, approve / reject / request information, internal remarks, documents preview, profile update requests.
- `/admin/vessels` — vessel registration & verification (status tabs, search, verify / reject / request information, history).
- `/admin/search` — one search across organizations, applications, demand notes, payments, MMSI allocations and vessels.
