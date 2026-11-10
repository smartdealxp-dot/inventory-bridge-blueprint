import { PageHeader, Panel } from "@/components/app-shell";

export function PendingModule({ title, description, endpoints }: { title: string; description: string; endpoints: string[] }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Panel className="p-6">
        <h2 className="font-semibold">Being connected to your server</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This screen will read and save through your existing system. It goes live once your server address is confirmed and
          tested.
        </p>
        <ul className="num mt-4 space-y-1 text-xs text-muted-foreground">
          {endpoints.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
