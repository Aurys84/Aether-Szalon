import {
  normalizePlaceText,
  resolvePlaceNicknames,
  extractRouteEndpointsFromText,
  extractExplicitCityFromText,
  GMAPS_URL,
  WAZE_URL
} from './map.js';

export const DEFAULT_CITY = '';
export const PROXY_URL = 'https://aether-echo-proxy.norbi-markk2013.workers.dev';

export const TIMETABLE_REPLY = 'Kérlek, használd a felső menüben a menetrend gombokat (Menetrendek.hu vagy EMMA)!';
export const MODE_ASK_REPLY = 'Autóval, bicajjal, motorral vagy tömegközlekedéssel szeretnél menni?';
export const BUY_SOURCE_ASK_REPLY = 'Szaküzletet vagy szervizt keresel a környéken, vagy piactéri cuccot néznél? Ha piactér, nyisd meg a felső menüben a Piac gombot (Vatera, Jófogás, Temu, eBay); ha szaküzlet, a GPS & Térkép keresőbe másold be.';
export const TRADE_REDIRECT_REPLY = 'Nyisd meg a felső menüben a Piac sávot (Vatera, Jófogás, Temu, eBay) — a keresett tárgyat átvisszük, a szűrőket pedig a piactéren állítod be.';
export const NAV_BUTTONS_REPLY = 'Útvonaltervezéshez használd a felső menüben a GPS & Térkép gomb alatt a Vezess oda, Google Maps vagy Waze gombokat!';
export const NAV_HELP_REPLY = 'Így használd a GPS & Térkép és Tudásbázis gombokat:\n1. Nyisd meg a GPS & Térkép sávot felül (automatikusan lekéri a tartózkodási helyedet).\n2. A Tudásbázisból vagy találati kártyákról a „GPS-be” gombbal azonnal átmásolhatod a címet, majd nyomd meg a „Vezess oda”, Google Maps vagy Waze gombot.';

export const COUNTRY_ALIASES = {
  ausztria: ['austria', 'austrian', 'osterreich', 'wien', 'vienna', 'graz', 'linz', 'salzburg'],
  austria: ['austria', 'austrian', 'osterreich', 'wien', 'vienna', 'graz', 'linz', 'salzburg'],
  nemetorszag: ['germany', 'german', 'deutschland', 'berlin', 'munich', 'munchen', 'hamburg', 'frankfurt', 'bavaria'],
  germany: ['germany', 'german', 'deutschland', 'berlin', 'munich', 'munchen', 'hamburg', 'frankfurt', 'bavaria'],
  hollandia: ['netherlands', 'dutch', 'holland', 'amsterdam', 'rotterdam', 'utrecht', 'hengelo', 'eindhoven'],
  netherlands: ['netherlands', 'dutch', 'holland', 'amsterdam', 'rotterdam', 'utrecht', 'hengelo', 'eindhoven'],
  svajc: ['switzerland', 'swiss', 'schweiz', 'zurich', 'basel', 'geneva', 'bern'],
  switzerland: ['switzerland', 'swiss', 'schweiz', 'zurich', 'basel', 'geneva', 'bern'],
  szlovakia: ['slovakia', 'slovak', 'bratislava', 'kosice'],
  slovakia: ['slovakia', 'slovak', 'bratislava', 'kosice'],
  csehorszag: ['czech', 'czechia', 'prague', 'praha', 'brno'],
  czechia: ['czech', 'czechia', 'prague', 'praha', 'brno'],
  lengyelorszag: ['poland', 'polish', 'warsaw', 'krakow', 'wroclaw'],
  poland: ['poland', 'polish', 'warsaw', 'krakow', 'wroclaw'],
  franciaorszag: ['france', 'french', 'paris', 'lyon'],
  france: ['france', 'french', 'paris', 'lyon'],
  olaszorszag: ['italy', 'italian', 'milan', 'rome', 'torino'],
  italy: ['italy', 'italian', 'milan', 'rome', 'torino'],
  spanyolorszag: ['spain', 'spanish', 'madrid', 'barcelona'],
  spain: ['spain', 'spanish', 'madrid', 'barcelona'],
  irorszag: ['ireland', 'irish', 'dublin'],
  ireland: ['ireland', 'irish', 'dublin']
};

function safeStr(val) {
  if (typeof val === 'string') return val.trim();
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    return String(val.label || val.name || val.query || val.text || val.value || '').trim();
  }
  return String(val).trim();
}

function isPlaceholderLocation(val) {
  const s = safeStr(val);
  if (!s) return true;
  return /aktuális gps|gps helyadat|gps tartózkodási|nincs rögzített|alapértelmezett/i.test(s);
}

export function normalizeText(str) {
  return normalizePlaceText(str);
}

export function buildMarketplaceLinks(survey = {}, linkElements = {}) {
  const q = safeStr(survey.item);
  const rawCity = safeStr(survey.city);
  const city = isPlaceholderLocation(rawCity) ? '' : rawCity;
  const fullQ = [q, city].filter(Boolean).join(' ').trim();

  const vateraUrl = q
    ? `https://www.vatera.hu/listings/index.php?q=${encodeURIComponent(fullQ)}`
    : 'https://www.vatera.hu/';
  const jofogasUrl = q
    ? `https://www.jofogas.hu/magyarorszag?q=${encodeURIComponent(fullQ)}`
    : 'https://www.jofogas.hu/';
  const temuUrl = q
    ? `https://www.temu.com/hu/search_result.html?search_key=${encodeURIComponent(q)}`
    : 'https://www.temu.com/hu/';
  const ebayUrl = q
    ? `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`
    : 'https://www.ebay.com/';

  if (linkElements.vateraLink) linkElements.vateraLink.href = vateraUrl;
  if (linkElements.jofogasLink) linkElements.jofogasLink.href = jofogasUrl;
  if (linkElements.temuLink) linkElements.temuLink.href = temuUrl;
  if (linkElements.ebayLink) linkElements.ebayLink.href = ebayUrl;

  return { vateraUrl, jofogasUrl, temuUrl, ebayUrl };
}

export function formatTradeSurveyText(userText = '', subtopic = 'buy', survey = {}) {
  const mode = subtopic === 'sell' ? 'Eladás' : (subtopic === 'swap' ? 'Csere' : 'Vétel');
  const item = safeStr(userText) || safeStr(survey.item) || 'piactéri keresés';
  const rawCity = safeStr(survey.city);
  const cleanCity = isPlaceholderLocation(rawCity) ? '' : rawCity;

  const parts = [`[${mode}] ${item}`];
  if (cleanCity) parts.push(`hely: ${cleanCity}`);
  return parts.join(' | ');
}

export function expandCountryTokens(rawCountry) {
  const norm = normalizeText(rawCountry).trim();
  if (!norm) return [];
  const tokens = new Set([norm]);
  for (const [key, list] of Object.entries(COUNTRY_ALIASES)) {
    if (norm.includes(key) || key.includes(norm)) {
      list.forEach(item => tokens.add(item));
    }
  }
  return [...tokens];
}

export function isTimetableIntent(text) {
  return /(menetrend|helyközi|helyi\s+járat|melyik\s+(?:busz|járat|vonat)|hányas\s+(?:busz|járat)|buszjárat|mikor\s+indul|buszt\s+vagy\s+vonatot|vonatot\s+vagy\s+buszt|busz\s+vagy\s+vonat|tudtok\s+egy\s+(?:buszt|vonatot|járatot)|milyen\s+(?:busz|vonat)\s+(?:megy|jár))/i.test(text);
}

export function isNavHelpIntent(text) {
  return /(hogyan\s+haszn[áa]l|hogy\s+kell\s+haszn[áa]lni|hogyan\s+m[űu]ködik|mit\s+nyomjak|melyik\s+gombot|hogyan\s+nyissam|google\s*maps|waze)/i.test(text) &&
    /(gomb|gps|térkép|navig|útvonal|haszn[áa]l|m[űu]köd)/i.test(text);
}

export function isRouteIntent(text) {
  return /(útvonal|útiterv|navig[áa]ci[óo]|jutni|eljutni|utaz[áa]s|távolság|menetidő|mennyi\s+idő|hány\s+km|messze|odaérni)/i.test(text);
}

export function hasExplicitTransportMode(text) {
  return /(kocsival|bicaj|bicikl|bring[áa]|motor|motorral|tömegközleked|busz|vonat|gyalog)/i.test(text);
}

export function isAmbiguousTravelIntent(text) {
  if (isTimetableIntent(text) || isNavHelpIntent(text)) return false;
  const travelCue = /(menni|mennék|menjek|eljutni|jutni|utazni|utazás|a\s+városba|városba|központba)/i.test(text);
  return travelCue && !hasExplicitTransportMode(text);
}

export function isTradeOrMarketplaceIntent(text, selectedTopic = 'auto') {
  if (selectedTopic === 'trade') return true;
  return /(adok-veszek|eladó|eladnám|cserélném|vatera|jóf[óo]gas|temu|ebay|piac|apróhirdetés)/i.test(text);
}

export function isAmbiguousBuyOrSourceIntent(text, selectedTopic = 'auto') {
  if (selectedTopic === 'trade' || isTradeOrMarketplaceIntent(text, selectedTopic)) return false;
  const explicitShop = /(szaküzlet|szerviz|boltban|üzletben|térképen|közelében|környékén|hol\s+kapok|hol\s+vehetek)/i.test(text);
  if (explicitShop) return false;
  return /(venn[ée]k|megvenn[ée]m|v[áa]s[áa]roln[áa]k|k[ée]ne\s+egy|kellene\s+egy|keresek\s+egy).*(l[áa]mpa|bicikli|f[űu]r[ée]sz|g[ée]p|szersz[áa]m|alkatr[ée]sz|felni|gumi|akkumul[áa]tor|t[áa]p|k[áa]bel)/i.test(text);
}

export function isDomainOrFactQuery(text) {
  return /(menetrend|helyközi|helyi\s+járat|térkép|gps|koordin[áa]ta|pontom|útvonal|útiterv|távolság|menetidő|jutni|eljutni|utazás|vasút|vonat|állomás|busz|járat|hányas|megálló|közelében|környékén|hol\s+van|címe|merre\s+van|utca|út\b|dohánybolt|trafik|gyógyszertár|patika|posta|kórház|bolt|szerviz|autószerelő|alkatrész|barkács|kertészet|árfolyam|forint|euró|dollár|huf|eur|usd|fok|időjárás|hőmérséklet|nyitva|zárva|tudásbázis|állás|munka|meló|pozíció|remote|távmunka|fizetés|önéletrajz|cv|adok-veszek|eladó|eladnám|vennék|cserélném|vatera|jóf[óo]gas|temu|ebay|jármű|kisteher|furgon|motor|alvázszám|vin|olaj|gumi|fék|akisgép|kisgép|fűnyíró|láncfűrész|fűkasza|fúró|sarokcsiszoló|flex|akkus|stihl|husqvarna|makita|bosch|hikoki|dewalt|műszaki|laptop|telefon|akkumulátor|watt|volt|amper|ünnepnap|munkaszünet|szaküzlet)/i.test(text);
}

export function isCasualChatter(text) {
  const cleaned = text.toLowerCase().replace(/[?!.,;:()„”"']/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return true;
  const casualPatterns = [
    /^(szia|sziasztok|heló|hello|csá|cső|jo reggelt|jó reggelt|jó estét|jo estet|jó éjt|jo ejt)\b/,
    /^(hogy vagy|hogy vagytok|hogy s mint|mi újság|mi ujsag|mizu|milyen napod|milyen estéd|milyen éjszakád)\b/,
    /^(köszi|köszönöm|szuper|király|jó lett|alakul|értem|oké|oke|rendben|nyugi|nevetek|haha)\b/,
    /^(hogy érzitek magatokat|akartok esetleg beszélgetni|beszélgessünk|mit gondoltok)/
  ];
  return !isDomainOrFactQuery(cleaned) && casualPatterns.some(rx => rx.test(cleaned));
}

export function isLiveHoursQuery(text) {
  return /(nyitva\s+van|meddig\s+van\s+nyitva|z[áa]rva\s+van|nyitvatart[áa]s)/i.test(text);
}

export function isRelevantMatch(queryWords, candidateText) {
  if (!queryWords.length || !candidateText) return false;
  const hay = normalizeText(candidateText);
  return queryWords.some(w => w.length >= 3 && hay.includes(normalizeText(w)));
}

export function detectTopicMismatch(userText, selectedTopic) {
  if (!selectedTopic || selectedTopic === 'auto' || selectedTopic === 'local_kb' || selectedTopic === 'trade') {
    return null;
  }

  if (selectedTopic === 'geo' && /(szaküzlet|szerviz|bolt|üzlet|térkép|közelében|környékén|keresek\s+itt)/i.test(userText)) {
    return null;
  }

  const rules = [
    {
      topic: 'jobs',
      label: 'Állások (Profession / JobLine)',
      rx: /(állás|munka|meló|pozíció|remote|távmunka|karrier|operátor|gépkezelő|szerelő|technikus|önéletrajz)/i
    },
    {
      topic: 'vehicle',
      label: 'Jármű & VIN',
      rx: /\b([A-HJ-NPR-Z0-9]{17}|Audi|BMW|Mercedes|Volkswagen|VW|Opel|Ford|Skoda|Škoda|Toyota|Suzuki|Honda|Hyundai|Kia|Peugeot|Renault|Citroen|Fiat|Dacia|Volvo|Mazda|Nissan|Iveco|Man|Sprinter|Transit|Ducato|Master|Crafter)\b|(alvázszám|vin)/i
    },
    {
      topic: 'tech',
      label: 'Műszaki & Kisgépek',
      rx: /(akisgép|kisgép|fűnyíró|láncfűrész|fűkasza|fúró|csavarozó|sarokcsiszoló|flex|kompresszor|generátor|aggregátor|akkus|stihl|husqvarna|makita|bosch|hikoki|dewalt|einhell|parkside|műszaki|inverter|napelem)/i
    },
    {
      topic: 'weather',
      label: 'Időjárás',
      rx: /(időjárás|hőmérséklet|fok|hőérzet|szélsebesség|eső|havazás)/i
    },
    {
      topic: 'fx',
      label: 'Devizaárfolyam',
      rx: /(árfolyam|forint|euró|euro|dollár|font|frank|huf|eur|usd|gbp|chf)/i
    }
  ];

  for (const r of rules) {
    if (r.topic !== selectedTopic && r.rx.test(userText)) {
      return r.label;
    }
  }
  return null;
}

export function extractKeywords(text) {
  const stopWords = new Set([
    'mi', 'mia', 'mik', 'ki', 'kik', 'hol', 'mikor', 'miért', 'hogyan', 'mennyi', 'hány', 'hányas', 'melyik',
    'van', 'volt', 'lesz', 'lehet', 'tudsz', 'tudtok', 'mondj', 'mondjatok', 'mesélj', 'kellene', 'kell',
    'a', 'az', 'egy', 'és', 'vagy', 'de', 'hogy', 'mint', 'is', 'meg', 'már', 'még', 'pont', 'közelében',
    'erről', 'arról', 'ról', 'ről', 'ban', 'ben', 'nak', 'nek', 'val', 'vel', 'most', 'nyitva', 'zárva',
    'skacok', 'csibe', 'szivem', 'cica', 'kicsim', 'lány', 'lilla', 'kódex', 'keresek', 'ajanlj', 'ajánlj',
    'szeretnék', 'jutni', 'eljutni', 'útiterv', 'útvonal', 'menetrend', 'helyközi', 'helyi', 'busz', 'buszra',
    'járat', 'buszjárat', 'üljek', 'megy', 'arra', 'jelenlegi', 'helyadatbeállítással', 'szaküzlet', 'szerviz', 'bolt', 'üzlet',
    'aktuális', 'helyadatom', 'helyzet', 'elsődleges', 'kiindulópont', 'jöhet', 'országos', 'lista', 'környék', 'minden', 'találatnál', 'írd', 'oda', 'pontos', 'város', 'nevét', 'találj', 'adatot'
  ]);

  return resolvePlaceNicknames(text)
    .replace(/[?!.,;:()"'„”|]/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length > 2 && !stopWords.has(w.toLowerCase()));
}

export function searchLocalKnowledge(knowledgeBase, queryText, options = {}) {
  if (!Array.isArray(knowledgeBase) || !knowledgeBase.length) return [];
  const normQuery = normalizeText(queryText);
  const normFilter = normalizeText(options.filterValue || '').trim();
  const queryTokens = normQuery.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3);
  if (!queryTokens.length && !normFilter) return [];

  const isJobIntent = Boolean(options.jobIntent) || /(allas|munka|melo|operator|geplakatos|lakatos|sori|pozicio|karrier|ceg|telephely)/i.test(normQuery);

  const scored = [];
  for (const item of knowledgeBase) {
    const kwList = (item.keywords || []).map(k => normalizeText(k));
    const factNorm = normalizeText(item.fact);
    const combined = `${kwList.join(' ')} ${factNorm}`;

    let score = 0;
    for (const kw of kwList) {
      if (kw && normQuery.includes(kw)) score += 3;
      if (kw && normFilter && (kw.includes(normFilter) || normFilter.includes(kw))) score += 4;
    }
    for (const tok of queryTokens) {
      if (factNorm.includes(tok)) score += 1;
    }

    if (normFilter) {
      const filterWords = normFilter.split(/[\s,]+/).filter(w => w.length >= 3);
      const matchesFilter = filterWords.some(fw => combined.includes(fw));
      if (!matchesFilter) continue;
      score += 3;
    }

    if (isJobIntent) {
      const looksLikeJobOrWorkplace = /(allas|munka|melo|operator|geplakatos|lakatos|sori|pozicio|karrier|telephely|gyar|uzem)/i.test(combined);
      if (!looksLikeJobOrWorkplace) continue;
    }

    if (score >= 2) {
      scored.push({ score, fact: item.fact });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4).map(s => ({
    type: 'local_kb',
    source: 'Helyi Tudásbázis',
    ok: true,
    fact: s.fact
  }));
}

export async function fetchViaProxyOrDirect(url, options = {}) {
  const method = options.method || 'GET';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const r = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (r.ok) return await r.json();
  } catch (_) {
    clearTimeout(timer);
  }

  if (!PROXY_URL) return null;
  const pController = new AbortController();
  const pTimer = setTimeout(() => pController.abort(), 5000);
  try {
    const proxyOpts = { method, signal: pController.signal };
    if (method === 'POST' && options.body) {
      proxyOpts.body = options.body;
      proxyOpts.headers = options.headers || { 'Content-Type': 'application/x-www-form-urlencoded' };
    }
    const proxied = await fetch(`${PROXY_URL}?url=${encodeURIComponent(url)}`, proxyOpts);
    clearTimeout(pTimer);
    return proxied.ok ? await proxied.json() : null;
  } catch (_) {
    clearTimeout(pTimer);
    return null;
  }
}

export function createChannelsController({
  getKnowledgeBase,
  getTradeSurveyData,
  buildMarketplaceLinks: buildLinksCb,
  formatTradeSurveyText: formatTradeCb,
  openMarketPanel,
  mapController
}) {
  async function fetchRoadRouteChannel(text, forceRun = false) {
    const resolvedText = resolvePlaceNicknames(text);
    if (!forceRun && !isRouteIntent(resolvedText)) return null;

    const { destCandidates } = extractRouteEndpointsFromText(resolvedText);
    let endPoint = null;
    if (destCandidates.length) {
      endPoint = await mapController.geocodeFromCandidates(destCandidates);
      if (endPoint) {
        await mapController.setMapPin(endPoint.lat, endPoint.lon, endPoint.label, true, true);
      }
    }
    const pinned = mapController.getPinnedCoords();
    if (!endPoint && pinned) {
      endPoint = {
        lat: pinned.lat,
        lon: pinned.lon,
        label: pinned.label || `Kijelölt célpont (${pinned.lat.toFixed(4)}, ${pinned.lon.toFixed(4)})`
      };
    }

    const targetCoords = endPoint || pinned;
    const gmapsUrl = targetCoords
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${targetCoords.lat},${targetCoords.lon}`)}`
      : GMAPS_URL;
    const wazeUrl = targetCoords
      ? `https://waze.com/ul?ll=${encodeURIComponent(`${targetCoords.lat},${targetCoords.lon}`)}&navigate=yes`
      : WAZE_URL;

    return {
      type: 'nav_suggestion',
      source: 'GPS & Térkép (Google Maps / Waze)',
      ok: true,
      destination: endPoint?.label || '',
      gmapsUrl,
      wazeUrl,
      message: targetCoords ? NAV_BUTTONS_REPLY : 'Előbb jelölj ki egy célpontot a térképen vagy másold be a Tudásbázisból a „GPS-be” gombbal!'
    };
  }

  function buildJobLinksSource(text, keywords, filterValue = '') {
    const cleaned = keywords.filter(w => !/allas|munka|melo|keresek|pozicio|megye/i.test(normalizeText(w)));
    const q = (cleaned.length ? cleaned : text.split(/\s+/).filter(Boolean)).slice(0, 3).join(' ').trim();
    const cityPart = safeStr(filterValue);
    const fullQuery = [q, cityPart].filter(Boolean).join(' ').trim();

    const professionUrl = q
      ? `https://www.profession.hu/allasok/${encodeURIComponent(q)}`
      : 'https://www.profession.hu/';
    const joblineUrl = fullQuery
      ? `https://www.jobline.hu/allasok?q=${encodeURIComponent(fullQuery)}`
      : 'https://www.jobline.hu/';

    return {
      type: 'jobs',
      source: 'Állásportál gyorslinkek (Profession / JobLine)',
      ok: true,
      listings: [
        `Profession.hu keresés (${q || 'összes állás'}): ${professionUrl}`,
        `JobLine keresés (${fullQuery || 'összes állás'}): ${joblineUrl}`
      ]
    };
  }

  function buildTradeFilterSource(text, subtopic = 'buy') {
    const survey = getTradeSurveyData();
    const modeLabel = subtopic === 'sell' ? 'Eladás (Kínálok)' : (subtopic === 'swap' ? 'Csere' : 'Vétel (Keresek)');
    const itemLabel = safeStr(survey.item) || safeStr(text) || 'nincs megadva';
    const links = typeof buildLinksCb === 'function'
      ? buildLinksCb(safeStr(survey.item) || safeStr(text))
      : buildMarketplaceLinks(survey);

    return {
      type: 'trade_survey',
      source: 'Piac (Vatera / Jófogás / Temu / eBay)',
      ok: true,
      mode: modeLabel,
      item: itemLabel,
      vateraUrl: links.vateraUrl,
      jofogasUrl: links.jofogasUrl,
      temuUrl: links.temuUrl,
      ebayUrl: links.ebayUrl,
      message: TRADE_REDIRECT_REPLY
    };
  }

  async function fetchVehicleInfo(text, subtopic = 'all') {
    const vinMatch = text.match(/\b([A-HJ-NPR-Z0-9]{17})\b/i);
    if ((subtopic === 'all' || subtopic === 'vin') && vinMatch) {
      const vin = vinMatch[1].toUpperCase();
      const vinData = await fetchViaProxyOrDirect(
        `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${encodeURIComponent(vin)}?format=json`
      );
      const rec = vinData?.Results?.[0];
      if (rec && (rec.Make || rec.Model)) {
        const summary = [
          rec.ModelYear,
          rec.Make,
          rec.Model,
          rec.BodyClass,
          rec.FuelTypePrimary ? `üzemanyag: ${rec.FuelTypePrimary}` : '',
          rec.DisplacementL ? `${rec.DisplacementL} L` : '',
          rec.EngineCylinders ? `${rec.EngineCylinders} henger` : ''
        ].filter(Boolean).join(', ');
        return {
          type: 'vehicle_vin',
          source: 'NHTSA vPIC VIN Dekóder',
          ok: true,
          vin,
          details: summary
        };
      }
    }

    if (subtopic === 'vin') return null;

    const makeMatch = text.match(/\b(Audi|BMW|Mercedes|Volkswagen|VW|Opel|Ford|Skoda|Škoda|Toyota|Suzuki|Honda|Hyundai|Kia|Peugeot|Renault|Citroen|Fiat|Dacia|Volvo|Mazda|Nissan|Iveco|Man|Sprinter|Transit|Ducato|Master|Crafter)\b/i);
    const make = makeMatch ? makeMatch[1] : '';
    if (!make) return null;

    let normMake = make;
    if (/^vw$/i.test(normMake)) normMake = 'Volkswagen';
    if (/^škoda$/i.test(normMake)) normMake = 'Skoda';
    if (/^sprinter$/i.test(normMake)) normMake = 'Mercedes-Benz';
    if (/^transit$/i.test(normMake)) normMake = 'Ford';
    if (/^ducato$/i.test(normMake)) normMake = 'Fiat';
    if (/^master$/i.test(normMake)) normMake = 'Renault';

    const mData = await fetchViaProxyOrDirect(
      `https://vpic.nhtsa.dot.gov/api/vehicles/getmodelsformake/${encodeURIComponent(normMake)}?format=json`
    );
    const models = Array.isArray(mData?.Results) ? mData.Results.slice(0, 8).map(r => r.Model_Name) : [];
    if (!models.length) return null;

    return {
      type: 'vehicle_make',
      source: 'NHTSA Jármű Adatbázis',
      ok: true,
      make: normMake,
      models: [...new Set(models)].slice(0, 6)
    };
  }

  async function fetchTechAndToolsInfo(text, keywords, forceRun = false, subtopic = 'all') {
    const hasTechCue = /(akisgép|kisgép|fűnyíró|láncfűrész|fűkasza|fúró|csavarozó|sarokcsiszoló|flex|kompresszor|generátor|aggregátor|akkus|lítium|li-ion|stihl|husqvarna|makita|bosch|hikoki|dewalt|einhell|parkside|karcher|kärcher|műszaki|processzor|ram|ssd|usb-c|hdmi|akkumulátor|inverter|napelem)/i.test(text);
    if (!forceRun && !hasTechCue) return null;

    let query = (keywords.length ? keywords : text.split(/\s+/).filter(Boolean)).slice(0, 3).join(' ');
    if (subtopic === 'small_tools' && !query) query = 'chainsaw lawnmower';
    if (subtopic === 'electronics' && !query) query = 'battery inverter';
    if (!query) return null;

    const wdUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=en&uselang=hu&format=json&limit=3&origin=*`;
    const wdData = await fetchViaProxyOrDirect(wdUrl);
    const hits = Array.isArray(wdData?.search) ? wdData.search : [];
    const valid = hits.filter(h => h?.label && h?.description).slice(0, 2);

    if (!valid.length) return null;

    return {
      type: 'tech_tools',
      source: 'Wikidata Műszaki & Szerszám Katalógus',
      ok: true,
      query,
      items: valid.map(v => `${v.label}: ${v.description}`)
    };
  }

  async function fetchPublicHolidays(text, forceRun = false) {
    const hasHolidayCue = /(ünnepnap|munkaszünet|hosszú hétvége|ünnep|pihenőnap|szabadnap|\b20[2-3]\d\b)/i.test(text);
    if (!forceRun && !hasHolidayCue) return null;

    const yearMatch = text.match(/\b(20[2-3]\d)\b/);
    const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    const data = await fetchViaProxyOrDirect(`https://date.nager.at/api/v3/PublicHolidays/${year}/HU`);
    if (!Array.isArray(data) || !data.length) return null;

    const todayIso = new Date().toISOString().slice(0, 10);
    const list = (year === new Date().getFullYear()
      ? (data.filter(h => h.date >= todayIso).slice(0, 6).length ? data.filter(h => h.date >= todayIso).slice(0, 6) : data)
      : data
    ).map(h => `${h.date}: ${h.localName || h.name}`);

    return {
      type: 'holidays',
      source: 'Nager.Date Hivatalos Naptár (HU)',
      ok: true,
      year,
      holidays: list
    };
  }

  async function fetchSafetyAndRecallInfo(text, keywords, forceRun = false) {
    const hasSafetyCue = /(hatóanyag|mellékhatás|gyógyszer|figyelmeztetés)/i.test(text);
    if (!forceRun && !hasSafetyCue) return null;

    const term = keywords.filter(w => !/hatóanyag|mellékhatás/i.test(w))[0] || text.trim();
    if (!term) return null;

    const data = await fetchViaProxyOrDirect(
      `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${encodeURIComponent(term)}&limit=1`
    );
    const hit = data?.results?.[0];
    if (!hit) return null;

    const purpose = Array.isArray(hit.purpose) ? hit.purpose[0].slice(0, 180) : '';
    const generic = hit.openfda?.generic_name?.[0] || term;
    if (!purpose) return null;

    return {
      type: 'safety_fda',
      source: 'OpenFDA Adatbázis',
      ok: true,
      subject: generic,
      info: purpose
    };
  }

  async function fetchFxRate(text, forceRun = false) {
    const hasFxCue = /(árfolyam|forint|euró|euro|dollár|font|frank|huf|eur|usd|gbp|chf)/i.test(text);
    if (!forceRun && !hasFxCue) return null;

    let quote = 'HUF';
    if (/dollár|usd/i.test(text) && !/forint|huf/i.test(text)) quote = 'USD';
    else if (/font|gbp/i.test(text) && !/forint|huf/i.test(text)) quote = 'GBP';

    let base = 'EUR';
    if (/dollár|usd/i.test(text) && /forint|huf/i.test(text)) base = 'USD';
    else if (/frank|chf/i.test(text)) base = 'CHF';
    else if (/font|gbp/i.test(text) && /forint|huf/i.test(text)) base = 'GBP';

    const data = await fetchViaProxyOrDirect(`https://api.frankfurter.dev/v2/rate/${base}/${quote}`);
    if (!data || typeof data.rate !== 'number') return null;

    return {
      type: 'fx',
      source: 'Frankfurter EKB',
      ok: true,
      pair: `${base}/${quote}`,
      rate: data.rate,
      date: data.date || ''
    };
  }

  async function fetchWeatherForCity(city) {
    if (isPlaceholderLocation(city)) return null;
    const geoData = await fetchViaProxyOrDirect(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=hu&format=json`
    );
    const place = geoData?.results?.[0];
    if (!place) return null;

    const wData = await fetchViaProxyOrDirect(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,wind_speed_10m&timezone=auto`
    );
    const cur = wData?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    return {
      type: 'weather',
      source: 'Open-Meteo',
      ok: true,
      placeName: `${place.name}${place.country ? ' (' + place.country + ')' : ''}`,
      temp: cur.temperature_2m,
      feelsLike: cur.apparent_temperature,
      wind: cur.wind_speed_10m
    };
  }

  async function fetchCountryInfo(countryQuery) {
    if (!countryQuery) return null;
    const data = await fetchViaProxyOrDirect(
      `https://restcountries.com/v3.1/translation/${encodeURIComponent(countryQuery)}?fields=name,capital,population,currencies,region`
    );
    const country = Array.isArray(data) ? data[0] : null;
    if (!country?.name?.common) return null;

    const curCodes = country.currencies ? Object.keys(country.currencies).join(', ') : '';
    return {
      type: 'country',
      source: 'REST Countries',
      ok: true,
      name: country.name.common,
      capital: Array.isArray(country.capital) ? country.capital[0] : '',
      population: country.population,
      currencies: curCodes
    };
  }

  async function fetchBookInfo(bookQuery) {
    if (!bookQuery) return null;
    const data = await fetchViaProxyOrDirect(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(bookQuery)}&limit=1`
    );
    const doc = data?.docs?.[0];
    if (!doc?.title) return null;

    return {
      type: 'book',
      source: 'OpenLibrary',
      ok: true,
      title: doc.title,
      author: Array.isArray(doc.author_name) ? doc.author_name[0] : 'Ismeretlen szerző',
      firstPublishYear: doc.first_publish_year || ''
    };
  }

  async function fetchWikidataEntity(query, keywords, strictMatch = true) {
    if (!query) return null;
    const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=hu&uselang=hu&format=json&limit=2&origin=*`;
    const data = await fetchViaProxyOrDirect(url);
    const hit = data?.search?.[0];
    if (!hit?.label || !hit?.description) return null;
    if (strictMatch && !isRelevantMatch(keywords, `${hit.label} ${hit.description}`)) return null;

    return {
      type: 'wikidata',
      source: 'Wikidata',
      ok: true,
      label: hit.label,
      description: hit.description
    };
  }

  async function fetchWikiLangSummary(lang, query, keywords, strictMatch = true) {
    if (!query) return null;
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
    const sData = await fetchViaProxyOrDirect(searchUrl);
    const hits = sData?.query?.search || [];
    if (!hits.length) return null;

    const preferred = hits.find(h => !/egyértelműsítő lap|disambiguation/i.test(h.title)) || hits[0];
    const sumUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(preferred.title)}`;
    const sumData = await fetchViaProxyOrDirect(sumUrl);
    const extract = (sumData?.extract || '').trim();
    const title = sumData?.title || preferred.title;

    if (!extract || (strictMatch && lang === 'hu' && !isRelevantMatch(keywords, `${title} ${extract}`))) {
      return null;
    }

    const shortExtract = extract.length > 230 ? extract.slice(0, 227) + '...' : extract;
    return {
      type: 'wiki',
      source: `${lang.toUpperCase()} Wikipédia`,
      ok: true,
      title,
      summary: shortExtract
    };
  }

  async function fetchLiveWebData(userText, selectedTopic = 'auto', selectedSubtopic = 'all', jobFilterVal = '') {
    const survey = getTradeSurveyData();
    const effectiveText = (selectedTopic === 'trade' && !safeStr(userText))
      ? (typeof formatTradeCb === 'function' ? formatTradeCb('', selectedSubtopic) : formatTradeSurveyText('', selectedSubtopic, survey))
      : safeStr(userText);
    const trimmed = resolvePlaceNicknames(effectiveText);
    if (!trimmed) return null;

    if (isTradeOrMarketplaceIntent(trimmed, selectedTopic)) {
      openMarketPanel();
      const tradeSrc = buildTradeFilterSource(userText, selectedSubtopic);
      return {
        sources: [tradeSrc],
        missingFactData: false,
        foundInLocalKb: false
      };
    }

    if (isTimetableIntent(trimmed)) {
      return {
        sources: [{
          type: 'timetable_redirect',
          source: 'Menetrendek.hu / EMMA',
          ok: true,
          message: TIMETABLE_REPLY
        }],
        foundInLocalKb: false
      };
    }

    if (isNavHelpIntent(trimmed)) {
      return {
        sources: [{
          type: 'nav_help',
          source: 'GPS & Térkép Súgó',
          ok: true,
          message: NAV_HELP_REPLY
        }],
        foundInLocalKb: false
      };
    }

    if (isAmbiguousTravelIntent(trimmed)) {
      return {
        sources: [{
          type: 'mode_ask',
          source: 'Közlekedési mód',
          ok: true,
          message: MODE_ASK_REPLY
        }],
        foundInLocalKb: false
      };
    }

    if (isAmbiguousBuyOrSourceIntent(trimmed, selectedTopic)) {
      if (typeof buildLinksCb === 'function') buildLinksCb(safeStr(survey.item) || trimmed);
      openMarketPanel();
      return {
        sources: [{
          type: 'buy_source_ask',
          source: 'Szaküzlet vagy Piac',
          ok: true,
          message: BUY_SOURCE_ASK_REPLY
        }],
        foundInLocalKb: false
      };
    }

    if (selectedTopic === 'auto' && isCasualChatter(trimmed)) {
      return null;
    }

    const isJobQuery = selectedTopic === 'jobs' || /(állás|munka|meló|pozíció|remote|távmunka|karrier|fejlesztő|sofőr|raktár|gépkezelő|szerelő|operátor|géplakatos|sori|operator|job)/i.test(trimmed);
    const localMatches = searchLocalKnowledge(getKnowledgeBase(), trimmed, {
      jobIntent: isJobQuery,
      filterValue: selectedTopic === 'jobs' ? jobFilterVal : ''
    }).map(m => ({ ...m, fromLocalKb: true }));

    if (selectedTopic === 'local_kb') {
      return localMatches.length
        ? { sources: localMatches, foundInLocalKb: true }
        : { sources: [], missingFactData: true, foundInLocalKb: false };
    }

    const keywords = extractKeywords(trimmed);
    const qShort = (keywords.length ? keywords : trimmed.split(/\s+/).filter(Boolean)).slice(0, 4).join(' ');
    const tasks = [];

    if (selectedTopic === 'jobs') {
      tasks.push(Promise.resolve(buildJobLinksSource(trimmed, keywords, jobFilterVal)));
    } else if (selectedTopic === 'vehicle') {
      tasks.push(fetchVehicleInfo(trimmed, selectedSubtopic));
    } else if (selectedTopic === 'tech') {
      tasks.push(fetchTechAndToolsInfo(trimmed, keywords, true, selectedSubtopic));
    } else if (selectedTopic === 'geo') {
      tasks.push(fetchRoadRouteChannel(trimmed, true));
    } else if (selectedTopic === 'weather') {
      const wCity = extractExplicitCityFromText(trimmed) || trimmed;
      if (wCity) tasks.push(fetchWeatherForCity(wCity));
    } else if (selectedTopic === 'fx') {
      tasks.push(fetchFxRate(trimmed, true));
    } else if (selectedTopic === 'holidays') {
      tasks.push(fetchPublicHolidays(trimmed, true));
    } else if (selectedTopic === 'safety') {
      tasks.push(fetchSafetyAndRecallInfo(trimmed, keywords, true));
    } else if (selectedTopic === 'wiki') {
      tasks.push(fetchWikiLangSummary('hu', qShort, keywords, false));
      tasks.push(fetchWikidataEntity(qShort, keywords, false));
      if (/(könyv|regény|szerző|író)/i.test(trimmed)) {
        tasks.push(fetchBookInfo(qShort));
      }
    } else {
      if (!isDomainOrFactQuery(trimmed)) {
        return localMatches.length ? { sources: localMatches, foundInLocalKb: true } : null;
      }

      if (isRouteIntent(trimmed)) {
        tasks.push(fetchRoadRouteChannel(trimmed, true));
      } else if (isJobQuery) {
        tasks.push(Promise.resolve(buildJobLinksSource(trimmed, keywords, jobFilterVal)));
      } else {
        tasks.push(
          fetchFxRate(trimmed, false),
          fetchCountryInfo(keywords[0] || ''),
          fetchBookInfo(qShort),
          fetchVehicleInfo(trimmed, 'all'),
          fetchTechAndToolsInfo(trimmed, keywords, false, 'all'),
          fetchPublicHolidays(trimmed, false),
          fetchSafetyAndRecallInfo(trimmed, keywords, false)
        );

        const wCity = extractExplicitCityFromText(trimmed);
        if (wCity) {
          tasks.push(fetchWeatherForCity(wCity));
        }

        if (qShort) {
          tasks.push(
            fetchWikiLangSummary('hu', qShort, keywords, true),
            fetchWikidataEntity(qShort, keywords, true)
          );
        }
      }
    }

    const settled = await Promise.allSettled(tasks);
    const sources = [...localMatches];
    const seenKeys = new Set(localMatches.map(m => `local:${m.fact}`));

    for (const item of settled) {
      if (item.status !== 'fulfilled' || !item.value || !item.value.ok) continue;
      const val = { ...item.value, fromLocalKb: false };
      const key = `${val.type}:${val.title || val.pair || val.placeName || val.name || val.label || val.city || val.query || val.vin || val.make || val.year || val.destination || val.note || val.reason || val.message || ''}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      sources.push(val);
      if (sources.length >= 4) break;
    }

    const foundInLocalKb = localMatches.length > 0;

    if (!sources.length && selectedTopic !== 'auto') {
      return { sources: [], missingFactData: true, foundInLocalKb: false };
    }

    if (!sources.length && isDomainOrFactQuery(trimmed)) {
      return { sources: [], missingFactData: true, foundInLocalKb: false };
    }

    return sources.length ? { sources, foundInLocalKb } : null;
  }

  return {
    fetchLiveWebData
  };
}
