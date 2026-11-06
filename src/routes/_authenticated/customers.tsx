import { createFileRoute } from "@tanstack/react-router";
import { CrudPage } from "@/components/crud-page";
import { partyConfig } from "@/components/party-config";
import { pageHead } from "@/lib/meta";

const config = partyConfig("customers");

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => pageHead("Customers", "Manage the customers you produce for and sell to."),
  component: () => <CrudPage config={config} />,
});
