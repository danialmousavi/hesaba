export function normalizeSearch(text: string) {
  return text.toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا").replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[\s\u200c\u064b-\u065f]/g, "")
    .replace(/کنندگان/g, "کننده");
}

export function matchesSearch(text: string, query: string) {
  const value = normalizeSearch(text);
  return query.trim().split(/\s+/).every(word => value.includes(normalizeSearch(word)));
}
