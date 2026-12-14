# AGENTS.md — Lunchmate Canteen Ordering System

## 1. Project Overview & Academic Context
- **Project Name:** Lunchmate
- **Domain:** Web-based Multi-Tenant Canteen Ordering & Queue Display System.
- **Course Context:** Final Project Pemrograman Web (ET234305 | Semester 3 | Dept. Teknologi Informasi ITS).
- **Goal:** Solve physical canteen queues and order miscommunication by allowing buyers to order from multiple tenants via web, simulate QRIS payment, generate tenant-specific queue tickets, and broadcast live order statuses on a public canteen TV Display.
- **Source of truth:** `FEATURES.md` defines Lunchmate behavior and scope. The `2NDHALF` project is a reference for technologies and implementation patterns only; do not copy its product-management domain, schema, or `/products` endpoints into Lunchmate.
- **Admin authentication safety override:** If `FEATURES.md` describes a hidden Admin UI sequence, it may only reveal the login UI; never use it to authenticate or authorize. Do not copy or store fixed Admin credentials. Use one securely provisioned Admin account with email/password and email OTP; enforce the `ADMIN` role on the backend.

---

## 2. Tech Stack & Architecture
Follow a strict separation of concerns between frontend and backend:
- **Frontend:** React with TypeScript, Vite, React Router 7 (`react-router` package), Tailwind CSS 4, and Fetch API. Use the versions declared in the relevant package manifest. QRIS is a simulation; do not integrate a real payment gateway.
- **Backend:** Node.js with TypeScript and Express 4, exposing a REST API. Keep route definitions, controllers, and middleware separated; parse JSON requests and use centralized request logging.
- **Database & ORM:** PostgreSQL (local or Neon) with Prisma 7. Use `@prisma/adapter-pg` and `pg` for the PostgreSQL driver adapter. Use `DATABASE_URL` (direct) for Prisma migrations and `DATABASE_URL_POOLED` for runtime connections. Keep both values in environment configuration; never commit secrets.
- **Authentication:** Email/password authentication with one unique email per account and JWT-based sessions with role-based access control (RBAC). Store password hashes, never plaintext passwords.
- **Email OTP:** OTP is required only for Admin login, not Tenant login. If another line in `FEATURES.md` mentions Tenant OTP, follow this Admin-only rule. Store Admin OTP records in a dedicated Neon PostgreSQL table managed by Prisma. Admin codes expire after one minute. Store only hashes, track expiry/use/attempts, and limit resend and verification attempts. Use an external email delivery service; require successful OTP verification before issuing an Admin JWT.
- **Development integration:** Use Vite's development proxy for frontend API requests rather than hard-coding backend host URLs in components.

---

## 3. User Roles & Permissions (RBAC)
There are 4 distinct roles in the system:
1. **`Customer` (Pembeli):**
   - Self-registers via web registration form (auto-assigned role `USER`).
   - Registers and logs in with a unique email and password.
   - Browses/searches tenants and menus, configures optional menu add-ons, and adds per-item notes.
   - Checks out with one tenant at a time and uses the simulated QRIS flow; can cancel a pending order.
   - Views personal order history, receipts, and order-status notifications.
2. **`TENANT` (Penjual):**
   - Applies for an account; Admin approval creates a unique Tenant ID linked to the applicant's email.
   - Logs in with the Tenant ID, registered email, and password; verify that the Tenant ID and email uniquely match. Tenant login does not use OTP.
   - Manages their own menu, add-on groups/options, availability, opening state, orders, and financial summary.
   - Updates eligible order statuses and must provide a reason when canceling an order.
3. **`DISPLAY` (Layar Antrian Kantin):**
   - Reached directly from the Display option on the login page; no account login is required by `FEATURES.md`.
   - Read-only, full-screen display with **Processed** and **Ready** columns and a control to return to login.
   - Shows the three most recently processed tickets and three most recently readied tickets; polls for updates every 3–5 seconds.
4. **`ADMIN`:**
   - Exactly one securely provisioned account may hold the `ADMIN` role. Its email identity is managed outside source control; there is no public Admin registration.
   - Logs in with its registered email and password, then verifies an email OTP before receiving a session. The Log-In → Customer → seven Log-In clicks → four Customer clicks → three `Submit?` clicks sequence may only reveal the Admin UI; never use it for authentication/authorization or hard-code identities/credentials.
   - Reviews and approves/rejects Tenant applications, issues Tenant IDs, and sends email notifications.
   - Manages Tenant and Customer accounts, global categories, and account suspension/reactivation.
   - Monitors all orders and simulated revenue, and reviews administrative audit logs.

---

## 4. Core Business Process & State Machine
Each checkout creates an order for exactly one Tenant. Customers place separate orders when buying from multiple Tenants. Preserve a pending QRIS session for up to five minutes even if the Customer navigates away and returns.

### Order Status Lifecycle
Use the status names in `FEATURES.md` consistently: `Pending`, `Ordered`, `Processed`, `Ready`, and `Canceled`.
1. **`Pending`:** Created at checkout; display the simulated QRIS overlay. The Customer may cancel the unpaid order. The QRIS session expires after five minutes.
2. **`Ordered`:** Set after simulated payment succeeds. The order is now visible to its Tenant.
3. **`Processed`:** The Tenant moves an `Ordered` order to `Processed`. At this transition, generate its queue ID and show it in the Display's Processed column. Send the Customer's receipt by email after this transition.
4. **`Ready`:** The Tenant moves a `Processed` order to `Ready`; notify the Customer and show the queue ID in the Display's Ready column.
5. **`Canceled`:** A Customer can cancel a `Pending` order. A Tenant cancellation requires a reason and sends the reason to the Customer by popup and email. Refunds are explicitly out of scope until implemented.

Reject illegal or repeated transitions. A canceled order is terminal. Do not claim a refund has happened when the payment flow is still simulated.

### Queue IDs and Display
- Format queue IDs as `${tenant.prefix}${String(sequence).padStart(3, '0')}` (for example, `GC001`).
- Generate the ID only on `Ordered` → `Processed`, not at checkout or payment confirmation.
- Reset the per-Tenant sequence at the specified 19:00 canteen closing time; do not reset it at an unrelated time.
- Display the newest three Processed tickets and the three most recently changed-to-Ready tickets. Honor the five-minute Display timeout described in `FEATURES.md` without silently changing the persisted order status.

---

## 5. Mandatory Backend Rules & Database Constraints (Course Rubric)
AI Agents **MUST** enforce these architectural requirements when generating backend/Prisma code:

1. **Relational Schema Requirements:**
   - **Parent–Detail Relation:** `Order` (1) ↔ `OrderItem` (Many); preserve quantity, item price at purchase, selected add-ons and their prices, and per-item notes.
   - **Tenant identity:** Keep Tenant ID and email uniquely associated with the approved Tenant account. Tenant queue prefixes must be unique and exactly two uppercase letters (`/^[A-Z]{2}$/`).
   - **Menu add-ons:** Model optional add-on groups and their options, including integer extra prices and availability. Preserve purchase-time names/prices in order details so later menu edits do not change receipts.
   - **Categories:** If using the global category feature, model `Menu` ↔ `Category` with an explicit join table (`MenuCategory`).
   - **OTP records:** Use a dedicated Prisma model/table for Admin login only, with an Admin user reference, code hash, expiry, usage state, and attempt count. Do not generate OTPs for Tenant login.
   - **Queue IDs:** Generate the tenant-prefixed three-digit ID only on `Ordered` → `Processed`.

2. **Strict State Transition & Idempotency Guards:**
   - Enforce the state machine in the backend; never rely only on disabled frontend controls.
   - Reject duplicate payment confirmations and illegal status changes with an appropriate `400` or `409` response.
   - Ensure a queue ID cannot be assigned twice, including when concurrent Tenant actions process orders.

3. **Atomic Database Transactions (`prisma.$transaction`):**
   - Make each order-state update and its audit record atomic.
   - Assign the next Tenant queue number and transition the order to `Processed` in one transaction. Roll back both if either operation fails.
   - Keep payment simulation state changes idempotent and transactional; do not introduce stock deduction unless inventory is added to the agreed feature scope.

4. **API Query Standards:**
   - Primary list endpoints (for example, menus, orders, Tenant applications, and Admin reports) should support query parameters for:
     - `search` (keyword match)
     - `filter` (by `tenantId`, `categoryId`, or `status`)
     - `sortBy` & `order` (`asc` / `desc`)
     - `page` & `limit` (pagination metadata in response)
   - Fetch dropdown options (Tenants, Categories, and statuses) from backend endpoints rather than hard-coding changing data.

---

## 6. Frontend Implementation Standards
- **Routing:** Use React Router with dynamic URL parameters for Customer, Tenant, Display, and Admin pages. Keep the route structure consistent with existing app conventions.
- **UI States:** Every data-fetching view must explicitly handle and render:
  1. Loading state (spinner/skeleton)
  2. Empty state (friendly message when no items/orders exist)
  3. Error & API validation feedback (toast/alert displaying backend error messages)
- **Customer flow:** Preserve pending QRIS sessions across navigation, support optional add-ons and per-item notes, and show order-status notifications for the durations in `FEATURES.md`.
- **Tenant flow:** Default to Orders after login; menu name and integer price are required, while descriptions and add-ons are optional.
- **Auto-Refreshing Dashboards:** Display and Admin monitoring views poll for updates every 3–5 seconds without a manual page refresh.
- **Admin:** Implement the dashboard, Tenant application review, account and category management, order/transaction monitoring, financial summary, and audit log described in `FEATURES.md`. Admin monitoring must not bypass normal order-state permissions.

---

## 7. Coding Conventions & Agent Directives
- **Language:** Write code, variables, database fields, and comments in clean **English**; keep UI labels and user-facing error messages in **Bahasa Indonesia** (matching the canteen domain).
- **Validation:** Validate all incoming request bodies and URL params in Express middleware/controllers before touching Prisma.
- **Errors and secrets:** Surface actionable errors using repository conventions; never silently swallow failures. Keep database URLs, JWT secrets, email credentials, and OTPs out of source control and logs.
- **No Shortcuts on Transactions:** Keep coupled order status, queue ID, and audit-log writes inside `prisma.$transaction`.

---

## 8. Complete Feature Requirements from `FEATURES.md`
Implement the following user-visible behavior in addition to the architecture rules above. If this summary and `FEATURES.md` ever differ, treat `FEATURES.md` as the functional source of truth.

### A. Login Page
- Show Customer Sign-in by default, with Sign-in selected initially. Sign-in and Log-in choices are available for Customer and Tenant only. Require re-authentication after the user has been away from the web for more than 60 minutes.
- Customer registration requires name, unique email, and password. For an invalid or already-used email, show `E-mail ini sudah terpakai atau invalid`. For invalid login credentials, show `Password atau E-mail salah`.
- Tenant applicants submit tenant name and email for Admin review. After approval, send the unique Tenant ID to the applicant's email. Tenant login requires Tenant ID, registered email, and password; verify that the ID and email uniquely match. No OTP is required for Tenant login.
- The Display option opens the TV Display directly without login. Provide a control on the Display page to return to login.
- Exactly one Admin account is securely provisioned; there is no public Admin registration. The Log-In → Customer → seven Log-In clicks → four Customer clicks → three `Submit?` clicks sequence only reveals the Admin UI. After standard email/password verification and selecting Admin, send a one-time OTP that expires after one minute. On a wrong or expired OTP, invalidate the backend challenge and return to the default login page. Never put Admin credentials in source code/docs or use the click sequence as access control.

### B. Display Page
- Use a full-screen, read-only layout with Processed tickets on the left and Ready tickets on the right.
- Format ticket IDs as the Tenant's two-letter code plus a three-digit number, from `001` to `999` (for example, `GC001`).
- Show up to the three newest Processed tickets and the three tickets most recently changed to Ready. Poll for updates every 3–5 seconds.
- Honor the five-minute Display timeout described in `FEATURES.md`; a display timeout must not silently change the persisted order status.

### C. Tenant Page
- After login, open Orders by default. Provide a Buka/Tutup control; the Tenant is closed by default from 19:00 to 07:00 and cannot be opened during those hours.
- Menu management supports adding and editing food/drink menus. Menu name and integer price are required; description and add-ons are optional. Add-on groups contain a category and options; option extra prices are integers defaulting to zero. Tenants can change menu and add-on availability.
- Orders show only paid `Ordered` tickets, not `Pending` orders. Opening an order shows its receipt/details. Permit only valid status transitions among `Ordered`, `Processed`, `Ready`, and `Canceled`.
- On `Ordered` → `Processed`, assign the queue ID and show the ticket on the Processed Display column. On `Processed` → `Ready`, show it in Ready and notify the Customer with a dismissible popup that disappears after five seconds.
- Tenant cancellation requires a reason and sends that reason to the Customer by popup and email. Refunds are not implemented; do not report a refund as completed.
- Reset each Tenant's queue sequence to `001` at the 19:00 closing time.
- Financial Summary defaults to today and allows selecting day (1–31), month, and a four-digit year. Show rows in order with queue ID suffix, menu name, quantity, line price, and total order price associated with its items.

### D. Customer
- Show the Customer's editable name. When the canteen is closed, show `Kantin sedang tutup, tunggu hingga jam 07:00!`.
- Buy opens by default. Allow searching tenants and ordering from one Tenant at a time. Show that Tenant's menus in an overlay with an X control, item name and price, quantity controls, totals, and a fixed-position submit button.
- When adding a menu with add-ons, open the add-on selector. Add-ons are optional; reducing quantity removes the most recently added instance. Preserve per-item notes and show them on order details and receipts.
- Submitting a non-empty cart creates a `Pending` order and opens a dummy QRIS overlay that expires after five minutes. Preserve the pending QRIS session if the Customer leaves and returns. Provide a cancel action that changes the unpaid order to `Canceled`.
- Provide a payment simulation action. On simulated success, close the QRIS overlay, set status to `Ordered`, and show a success popup that closes after five minutes or when the Customer clicks anywhere.
- After the Tenant changes an order to `Processed`, email a receipt containing Tenant name, queue ID, item details/prices, notes, and total price. For `Processed`, `Ready`, and `Canceled` status changes, show a Customer popup that closes after five seconds and can be dismissed by clicking it.
- History lists all Customer orders with full date/time, Tenant name, queue ID, and status. Show `-` for the queue ID until an order is Processed or when the Customer canceled the unpaid order. Opening an entry shows its receipt.

### E. Admin
- Provide an Admin dashboard with pending Tenant applications, active/open Tenant counts, order counts by status, today's simulated transaction/revenue summary, and automatic refresh.
- Tenant Applications lists applicant name, email, and submission time. Approve or reject each application only once. Approval creates the Tenant account and unique Tenant ID linked to that email, then emails the result and ID. Rejection requires a reason and emails the result and reason.
- Tenant Management supports searching by Tenant name, ID, or email; status filtering; permitted profile edits; and suspend/reactivate actions. Suspended Tenants cannot log in or receive orders. Keep Tenant IDs unique and audit their changes.
- Account Management supports searching Customer and Tenant accounts, filtering by role/status, suspend/reactivate actions, and secure password reset. Never email or display a plaintext password.
- Category Management supports create, edit, and delete for global menu categories. Prevent deleting categories still referenced by menus until their relations are handled.
- Order/Transaction Monitoring supports search and filtering by Tenant, date, and status; show receipt details, add-ons, notes, prices, and status history. This is read-only: Admin monitoring must not bypass Customer/Tenant status permissions.
- Financial Summary shows simulated revenue across Tenants for the selected date, with per-Tenant breakdown and drill-down to orders. Exclude canceled orders from successful transaction totals.
- Audit Log records Admin actions with actor, timestamp, action type, and affected object, including application decisions, account/Tenant changes, and category changes.
- Enforce `ADMIN` authorization on backend endpoints. Every Admin data view must render loading, empty, and error states.