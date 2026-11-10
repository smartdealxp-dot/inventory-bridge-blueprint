import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Where your stock stands right now."),
  component: () => <PendingModule title="Dashboard" description="Where your stock stands right now." endpoints={['GET /report/stock', 'GET /report/sales-overview']} />,
});
