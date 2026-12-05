import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { pageHead } from "@/lib/meta";
import { testTallyConnection } from "@/lib/tally.functions";
import {
  onTallySyncUpdated,
  isElectronDesktop,
  readTallySettings,
  readTallySyncRecords,
  retryFailedTallyRecords,
  writeTallySettings,
  type TallySettings,
  type TallySyncRecord,
} from "@/lib/tally-sync";

export const Route = createFileRoute("/_authenticated/tally")({
  head: () =>
    pageHead("TallyPrime sync", "Configure automatic local accounting sync to TallyPrime."),
  component: TallyPage,
});

function TallyPage() {
  const me = useMe();
  const isDesktopApp = isElectronDesktop();
  const [settings, setSettings] = useState<TallySettings>(() => readTallySettings());
  const [records, setRecords] = useState<TallySyncRecord[]>(() => readTallySyncRecords());
  const [connectedCompany, setConnectedCompany] = useState("");

  useEffect(() => onTallySyncUpdated(() => setRecords(readTallySyncRecords())), []);

  const test = useMutation({
    mutationFn: async () => {
      writeTallySettings(settings);
      return testTallyConnection({ data: settings });
    },
    onSuccess: (result) => {
      setConnectedCompany(result.company);
      toast.success(`Connected to TallyPrime company "${result.company}"`);
    },
    onError: (error: Error) => {
      setConnectedCompany("");
      toast.error(error.message);
    },
  });

  const retry = useMutation({
    mutationFn: () => retryFailedTallyRecords(),
    onSuccess: ({ attempted, failures }) => {
      setRecords(readTallySyncRecords());
      if (failures.length)
        toast.error(`${failures.length} of ${attempted} Tally syncs still need attention.`);
      else toast.success(`${attempted} failed Tally syncs retried.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function saveSettings() {
    try {
      writeTallySettings(settings);
      toast.success("TallyPrime connection settings saved on this computer.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save TallyPrime settings.");
    }
  }

  if (!me.data?.isAdmin) {
    return (
      <Panel className="p-8 text-center text-sm text-muted-foreground">
        Only admins can configure TallyPrime sync.
      </Panel>
    );
  }

  const failedCount = records.filter((record) => record.status === "failed").length;

  return (
    <>
      <PageHeader
        title="TallyPrime sync"
        description="Automatic accounting voucher sync from the installed Windows app to TallyPrime on this PC."
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold">Connection</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Saving stores the company name on this device. To connect, use “Save & test
              connection” while TallyPrime is running on the same PC.
            </p>
          </div>
          {!isDesktopApp && (
            <p
              role="status"
              className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
            >
              This is the web version. It cannot reach TallyPrime on your PC. Open the installed
              Windows app on the same PC as TallyPrime to test and sync.
            </p>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="tally-company">Exact TallyPrime company name</Label>
            <Input
              id="tally-company"
              value={settings.company}
              onChange={(event) => {
                setSettings((current) => ({ ...current, company: event.target.value }));
                setConnectedCompany("");
              }}
              maxLength={200}
              placeholder="For example: Inventory Bridge"
            />
          </div>
          <div className="grid max-w-48 gap-1.5">
            <Label>HTTP endpoint</Label>
            <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">http://127.0.0.1:9000</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={saveSettings}>
              Save company name only
            </Button>
            <Button
              variant="accent"
              disabled={!isDesktopApp || test.isPending || !settings.company.trim()}
              onClick={() => test.mutate()}
            >
              {test.isPending ? "Testing…" : "Save & test connection"}
            </Button>
          </div>
          {connectedCompany && (
            <p role="status" className="text-sm text-emerald-700">
              Connected to {connectedCompany}
            </p>
          )}
          <div className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Enable the TallyPrime HTTP server</p>
            <ol className="mt-2 list-inside list-decimal space-y-1">
              <li>In TallyPrime, open F1 (Help) → Settings → Advanced Configuration.</li>
              <li>Enable HTTP Server. The default port is 9000.</li>
              <li>Keep TallyPrime and this installed app on the same Windows PC.</li>
            </ol>
          </div>
        </Panel>

        <Panel className="space-y-3 p-5">
          <h2 className="font-semibold">What syncs</h2>
          <ul className="list-inside list-disc space-y-2 text-sm text-muted-foreground">
            <li>
              Saved invoices, purchases, sales, returns and production batches post automatically.
            </li>
            <li>
              Customer, supplier, sales, purchase and GST ledgers are created under standard
              TallyPrime groups.
            </li>
            <li>
              Same-state tax is split into CGST/SGST; interstate tax uses IGST. Sales and purchase
              rates are treated as GST-exclusive.
            </li>
            <li>
              Production posts as a balanced journal transferring recorded raw-material cost to
              finished-goods value.
            </li>
          </ul>
          <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
            This sync posts accounting vouchers and GST ledger totals. It does not update Tally
            stock-item quantities or provide HSN-wise GST reporting. Review the first vouchers with
            your accountant before relying on them for filing.
          </p>
          <p className="text-xs text-muted-foreground">
            Sync status and retry history are stored on this computer. The web/Vercel version cannot
            reach a TallyPrime server on your PC.
          </p>
          <p className="text-xs text-muted-foreground">
            To protect accounting consistency, transactions with a Tally sync attempt cannot be
            deleted from inventory; edit them to update their voucher.
          </p>
          <p className="text-xs text-muted-foreground">
            Automatic sync starts after setup; older transactions are not backfilled automatically.
          </p>
        </Panel>
      </div>

      <Panel className="mt-4">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div>
            <h2 className="font-semibold">Recent sync activity</h2>
            <p className="text-xs text-muted-foreground">
              {records.length} locally tracked transactions
            </p>
          </div>
          <Button
            className="ml-auto"
            variant="outline"
            disabled={!failedCount || retry.isPending}
            onClick={() => retry.mutate()}
          >
            {retry.isPending ? "Retrying…" : `Retry failed (${failedCount})`}
          </Button>
        </div>
        {!records.length ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No Tally syncs yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Transaction</th>
                  <th className="px-4 py-2 font-medium">Tally company</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Last attempt</th>
                  <th className="px-4 py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {records.slice(0, 50).map((record) => (
                  <tr className="border-b last:border-0" key={record.key}>
                    <td className="px-4 py-2 capitalize">{record.label}</td>
                    <td className="px-4 py-2">{record.company}</td>
                    <td className="px-4 py-2 capitalize">{record.status}</td>
                    <td className="px-4 py-2">{new Date(record.updatedAt).toLocaleString()}</td>
                    <td className="max-w-md px-4 py-2 text-xs text-destructive">
                      {record.error ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
