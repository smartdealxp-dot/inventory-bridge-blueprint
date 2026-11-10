import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/sales-returns")({
  head: () => pageHead("Sales returns", "Goods returned by customers."),
  component: () => <PendingModule title="Sales returns" description="Goods returned by customers." endpoints={['GET /sales/return-list', 'POST /sales/upsert/return', 'DELETE /sales/return/:id']} />,
});
