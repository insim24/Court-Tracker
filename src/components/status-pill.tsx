// Colour-codes a case's status. CGAT statuses come in many spellings
// ("PENDING", "DISPOSAL", "disposed", "open"), so match on keywords.
function variant(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("dispos") || s === "closed") return "badge-neutral";
  if (s.includes("pend") || s.includes("hearing") || s.includes("admission"))
    return "badge-warning";
  if (s.includes("reject") || s.includes("dismiss")) return "badge-danger";
  return "badge-success";
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`badge capitalize ${variant(status)}`}>{status}</span>;
}
