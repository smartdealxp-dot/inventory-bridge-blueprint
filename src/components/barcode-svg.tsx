import { useEffect, useRef } from "react";

/** Code 128 barcode drawn as SVG (prints sharply). */
export function BarcodeSvg({
  value,
  height = 48,
  width = 1.6,
  fontSize = 12,
  className,
}: {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let alive = true;
    import("jsbarcode").then(({ default: JsBarcode }) => {
      if (!alive || !ref.current || !value) return;
      try {
        JsBarcode(ref.current, value, { format: "CODE128", height, width, fontSize, margin: 4, displayValue: true });
      } catch {
        /* invalid characters: leave blank */
      }
    });
    return () => {
      alive = false;
    };
  }, [value, height, width, fontSize]);
  return <svg ref={ref} className={className} role="img" aria-label={`Barcode ${value}`} />;
}
