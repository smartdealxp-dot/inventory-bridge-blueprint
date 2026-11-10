# Upgrade plan: Inventory Management System (keep Express + MySQL)

## What exists today (analysis)

**Frontend (inventory-ui):** React + MUI, Redux, webpack. Hash-based menu with role gating (Admin / Store manager / User). Pages: Dashboard, Users, Products, Suppliers, Customers, Purchase (list + return), Production/Manufacturing (with raw material usage), Sales (list + return), Reports (purchase, purchase return, sales, sales return, stock, FIFO, product timeline), Analysis (purchase, sales). Excel/PDF export via exceljs, jspdf.

**Backend (inventory-core):** Express, mysql2 pool, JWT auth, bcrypt, OTP password reset by email (nodemailer), multer/sharp profile images, winston logs. Route groups: /auth, /admin, /product, /supplier, /customer, /purchase, /sales, /production, /material, /report, /public, /health-check. Writes are Admin-only (`authorizeSuperAdmin`).

**MySQL tables:** user_master, role, department, product (type = purchase | sales), supplier, customer, purchase (lot: supplier, product, invoice, batch, qty, price, purchase/expiry date), purchase_return, production (batch, customer, operator, qty), materials (production ↔ purchase lot consumption: used / returned / loss qty), sales (from production batch), sales_return.

**Business rules found:**
- Raw lot stock = purchased − purchase returns − used in production
- Finished batch stock = produced − sold + sales returns
- Quantities are stored as text (varchar) and cast in SQL
- Some list queries build SQL with string interpolation (injection risk to fix)

## Important platform constraint

Lovable runs the React frontend. It **cannot host** your Express server or MySQL database. The upgraded frontend will call your existing Express API over HTTPS, so your API must be deployed somewhere reachable (your server, VPS, Render, Railway, etc.) with CORS allowing the Lovable app's domain. Backend changes will be delivered as code you deploy yourself.

Note: Lovable Cloud was switched on earlier in this project and I started a rebuild on it before your message. It cannot be removed, but it will not be used. I deleted the temporary test account. Your MySQL data was never touched.

## Safety rules for every phase
- Only additive SQL: `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN`. No DROP, TRUNCATE or destructive UPDATE.
- Every migration delivered as a numbered file for you to review and run on a backup copy first.
- Existing endpoints keep working; new features go on new endpoints (`/v2/...`) where behaviour changes.

## Phases

1. **Connect frontend to your API** — replace the current Cloud wiring with an API client (base URL setting, JWT login, OTP reset) and rebuild existing screens against current endpoints. Keep the new design.
2. **Schema additions** — audit_log, permissions/role_permissions, invoice_series, invoice + invoice_items, purchase_order + items, dispatch, stock_ledger, barcode columns on product/purchase/production, gst fields (HSN, rate, GSTIN state code) on product/customer/supplier.
3. **Billing** — GST and non-GST invoices, automatic invoice numbers per series and financial year, CGST+SGST (same state) vs IGST (other state), line and bill discounts, rounding, PDF download and print layout.
4. **Purchasing and dispatch** — purchase orders → goods receipt (purchase entry), sales order → dispatch → invoice.
5. **FIFO and expiry** — auto-pick oldest non-expired lot for production and sales, expiry alerts, FIFO report.
6. **Barcodes** — generate Code128/QR labels for products and batches, scan with phone camera, and USB/Bluetooth scanners (keyboard input) on purchase, production, sales and dispatch screens.
7. **Stock ledger and reports** — every movement written to stock_ledger; ledger, valuation, GST (GSTR-style summary) and existing reports.
8. **Roles, permissions, audit** — per-module permissions on top of existing roles, audit log of every create/update/delete with user and before/after values.

## What I need from you
1. Where the Express API is (or will be) hosted, and a test login.
2. A schema-only dump of the live database (`mysqldump --no-data`) to confirm current columns.
3. Your GST details for invoices: business state, invoice number format, and default tax rates.
