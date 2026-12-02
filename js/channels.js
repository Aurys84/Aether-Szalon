import {
  normalizePlaceText,
  resolvePlaceNicknames,
  extractRouteEndpointsFromText,
  extractExplicitCityFromText,
  haversineKm,
  formatDistance,
  GMAPS_URL,
  WAZE_URL
} from './map.js';

export const DEFAULT_CITY = 'Aktuális GPS-helyzet';
export const PROXY_URL = 'https://aether-echo-proxy.norbi-markk2013.workers.dev';

const DEFAULT_FALLBACK_ANCHOR = {
  lat: 47.26843,
  lon: 16.63565,
  label: 'Szombathely'
};

export const TIMETABLE_REPLY = 'Kérlek, használd a böngészőben a menetrend menüpontot (Menetrendek.hu vagy EMMA)!';
export const MODE_ASK_REPLY = 'Autóval, bicajjal, motorral vagy tömegközlekedéssel szeretnél menni?';
export const BUY_SOURCE_ASK_REPLY = 'Szaküzletet vagy szervizt keresel a környéken, vagy használt / piactéri cuccot néznél? Ha szaküzlet vagy szerviz, rákeresünk a térképen; ha használt/piac, nyisd meg a felső menüben a Piac gombot.';
export const TRADE_REDIRECT_REPLY = 'Nyisd meg a felső menüben a Piac sávot (Vatera, Jófogás, Temu, eBay) — ott a saját szűrőikkel tudsz tovább szűrni, ha meg szaküzletet vagy szervizt néznél, a térképen keressük meg.';
export const NAV_BUTTONS_REPLY = 'Útvonaltervezéshez használd a felső menüben a GPS & Térkép gomb alatt a Vezess oda, Google Maps vagy Waze gombokat!';
export const NAV_HELP_REPLY = 'Így használd a GPS & Térkép gombokat:\n1. Nyisd meg a GPS & Térkép sávot felül (automatikusan lekéri a tartózkodási helyedet).\n2. Válaszd ki a célpontot a találatok közül vagy írd be a keresőbe, majd nyomd meg a „Vezess oda”, Google Maps vagy Waze gombot.';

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

const EXCLUDED_SPECIALIST_RX = /(h[úu]s|hentes|butcher|meat|parketta|villamoss[áa]gi|[ée]lelmiszer|supermarket|bakery|p[ée]ks[ée]g|ruha|cip[őo]|vir[áa]g|szol[áa]rium|fodr[áa]sz|kozmetika|fog[áa]sz)/i;

export function normalizeText(str) {
  return normalizePlaceText(str);
}

export function buildMarketplaceLinks(survey = {}, linkElements = {}) {
  const q = (survey.item || '').trim();
  const rawCity = (survey.city || '').trim();
  const city = rawCity === DEFAULT_CITY ? '' : rawCity;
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
  const item = (userText || '').trim() || (survey.item || '').trim() || 'piactéri keresés';
  const parts = [`[${mode}] ${item}`];
  if (survey.city && survey.city !== DEFAULT_CITY) parts.push(`hely: ${survey.city}`);
  if (survey.minPrice || survey.maxPrice) {
    parts.push(`ár: ${survey.minPrice || '0'}–${survey.maxPrice || '∞'} Ft`);
  }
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
  return /(menetrend|helyközi|helyi\s+járat|térkép|gps|koordin[áa]ta|pontom|útvonal|útiterv|távolság|menetidő|jutni|eljutni|utazás|vasút|vonat|állomás|busz|járat|hányas|megálló|közelében|környékén|hol\s+van|címe|merre\s+van|utca|út\b|dohánybolt|trafik|gyógyszertár|patika|posta|kórház|bolt|szerviz|autószerelő|alkatrész|barkács|kertészet|árfolyam|forint|euró|dollár|huf|eur|usd|fok|időjárás|hőmérséklet|nyitva|zárva|tudásbázis|állás|munka|meló|pozíció|remote|távmunka|fizetés|önéletrajz|cv|adok-veszek|eladó|eladnám|vennék|cserélném|vatera|jóf[óo]gas|temu|ebay|jármű|kisteher|furgon|motor|alvázszám|vin|olaj|gumi|fék|akisgép|kisgép|fűnyíró|láncfűrész|fűkasza|fúró|sarokcsiszoló|flex|akkus|stihl|husqvarna|makita|bosch|hikoki|dewalt|műszaki|laptop|telefon|akkumulátor|watt|volt|amper|ünnepnap|munkaszünet|visszahívás|szaküzlet)/i.test(text);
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
      label: 'Állások (Magyar / EU szűrő)',
      rx: /(állás|munka|meló|pozíció|remote|távmunka|karrier|operátor|gépkezelő|szerelő|technikus|önéletrajz)/i
    },
    {
      topic: 'vehicle',
      label: 'Jármű, VIN & Visszahívás',
      rx: /\b([A-HJ-NPR-Z0-9]{17}|Audi|BMW|Mercedes|Volkswagen|VW|Opel|Ford|Skoda|Škoda|Toyota|Suzuki|Honda|Hyundai|Kia|Peugeot|Renault|Citroen|Fiat|Dacia|Volvo|Mazda|Nissan|Iveco|Man|Sprinter|Transit|Ducato|Master|Crafter)\b|(visszahívás|recall|alvázszám|vin)/i
    },
    {
      topic: 'tech',
      label: 'Műszaki & Kisgépek',
      rx: /(akisgép|kisgép|fűnyíró|láncfűrész|fűkasza|fúró|csavarozó|sarokcsiszoló|flex|kompresszor|generátor|aggregátor|akkus|stihl|husqvarna|makita|bosch|hikoki|dewalt|einhell|parkside|műszaki|inverter|napelem)/i
    },
    {
      topic: 'weather',
      label: 'Időjárás (Open-Meteo)',
      rx: /(időjárás|hőmérséklet|fok|hőérzet|szélsebesség|eső|havazás)/i
    },
    {
      topic: 'fx',
      label: 'Árfolyam (Frankfurter FX)',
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

function extractTargetCityWithoutExamples(text) {
  const cleaned = String(text || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:pl\.?|például|mint)\s+[a-záéíóöőúüűA-ZÁÉÍÓÖŐÚÜŰ\s,-]{2,40}/gi, ' ');
  return extractExplicitCityFromText(cleaned);
}

export function detectPoiFallback(text) {
  const city = extractTargetCityWithoutExamples(text);
  let poiType = '';
  if (/dohánybolt|trafik/i.test(text)) poiType = 'tobacco';
  else if (/gyógyszertár|patika/i.test(text)) poiType = 'pharmacy';
  else if (/tesco|aldi|lidl|spar|szupermarket|élelmiszer/i.test(text)) poiType = 'supermarket';
  else if (/posta/i.test(text)) poiType = 'post_office';
  else if (/kórház/i.test(text)) poiType = 'hospital';
  else if (/benzinkút|töltőállomás/i.test(text)) poiType = 'fuel';
  else if (/vasút|vonat|állomás|busz|megálló/i.test(text)) poiType = 'transit';
  else if (/szaküzlet|szerviz|bolt|üzlet|kisgép|szerszám|barkács|kertészet|alkatrész|műszaki|bicikli|kerékpár|autó/i.test(text)) {
    poiType = 'specialist_or_service';
  }

  return { city, poiType };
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
      const looksLikeJobOrWorkplace = /(allas|munka|melo|operator|geplakatos|lakatos|sori|karrier|telephely|gyar|uzem)/i.test(combined);
      if (!looksLikeJobOrWorkplace) continue;
    }

    if (score >= 2) {
      scored.push({ score, fact: item.fact });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map(s => ({
    type: 'local_kb',
    source: 'Helyi Tudásbázis',
    ok: true,
    fact: s.fact
  }));
}

export async function fetchViaProxyOrDirect(url, options = {}) {
  const method = options.method || 'GET';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const r = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (r.ok) return await r.json();
  } catch (_) {
    clearTimeout(timer);
  }

  if (!PROXY_URL) return null;
  const pController = new AbortController();
  const pTimer = setTimeout(() => pController.abort(), 5500);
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
  async function resolveLandmarkCoords(nearLandmark, city, preferActiveGps = true) {
    const liveGps = mapController.getLiveGpsCoords();
    const pinned = mapController.getPinnedCoords();
    const activeAnchor = liveGps || pinned;

    if (preferActiveGps && activeAnchor && !city) {
      return {
        lat: activeAnchor.lat,
        lon: activeAnchor.lon,
        label: activeAnchor.label || `${activeAnchor.lat.toFixed(5)}, ${activeAnchor.lon.toFixed(5)}`,
        strictPin: Boolean(pinned && !liveGps),
        isActiveDeviceAnchor: true
      };
    }

    if (city && city !== DEFAULT_CITY) {
      const hit = await mapController.geocodePlaceHungary(city);
      if (hit) {
        return {
          lat: hit.lat,
          lon: hit.lon,
          label: hit.label || city,
          strictPin: false,
          isActiveDeviceAnchor: false
        };
      }
    }

    if (activeAnchor) {
      return {
        lat: activeAnchor.lat,
        lon: activeAnchor.lon,
        label: activeAnchor.label || `${activeAnchor.lat.toFixed(5)}, ${activeAnchor.lon.toFixed(5)}`,
        strictPin: Boolean(pinned && !liveGps),
        isActiveDeviceAnchor: true
      };
    }

    if (nearLandmark) {
      const cleanedLandmark = extractTargetCityWithoutExamples(nearLandmark);
      if (cleanedLandmark) {
        const hit = await mapController.geocodePlaceHungary(cleanedLandmark);
        if (hit) {
          return {
            lat: hit.lat,
            lon: hit.lon,
            label: hit.label || cleanedLandmark,
            strictPin: false,
            isActiveDeviceAnchor: false
          };
        }
      }
    }

    return {
      lat: DEFAULT_FALLBACK_ANCHOR.lat,
      lon: DEFAULT_FALLBACK_ANCHOR.lon,
      label: DEFAULT_FALLBACK_ANCHOR.label,
      strictPin: false,
      isActiveDeviceAnchor: false
    };
  }

  async function fetchOverpassPoi(city, poiType, nearLandmark = '') {
    if (!poiType) return null;

    const wantsLocalGpsPriority = /(aktuális\s+hely|gps|közelében|környékén|itt\s+a\s+közelben)/i.test(nearLandmark);
    const anchor = await resolveLandmarkCoords(nearLandmark, city, wantsLocalGpsPriority);
    if (!anchor) return null;

    const radiusMeters = anchor.strictPin ? 10000 : 18000;
    const centerLat = anchor.lat;
    const centerLon = anchor.lon;

    let query = '';
    if (poiType === 'transit') {
      query = `[out:json][timeout:10];(node["railway"~"station|halt"](around:${radiusMeters},${centerLat},${centerLon});way["railway"~"station|halt"](around:${radiusMeters},${centerLat},${centerLon});node["amenity"="bus_station"](around:${radiusMeters},${centerLat},${centerLon});way["amenity"="bus_station"](around:${radiusMeters},${centerLat},${centerLon});node["highway"="bus_stop"](around:2500,${centerLat},${centerLon}););out center;`;
    } else if (poiType === 'specialist_or_service') {
      query = `[out:json][timeout:10];(node["shop"~"car_repair|car_parts|car|hardware|doityourself|garden_centre|motorcycle|bicycle|trade|agrarian|electronics|tool"](around:${radiusMeters},${centerLat},${centerLon});way["shop"~"car_repair|car_parts|car|hardware|doityourself|garden_centre|motorcycle|bicycle|trade|agrarian|electronics|tool"](around:${radiusMeters},${centerLat},${centerLon});node["amenity"="car_repair"](around:${radiusMeters},${centerLat},${centerLon});way["amenity"="car_repair"](around:${radiusMeters},${centerLat},${centerLon});node["craft"~"car_repair|electronics_repair|agricultural_engines|metal_construction"](around:${radiusMeters},${centerLat},${centerLon});way["craft"~"car_repair|electronics_repair|agricultural_engines|metal_construction"](around:${radiusMeters},${centerLat},${centerLon}););out center;`;
    } else {
      const tagMap = {
        tobacco: '["shop"="tobacco"]',
        pharmacy: '["amenity"="pharmacy"]',
        supermarket: '["shop"~"supermarket|convenience"]',
        post_office: '["amenity"="post_office"]',
        hospital: '["amenity"="hospital"]',
        fuel: '["amenity"="fuel"]'
      };
      const tagFilter = tagMap[poiType];
      if (!tagFilter) return null;
      query = `[out:json][timeout:10];(node${tagFilter}(around:${radiusMeters},${centerLat},${centerLon});way${tagFilter}(around:${radiusMeters},${centerLat},${centerLon}););out center;`;
    }

    const data = await fetchViaProxyOrDirect('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`
    });

    const elements = Array.isArray(data?.elements) ? data.elements : [];
    if (!elements.length) return null;

    const enriched = [];
    const seenKey = new Set();

    for (const el of elements) {
      const tags = el.tags || {};
      const lat = el.lat ?? el.center?.lat ?? null;
      const lon = el.lon ?? el.center?.lon ?? null;
      const transitKind = tags.railway ? 'Vasútállomás / megállóhely' : (tags.amenity === 'bus_station' ? 'Buszpályaudvar' : 'Buszmegálló');
      const fallbackShopName = tags.shop === 'car_parts'
        ? 'Autóalkatrész szaküzlet'
        : (tags.shop === 'car_repair' || tags.amenity === 'car_repair' || tags.craft === 'car_repair'
          ? 'Autószerviz'
          : 'Szaküzlet / szerviz');
      const name = tags.name || tags.operator || tags.brand || (poiType === 'transit' ? transitKind : fallbackShopName);
      if (poiType === 'specialist_or_service' && EXCLUDED_SPECIALIST_RX.test(name)) continue;

      const street = tags['addr:street'] || '';
      const house = tags['addr:housenumber'] || '';
      const placeCity = tags['addr:city'] || city || '';
      const rawAddr = [street, house].filter(Boolean).join(' ');

      const distKm = (lat !== null && lon !== null)
        ? haversineKm(centerLat, centerLon, Number(lat), Number(lon))
        : null;

      if (distKm !== null && distKm > radiusMeters / 1000) continue;

      const dedup = `${name}_${rawAddr}_${lat !== null ? Number(lat).toFixed(4) : '0'}_${lon !== null ? Number(lon).toFixed(4) : '0'}`;
      if (seenKey.has(dedup)) continue;
      seenKey.add(dedup);

      const hours = tags.opening_hours ? ` [nyitva: ${tags.opening_hours}]` : '';
      const formattedLabel = rawAddr
        ? `${name} – ${rawAddr}${placeCity ? ` (${placeCity})` : ''}`
        : `${name}${placeCity ? ` (${placeCity})` : ''}`;

      enriched.push({
        addr: formattedLabel,
        name,
        city: placeCity,
        lat: lat !== null ? Number(lat) : null,
        lon: lon !== null ? Number(lon) : null,
        hours,
        distKm,
        isTransit: poiType === 'transit'
      });
    }

    enriched.sort((a, b) => (a.distKm ?? 999) - (b.distKm ?? 999));

    const topEntries = enriched.slice(0, 5);
    for (const item of topEntries) {
      if (!item.city && item.lat !== null && item.lon !== null) {
        const resolvedCity = await mapController.reverseGeocodeCity(item.lat, item.lon);
        if (resolvedCity) {
          item.city = resolvedCity;
          if (!item.addr.includes(`(${resolvedCity})`)) {
            item.addr = `${item.addr} (${resolvedCity})`;
          }
        }
      }
    }

    if (!topEntries.length) return null;
    mapController.renderPoiMarkers(topEntries);

    const items = topEntries.map(item => {
      const citySuffix = item.city && !item.addr.includes(`(${item.city})`) ? ` (${item.city})` : '';
      const label = `${item.addr || item.name}${citySuffix}`;
      const distPart = (item.distKm !== null) ? ` (~${formatDistance(item.distKm)} innen)` : '';
      return `${label}${distPart}${item.hours}`;
    });

    return {
      type: 'overpass_poi',
      source: poiType === 'transit' ? 'OSM Transit (Vasút & Busz)' : 'OSM Overpass (Helyi szaküzlet & szerviz)',
      ok: true,
      focusPoint: anchor.label,
      city: anchor.label,
      poiType,
      totalFound: enriched.length,
      places: items,
      rawEntries: topEntries
    };
  }

  async function fetchOsmPlaces(osmQueries, rawText, forceRun = false, skipMarkerRender = false) {
    const hasPlaceCue = /(hol\s+van|címe|merre\s+van|dohánybolt|trafik|gyógyszertár|patika|posta|vasútállomás|kórház|tesco|aldi|lidl|spar|szerviz|alkatrész|barkács|kerékpár|bicikli|közelében|térkép|pont|szaküzlet|autó)/i.test(rawText);
    if (!forceRun && !hasPlaceCue && !osmQueries.length) return null;

    const wantsLocalGpsPriority = /(aktuális\s+hely|gps|közelében|környékén|itt\s+a\s+közelben)/i.test(rawText);
    const anchor = await resolveLandmarkCoords(rawText, extractTargetCityWithoutExamples(rawText), wantsLocalGpsPriority);
    const centerLat = anchor.lat;
    const centerLon = anchor.lon;

    const dLon = 0.45;
    const dLat = 0.32;
    const viewbox = `${(centerLon - dLon).toFixed(4)},${(centerLat + dLat).toFixed(4)},${(centerLon + dLon).toFixed(4)},${(centerLat - dLat).toFixed(4)}`;

    const specificTerms = extractKeywords(rawText).filter(w => !/^(autó|auto|szokolya|kiralyret|királyrét|hús|hus|budapest|győr|gyor)$/i.test(w));
    const isCarQuery = /autó|auto|gépjármű|kocsi/i.test(rawText);
    const baseTerms = specificTerms.length
      ? [`${specificTerms.slice(0, 2).join(' ')} szaküzlet`, `${specificTerms.slice(0, 2).join(' ')} szerviz`]
      : (isCarQuery ? ['autóalkatrész', 'autószerviz', 'autóbolt'] : ['szaküzlet', 'szerviz']);

    const collectFromNominatim = async (useBounded) => {
      const found = [];
      const seen = new Set();
      for (const q of baseTerms) {
        const boxParam = useBounded ? `&viewbox=${encodeURIComponent(viewbox)}&bounded=1` : '';
        const data = await fetchViaProxyOrDirect(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=10&countrycodes=hu${boxParam}&accept-language=hu`
        );
        if (!Array.isArray(data)) continue;
        for (const p of data) {
          const addrObj = p.address || {};
          const cityName = addrObj.city || addrObj.town || addrObj.village || addrObj.municipality || '';
          const shortTitle = p.display_name.split(',')[0].trim();
          if (!cityName || /^(autó|auto|hús|hus|autószerviz)$/i.test(shortTitle)) continue;
          if (EXCLUDED_SPECIALIST_RX.test(`${shortTitle} ${p.display_name}`)) continue;
          const lat = Number(p.lat);
          const lon = Number(p.lon);
          if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
          const distKm = haversineKm(centerLat, centerLon, lat, lon);
          const key = `${shortTitle}_${cityName}_${lat.toFixed(4)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          found.push({
            name: shortTitle,
            city: cityName,
            addr: `${shortTitle} (${cityName})`,
            lat,
            lon,
            distKm
          });
        }
      }
      found.sort((a, b) => a.distKm - b.distKm);
      return found;
    };

    let localHits = await collectFromNominatim(true);
    if (localHits.length < 3) {
      const widerHits = await collectFromNominatim(false);
      const merged = [...localHits];
      for (const w of widerHits) {
        if (!merged.some(m => m.addr === w.addr)) merged.push(w);
      }
      merged.sort((a, b) => a.distKm - b.distKm);
      localHits = merged;
    }

    if (!localHits.length) return null;

    const chosen = localHits.slice(0, 5);
    if (!skipMarkerRender) {
      mapController.renderPoiMarkers(chosen);
    }

    return {
      type: 'place',
      source: 'OSM Nominatim (GPS-központú szaküzlet/szerviz lista)',
      ok: true,
      focusPoint: anchor.label,
      places: chosen.map(m => `${m.addr} (~${formatDistance(m.distKm)} innen)`),
      rawEntries: chosen
    };
  }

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
      message: targetCoords ? NAV_BUTTONS_REPLY : 'Előbb jelölj ki egy célpontot a térképen vagy írd le, hová szeretnél menni!'
    };
  }

  function expandJobRoleTerms(rawText, keywords) {
    const norm = normalizeText(rawText);
    const terms = [];

    if (/operator|gyartas|szerelo|gepkezelo|technikus|maintenance|karbantarto|geplakatos|lakatos|sori/i.test(norm)) {
      terms.push('operator', 'manufacturing', 'production', 'technician', 'assembly', 'mechanic');
    }
    if (/fejleszto|developer|software|it|web|data|devops/i.test(norm)) {
      terms.push('developer', 'engineer', 'software', 'support');
    }

    const cleaned = keywords.filter(w => !/allas|munka|melo|keresek|pozicio|megye|ausztria|nemetorszag|hollandia/i.test(normalizeText(w)));
    for (const w of cleaned.slice(0, 3)) {
      const nw = normalizeText(w);
      if (nw.startsWith('operator')) terms.push('operator');
      else if (nw.length >= 3) terms.push(nw);
    }

    return [...new Set(terms)];
  }

  async function fetchJobOpenings(text, keywords, forceRun = false, subtopic = 'hu_jobs', filterValue = '') {
    const hasJobCue = /(állás|munka|meló|pozíció|remote|távmunka|karrier|fejlesztő|sofőr|raktár|gépkezelő|szerelő|operátor|géplakatos|sori|operator|job)/i.test(text);
    if (!forceRun && !hasJobCue) return null;

    const isHuMode = subtopic !== 'eu_jobs';
    const cleanFilter = normalizeText(filterValue).trim();
    const countryTokens = !isHuMode ? expandCountryTokens(filterValue) : [];
    const roleTerms = expandJobRoleTerms(text, keywords);

    const arbData = await fetchViaProxyOrDirect('https://www.arbeitnow.com/api/job-board-api');
    const arbJobs = Array.isArray(arbData?.data) ? arbData.data : [];

    if (arbJobs.length) {
      const matchedArb = arbJobs.filter(j => {
        const title = normalizeText(j.title || '');
        const tags = normalizeText((j.tags || []).join(' '));
        const loc = normalizeText(j.location || '');
        const hay = `${title} ${tags} ${loc}`;

        if (isHuMode) {
          const huPlaceTokens = cleanFilter
            ? cleanFilter.split(/[\s,]+/).filter(w => w.length >= 3 && w !== 'megye')
            : ['hungary', 'ungarn', 'budapest'];
          const matchesPlace = huPlaceTokens.some(pt => hay.includes(pt)) || /(hungary|ungarn)/i.test(hay);
          if (!matchesPlace) return false;
          return !roleTerms.length || roleTerms.some(rt => hay.includes(rt));
        } else {
          if (countryTokens.length) {
            const matchesCountry = countryTokens.some(ct => loc.includes(ct) || hay.includes(ct));
            if (!matchesCountry) return false;
          }
          return !roleTerms.length || roleTerms.some(rt => hay.includes(rt));
        }
      });

      const listings = matchedArb
        .slice(0, 4)
        .map(j => `${j.title} @ ${j.company_name} (${j.location || 'EU'}${j.remote ? ', Remote' : ''})`);

      if (listings.length) {
        return {
          type: 'jobs',
          source: isHuMode
            ? `Külső állás-API (Magyar szűrő${filterValue ? ': ' + filterValue : ''})`
            : `Arbeitnow EU Állásbörze${filterValue ? ' (' + filterValue + ')' : ''}`,
          ok: true,
          listings
        };
      }
    }

    if (!isHuMode && !countryTokens.length) {
      const remQuery = roleTerms[0] || 'support';
      const remData = await fetchViaProxyOrDirect(
        `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(remQuery)}&limit=4`
      );
      const remJobs = Array.isArray(remData?.jobs) ? remData.jobs.slice(0, 4) : [];
      if (remJobs.length) {
        return {
          type: 'jobs',
          source: 'Remotive EU / Remote Állások',
          ok: true,
          listings: remJobs.map(j => `${j.title} @ ${j.company_name} (${j.candidate_required_location || 'Remote'})`)
        };
      }
    }

    return {
      type: 'jobs_no_match',
      source: isHuMode ? 'Külső állás-API (Magyar)' : 'EU állás-API',
      ok: true,
      note: isHuMode
        ? `A külső állás-API-ban jelenleg nincs találat erre a magyar szűrőre${filterValue ? ' (' + filterValue + ')' : ''}.`
        : `Az EU állás-API-ban jelenleg nincs találat erre az országra/kulcsszóra${filterValue ? ' (' + filterValue + ')' : ''}.`
    };
  }

  function buildTradeFilterSource(text, subtopic = 'buy') {
    const survey = getTradeSurveyData();
    const modeLabel = subtopic === 'sell' ? 'Eladás (Kínálok)' : (subtopic === 'swap' ? 'Csere' : 'Vétel (Keresek)');
    const itemLabel = survey.item || text.trim() || 'nincs megadva';
    const links = typeof buildLinksCb === 'function'
      ? buildLinksCb(survey.item || text.trim())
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

  async function fetchVehicleInfo(text, forceRun = false, subtopic = 'all') {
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

    const yearMatch = text.match(/\b(199\d|20[0-2]\d)\b/);
    if ((subtopic === 'recalls' || (subtopic === 'all' && yearMatch && /(visszahívás|recall|hiba|hibakód)/i.test(text)))) {
      const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear() - 2);
      const modelWord = text
        .replace(new RegExp(make, 'i'), '')
        .replace(year, '')
        .replace(/visszahívás|recall|hiba|hibakód/gi, '')
        .trim()
        .split(/\s+/)[0] || '';
      if (modelWord) {
        const recUrl = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(normMake)}&model=${encodeURIComponent(modelWord)}&modelYear=${encodeURIComponent(year)}`;
        const recData = await fetchViaProxyOrDirect(recUrl);
        const recs = Array.isArray(recData?.results) ? recData.results.slice(0, 3) : [];
        if (recs.length) {
          return {
            type: 'vehicle_recalls',
            source: 'NHTSA Gyártói Visszahívások',
            ok: true,
            vehicle: `${normMake} ${modelWord} (${year})`,
            count: recData.Count || recs.length,
            items: recs.map(r => `${r.Component || 'Alkatrész'}: ${(r.Summary || '').slice(0, 140)}`)
          };
        }
      }
    }

    if (subtopic === 'vin' || subtopic === 'recalls') return null;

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
    const hasHolidayCue = /(ünnepnap|munkaszünet|hosszú hétvége|ünnep|pihenőnap|szabadnap)/i.test(text);
    if (!forceRun && !hasHolidayCue) return null;

    const year = new Date().getFullYear();
    const data = await fetchViaProxyOrDirect(`https://date.nager.at/api/v3/PublicHolidays/${year}/HU`);
    if (!Array.isArray(data) || !data.length) return null;

    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming = data.filter(h => h.date >= todayIso).slice(0, 4);
    const list = (upcoming.length ? upcoming : data.slice(-4))
      .map(h => `${h.date}: ${h.localName || h.name}`);

    return {
      type: 'holidays',
      source: 'Nager.Date Hivatalos Naptár (HU)',
      ok: true,
      year,
      holidays: list
    };
  }

  async function fetchSafetyAndRecallInfo(text, keywords, forceRun = false) {
    const hasSafetyCue = /(visszahívás|recall|hatóanyag|mellékhatás|gyógyszer|figyelmeztetés)/i.test(text);
    if (!forceRun && !hasSafetyCue) return null;

    const term = keywords.filter(w => !/visszahívás|recall|hatóanyag|mellékhatás/i.test(w))[0] || text.trim();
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

    const base = /dollár|usd/i.test(text) && /forint|huf/i.test(text) ? 'USD' : 'EUR';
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
    if (!city || city === DEFAULT_CITY) return null;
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

  async function fetchPoiCombined(poi, qShort, trimmed) {
    const overpassRes = await fetchOverpassPoi(poi.city, poi.poiType || 'specialist_or_service', trimmed);
    if (overpassRes?.ok && Array.isArray(overpassRes.places) && overpassRes.places.length >= 3) {
      return [{
        ...overpassRes,
        places: overpassRes.places.slice(0, 5)
      }];
    }
    const osmRes = await fetchOsmPlaces([qShort], trimmed, true, Boolean(overpassRes?.ok));
    if (overpassRes?.ok && osmRes?.ok) {
      const mergedMarkers = [
        ...(overpassRes.rawEntries || []),
        ...(osmRes.rawEntries || [])
      ].slice(0, 5);
      if (mergedMarkers.length) {
        mapController.renderPoiMarkers(mergedMarkers);
      }
      const mergedPlaces = [
        ...(overpassRes.places || []),
        ...(osmRes.places || [])
      ].slice(0, 5);
      return [{
        type: 'overpass_poi',
        source: 'OSM Helyi Szaküzlet & Szerviz',
        ok: true,
        focusPoint: overpassRes.focusPoint || osmRes.focusPoint,
        city: overpassRes.city || osmRes.focusPoint,
        places: mergedPlaces
      }];
    }
    return [overpassRes, osmRes].filter(Boolean);
  }

  async function fetchLiveWebData(userText, selectedTopic = 'auto', selectedSubtopic = 'all', jobFilterVal = '') {
    const survey = getTradeSurveyData();
    const effectiveText = (selectedTopic === 'trade' && !userText.trim())
      ? (typeof formatTradeCb === 'function' ? formatTradeCb('', selectedSubtopic) : formatTradeSurveyText('', selectedSubtopic, survey))
      : userText.trim();
    const trimmed = resolvePlaceNicknames(effectiveText);
    if (!trimmed) return null;

    if (isTradeOrMarketplaceIntent(trimmed, selectedTopic)) {
      openMarketPanel();
      const tradeSrc = buildTradeFilterSource(userText, selectedSubtopic);
      return {
        sources: [tradeSrc],
        missingFactData: true,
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
      if (typeof buildLinksCb === 'function') buildLinksCb(survey.item || trimmed);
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
    const useLocalKbForJobs = selectedTopic !== 'jobs' || selectedSubtopic === 'hu_jobs';
    const localMatches = useLocalKbForJobs
      ? searchLocalKnowledge(getKnowledgeBase(), trimmed, {
          jobIntent: isJobQuery,
          filterValue: selectedTopic === 'jobs' ? jobFilterVal : ''
        }).map(m => ({ ...m, fromLocalKb: true }))
      : [];

    if (selectedTopic === 'local_kb') {
      return localMatches.length
        ? { sources: localMatches, foundInLocalKb: true }
        : { sources: [], missingFactData: true, foundInLocalKb: false };
    }

    const keywords = extractKeywords(trimmed);
    const qShort = (keywords.length ? keywords : trimmed.split(/\s+/).filter(Boolean)).slice(0, 4).join(' ');
    const tasks = [];

    if (selectedTopic === 'jobs') {
      tasks.push(fetchJobOpenings(trimmed, keywords, true, selectedSubtopic || 'hu_jobs', jobFilterVal));
    } else if (selectedTopic === 'vehicle') {
      tasks.push(fetchVehicleInfo(trimmed, true, selectedSubtopic));
    } else if (selectedTopic === 'tech') {
      const poi = detectPoiFallback(trimmed);
      if (/(szaküzlet|szerviz|bolt|üzlet|hol\s+kapok|keresek\s+itt|közelében|környékén)/i.test(trimmed)) {
        const poiList = await fetchPoiCombined(poi, qShort, trimmed);
        poiList.forEach(p => tasks.push(Promise.resolve(p)));
      } else {
        tasks.push(fetchTechAndToolsInfo(trimmed, keywords, true, selectedSubtopic));
      }
    } else if (selectedTopic === 'geo') {
      const poi = detectPoiFallback(trimmed);
      if (selectedSubtopic === 'route') {
        tasks.push(fetchRoadRouteChannel(trimmed, true));
      } else if (selectedSubtopic === 'transit') {
        tasks.push(fetchOverpassPoi(poi.city, 'transit', trimmed));
      } else if (selectedSubtopic === 'poi' || /(szaküzlet|szerviz|bolt|üzlet|hol\s+kapok|keresek\s+itt|közelében|környékén)/i.test(trimmed)) {
        const poiList = await fetchPoiCombined(poi, qShort, trimmed);
        poiList.forEach(p => tasks.push(Promise.resolve(p)));
      } else {
        tasks.push(fetchRoadRouteChannel(trimmed, true));
      }
    } else if (selectedTopic === 'weather') {
      const wCity = extractExplicitCityFromText(trimmed);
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
      const poi = detectPoiFallback(trimmed);
      const isPoiOrHours = Boolean(poi.poiType || isLiveHoursQuery(trimmed) || /(dohánybolt|trafik|tesco|aldi|lidl|spar|nyitva|hol\s+van|közelében|térkép|pont|vasút|busz|megálló|szaküzlet|szerviz)/i.test(trimmed));

      if (isRouteIntent(trimmed)) {
        tasks.push(fetchRoadRouteChannel(trimmed, true));
      } else if (isPoiOrHours) {
        const poiList = await fetchPoiCombined(poi, qShort, trimmed);
        poiList.forEach(p => tasks.push(Promise.resolve(p)));
      } else {
        tasks.push(
          fetchFxRate(trimmed, false),
          fetchCountryInfo(keywords[0] || ''),
          fetchBookInfo(qShort),
          fetchJobOpenings(trimmed, keywords, false, 'hu_jobs', ''),
          fetchVehicleInfo(trimmed, false, 'all'),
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
      const key = `${val.type}:${val.title || val.pair || val.placeName || val.name || val.label || val.city || val.query || val.vin || val.make || val.year || val.destination || val.vehicle || val.note || val.reason || val.message || ''}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      sources.push(val);
      if (sources.length >= 4) break;
    }

    const foundInLocalKb = localMatches.length > 0;

    if (!sources.length && selectedTopic !== 'auto') {
      return { sources: [], missingFactData: true, foundInLocalKb: false };
    }

    if (!sources.length && isLiveHoursQuery(trimmed)) {
      return { sources: [], missingLiveHours: true, missingFactData: true, foundInLocalKb: false };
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
