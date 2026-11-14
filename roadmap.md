# Roadmap

## Current upgrade
- [ ] Advanced barcode labels: add products, scan-to-select, bulk counts, print options.
- [ ] Purchases, purchase returns, sales and sales returns: scanner-assisted forms, validation, totals, date filters and pagination.
- [ ] Production: scanner-assisted materials, combined lot checks and export.
- [ ] Verify authenticated workflows and automated tests.

## Earlier scope (Cloud replacement approved; historical MySQL import remains pending)

- [x] Analyze existing project (React UI, Express API, MySQL schema, business logic)
- [ ] Get plan approval: upgrade on existing Express + MySQL (no Cloud database migration)
- [ ] Remove temporary QA test account from Cloud auth
- [ ] Phase 1: Point React frontend at existing Express API (JWT auth)
- [ ] Phase 2: Additive MySQL migrations (new tables/columns only, no drops/truncates)
- [ ] Phase 3: GST/Non-GST billing, auto invoice numbers, CGST/SGST/IGST, discounts, PDF/print
- [ ] Phase 4: Purchase orders, dispatch, FIFO batches, expiry
- [ ] Phase 5: Barcodes (generate, camera + USB/Bluetooth scan)
- [ ] Phase 6: Stock ledger, reports, permissions, audit logs
