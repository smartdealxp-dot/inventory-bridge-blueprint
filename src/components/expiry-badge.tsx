import { Badge } from "@/components/ui/badge";
import { expiryStatus } from "@/lib/expiry";

export function ExpiryBadge({ date }: { date?: string | null }) {
  const status = expiryStatus(date);
  if (!date) return "—";
  if (status === "expired") return <Badge variant="destructive">Expired {date}</Badge>;
  if (status === "soon")
    return (
      <Badge variant="outline" className="border-warning text-warning">
        Expires soon {date}
      </Badge>
    );
  return date;
}
