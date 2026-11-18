export function matchesAccountSearch(query: string, ...fields: (string | undefined)[]) {
  const text = fields.filter(Boolean).join(" ").toLocaleLowerCase();
  return query.trim().toLocaleLowerCase().split(/\s+/).every((part) => text.includes(part));
}
