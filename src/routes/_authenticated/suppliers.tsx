import { createFileRoute } from "@tanstack/react-router";
import { CrudPage } from "@/components/crud-page";
import { partyConfig } from "@/components/party-config";
import { pageHead } from "@/lib/meta";

const config = partyConfig("suppliers");

export const Route = createFileRoute("/_authenticated/suppliers")({
  head: () => pageHead("Suppliers", "Manage the suppliers you buy raw materials from."),
  component: () => <CrudPage config={config} />,
});
