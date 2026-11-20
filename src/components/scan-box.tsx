import { useEffect, useRef, useState } from "react";
import { Camera, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CameraScanner } from "@/components/camera-scanner";
import { cleanScan } from "@/lib/barcode";
import { useScanner } from "@/hooks/use-scanner";

/** Box that accepts a barcode from a USB/Bluetooth scanner, typing + Enter, or the phone camera. */
export function ScanBox({
  onScan,
  placeholder = "Scan or type barcode, then Enter",
  autoFocus = true,
  busy,
  disabled,
}: {
  onScan: (code: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  busy?: boolean;
  disabled?: boolean;
}) {
  const [code, setCode] = useState("");
  const [cam, setCam] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useScanner(onScan, !cam && !disabled);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const submit = () => {
    if (busy || disabled) return;
    const c = cleanScan(code);
    if (!c) return;
    onScan(c);
    setCode("");
    ref.current?.focus();
  };
  return (
    <div className="flex flex-wrap gap-2">
      <div className="relative min-w-56 flex-1">
        <ScanBarcode className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input
          ref={ref}
          data-scan-target
          className="num pl-8"
          placeholder={placeholder}
          value={code}
          disabled={busy || disabled}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          aria-label="Barcode"
        />
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={submit}
        disabled={busy || disabled || !code.trim()}
      >
        Add
      </Button>
      <Button type="button" variant="outline" onClick={() => setCam(true)} disabled={disabled}>
        <Camera className="size-4" /> Camera
      </Button>
      <CameraScanner
        open={cam}
        onOpenChange={setCam}
        onScan={(c) => {
          onScan(c);
        }}
      />
    </div>
  );
}
