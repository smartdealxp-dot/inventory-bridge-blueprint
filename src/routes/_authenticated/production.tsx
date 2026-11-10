import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/production")({
  head: () => pageHead("Production", "Batches made from raw material lots."),
  component: () => <PendingModule title="Production" description="Batches made from raw material lots." endpoints={['GET /production/...', 'POST /material/...']} />,
});
