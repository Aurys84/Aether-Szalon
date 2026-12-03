export const MAX_NEARBY_KM = 40;

export function safeTrim(val) {
  if (typeof val === 'string') return val.trim();
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    return String(val.label || val.name || val.query || val.text || val.value || '').trim();
  }
  return String(val).trim();
}

export function sanitizeCityName(rawCity) {
  const cleaned = safeTrim(rawCity);
  if (!cleaned) return '';
  if (/aktuális gps|gps helyadat|gps tartózkodási|nincs rögzített pont|alapértelmezett|gps hely|tartózkodási hely/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export function cityMatchesTarget(candidateCity, targetCity, extraText = '') {
  const target = sanitizeCityName(targetCity).toLowerCase();
  if (!target) return true;
  const cand = sanitizeCityName(candidateCity).toLowerCase();
  if (cand) {
    return cand === target || cand.includes(target) || target.includes(cand);
  }
  const blob = String(extraText || '').toLowerCase();
  return blob.includes(target);
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some(v => typeof v !== 'number' || Number.isNaN(v))) {
    return null;
  }
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function parseKmFromLine(line) {
  const match = String(line || '').match(/\(~?(\d+(?:[.,]\d+)?)\s*km\)/i);
  if (!match) return null;
  const val = Number(match[1].replace(',', '.'));
  return Number.isNaN(val) ? null : val;
}

export function normalizePlaceLineKey(line) {
  return String(line || '')
    .replace(/\s*\(~?\d+(?:[.,]\d+)?\s*km\)\s*$/i, '')
    .toLowerCase()
    .replace(/[;,–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterNearbyPlaces(rawLines, gpsCoords = null, targetCity = '') {
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number'
    && !Number.isNaN(gpsCoords.lat) && !Number.isNaN(gpsCoords.lon);
  const cleanCity = sanitizeCityName(targetCity).toLowerCase();
  const seen = new Set();
  const out = [];

  for (const raw of (rawLines || [])) {
    const text = safeTrim(raw);
    if (!text) continue;

    const km = parseKmFromLine(text);
    if (hasGps && typeof km === 'number' && km > MAX_NEARBY_KM) continue;

    if (cleanCity) {
      const lowerText = text.toLowerCase();
      const cityMatch = text.match(/\(([^)]+)\)\s*$/) || text.match(/–\s*([^(]+?)(?:\s*\(~?\d|\s*$)/);
      const lineCity = cityMatch ? safeTrim(cityMatch[1]).toLowerCase() : '';
      if (lineCity && !lineCity.includes(cleanCity) && !cleanCity.includes(lineCity)) {
        continue;
      }
      if (!lineCity && km !== null && km > MAX_NEARBY_KM && !lowerText.includes(cleanCity)) {
        continue;
      }
    }

    const key = normalizePlaceLineKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }

  return out.slice(0, 10);
}
