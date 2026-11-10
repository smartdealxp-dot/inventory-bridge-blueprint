import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => pageHead("Reports", "Stock and movement reports."),
  component: () => <PendingModule title="Reports" description="Stock and movement reports." endpoints={['GET /report/stock', 'GET /report/purchase', 'GET /report/sales-overview', 'GET /report/timeline/...']} />,
});
