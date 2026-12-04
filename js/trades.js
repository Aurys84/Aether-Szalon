export const SERVICE_TRADES = [];

export function normalizeSectorInput(rawSector) {
  return typeof rawSector === 'string' ? rawSector.trim().replace(/\s+/g, ' ') : '';
}

export function buildKeywordVariants(sector) {
  const base = normalizeSectorInput(sector);
  if (!base) return [];

  const parts = base
    .split(/[\s,;/|]+/)
    .map(part => part.trim())
    .filter(part => part.length >= 2);

  return [...new Set([base, ...parts])];
}
