import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cleanScan } from "@/lib/barcode";

/** Reads barcodes with the phone / laptop camera. Keeps scanning until closed. */
export function CameraScanner({
  open,
  onOpenChange,
  onScan,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onScan: (code: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const cb = useRef(onScan);
  cb.current = onScan;

  useEffect(() => {
    if (!open) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    let lastCode = "";
    let lastAt = 0;
    setError(null);
    setLast(null);
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        // wait for the dialog to mount the video element
        await new Promise((r) => setTimeout(r, 50));
        if (cancelled || !video.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          video.current,
          (result) => {
            if (!result) return;
            const code = cleanScan(result.getText());
            const now = Date.now();
            // ignore the same code read again within 2 seconds
            if (code === lastCode && now - lastAt < 2000) return;
            lastCode = code;
            lastAt = now;
            setLast(code);
            navigator.vibrate?.(80);
            cb.current(code);
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch (e) {
        setError(
          (e as Error)?.name === "NotAllowedError"
            ? "Camera permission was blocked. Allow camera access in your browser and try again."
            : "Could not start the camera on this device.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Scan with camera</DialogTitle>
          <DialogDescription>Point the camera at the barcode. Each new code is added automatically.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <video ref={video} className="aspect-[4/3] w-full rounded bg-muted object-cover" muted playsInline />
        )}
        {last && (
          <p className="text-sm">
            Last scanned: <span className="num font-semibold">{last}</span>
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
