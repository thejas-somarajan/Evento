/** Keep quantity out of the unit label, including labels saved by older forms. */
export function stockUnit(value: string, fallback = "pcs"): string {
  const label = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || /^[\d\s.,+-]+$/.test(trimmed)) return "";
    return trimmed
      .replace(/^[+-]?\d+(?:[.,]\d+)?(?:\s+|(?=[a-zA-Z]))/, "")
      .trim();
  };
  return label(value) || label(fallback) || "pcs";
}
