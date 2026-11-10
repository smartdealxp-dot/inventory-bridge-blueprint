import { createFileRoute } from "@tanstack/react-router";
import { PendingModule } from "@/components/pending-module";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => pageHead("Users", "Team members and roles."),
  component: () => <PendingModule title="Users" description="Team members and roles." endpoints={['GET /admin/users', 'POST /admin/create-user', 'GET /admin/roles', 'GET /admin/departments']} />,
});
