import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => pageHead("Purchases", "Raw material lots received from suppliers."),
  component: () => <PendingModule title="Purchases" description="Raw material lots received from suppliers." endpoints={['GET /purchase/purchase-list', 'POST /purchase/purchase', 'DELETE /purchase/purchase/:id']} />,
});
