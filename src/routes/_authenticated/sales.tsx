import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/sales")({
  head: () => pageHead("Sales", "Finished goods sold from production batches."),
  component: () => <PendingModule title="Sales" description="Finished goods sold from production batches." endpoints={['GET /sales/sales-list', 'POST /sales/sales', 'DELETE /sales/sales/:id']} />,
});
