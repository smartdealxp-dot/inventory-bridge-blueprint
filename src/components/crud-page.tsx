import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader, Panel } from "@/components/app-shell";
import { useMe } from "@/hooks/use-me";
import { ScanBox } from "@/components/scan-box";
import { ProductScanDetails, type ProductScanInfo } from "@/components/product-scan-details";
import { nextScannedQuantity, quantityError } from "@/lib/transaction-rules";
import {
  downloadCsv,
  packWeightLabel,
  qty,
  quantityLabel,
  totalPackWeight,
  weightInKilograms,
} from "@/lib/stock";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = any;
export type Values = any;
export type Option = { value: string; label: string; data?: Row };

export type Field = {
  name: string;
  label: string;
  type: "text" | "number" | "date" | "textarea" | "select" | "switch";
  required?: boolean;
  min?: number;
  options?: Option[];
  onPick?: (opt: Option | undefined, set: (patch: Values) => void, values: Values) => void;
  hint?: (values: Values) => ReactNode;
  lockedOnEdit?: boolean;
  wide?: boolean;
};

export type Column = {
  label: string;
  render: (row: Row) => ReactNode;
  num?: boolean;
  details?: boolean;
};

export type DataSource = {
  list: () => Promise<Row[]>;
  save: (payload: Row, editing: Row | null) => Promise<number>;
  remove: (row: Row) => Promise<unknown>;
};

export type CrudConfig = {
  source: DataSource;
  title: string;
  description?: string;
  table: string;
  select?: string;
  noun: string;
  columns: Column[];
  fields: (lk: any, editing: Row | null) => Field[];
  defaults?: Values;
  toForm?: (row: Row) => Values;
  toRow: (values: Values, lk: any) => Row;
  searchText: (row: Row) => string;
  lookups?: { key: string; load: () => Promise<any> };
  invalidate?: string[];
  adminOnlyDelete?: boolean;
  exportRow?: (row: Row) => Row;
  extraFilter?: (row: Row, q: Values) => boolean;
  afterSave?: (id: number, wasUpdate: boolean) => Promise<void>;
  beforeDelete?: (row: Row) => Promise<void>;
  details?: (row: Row) => ReactNode;
  scanMiss?: (barcode: string, onAdded: (product: Row) => void, onClose: () => void) => ReactNode;
  transaction?: {
    date: string;
    quantity: string;
    selection: string;
    lookup: string;
    available?: string;
    weightPerUnit?: string;
  };
  toolbar?: (q: Values, setQ: (v: Values) => void) => ReactNode;
};

export function useTable(key: string, list: () => Promise<Row[]>) {
  return useQuery({ queryKey: [key], queryFn: list });
}

export function CrudPage({ config }: { config: CrudConfig }) {
  const qc = useQueryClient();
  const me = useMe();
  const canManage = !!me.data?.canManage;
  const canDelete = config.adminOnlyDelete ? !!me.data?.isAdmin : canManage;
  const list = useTable(config.table, config.source.list);
  const lk = useQuery({
    queryKey: ["lookups", config.lookups?.key ?? "none"],
    queryFn: () => (config.lookups ? config.lookups.load() : Promise.resolve({})),
  });
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [page, setPage] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [q, setQ] = useState<Values>({});
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>({});
  const valuesRef = useRef<Values>({});
  useEffect(() => {
    valuesRef.current = values;
  }, [values]);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [detailRow, setDetailRow] = useState<Row | null>(null);
  const [unmatchedBarcode, setUnmatchedBarcode] = useState<string | null>(null);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (list.data ?? []).filter(
      (r) =>
        (!s || config.searchText(r).toLowerCase().includes(s)) &&
        (!config.extraFilter || config.extraFilter(r, q)) &&
        (!config.transaction ||
          ((!from || String(r[config.transaction.date] ?? r.created_at).slice(0, 10) >= from) &&
            (!until || String(r[config.transaction.date] ?? r.created_at).slice(0, 10) <= until))),
    );
  }, [list.data, search, q, config, from, until]);
  const canTotalWeight =
    !!config.transaction?.weightPerUnit &&
    rows.length > 0 &&
    rows.every(
      (row) =>
        Number.isFinite(Number(row.product?.[config.transaction?.weightPerUnit ?? ""])) &&
        Number(row.product?.[config.transaction?.weightPerUnit ?? ""]) > 0 &&
        weightInKilograms(1, row.product?.unit) != null,
    );
  const totalWeight = canTotalWeight
    ? rows.reduce(
        (total, row) =>
          total +
          (weightInKilograms(
            totalPackWeight(
              row[config.transaction?.quantity ?? "qty"],
              row.product?.[config.transaction?.weightPerUnit ?? ""],
            ),
            row.product?.unit,
          ) ?? 0),
        0,
      )
    : null;
  const totalWeightUnit = canTotalWeight ? "kg" : "";
  const totalQuantity = config.transaction
    ? rows.reduce(
        (total, row) => total + Number(row[config.transaction?.quantity ?? "qty"] ?? 0),
        0,
      )
    : 0;
  const quantityUnits = new Set(
    rows
      .map((row) => row.product?.quantity_unit)
      .filter((unit) => typeof unit === "string" && unit),
  );
  const totalQuantityUnit = quantityUnits.size === 1 ? String([...quantityUnits][0]) : "Nos";

  const refresh = () => {
    [config.table, "lookups", "stock", ...(config.invalidate ?? [])].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    );
  };

  const save = useMutation({
    mutationFn: async () => {
      for (const field of config.fields(lk.data ?? {}, editing)) {
        if (
          field.required &&
          (values[field.name] == null || String(values[field.name]).trim() === "")
        )
          throw new Error(`Choose or enter ${field.label.toLowerCase()}.`);
        if (
          field.type === "number" &&
          values[field.name] !== "" &&
          values[field.name] != null &&
          (!Number.isFinite(Number(values[field.name])) || Number(values[field.name]) < 0)
        )
          throw new Error(`${field.label} must be a non-negative number.`);
      }
      if (config.transaction) {
        const t = config.transaction;
        const selected = lk.data?.[t.lookup]?.find(
          (o: Option) => o.value === String(values[t.selection]),
        );
        const remaining = t.available
          ? Number(selected?.data?.[t.available] ?? 0) + (editing ? Number(editing[t.quantity]) : 0)
          : undefined;
        const error = quantityError(values[t.quantity], remaining);
        if (error) throw new Error(error);
      }
      const payload = config.toRow(values, lk.data);
      const id = await config.source.save(payload, editing);
      return { id, wasUpdate: !!editing };
    },
    onSuccess: ({ id, wasUpdate }) => {
      toast.success(`${config.noun} ${wasUpdate ? "updated" : "added"}`);
      setOpen(false);
      refresh();
      if (config.afterSave) {
        void config.afterSave(id, wasUpdate).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Unknown Tally sync error.";
          toast.error(`${config.noun} saved, but Tally sync failed: ${message}`);
        });
      }
    },
    onError: (e: any) => {
      setFormError(e.message ?? "Could not save");
      toast.error(e.message ?? "Could not save");
    },
  });

  const remove = useMutation({
    mutationFn: async (row: Row) => {
      await config.beforeDelete?.(row);
      await config.source.remove(row);
    },
    onSuccess: () => {
      toast.success(`${config.noun} deleted`);
      setToDelete(null);
      refresh();
    },
    onError: (e: any) => toast.error(e.message ?? "Could not delete"),
  });

  const openNew = () => {
    setFormError(null);
    setEditing(null);
    const next = {
      ...(config.defaults ?? {}),
      ...(config.transaction && config.transaction.date !== "created_at"
        ? { [config.transaction.date]: new Date().toISOString().slice(0, 10) }
        : {}),
    };
    valuesRef.current = next;
    setValues(next);
    setOpen(true);
  };
  const openEdit = (row: Row) => {
    setFormError(null);
    setEditing(row);
    const next = config.toForm ? config.toForm(row) : { ...row };
    valuesRef.current = next;
    setValues(next);
    setOpen(true);
  };

  const fields = config.fields(lk.data ?? {}, editing);
  const transactionField = config.transaction
    ? fields.find((field) => field.name === config.transaction?.selection)
    : undefined;
  const selectedOption = transactionField?.options?.find(
    (option) => option.value === String(values[config.transaction?.selection ?? ""] ?? ""),
  );
  const selectedData = selectedOption?.data;
  const selectedProduct = selectedData?.product ?? selectedData;
  const transactionWeight = config.transaction?.weightPerUnit
    ? packWeightLabel(
        values[config.transaction.quantity],
        selectedProduct?.[config.transaction.weightPerUnit],
        selectedProduct?.unit,
      )
    : null;
  const productDetails: ProductScanInfo | null = selectedOption
    ? {
        name: selectedProduct?.name ?? selectedData?.product_name ?? selectedOption.label,
        barcode: selectedProduct?.barcode ?? selectedData?.barcode,
        price:
          values.price !== "" && values.price != null
            ? values.price
            : (selectedProduct?.price ?? selectedData?.price),
        unit: selectedProduct?.unit ?? selectedData?.unit,
        type: selectedProduct?.type ?? selectedData?.type,
        hsn_code: selectedProduct?.hsn_code ?? selectedData?.hsn_code,
        gst_rate: selectedProduct?.gst_rate ?? selectedData?.gst_rate,
        current_qty: selectedData?.current_qty,
        weight_per_unit: selectedProduct?.qty,
        quantity_unit: selectedProduct?.quantity_unit ?? selectedData?.quantity_unit,
        available_qty: selectedData?.available_qty ?? selectedData?.left ?? selectedData?.available,
        batch_no: selectedData?.batch_no ?? selectedData?.batch?.batch_no,
        expiry_date: selectedData?.expiry_date,
        party:
          selectedData?.customer?.name ??
          selectedData?.supplier?.name ??
          selectedData?.supplier_name,
        description: selectedProduct?.description ?? selectedData?.product_description,
      }
    : null;
  const set = (patch: Values) =>
    setValues((v: Values) => {
      const next = { ...v, ...patch };
      valuesRef.current = next;
      return next;
    });

  return (
    <>
      <PageHeader
        title={config.title}
        {...(config.description ? { description: config.description } : {})}
        actions={
          <>
            {config.exportRow && (
              <Button
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    config.table,
                    rows.map((row) => config.exportRow?.(row)),
                  )
                }
                disabled={!rows.length}
              >
                <Download className="size-4" /> Export
              </Button>
            )}
            {canManage && (
              <Button variant="accent" onClick={openNew}>
                <Plus className="size-4" /> New {config.noun.toLowerCase()}
              </Button>
            )}
          </>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          {config.transaction && (
            <>
              <Input
                type="date"
                aria-label="From date"
                className="w-40"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(0);
                }}
              />
              <Input
                type="date"
                aria-label="Until date"
                className="w-40"
                value={until}
                min={from}
                onChange={(e) => {
                  setUntil(e.target.value);
                  setPage(0);
                }}
              />
            </>
          )}
          <Button size="icon" variant="ghost" aria-label="Refresh records" onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
          {config.toolbar?.(q, setQ)}
          <span className="ml-auto text-xs text-muted-foreground num">{rows.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                {config.columns.map((c) => (
                  <th
                    key={c.label}
                    className={`px-3 py-2 font-medium ${c.num ? "text-right" : ""}`}
                  >
                    {c.label}
                  </th>
                ))}
                {canManage && <th className="w-20" />}
              </tr>
            </thead>
            <tbody>
              {list.isLoading && (
                <tr>
                  <td className="px-3 py-8 text-center text-muted-foreground" colSpan={99}>
                    Loading…
                  </td>
                </tr>
              )}
              {list.error && (
                <tr>
                  <td className="px-3 py-8 text-center text-destructive" colSpan={99}>
                    {(list.error as Error).message}
                  </td>
                </tr>
              )}
              {!list.isLoading && !rows.length && (
                <tr>
                  <td className="px-3 py-10 text-center text-muted-foreground" colSpan={99}>
                    No {config.noun.toLowerCase()} records yet.
                  </td>
                </tr>
              )}
              {rows
                .slice(
                  Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1)) * 25,
                  (Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1)) + 1) * 25,
                )
                .map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                    {config.columns.map((c) => (
                      <td key={c.label} className={`px-3 py-2 ${c.num ? "num text-right" : ""}`}>
                        {c.details && config.details ? (
                          <Button
                            variant="link"
                            className="h-auto p-0 font-medium"
                            onClick={() => setDetailRow(r)}
                          >
                            {c.render(r)}
                          </Button>
                        ) : (
                          c.render(r)
                        )}
                      </td>
                    ))}
                    {canManage && (
                      <td className="px-2 py-1 text-right whitespace-nowrap">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Edit"
                          onClick={() => openEdit(r)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {canDelete && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Delete"
                            onClick={() => setToDelete(r)}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t p-3">
          <span className="num text-xs text-muted-foreground">
            {config.transaction
              ? `Quantity: ${quantityLabel(totalQuantity, totalQuantityUnit)}${totalWeight != null ? ` · Weight: ${qty(totalWeight)} ${totalWeightUnit}` : ""} · Amount: ${rows.reduce((total, row) => total + Number(row[config.transaction?.quantity ?? "qty"] ?? 0) * Number(row.price ?? 0), 0).toFixed(2)}`
              : `${rows.length} records`}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous page"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="text-xs">
              {Math.min(page + 1, Math.max(1, Math.ceil(rows.length / 25)))} /{" "}
              {Math.max(1, Math.ceil(rows.length / 25))}
            </span>
            <Button
              size="icon"
              variant="outline"
              aria-label="Next page"
              disabled={(page + 1) * 25 >= rows.length}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </Panel>

      <Dialog open={!!detailRow} onOpenChange={(isOpen) => !isOpen && setDetailRow(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Product details</DialogTitle>
          </DialogHeader>
          {detailRow && config.details?.(detailRow)}
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit" : "New"} {config.noun.toLowerCase()}
            </DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            {config.transaction && !editing && (
              <div className="sm:col-span-2">
                <ScanBox
                  autoFocus={false}
                  busy={save.isPending || lk.isLoading}
                  onScan={(code) => {
                    const t = config.transaction;
                    if (!t) return;
                    const field = fields.find((f) => f.name === t.selection);
                    const selected = field?.options?.find(
                      (o) => o.value === String(values[t.selection]),
                    );
                    const option =
                      (selected?.data?.barcode === code ? selected : undefined) ??
                      field?.options?.find((o) => o.data?.barcode === code);
                    if (!option) {
                      if (config.scanMiss) setUnmatchedBarcode(code);
                      else toast.error("No available entry matches this barcode.");
                      return;
                    }
                    const available = t.available
                      ? Number(option.data?.[t.available] ?? 0)
                      : undefined;
                    const current = valuesRef.current;
                    const quantity = nextScannedQuantity(
                      current[t.selection],
                      option.value,
                      current[t.quantity],
                    );
                    const quantityIssue = quantityError(quantity, available);
                    if (quantityIssue) {
                      toast.error(quantityIssue);
                      return;
                    }
                    const next = {
                      ...current,
                      [t.selection]: option.value,
                      [t.quantity]: quantity,
                    };
                    valuesRef.current = next;
                    setValues(next);
                    field?.onPick?.(option, set, next);
                    toast.success(option.label);
                  }}
                />
              </div>
            )}
            {productDetails && <ProductScanDetails product={productDetails} />}
            {lk.error && (
              <p className="text-sm text-destructive sm:col-span-2">
                Could not load choices. Close and refresh to retry.
              </p>
            )}
            {fields.map((f) => (
              <FieldInput
                key={f.name}
                field={f}
                values={values}
                set={set}
                locked={!!editing && !!f.lockedOnEdit}
              />
            ))}
            {config.transaction && (
              <div className="flex justify-between border-t pt-3 text-sm sm:col-span-2">
                <span>
                  Entry amount
                  {transactionWeight ? ` · Total weight ${transactionWeight}` : ""}
                </span>
                <strong className="num">
                  ₹{" "}
                  {(
                    Number(values[config.transaction.quantity] ?? 0) * Number(values.price ?? 0)
                  ).toFixed(2)}
                </strong>
              </div>
            )}
            {formError && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {formError}
              </p>
            )}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending || lk.isLoading || !!lk.error}>
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {config.noun.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>
              Linked records may also be removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove.mutate(toDelete)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {unmatchedBarcode &&
        config.scanMiss?.(
          unmatchedBarcode,
          (product) => {
            setUnmatchedBarcode(null);
            const transaction = config.transaction;
            if (!transaction) return;
            const selection = String(product.id);
            const field = fields.find((item) => item.name === transaction.selection);
            const option = {
              value: selection,
              label: String(product.name ?? "New product"),
              data: product,
            };
            const current = valuesRef.current;
            const quantity = nextScannedQuantity(
              current[transaction.selection],
              selection,
              current[transaction.quantity],
            );
            const next = {
              ...current,
              [transaction.selection]: selection,
              [transaction.quantity]: quantity,
            };
            valuesRef.current = next;
            setValues(next);
            field?.onPick?.(option, set, next);
            void qc.invalidateQueries({
              queryKey: ["lookups", config.lookups?.key ?? "none"],
            });
            toast.success(`${option.label} added and selected; complete the purchase details.`);
          },
          () => setUnmatchedBarcode(null),
        )}
    </>
  );
}

export function FieldInput({
  field: f,
  values,
  set,
  locked,
}: {
  field: Field;
  values: Values;
  set: (p: Values) => void;
  locked?: boolean;
}) {
  const [optionSearch, setOptionSearch] = useState("");
  const id = `f-${f.name}`;
  const v = values[f.name];
  const wide = f.wide || f.type === "textarea";
  return (
    <div className={`grid gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>
        {f.label}
        {f.required && <span className="text-accent"> *</span>}
      </Label>
      {f.type === "select" ? (
        <Select
          value={v == null ? "" : String(v)}
          disabled={!!locked}
          onValueChange={(val) => {
            set({ [f.name]: val });
            f.onPick?.(
              f.options?.find((o) => o.value === val),
              set,
              { ...values, [f.name]: val },
            );
          }}
        >
          <SelectTrigger id={id}>
            <SelectValue placeholder={`Choose ${f.label.toLowerCase()}`} />
          </SelectTrigger>
          <SelectContent>
            <Input
              aria-label={`Search ${f.label.toLowerCase()}`}
              placeholder="Search…"
              value={optionSearch}
              onChange={(e) => setOptionSearch(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              className="mb-2"
            />
            {(f.options ?? []).length === 0 && (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">Nothing to choose yet</div>
            )}
            {(f.options ?? [])
              .filter((o) => o.label.toLowerCase().includes(optionSearch.toLowerCase()))
              .map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      ) : f.type === "textarea" ? (
        <Textarea id={id} value={v ?? ""} onChange={(e) => set({ [f.name]: e.target.value })} />
      ) : f.type === "switch" ? (
        <div className="flex h-9 items-center">
          <Switch id={id} checked={!!v} onCheckedChange={(c) => set({ [f.name]: c })} />
        </div>
      ) : (
        <Input
          id={id}
          type={f.type}
          step={f.type === "number" ? "any" : undefined}
          min={f.type === "number" ? (f.min ?? 0) : undefined}
          required={f.required}
          disabled={locked}
          value={v ?? ""}
          onChange={(e) => set({ [f.name]: e.target.value })}
        />
      )}
      {f.hint && <p className="text-xs text-muted-foreground">{f.hint(values)}</p>}
    </div>
  );
}

export const n = (v: any) => (v === "" || v == null ? null : Number(v));
export const s = (v: any) => (v === "" || v == null ? null : String(v));
export const id = (v: any) => (v === "" || v == null ? null : Number(v));
export const str = (v: any) => (v == null ? "" : String(v));
