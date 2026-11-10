import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/purchase-returns")({
  head: () => pageHead("Purchase returns", "Material sent back to suppliers."),
  component: () => <PendingModule title="Purchase returns" description="Material sent back to suppliers." endpoints={['GET /purchase/return-list', 'POST /purchase/upsert/return', 'DELETE /purchase/return/:id']} />,
});
