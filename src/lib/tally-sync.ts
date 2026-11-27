import { syncTallyTransaction } from "@/lib/tally.functions";

export type TallySource =
  "purchase" | "sale" | "purchase_return" | "sales_return" | "production" | "invoice";

export const TALLY_HTTP_PORT = 9000;
export type TallySettings = { company: string; port: typeof TALLY_HTTP_PORT };

export type TallySyncRecord = {
  key: string;
  source: TallySource;
  id: number;
  company: string;
  port: typeof TALLY_HTTP_PORT;
  label: string;
  status: "pending" | "synced" | "failed";
  synced: boolean;
  attempts: number;
  error?: string;
  updatedAt: string;
};

const SETTINGS_KEY = "inventory-bridge.tally-settings";
const RECORDS_KEY = "inventory-bridge.tally-sync-records";
const UPDATED_EVENT = "inventory-bridge:tally-sync-updated";

export function isElectronDesktop() {
  return typeof navigator !== "undefined" && /Electron\//.test(navigator.userAgent);
}

export function readTallySettings(): TallySettings {
  const raw = window.localStorage.getItem(SETTINGS_KEY);
  if (!raw) return { company: "", port: TALLY_HTTP_PORT };
  try {
    const parsed = JSON.parse(raw) as Partial<TallySettings>;
    return {
      company: typeof parsed.company === "string" ? parsed.company : "",
      port: TALLY_HTTP_PORT,
    };
  } catch {
    throw new Error(
      "Saved Tally settings are invalid. Review and save the connection settings again.",
    );
  }
}

export function writeTallySettings(settings: TallySettings) {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function readTallySyncRecords(): TallySyncRecord[] {
  const raw = window.localStorage.getItem(RECORDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) throw new Error("The sync history is not a list.");
    return parsed as TallySyncRecord[];
  } catch {
    throw new Error(
      "Saved Tally sync history is invalid; clear this browser's Tally sync data before continuing.",
    );
  }
}

function writeRecords(records: TallySyncRecord[]) {
  window.localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  window.dispatchEvent(new Event(UPDATED_EVENT));
}

export async function syncTallyRecord(
  source: TallySource,
  id: number,
  target?: Pick<TallySettings, "company" | "port">,
) {
  const settings = target ?? readTallySettings();
  const key = `${encodeURIComponent(settings.company)}|${source}:${id}`;
  const records = readTallySyncRecords();
  const previous = records.find((record) => record.key === key);
  const action = previous?.synced ? "Alter" : "Create";
  const pending: TallySyncRecord = {
    key,
    source,
    id,
    company: settings.company,
    port: settings.port,
    label: `${source.replace(/_/g, " ")} #${id}`,
    status: "pending",
    synced: previous?.synced ?? false,
    attempts: (previous?.attempts ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  writeRecords([pending, ...records.filter((record) => record.key !== key)]);
  try {
    if (!settings.company.trim())
      throw new Error("Set the TallyPrime company name on the Tally setup page.");
    if (!isElectronDesktop()) {
      throw new Error("TallyPrime sync is available only in the installed Windows desktop app.");
    }
    await syncTallyTransaction({
      data: { source, id, company: settings.company.trim(), port: settings.port, action },
    });
    writeRecords([
      { ...pending, status: "synced", synced: true, updatedAt: new Date().toISOString() },
      ...readTallySyncRecords().filter((record) => record.key !== key),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Tally sync error.";
    writeRecords([
      { ...pending, status: "failed", error: message, updatedAt: new Date().toISOString() },
      ...readTallySyncRecords().filter((record) => record.key !== key),
    ]);
    throw new Error(message);
  }
}

export async function retryFailedTallyRecords(limit = Number.MAX_SAFE_INTEGER) {
  const failed = readTallySyncRecords()
    .filter((record) => record.status === "failed")
    .sort(
      (left, right) =>
        left.attempts - right.attempts || left.updatedAt.localeCompare(right.updatedAt),
    )
    .slice(0, limit);
  const failures: string[] = [];
  for (const record of failed) {
    try {
      await syncTallyRecord(record.source, record.id, record);
    } catch (error) {
      failures.push(
        `${record.label}: ${error instanceof Error ? error.message : "Unknown error."}`,
      );
    }
  }
  return { attempted: failed.length, failures };
}

export function assertTallyTransactionCanBeDeleted(source: TallySource, id: number) {
  const attempted = readTallySyncRecords().find(
    (record) => record.source === source && record.id === id && record.attempts > 0,
  );
  if (attempted) {
    throw new Error(
      "This transaction has been sent to TallyPrime or may have reached it. Edit it instead of deleting it to protect the accounting records.",
    );
  }
}

export function onTallySyncUpdated(callback: () => void) {
  window.addEventListener(UPDATED_EVENT, callback);
  return () => window.removeEventListener(UPDATED_EVENT, callback);
}
