export const APP_NAME = "Golden Leaf";

// Old installations still return seeded account names such as "Evento Owner".
// Translate those display labels without changing account IDs or API records.
export function accountDisplayName(name?: string | null): string {
  return (name || "").replace(
    /^Evento(?=\s+(?:Owner|Manager|Admin(?:istrator)?)\s*$|$)/i,
    APP_NAME,
  );
}

export function greetingName(name?: string | null): string {
  const display = accountDisplayName(name).trim();
  return /^Golden Leaf(?:\s+(?:Owner|Manager|Admin(?:istrator)?))?$/i.test(
    display,
  )
    ? APP_NAME
    : display.split(/\s+/)[0] || "there";
}

export function accountDisplayText(text: string): string {
  return text.replace(
    /\bEvento(?=\s+(?:Owner|Manager|Admin(?:istrator)?)\b)/gi,
    APP_NAME,
  );
}
