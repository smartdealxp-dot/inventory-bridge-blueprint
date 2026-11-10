import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/analysis")({
  head: () => pageHead("Analysis", "Purchase and sales trends."),
  component: () => <PendingModule title="Analysis" description="Purchase and sales trends." endpoints={['GET /report/sales-overview', 'GET /report/purchase']} />,
});
