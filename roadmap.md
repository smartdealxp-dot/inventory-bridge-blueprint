# Roadmap

## Current upgrade
- [x] Production: scan-to-increment material and linked sub-product quantities, free-text labels, weight, validation and stock reduction.
- [x] Production history: auto-refreshing dated sub-product lists and clickable batch details.
- [x] Reports: production sub-product report, date filters, export and clickable product details.
- [x] Verify authenticated production flow, scanner behavior, tests and preview build.
- [x] User management: verify account creation and add Executive access limited to Warehouse, Reports and Account.
- [x] User management: accept short and long initial passwords within the Cloud Auth minimum; explain duplicate-email errors.
- [x] Commit the completed update; Vercel deployment requires the connected repository to pick up the commit.
- [ ] Product packaging conversion: 1 × 25 kg bag = 25 kg and 2 bags = 50 kg; preserve prior stock and confirm whether existing product quantities remain opening stock.

## Previous upgrade scope
- [x] Advanced barcode labels: add products, scan-to-select, bulk counts, print options.
- [ ] Purchases, purchase returns, sales and sales returns: scanner-assisted forms, validation, totals, date filters and pagination.
- [x] Production: scanner-assisted materials, combined lot checks and export.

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
