import { useEffect, useRef } from "react";
import { cleanScan } from "@/lib/barcode";

/**
 * USB / Bluetooth barcode scanners type the code very fast and press Enter.
 * This listens on the whole page so a scan works even when no box is focused.
 * Typing inside other inputs is ignored unless the input has data-scan-target.
 */
export function useScanner(onScan: (code: string) => void, enabled = true) {
  const cb = useRef(onScan);
  cb.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    let buf = "";
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (inField) return;
      const now = Date.now();
      if (now - last > 80) buf = "";
      last = now;
      if (e.key === "Enter") {
        const code = cleanScan(buf);
        buf = "";
        if (code.length >= 3) {
          e.preventDefault();
          cb.current(code);
        }
        return;
      }
      if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
