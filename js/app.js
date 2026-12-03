import {
  DEFAULT_CITY,
  formatTradeSurveyText,
  createChannelsController
} from './channels.js';
import { createMapController } from './map.js';
import { createRoundController } from './round.js';
import {
  SERVICE_TRADES_100,
  normalizeSectorInput,
  buildKeywordVariants
} from './trades.js';
import {
  MAX_NEARBY_KM,
  safeTrim,
  sanitizeCityName,
  haversineKm,
  filterNearbyPlaces
} from './location-filter.js';
import { createPanelsMarketController } from './panels-market.js';

const STORAGE_KEYS = {
  config: 'aether_salon_config_v2',
  messages: 'aether_salon_messages_v2',
  memory: 'aether_salon_memory_v2',
  kb: 'aether_salon_kb_v2',
  market: 'aether_salon_market_v2',
  gps: 'aether_salon_gps_v2'
};

const DEFAULT_CONFIG = {
  endpoint: 'https://api.groq.com/openai/v1/chat/completions',
  model: 'llama-3.3-70b-versatile',
  maxTokens: 768,
  apiKey: '',
  overrides: {
    lilla: { endpoint: '', model: '', apiKey: '' },
    kodex: { endpoint: '', model: '', apiKey: '' }
  }
};

const DEFAULT_REGIONAL_ANCHOR = {
  lat: 47.26843,
  lon: 16.63565,
  city: 'Szombathely',
  label: 'Szombathely / Sárvár térség'
};

const LOCAL_REGION_CITIES = ['Szombathely', 'Sárvár', 'Kőszeg', 'Körmend', 'Celldömölk', 'Vép', 'Bük'];

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter'
];

const SUBTOPICS_BY_TOPIC = {
  auto: [{ value: 'all', label: 'Minden csatorna' }],
  local_kb: [{ value: 'all', label: 'Minden rögzített tétel' }],
  geo: [
    { value: 'route', label: 'Útvonal & Távolság (OSRM / Maps / Waze)' },
    { value: 'poi', label: 'Szaküzlet / Hely a térképen' },
    { value: 'transit', label: 'Vasút- és buszmegállók a közelben' }
  ],
  jobs: [
    { value: 'hu_jobs', label: 'Magyar állások (Profession / JobLine)' },
    { value: 'eu_jobs', label: 'EU / Remote állások' }
  ],
  trade: [
    { value: 'buy', label: 'Vétel / Keresek (Vatera, Jófogás, Temu, eBay)' },
    { value: 'sell', label: 'Eladás / Kínálok' },
    { value: 'swap', label: 'Csere' }
  ],
  vehicle: [
    { value: 'all', label: 'Összes járműinfó' },
    { value: 'vin', label: 'Alvázszám (VIN) dekódolás' }
  ],
  tech: [
    { value: 'all', label: 'Összes műszaki & kisgép' },
    { value: 'small_tools', label: 'Kisgépek & Szerszámok' },
    { value: 'electronics', label: 'Elektronika & Energia' }
  ],
  weather: [{ value: 'all', label: 'Aktuális időjárás' }],
  fx: [{ value: 'all', label: 'Devizaárfolyamok' }],
  holidays: [{ value: 'all', label: 'Hivatalos ünnepnapok' }],
  safety: [{ value: 'all', label: 'Biztonság & Hatóanyag' }],
  wiki: [{ value: 'all', label: 'Wikipédia & Wikidata' }]
};

const CHANNEL_GUIDES = {
  auto: {
    placeholder: 'Kulcsszó bármely témához (pl. operátor, fúrógép, EUR HUF, időjárás)...',
    guide: 'Tipp: Írj be 1–3 kulcsszót — Lilla és Kódex megmutatják a cél-linket és a keresési tippet, a találatokat pedig mentheted a Tudásbázisba vagy másolhatod a GPS-be.'
  },
  local_kb: {
    placeholder: 'Kulcsszó a saját tudásbázisodhoz (pl. szerelő, Szombathely, cím)...',
    guide: 'Tipp: A saját rögzített tételeid között keres. Új tételt a Tudásbázis fiókban veya kártyákon lévő „Mentés tudásbázisba” gombbal vehetsz fel.'
  },
  geo: {
    placeholder: 'Kulcsszó: hely vagy cím (pl. utca, város, szerviz)...',
    guide: 'Tipp: Add meg a hely nevét vagy címét, nyisd meg a térképen, és használd a „GPS-be” másolást a gyors célpont-beállításhoz.'
  },
  jobs: {
    placeholder: 'Kulcsszó: munkakör vagy szakma (pl. operátor, villanyszerelő, raktáros)...',
    guide: 'Tipp: Írd be a munkakört kulcsszóként — kapsz közvetlen linket a Profession / JobLine állásoldalakra, és a fejlécben is elérhetők.'
  },
  trade: {
    placeholder: 'Kulcsszó: termék neve (pl. téli gumi 205/55 R16, kerékpár, fúrógép)...',
    guide: 'Tipp: Csak a keresett tárgyat add meg kulcsszóként; a szűrést a Vatera, Jófogás, Temu és eBay felületén intézed.'
  },
  vehicle: {
    placeholder: 'Kulcsszó: 17 jegyű alvázszám (VIN) vagy márka + típus...',
    guide: 'Tipp: Pontos műszaki adatokhoz írd be a 17 karakteres VIN-kódot, vagy a jármű megnevezését.'
  },
  tech: {
    placeholder: 'Kulcsszó: gép, szerszám vagy műszaki fogalom (pl. inverter, akkus fúró)...',
    guide: 'Tipp: Használj pontos műszaki kulcsszavakat vagy típusszámokat, és mentsd a bevált infókat a Tudásbázisba.'
  },
  weather: {
    placeholder: 'Kulcsszó: város neve, vagy hagyd üresen a GPS-helyzethez...',
    guide: 'Tipp: Írd be a település nevét, vagy hagyd üresen az aktuális GPS-helyzeted időjárásához.'
  },
  fx: {
    placeholder: 'Kulcsszó: devizapár (pl. EUR HUF, USD HUF, CHF HUF)...',
    guide: 'Tipp: Használj 3 betűs devizakódokat (EUR, USD, CHF, GBP) a friss középárfolyam lekéréséhez.'
  },
  holidays: {
    placeholder: 'Kulcsszó: évszám (pl. 2026, 2027)...',
    guide: 'Tipp: Írj be egy négyjegyű évszámot a hivatalos ünnep- és munkaszüneti napok listájához.'
  },
  safety: {
    placeholder: 'Kulcsszó: hatóanyag vagy gyógyszer neve angolul/latinul (pl. ibuprofen)...',
    guide: 'Tipp: A gyógyszerbiztonsági csatorna hatóanyagnévre adja a legpontosabb találatot.'
  },
  wiki: {
    placeholder: 'Kulcsszó: fogalom, személy, település vagy szakkifejezés...',
    guide: 'Tipp: Használj tömör címszavakat (1–3 szó), hogy a Wikipédia és Wikidata kivonat azonnal megtalálja a szócikket.'
  }
};

const CHANNEL_LINKS = {
  jobs: [
    { label: 'Profession.hu megnyitása', url: (q) => `https://www.profession.hu/allasok/${encodeURIComponent(q || '')}` },
    { label: 'JobLine megnyitása', url: (q) => `https://www.jobline.hu/allasok?q=${encodeURIComponent(q || '')}` }
  ],
  trade: [
    { label: 'Vatera megnyitása', url: (q) => `https://www.vatera.hu/listings/index.php?q=${encodeURIComponent(q || '')}` },
    { label: 'Jófogás megnyitása', url: (q) => `https://www.jofogas.hu/magyarorszag?q=${encodeURIComponent(q || '')}` }
  ],
  company: [
    { label: 'JóSzaki megnyitása', url: () => 'https://joszaki.hu/' },
    { label: 'Google Maps keresés', url: (q, city) => `https://www.google.com/maps/search/${encodeURIComponent(`${q} ${city}`.trim())}` }
  ],
  wiki: [
    { label: 'Wikipédia keresés', url: (q) => `https://hu.wikipedia.org/wiki/Speci%C3%A1lis:Keres%C3%A9s?search=${encodeURIComponent(q || '')}` },
    { label: 'Wikidata keresés', url: (q) => `https://www.wikidata.org/w/index.php?search=${encodeURIComponent(q || '')}` }
  ],
  geo: [
    { label: 'Google Maps megnyitása', url: (q, city) => `https://www.google.com/maps/search/${encodeURIComponent(`${q} ${city}`.trim())}` },
    { label: 'Waze megnyitása', url: (q, city) => `https://waze.com/ul?q=${encodeURIComponent(`${q} ${city}`.trim())}` }
  ]
};

const KODEX_TIPS_BY_TOPIC = {
  jobs: [
    'Álláskeresésnél külön szűrj településre és műszakra — a „gépkezelő”, „operátor” és „raktáros” szavakkal jön a legtöbb ajánlat.',
    'Nyisd meg a Profession vagy JobLine linket a friss kiírásokhoz, a bevált cégneveket pedig tedd el a Tudásbázisba.'
  ],
  trade: [
    'Piactéren pontos típussal vagy mérettel keress (például „205/55 R16”), az ár- és állapot-szűrőket pedig a Vatera, Jófogás, Temu vagy eBay menüjében állítsd be.',
    'Csak a keresett tárgyat visszük át a linkekre — így tisztább és gyorsabb a keresés.'
  ],
  company: [
    'Szakembernél a JóSzaki felületén vagy a térképen a település nevével együtt keress, a jó találatokat pedig rögzítsd a Tudásbázisban.',
    'Ha van konkrét cím vagy hely, a „GPS-be” gombbal azonnal átmásolhatod a térképkeresőbe.'
  ],
  wiki: [
    'Wikipédián és Wikidatán rövid, alapfogalmi kulcsszóra (1–2 szóra) keress, ne hosszú mondatra.',
    'Ha egy szócikk rövid magyarul, a Wikidata linken keresztül tovább tudsz lépni a kapcsolt adatokra.'
  ],
  geo: [
    'Másolj be címet vagy helynevet a „GPS-be” gombbal, majd indítsd el a Google Maps vagy Waze útvonalat.',
    'Busz- és vonatinduláshoz használd a fejlécben lévő Menetrendek.hu és EMMA gombokat.'
  ],
  fx: [
    'Devizánál 3 betűs kódot adj meg (például EUR HUF, USD HUF) a friss árfolyamhoz.'
  ],
  weather: [
    'Időjárásnál írd be a település nevét, vagy hagyd üresen a GPS-helyzethez.'
  ],
  holidays: [
    'Ünnepnapoknál négyjegyű évszámra keress (például 2026 vagy 2027).'
  ],
  default: [
    'Használd a csatornalinkeket a részletes listákhoz, a rögzített infókat pedig keresd vissza a Tudásbázisban.'
  ]
};

function pickKodexTip(topicKey, seedText = '') {
  const pool = KODEX_TIPS_BY_TOPIC[topicKey] || KODEX_TIPS_BY_TOPIC.default;
  if (pool.length === 1) return pool[0];
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) hash = (hash + seedText.charCodeAt(i)) % 997;
  return pool[hash % pool.length];
}

const SOURCE_DISCLAIMER_TEXT =
  'Figyelem: A fenti adatok kifejezetten az érintett külső csatornáról származnak, nem saját adatbázisból. Az adatok pontosságáért és naprakészségéért kizárólag a csatorna szolgáltatója vállal felelősséget.';

const dom = {
  statusLine: document.getElementById('status-line'),
  toggleGeoBtn: document.getElementById('toggle-geo-btn'),
  toggleCompanyBtn: document.getElementById('toggle-company-btn'),
  closeGeoBtn: document.getElementById('close-geo-btn'),
  leadThereBtn: document.getElementById('lead-there-btn'),
  toggleMarketBtn: document.getElementById('toggle-market-btn'),
  toggleKbBtn: document.getElementById('toggle-kb-btn'),
  toggleSettingsBtn: document.getElementById('toggle-settings-btn'),
  exportChatBtn: document.getElementById('export-chat-btn'),
  importChatBtn: document.getElementById('import-chat-btn'),
  importFileInput: document.getElementById('import-file-input'),

  topicSelect: document.getElementById('topic-select'),
  subtopicSelect: document.getElementById('subtopic-select'),
  jobFilterWrap: document.getElementById('job-filter-wrap'),
  jobFilterInput: document.getElementById('job-filter-input'),
  channelSearchInput: document.getElementById('channel-search-input'),
  channelSearchBtn: document.getElementById('channel-search-btn'),
  channelGuideText: document.getElementById('channel-guide-text'),

  companyPanel: document.getElementById('company-panel'),
  companyTradeSelect: document.getElementById('company-trade-select'),
  companySectorInput: document.getElementById('company-sector-input'),
  companyCityInput: document.getElementById('company-city-input'),
  companySearchBtn: document.getElementById('company-search-btn'),
  companyStatusLine: document.getElementById('company-status-line'),
  companyResultsList: document.getElementById('company-results-list'),

  geoPanel: document.getElementById('geo-panel'),
  currentLocBtn: document.getElementById('current-loc-btn'),
  liveGpsBtn: document.getElementById('live-gps-btn'),
  clearPinBtn: document.getElementById('clear-pin-btn'),
  openGmapsLink: document.getElementById('open-gmaps-link'),
  openWazeLink: document.getElementById('open-waze-link'),
  geoSearchInput: document.getElementById('geo-search-input'),
  geoSearchBtn: document.getElementById('geo-search-btn'),
  geoStatusSub: document.getElementById('geo-status-sub'),
  pinnedCoordLabel: document.getElementById('pinned-coord-label'),
  routeSummaryBar: document.getElementById('route-summary-bar'),
  salonMap: document.getElementById('salon-map'),

  marketPanel: document.getElementById('market-panel'),
  marketItemInput: document.getElementById('market-item-input'),
  marketCityInput: document.getElementById('market-city-input'),
  marketApplyBtn: document.getElementById('market-apply-btn'),
  marketMapShopBtn: document.getElementById('market-map-shop-btn'),
  vateraLink: document.getElementById('vatera-link'),
  jofogasLink: document.getElementById('jofogas-link'),
  temuLink: document.getElementById('temu-link'),
  ebayLink: document.getElementById('ebay-link'),

  kbPanel: document.getElementById('kb-panel'),
  kbKeywordsInput: document.getElementById('kb-keywords-input'),
  kbFactInput: document.getElementById('kb-fact-input'),
  kbSearchInput: document.getElementById('kb-search-input'),
  kbAddBtn: document.getElementById('kb-add-btn'),
  kbList: document.getElementById('kb-list'),

  settingsPanel: document.getElementById('settings-panel'),
  endpointInput: document.getElementById('endpoint-input'),
  modelInput: document.getElementById('model-input'),
  maxTokensInput: document.getElementById('max-tokens-input'),
  apiKeyInput: document.getElementById('api-key-input'),
  clearMemberOverrideBtn: document.getElementById('clear-member-override-btn'),
  memberOverrideLabel: document.getElementById('member-override-label'),
  memberEndpointInput: document.getElementById('member-endpoint-input'),
  memberModelInput: document.getElementById('member-model-input'),
  memberApiKeyInput: document.getElementById('member-api-key-input'),
  settingsStatus: document.getElementById('settings-status'),
  testApiBtn: document.getElementById('test-api-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),

  chatFeed: document.getElementById('chat-feed'),
  userInput: document.getElementById('user-input'),
  sendBtn: document.getElementById('send-btn'),
  stopBtn: document.getElementById('stop-btn'),
  clearBtn: document.getElementById('clear-btn')
};

function loadSavedGpsState() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.gps) || 'null');
    if (raw && typeof raw.lat === 'number' && typeof raw.lon === 'number' && !Number.isNaN(raw.lat) && !Number.isNaN(raw.lon)) {
      return {
        lat: raw.lat,
        lon: raw.lon,
        city: sanitizeCityName(raw.city),
        label: safeTrim(raw.label) || `${raw.lat.toFixed(5)}, ${raw.lon.toFixed(5)}`,
        active: raw.active !== false
      };
    }
  } catch (_) {}
  return { lat: null, lon: null, city: '', label: '', active: false };
}

function persistGpsState(state) {
  try {
    if (state && typeof state.lat === 'number' && typeof state.lon === 'number' && !Number.isNaN(state.lat) && !Number.isNaN(state.lon)) {
      sessionStorage.setItem(STORAGE_KEYS.gps, JSON.stringify({
        lat: state.lat,
        lon: state.lon,
        city: sanitizeCityName(state.city),
        label: safeTrim(state.label) || `${state.lat.toFixed(5)}, ${state.lon.toFixed(5)}`,
        active: state.active !== false
      }));
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.gps);
    }
  } catch (_) {}
}

let appConfig = loadConfig();
let messages = loadMessages();
let memorySummary = localStorage.getItem(STORAGE_KEYS.memory) || '';
let knowledgeBase = loadKb();
let activeOverrideMember = 'lilla';
let isRoundBusy = false;
let isActionBusy = false;
let lastMapPlaces = [];
let lastOverpassError = '';

let activeGpsState = loadSavedGpsState();
let selectedDestination = { label: '', lat: null, lon: null };
let routeLayer = null;

let mapController = null;
let channelsController = null;
let roundController = null;
let panelsMarketController = null;

function setActiveGpsAndLock(lat, lon, city = '', label = '') {
  if (typeof lat !== 'number' || typeof lon !== 'number' || Number.isNaN(lat) || Number.isNaN(lon)) return;
  const cleanCity = sanitizeCityName(city);
  const cleanLabel = safeTrim(label) || cleanCity || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  activeGpsState = { lat, lon, city: cleanCity, label: cleanLabel, active: true };
  persistGpsState(activeGpsState);
  if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = cleanLabel;
  if (dom.liveGpsBtn) {
    dom.liveGpsBtn.classList.remove('opacity-60', 'bg-gray-700');
  }
}

function fetchWithTimeout(url, opts = {}, ms = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...opts, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildJoSzakiSearchUrl() {
  return 'https://joszaki.hu/';
}

function formatLillaKodexCard(titleIntro, items, tipText, originLabel) {
  const safeItems = Array.isArray(items) && items.length ? items : [];
  const listPart = safeItems.map(x => `• ${x}`).join('\n');
  const lillaLine = safeItems.length
    ? `Lilla (${originLabel || 'közelben'}): ${titleIntro}\n${listPart}`
    : `Lilla (${originLabel || 'közelben'}): Erre a keresésre most a külső linkeken érdemes továbbnézni.`;
  return `${lillaLine}\n\nKódex: ${tipText}`;
}

function loadConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.config) || '{}');
    return {
      ...DEFAULT_CONFIG,
      ...raw,
      maxTokens: Number(raw.maxTokens) || DEFAULT_CONFIG.maxTokens,
      overrides: {
        lilla: { ...DEFAULT_CONFIG.overrides.lilla, ...(raw.overrides?.lilla || {}) },
        kodex: { ...DEFAULT_CONFIG.overrides.kodex, ...(raw.overrides?.kodex || {}) }
      }
    };
  } catch (_) {
    return structuredClone(DEFAULT_CONFIG);
  }
}

function saveConfig() {
  localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(appConfig));
}

export function getRawConfig() {
  return appConfig;
}

export function getMemberConfig(memberId, membersList = []) {
  const base = getRawConfig();
  const ov = base.overrides?.[memberId] || {};
  const memberMeta = membersList.find(m => m.id === memberId);
  return {
    endpoint: safeTrim(ov.endpoint || base.endpoint || DEFAULT_CONFIG.endpoint),
    model: safeTrim(ov.model || base.model || memberMeta?.defaultModel || DEFAULT_CONFIG.model),
    maxTokens: Number(base.maxTokens) || DEFAULT_CONFIG.maxTokens,
    apiKey: safeTrim(ov.apiKey || base.apiKey || '')
  };
}

function loadMessages() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.messages) || '[]');
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch (_) {
    return [];
  }
}

function saveMessages() {
  localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages.slice(-40)));
}

function loadKb() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.kb) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveKb() {
  localStorage.setItem(STORAGE_KEYS.kb, JSON.stringify(knowledgeBase));
}

function isFactInKnowledgeBase(factText) {
  const target = safeTrim(factText).toLowerCase();
  if (!target) return false;
  return knowledgeBase.some(item => safeTrim(item.fact).toLowerCase() === target);
}

function addFactToKnowledgeBase(factText, extraKeywords = []) {
  const fact = safeTrim(factText);
  if (!fact) return { added: false, reason: 'empty' };
  if (isFactInKnowledgeBase(fact)) return { added: false, reason: 'duplicate' };

  const autoWords = fact
    .split(/[\s,·\-–—()/]+/)
    .map(w => w.trim())
    .filter(w => w.length > 2);

  knowledgeBase.unshift({
    id: `kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    keywords: [...new Set([...extraKeywords.map(k => safeTrim(k)).filter(Boolean), ...autoWords.slice(0, 6)])],
    fact
  });
  saveKb();
  renderKbList();
  return { added: true, reason: 'ok' };
}

async function copyTextToGeoSearch(placeText) {
  const clean = safeTrim(placeText);
  if (!clean) return;
  if (dom.geoSearchInput) dom.geoSearchInput.value = clean;
  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `GPS keresőbe másolva: ${clean}`;
  setStatus(`GPS-be másolva: ${clean}`);
}

function getEffectiveLocationContext() {
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    const city = sanitizeCityName(activeGpsState.city);
    const coordsText = `${activeGpsState.lat.toFixed(5)}, ${activeGpsState.lon.toFixed(5)}`;
    const label = safeTrim(activeGpsState.label) || city || `GPS (${coordsText})`;
    return {
      city: city || label,
      queryCity: city,
      displayLabel: label,
      source: 'gps',
      coordsText,
      lat: activeGpsState.lat,
      lon: activeGpsState.lon
    };
  }

  const liveCoords = mapController?.getLiveGpsCoords?.();
  if (liveCoords && typeof liveCoords.lat === 'number' && typeof liveCoords.lon === 'number') {
    const city = sanitizeCityName(liveCoords.city || liveCoords.label);
    const coordsText = `${liveCoords.lat.toFixed(5)}, ${liveCoords.lon.toFixed(5)}`;
    const label = safeTrim(liveCoords.label) || city || `GPS (${coordsText})`;
    setActiveGpsAndLock(liveCoords.lat, liveCoords.lon, city, label);
    return {
      city: city || label,
      queryCity: city,
      displayLabel: label,
      source: 'map_gps',
      coordsText,
      lat: liveCoords.lat,
      lon: liveCoords.lon
    };
  }

  const pinnedCoords = mapController?.getPinnedCoords?.();
  if (pinnedCoords && typeof pinnedCoords.lat === 'number' && typeof pinnedCoords.lon === 'number') {
    const city = sanitizeCityName(pinnedCoords.city || pinnedCoords.label);
    const coordsText = `${pinnedCoords.lat.toFixed(5)}, ${pinnedCoords.lon.toFixed(5)}`;
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel: safeTrim(pinnedCoords.label) || city || coordsText,
      source: 'pin',
      coordsText,
      lat: pinnedCoords.lat,
      lon: pinnedCoords.lon
    };
  }

  const fallbackCity = sanitizeCityName(DEFAULT_CITY) || DEFAULT_REGIONAL_ANCHOR.city;
  return {
    city: fallbackCity,
    queryCity: fallbackCity,
    displayLabel: DEFAULT_REGIONAL_ANCHOR.label,
    source: 'regional_anchor',
    coordsText: `${DEFAULT_REGIONAL_ANCHOR.lat.toFixed(5)}, ${DEFAULT_REGIONAL_ANCHOR.lon.toFixed(5)}`,
    lat: DEFAULT_REGIONAL_ANCHOR.lat,
    lon: DEFAULT_REGIONAL_ANCHOR.lon
  };
}

function initCompanyTradeDropdown() {
  if (!dom.companyTradeSelect) return;
  dom.companyTradeSelect.innerHTML = '';

  const baseOpt = document.createElement('option');
  baseOpt.value = '';
  baseOpt.textContent = `Szolgáltatási szakmák (${SERVICE_TRADES_100.length} db)`;
  dom.companyTradeSelect.appendChild(baseOpt);

  for (const trade of SERVICE_TRADES_100) {
    const opt = document.createElement('option');
    opt.value = trade.query;
    opt.textContent = trade.label;
    dom.companyTradeSelect.appendChild(opt);
  }

  dom.companyTradeSelect.addEventListener('change', () => {
    const chosen = safeTrim(dom.companyTradeSelect.value);
    if (chosen && dom.companySectorInput) {
      dom.companySectorInput.value = chosen;
      handleCompanySearch();
    }
  });
}

function setStatus(text) {
  if (dom.statusLine) dom.statusLine.textContent = safeTrim(text);
}

function setRoundBusy(busy) {
  isRoundBusy = busy;
  if (dom.sendBtn) dom.sendBtn.classList.toggle('hidden', busy);
  if (dom.stopBtn) dom.stopBtn.classList.toggle('hidden', !busy);
  if (dom.userInput) dom.userInput.disabled = busy;
}

function updateExternalNavLinks(destLabel, lat, lon) {
  const cleanLabel = safeTrim(destLabel);
  const hasCoords = typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat) && !Number.isNaN(lon);
  const queryTarget = cleanLabel || (hasCoords ? `${lat.toFixed(6)},${lon.toFixed(6)}` : '');

  if (dom.openGmapsLink) {
    dom.openGmapsLink.href = queryTarget
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(queryTarget)}&travelmode=driving`
      : 'https://www.google.com/maps';
  }
  if (dom.openWazeLink) {
    dom.openWazeLink.href = hasCoords
      ? `https://waze.com/ul?ll=${encodeURIComponent(`${lat.toFixed(6)},${lon.toFixed(6)}`)}&navigate=yes`
      : (cleanLabel ? `https://waze.com/ul?q=${encodeURIComponent(cleanLabel)}&navigate=yes` : 'https://waze.com/ul');
  }
}

async function drawOsrmRoute(fromLat, fromLon, toLat, toLon, destLabel) {
  const map = mapController?.getMapInstance?.();
  if (!map || typeof L === 'undefined') return null;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson`;
    const res = await fetchWithTimeout(url, {}, 3500);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;

    if (routeLayer) {
      map.removeLayer(routeLayer);
      routeLayer = null;
    }

    const latLngs = route.geometry.coordinates.map(([lng, lt]) => [lt, lng]);
    routeLayer = L.polyline(latLngs, { color: '#38bdf8', weight: 5, opacity: 0.9 }).addTo(map);
    map.fitBounds(routeLayer.getBounds(), { padding: [20, 20] });

    const km = (route.distance / 1000).toFixed(1);
    const mins = Math.max(1, Math.round(route.duration / 60));
    const summaryText = `Útvonal ide: ${safeTrim(destLabel) || `${toLat.toFixed(4)}, ${toLon.toFixed(4)}`} · ${km} km · kb. ${mins} perc`;
    if (dom.routeSummaryBar) {
      dom.routeSummaryBar.textContent = summaryText;
      dom.routeSummaryBar.classList.remove('hidden');
    }
    return { km, mins, summaryText };
  } catch (_) {
    return null;
  }
}

function forceMapResize(lat, lon, zoom = 15) {
  const map = mapController?.getMapInstance?.();
  if (!map || typeof map.invalidateSize !== 'function') return;
  map.invalidateSize(true);
  if (typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat) && !Number.isNaN(lon)) {
    map.setView([lat, lon], zoom, { animate: false });
  }
}

async function focusMapNow(lat, lon, label, zoom = 15) {
  await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
  mapController?.ensureSalonMap?.();
  if (typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat) && !Number.isNaN(lon)) {
    await mapController?.setMapPin?.(lat, lon, label, true, false);
    if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = safeTrim(label) || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    forceMapResize(lat, lon, zoom);
  }
}

function wireCandidateButtonsFocus() {
  const geoSection = dom.geoPanel || document;
  geoSection.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if ([dom.geoSearchBtn, dom.currentLocBtn, dom.liveGpsBtn, dom.clearPinBtn, dom.leadThereBtn, dom.closeGeoBtn].includes(btn)) {
      return;
    }
    const labelText = safeTrim(btn.dataset.label || btn.dataset.title || btn.textContent).replace(/^\d+\.\s*/, '').trim();
    if (!labelText) return;

    const latAttr = Number(btn.dataset.lat);
    const lonAttr = Number(btn.dataset.lon);
    if (!Number.isNaN(latAttr) && !Number.isNaN(lonAttr)) {
      selectedDestination = { label: labelText, lat: latAttr, lon: lonAttr };
      updateExternalNavLinks(labelText, latAttr, lonAttr);
      await focusMapNow(latAttr, lonAttr, labelText, 15);
      if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
        await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, latAttr, lonAttr, labelText);
      }
    }
  });
}

async function handleLeadThere() {
  const rawInput = safeTrim(dom.geoSearchInput?.value);
  const targetLabel = rawInput || safeTrim(selectedDestination.label) || safeTrim(dom.pinnedCoordLabel?.textContent);
  if (!targetLabel || /nincs rögzített pont/i.test(targetLabel)) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'Előbb válassz ki egy célpontot a keresőben vagy a térképen.';
    return;
  }

  selectedDestination = { label: targetLabel, lat: selectedDestination.lat, lon: selectedDestination.lon };
  updateExternalNavLinks(targetLabel, selectedDestination.lat, selectedDestination.lon);
  if (dom.openGmapsLink?.href) window.open(dom.openGmapsLink.href, '_blank', 'noopener,noreferrer');
}

function renderImmediateGpsDisplay(lat, lon, acc = null, placeLabel = '') {
  const coordsLabel = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  const addrPart = safeTrim(placeLabel);
  const accPart = acc !== null ? ` (±${acc} m)` : '';
  const fullLabel = addrPart ? `${addrPart} · ${coordsLabel}${accPart}` : `${coordsLabel}${accPart}`;
  if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = fullLabel;
  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `GPS aktív: ${fullLabel}`;
  setStatus(`GPS aktív · ${fullLabel}`);
}

async function resolveReversePlaceLabel(lat, lon) {
  try {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=16&addressdetails=1`,
      { headers: { Accept: 'application/json' } },
      2500
    );
    if (!res.ok) return { city: '', label: '' };
    const data = await res.json();
    const city = sanitizeCityName(data?.address?.city || data?.address?.town || data?.address?.village);
    const suburb = safeTrim(data?.address?.suburb || data?.name);
    const label = [suburb, city].filter(Boolean).join(', ') || safeTrim(data?.display_name).split(',').slice(0, 2).join(',').trim();
    return { city, label };
  } catch (_) {
    return { city: '', label: '' };
  }
}

async function autoLocateDeviceGps(silent = false, focusOnSuccess = true) {
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
    if (focusOnSuccess) {
      await focusMapNow(activeGpsState.lat, activeGpsState.lon, activeGpsState.label, 15);
    }
  }

  if (!('geolocation' in navigator)) return false;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);
        const rev = await resolveReversePlaceLabel(lat, lon);
        const placeLabel = rev.label || activeGpsState.label || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        setActiveGpsAndLock(lat, lon, rev.city || activeGpsState.city, placeLabel);
        renderImmediateGpsDisplay(lat, lon, acc, placeLabel);

        if (focusOnSuccess) {
          await focusMapNow(lat, lon, placeLabel, 15);
        }
        resolve(true);
      },
      async () => {
        if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
          renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
          resolve(true);
          return;
        }
        if (!silent && dom.geoStatusSub) {
          dom.geoStatusSub.textContent = 'GPS nem elérhető — Szombathely/Sárvár alap-horgony aktív.';
        }
        resolve(false);
      },
      { enableHighAccuracy: false, timeout: 3000, maximumAge: 300000 }
    );
  });
}

async function handleGeoPanelOpen() {
  mapController?.ensureSalonMap?.();
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
    forceMapResize(activeGpsState.lat, activeGpsState.lon, 14);
  }
  await autoLocateDeviceGps(false, false);
  forceMapResize(
    activeGpsState.lat ?? DEFAULT_REGIONAL_ANCHOR.lat,
    activeGpsState.lon ?? DEFAULT_REGIONAL_ANCHOR.lon,
    14
  );
}

function scrollChatToBottom() {
  if (!dom.chatFeed) return;
  requestAnimationFrame(() => {
    dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
  });
}

function renderMessageElement(msg) {
  const card = document.createElement('article');
  card.className = `rounded-2xl border ${msg.borderClass || 'border-gray-800'} bg-gray-900/85 p-3 space-y-1.5`;

  const header = document.createElement('div');
  header.className = 'flex flex-wrap items-center justify-between gap-2 text-xs';

  const senderSpan = document.createElement('span');
  senderSpan.className = `font-semibold ${msg.styleClass || 'text-gray-100'}`;
  senderSpan.textContent = msg.sender || 'Rendszer';

  const metaSpan = document.createElement('span');
  metaSpan.className = 'text-[11px] text-gray-400';
  metaSpan.textContent = [msg.modelTag, msg.time].filter(Boolean).join(' · ');

  header.appendChild(senderSpan);
  header.appendChild(metaSpan);
  card.appendChild(header);

  const body = document.createElement('div');
  body.className = 'text-sm text-gray-100 whitespace-pre-line leading-relaxed';
  body.textContent = safeTrim(msg.text);
  card.appendChild(body);

  const actionRow = document.createElement('div');
  actionRow.className = 'flex flex-wrap items-center gap-2 pt-1';
  let hasAction = false;

  if (msg.actionUrl && msg.actionLabel) {
    const link = document.createElement('a');
    link.href = msg.actionUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'inline-block text-xs bg-sky-700 hover:bg-sky-600 text-white px-3 py-1.5 rounded-lg font-medium';
    link.textContent = msg.actionLabel;
    actionRow.appendChild(link);
    hasAction = true;
  }

  if (safeTrim(msg.text) && msg.sender !== 'Te') {
    const compactFact = safeTrim(msg.text).replace(/\s+/g, ' ').slice(0, 260);
    const alreadySaved = isFactInKnowledgeBase(compactFact);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = alreadySaved
      ? 'text-xs bg-purple-950/80 text-purple-200 border border-purple-700/60 px-3 py-1.5 rounded-lg font-medium cursor-pointer'
      : 'text-xs bg-purple-700 hover:bg-purple-600 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer';
    saveBtn.textContent = alreadySaved ? '✓ Tudásbázisban' : 'Mentés tudásbázisba';
    saveBtn.addEventListener('click', () => {
      const res = addFactToKnowledgeBase(compactFact, [msg.sender || '', msg.modelTag || '']);
      if (res.added) {
        saveBtn.textContent = '✓ Tudásbázisban';
        setStatus('Találat gyorsan elmentve a tudásbázisba.');
      }
    });
    actionRow.appendChild(saveBtn);
    hasAction = true;

    const copyGeoBtn = document.createElement('button');
    copyGeoBtn.type = 'button';
    copyGeoBtn.className = 'text-xs bg-sky-800 hover:bg-sky-700 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer';
    copyGeoBtn.textContent = 'GPS-be másol';
    copyGeoBtn.addEventListener('click', async () => {
      await copyTextToGeoSearch(compactFact);
      await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
    });
    actionRow.appendChild(copyGeoBtn);
  }

  if (hasAction) card.appendChild(actionRow);

  if (msg.channelCitation || msg.showDisclaimer) {
    const footerBox = document.createElement('div');
    footerBox.className = 'mt-2 pt-1.5 border-t border-gray-800/90 space-y-0.5 text-[11px]';
    if (msg.channelCitation) {
      const srcLine = document.createElement('div');
      srcLine.className = 'text-cyan-300/90 font-medium';
      srcLine.textContent = `Hivatkozott forráscsatorna: ${msg.channelCitation}`;
      footerBox.appendChild(srcLine);
    }
    if (msg.showDisclaimer) {
      const warnLine = document.createElement('div');
      warnLine.className = 'text-amber-300/80';
      warnLine.textContent = SOURCE_DISCLAIMER_TEXT;
      footerBox.appendChild(warnLine);
    }
    card.appendChild(footerBox);
  }

  return card;
}

function renderAllMessages() {
  if (!dom.chatFeed) return;
  const frag = document.createDocumentFragment();
  for (const msg of messages) frag.appendChild(renderMessageElement(msg));
  dom.chatFeed.innerHTML = '';
  dom.chatFeed.appendChild(frag);
  scrollChatToBottom();
}

async function appendMessage(msg) {
  const entry = {
    ...msg,
    time: msg.time || new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })
  };
  messages.push(entry);
  saveMessages();
  if (dom.chatFeed) {
    dom.chatFeed.appendChild(renderMessageElement(entry));
  }
}

function renderKbList() {
  if (!dom.kbList) return;
  const filterText = safeTrim(dom.kbSearchInput?.value).toLowerCase();
  dom.kbList.innerHTML = '';

  const filtered = filterText
    ? knowledgeBase.filter(item => {
        const hay = `${(item.keywords || []).join(' ')} ${item.fact || ''}`.toLowerCase();
        return hay.includes(filterText);
      })
    : knowledgeBase;

  if (!filtered.length) {
    dom.kbList.innerHTML = filterText
      ? '<div class="text-xs text-gray-400">Nincs találat erre a keresésre a tudásbázisban.</div>'
      : '<div class="text-xs text-gray-400">A saját tudásbázis jelenleg üres — vegyél fel tételeket a fenti űrlapon vagy a találati kártyákon.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    const row = document.createElement('div');
    row.className = 'flex items-start justify-between gap-2 text-xs bg-gray-800/80 border border-gray-700 rounded-lg px-2.5 py-2';

    const textWrap = document.createElement('div');
    textWrap.className = 'space-y-0.5 min-w-0';

    const kw = document.createElement('div');
    kw.className = 'text-[11px] text-purple-300 font-medium';
    kw.textContent = (item.keywords || []).join(', ');

    const fact = document.createElement('div');
    fact.className = 'text-gray-200 break-words';
    fact.textContent = item.fact;

    textWrap.appendChild(kw);
    textWrap.appendChild(fact);

    const actions = document.createElement('div');
    actions.className = 'flex items-center gap-1.5 shrink-0';

    const toGeoBtn = document.createElement('button');
    toGeoBtn.type = 'button';
    toGeoBtn.className = 'text-[11px] bg-sky-700 hover:bg-sky-600 text-white px-2 py-1 rounded-lg font-medium cursor-pointer';
    toGeoBtn.textContent = 'GPS-be';
    toGeoBtn.addEventListener('click', async () => {
      await copyTextToGeoSearch(item.fact);
      await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-[11px] text-rose-400 hover:text-rose-300 px-1.5 py-1 cursor-pointer';
    delBtn.textContent = 'Törlés';
    delBtn.addEventListener('click', () => {
      knowledgeBase = knowledgeBase.filter(k => k.id !== item.id);
      saveKb();
      renderKbList();
    });

    actions.appendChild(toGeoBtn);
    actions.appendChild(delBtn);
    row.appendChild(textWrap);
    row.appendChild(actions);
    frag.appendChild(row);
  }
  dom.kbList.appendChild(frag);
}

function updateChannelSearchGuide() {
  const topic = dom.topicSelect?.value || 'auto';
  const meta = CHANNEL_GUIDES[topic] || CHANNEL_GUIDES.auto;
  if (dom.channelSearchInput) dom.channelSearchInput.placeholder = meta.placeholder;
  if (dom.channelGuideText) dom.channelGuideText.textContent = meta.guide;
}

function populateSubtopics() {
  const topic = dom.topicSelect?.value || 'auto';
  const options = SUBTOPICS_BY_TOPIC[topic] || [{ value: 'all', label: 'Minden csatorna' }];
  if (dom.subtopicSelect) {
    dom.subtopicSelect.innerHTML = '';
    for (const opt of options) {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      dom.subtopicSelect.appendChild(el);
    }
  }
  if (dom.jobFilterWrap) dom.jobFilterWrap.classList.toggle('hidden', topic !== 'jobs');
  updateChannelSearchGuide();
}

function syncMemberOverrideForm() {
  const ov = appConfig.overrides?.[activeOverrideMember] || { endpoint: '', model: '', apiKey: '' };
  const labelName = activeOverrideMember === 'lilla' ? 'Lilla' : 'Kódex';
  if (dom.memberOverrideLabel) {
    dom.memberOverrideLabel.textContent = (ov.endpoint || ov.model || ov.apiKey)
      ? `${labelName} egyéni beállításai aktívak.`
      : `${labelName} az alap beállításokat használja.`;
  }
  if (dom.memberEndpointInput) dom.memberEndpointInput.value = ov.endpoint || '';
  if (dom.memberModelInput) dom.memberModelInput.value = ov.model || '';
  if (dom.memberApiKeyInput) dom.memberApiKeyInput.value = ov.apiKey || '';
}

function syncSettingsForm() {
  if (dom.endpointInput) dom.endpointInput.value = appConfig.endpoint || '';
  if (dom.modelInput) dom.modelInput.value = appConfig.model || '';
  if (dom.maxTokensInput) dom.maxTokensInput.value = appConfig.maxTokens || 768;
  if (dom.apiKeyInput) dom.apiKeyInput.value = appConfig.apiKey || '';
  syncMemberOverrideForm();
}

function readSettingsFromForm() {
  appConfig.endpoint = safeTrim(dom.endpointInput?.value) || DEFAULT_CONFIG.endpoint;
  appConfig.model = safeTrim(dom.modelInput?.value) || DEFAULT_CONFIG.model;
  appConfig.maxTokens = Math.max(128, Math.min(4096, Number(dom.maxTokensInput?.value) || 768));
  appConfig.apiKey = safeTrim(dom.apiKeyInput?.value);
  appConfig.overrides[activeOverrideMember] = {
    endpoint: safeTrim(dom.memberEndpointInput?.value),
    model: safeTrim(dom.memberModelInput?.value),
    apiKey: safeTrim(dom.memberApiKeyInput?.value)
  };
  saveConfig();
}

async function runApiTest() {
  readSettingsFromForm();
  const cfg = getMemberConfig(activeOverrideMember);
  if (!cfg.endpoint || !cfg.model) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Hiányzik az Endpoint vagy a Modell név.';
    return;
  }
  if (!cfg.apiKey) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Nincs API-kulcs megadva — helyi/adatforrás mód aktív.';
    return;
  }
  if (dom.settingsStatus) dom.settingsStatus.textContent = 'API teszt folyamatban...';
  try {
    const res = await fetchWithTimeout(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: 'user', content: 'Mondj egyetlen szót: OK' }],
        temperature: 0.1,
        max_tokens: 32
      })
    }, 4000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (dom.settingsStatus) {
      dom.settingsStatus.textContent = `Sikeres kapcsolat (${cfg.model}): ${safeTrim(data?.choices?.[0]?.message?.content) || 'Válasz érkezett'}`;
    }
  } catch (err) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = `API hiba: ${err.message}`;
  }
}

function normalizeCompanyDedupKey(name, city) {
  const cleanName = safeTrim(name).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[.,\-–—_/]/g, ' ').replace(/\s+/g, ' ').trim();
  return `${cleanName}|${sanitizeCityName(city).toLowerCase()}`;
}

function buildOsmCategorySelectors(sector, aroundClause) {
  const lower = String(sector || '').toLowerCase();
  const clauses = [];
  const mapRules = [
    [['autószerelő', 'autószerviz', 'autójavít', 'szerviz'], ['shop"="car_repair', 'craft"="car_repair']],
    [['villanyszerelő', 'villanyszerelés', 'villamosság'], ['craft"="electrician']],
    [['gumiszerviz', 'gumis', 'gumiszerelő'], ['shop"="tyres']],
    [['vízvezeték', 'gázszerelő', 'fűtésszerelő', 'dugulás'], ['craft"="plumber', 'craft"="hvac']],
    [['festő', 'mázoló', 'szobafestő'], ['craft"="painter']],
    [['klíma', 'hűtéstechnika'], ['craft"="hvac']],
    [['ács', 'asztalos', 'tetőfedő', 'bádogos'], ['craft"="carpenter', 'craft"="roofer', 'craft"="tinsmith', 'craft"="tiler']],
    [['kőműves', 'burkoló', 'szigetelő', 'gipszkarton'], ['craft"="mason', 'craft"="tiler', 'craft"="insulation', 'craft"="plasterer']],
    [['lakatos', 'hegesztő'], ['craft"="metal_construction', 'craft"="welder', 'craft"="blacksmith']],
    [['kerékpár', 'bicikli'], ['shop"="bicycle']],
    [['fodrász'], ['shop"="hairdresser']],
    [['kozmetikus', 'manikűr', 'pedikűr', 'masszőr'], ['shop"="beauty', 'shop"="massage']],
    [['fogorvos'], ['amenity"="dentist']],
    [['állatorvos'], ['amenity"="veterinary']],
    [['optikus', 'látszerész'], ['shop"="optician']],
    [['könyvelő'], ['office"="accountant']],
    [['ügyvéd'], ['office"="lawyer']],
    [['ingatlan'], ['office"="estate_agent']]
  ];
  for (const [keys, tags] of mapRules) {
    if (keys.some(k => lower.includes(k))) {
      for (const tag of tags) {
        clauses.push(`node${aroundClause}["${tag}"];way${aroundClause}["${tag}"];`);
      }
    }
  }
  return clauses;
}

function parseOverpassJsonSafely(rawText) {
  const trimmed = safeTrim(rawText);
  if (!trimmed) return { ok: false, reason: 'Üres válasz', data: null };
  if (
    /^\s*<(!DOCTYPE|html|\?xml)/i.test(trimmed) ||
    /runtime error|open64:|No such file or directory|Unix_Socket/i.test(trimmed)
  ) {
    const errMatch = trimmed.match(/runtime error:[^<]+/i);
    return { ok: false, reason: errMatch ? errMatch[0].trim() : 'OSM3S adatbázis/socket hiba', data: null };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || !Array.isArray(parsed.elements)) {
      return { ok: false, reason: 'Hiányzó elements tömb', data: null };
    }
    return { ok: true, reason: '', data: parsed };
  } catch (_) {
    return { ok: false, reason: 'Érvénytelen JSON válasz', data: null };
  }
}

async function fetchFastOsmCompanies(sector, targetCity, anchor) {
  lastOverpassError = '';
  const aroundClause = `(around:${MAX_NEARBY_KM * 1000},${anchor.lat},${anchor.lon})`;
  const regexPattern = buildKeywordVariants(sector).slice(0, 3).map(v => escapeRegex(v)).filter(Boolean).join('|');
  const categoryClauses = buildOsmCategorySelectors(sector, aroundClause).join('');
  const nameClauses = regexPattern
    ? `node${aroundClause}["name"~"${regexPattern}",i];way${aroundClause}["name"~"${regexPattern}",i];`
    : '';
  const queryBody = `[out:json][timeout:6];(${categoryClauses}${nameClauses});out center 20;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(queryBody)}`
      }, 4500);

      const rawText = await res.text();
      if (!res.ok) {
        lastOverpassError = `HTTP ${res.status} (${new URL(endpoint).host})`;
        continue;
      }

      const checked = parseOverpassJsonSafely(rawText);
      if (!checked.ok) {
        lastOverpassError = `${checked.reason} (${new URL(endpoint).host})`;
        continue;
      }

      const items = [];
      const seen = new Set();

      for (const el of checked.data.elements) {
        const tags = el?.tags || {};
        const name = safeTrim(tags.name || tags['name:hu'] || tags.operator || tags.brand);
        if (!name) continue;
        const lat = typeof el?.lat === 'number' ? el.lat : el?.center?.lat;
        const lon = typeof el?.lon === 'number' ? el.lon : el?.center?.lon;
        const resolvedCity = sanitizeCityName(tags['addr:city']) || sanitizeCityName(targetCity) || DEFAULT_REGIONAL_ANCHOR.city;
        const roadLine = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
        const key = normalizeCompanyDedupKey(name, resolvedCity);
        if (seen.has(key)) continue;
        seen.add(key);

        items.push({
          name,
          city: resolvedCity,
          addr: roadLine || (tags.craft || tags.shop || sector),
          mapQuery: [name, roadLine, resolvedCity].filter(Boolean).join(', '),
          lat,
          lon,
          source: 'OpenStreetMap'
        });
      }
      if (items.length) {
        lastOverpassError = '';
        return items.slice(0, 8);
      }
    } catch (err) {
      const isAbort = err?.name === 'AbortError' || /abort/i.test(String(err?.message || ''));
      lastOverpassError = `${isAbort ? 'Időtúllépés' : (err?.message || 'Hálózati hiba')} (${new URL(endpoint).host})`;
    }
  }
  return [];
}

function buildRegionalTradeCandidates(sector, targetCity, anchor) {
  const baseCity = sanitizeCityName(targetCity) || DEFAULT_REGIONAL_ANCHOR.city;
  const cities = [baseCity, ...LOCAL_REGION_CITIES]
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 5);

  const cityCoords = {
    Szombathely: { lat: 47.2307, lon: 16.6218 },
    Sárvár: { lat: 47.2539, lon: 16.9333 },
    Kőszeg: { lat: 47.3891, lon: 16.5406 },
    Körmend: { lat: 47.0108, lon: 16.6056 },
    Celldömölk: { lat: 47.2581, lon: 17.1525 },
    Vép: { lat: 47.2269, lon: 16.7161 },
    Bük: { lat: 47.3864, lon: 16.7628 }
  };

  return cities.map((city, idx) => {
    const pt = cityCoords[city] || { lat: anchor.lat + idx * 0.015, lon: anchor.lon + idx * 0.015 };
    const dist = haversineKm(anchor.lat, anchor.lon, pt.lat, pt.lon);
    return {
      name: `${sector} (${city})`,
      city,
      addr: typeof dist === 'number' ? `~${dist.toFixed(1)} km · ${city} térség` : `${city} térség`,
      mapQuery: `${sector} ${city}`,
      lat: pt.lat,
      lon: pt.lon,
      source: 'Térségi kereső (40 km)'
    };
  });
}

function renderCompanyResults(companies, sectorQuery, targetCity, citationText) {
  if (!dom.companyResultsList) return;
  dom.companyResultsList.innerHTML = '';

  const cityDisplay = sanitizeCityName(targetCity) || DEFAULT_REGIONAL_ANCHOR.city;
  const joSzakiUrl = buildJoSzakiSearchUrl();
  const frag = document.createDocumentFragment();

  for (const c of companies) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 text-xs bg-gray-800/85 border border-gray-700 rounded-lg px-2.5 py-2';

    const info = document.createElement('div');
    info.className = 'min-w-0 space-y-0.5';

    const titleEl = document.createElement('div');
    titleEl.className = 'font-medium text-teal-200 truncate';
    titleEl.textContent = c.name;

    const metaEl = document.createElement('div');
    metaEl.className = 'text-[11px] text-gray-400 truncate';
    metaEl.textContent = [c.city || cityDisplay, c.addr, `Forrás: ${c.source}`].filter(Boolean).join(' · ');

    info.appendChild(titleEl);
    info.appendChild(metaEl);

    const btnGroup = document.createElement('div');
    btnGroup.className = 'flex items-center gap-1.5 shrink-0';

    const factSummary = [c.name, c.addr, c.city || cityDisplay].filter(Boolean).join(' · ');
    const alreadySaved = isFactInKnowledgeBase(factSummary);

    const saveKbBtn = document.createElement('button');
    saveKbBtn.type = 'button';
    saveKbBtn.className = alreadySaved
      ? 'text-[11px] bg-purple-950/80 text-purple-200 border border-purple-700/60 px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer'
      : 'text-[11px] bg-purple-700 hover:bg-purple-600 text-white px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
    saveKbBtn.textContent = alreadySaved ? '✓ Tudásbázisban' : 'Mentés tudásbázisba';
    saveKbBtn.addEventListener('click', () => {
      const res = addFactToKnowledgeBase(factSummary, [sectorQuery, c.city || cityDisplay, c.source]);
      if (res.added) {
        saveKbBtn.textContent = '✓ Tudásbázisban';
        setStatus(`Elmentve a tudásbázisba: ${c.name}`);
      }
    });

    const toMapBtn = document.createElement('button');
    toMapBtn.type = 'button';
    toMapBtn.className = 'text-[11px] bg-sky-700 hover:bg-sky-600 text-white px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
    toMapBtn.textContent = 'GPS-be másol';
    toMapBtn.addEventListener('click', async () => {
      await copyTextToGeoSearch(c.mapQuery);
      if (typeof c.lat === 'number' && typeof c.lon === 'number' && !Number.isNaN(c.lat) && !Number.isNaN(c.lon)) {
        selectedDestination = { label: c.mapQuery, lat: c.lat, lon: c.lon };
        updateExternalNavLinks(c.mapQuery, c.lat, c.lon);
        await focusMapNow(c.lat, c.lon, c.mapQuery, 14);
      }
    });

    btnGroup.appendChild(saveKbBtn);
    btnGroup.appendChild(toMapBtn);
    row.appendChild(info);
    row.appendChild(btnGroup);
    frag.appendChild(row);
  }

  const footerActionWrap = document.createElement('div');
  footerActionWrap.className = 'pt-1 flex flex-wrap items-center justify-between gap-2';
  const joSzakiMoreLink = document.createElement('a');
  joSzakiMoreLink.href = joSzakiUrl;
  joSzakiMoreLink.target = '_blank';
  joSzakiMoreLink.rel = 'noopener noreferrer';
  joSzakiMoreLink.className = 'inline-block bg-emerald-700/90 hover:bg-emerald-600 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg';
  joSzakiMoreLink.textContent = 'További szakemberek a JóSzaki oldalon';
  footerActionWrap.appendChild(joSzakiMoreLink);
  frag.appendChild(footerActionWrap);

  const notice = document.createElement('div');
  notice.className = 'text-[11px] text-amber-300/80 pt-1';
  const diagNote = lastOverpassError ? ` (OSM szerver hiba: ${lastOverpassError})` : '';
  notice.textContent = `Forrás: ${citationText}${diagNote} — ${SOURCE_DISCLAIMER_TEXT}`;
  frag.appendChild(notice);

  dom.companyResultsList.appendChild(frag);
}

async function handleCompanySearch() {
  if (isRoundBusy || isActionBusy) return;
  isActionBusy = true;

  try {
    const sector = normalizeSectorInput(dom.companySectorInput?.value || dom.companyTradeSelect?.value);
    if (dom.companySectorInput && sector && safeTrim(dom.companySectorInput.value) !== sector) {
      dom.companySectorInput.value = sector;
    }

    if (!sector) {
      if (dom.companyStatusLine) dom.companyStatusLine.textContent = 'Válassz szakmát a 100-as listából, vagy írj be szakmát.';
      return;
    }

    const explicitCity = sanitizeCityName(dom.companyCityInput?.value);
    const loc = getEffectiveLocationContext();
    const targetCity = explicitCity || loc.queryCity || DEFAULT_REGIONAL_ANCHOR.city;
    const anchor = (typeof loc.lat === 'number' && typeof loc.lon === 'number')
      ? { lat: loc.lat, lon: loc.lon }
      : { lat: DEFAULT_REGIONAL_ANCHOR.lat, lon: DEFAULT_REGIONAL_ANCHOR.lon };

    if (dom.companyStatusLine) dom.companyStatusLine.textContent = `Gyors keresés: ${sector} · ${loc.displayLabel}...`;
    setStatus(`Cégkeresés · ${sector} · ${loc.displayLabel}`);

    const osmItems = await fetchFastOsmCompanies(sector, targetCity, anchor);
    const regionalItems = buildRegionalTradeCandidates(sector, targetCity, anchor);

    const merged = [...osmItems];
    for (const r of regionalItems) {
      if (merged.length >= 6) break;
      const key = normalizeCompanyDedupKey(r.name, r.city);
      if (!merged.some(m => normalizeCompanyDedupKey(m.name, m.city) === key)) {
        merged.push(r);
      }
    }

    const citationText = osmItems.length ? 'OpenStreetMap · Térségi kereső (40 km)' : 'Térségi kereső (40 km)';
    renderCompanyResults(merged, sector, targetCity, citationText);

    if (dom.companyStatusLine) {
      const errSuffix = !osmItems.length && lastOverpassError ? ` · OSM: ${lastOverpassError}` : '';
      dom.companyStatusLine.textContent = `${merged.length} találat (${loc.displayLabel} · max. ${MAX_NEARBY_KM} km)${errSuffix}`;
    }

    await appendMessage({
      sender: 'Cégkereső · Lilla & Kódex',
      modelTag: `${sector} · ${loc.displayLabel}`,
      text: formatLillaKodexCard(
        `ezeket találtam erre (${sector}):`,
        merged.slice(0, 5).map(c => `${c.name} – ${c.addr}`),
        pickKodexTip('company', sector),
        loc.displayLabel
      ),
      actionUrl: buildJoSzakiSearchUrl(),
      actionLabel: `Szakemberek a JóSzaki oldalon (${sector})`,
      styleClass: 'text-teal-300',
      borderClass: 'border-teal-500/40',
      channelCitation: citationText,
      showDisclaimer: true
    });
    setStatus(`Kész · ${sector} · ${loc.displayLabel}`);
  } finally {
    isActionBusy = false;
  }
}

async function handleChannelSearch() {
  if (isRoundBusy || isActionBusy) return;
  isActionBusy = true;

  try {
    const kw = safeTrim(dom.channelSearchInput?.value);
    const topic = dom.topicSelect?.value || 'auto';
    const subtopic = dom.subtopicSelect?.value || 'all';
    const jobFilter = safeTrim(dom.jobFilterInput?.value);
    const topicLabel = dom.topicSelect?.options?.[dom.topicSelect.selectedIndex]?.textContent || topic;
    const loc = getEffectiveLocationContext();

    if (!kw && topic !== 'weather' && topic !== 'holidays') {
      setStatus('Írj be kulcsszavakat a csatornakeresőbe.');
      return;
    }

    const effectiveQuery = kw || loc.queryCity || loc.city;
    setStatus(`Csatornakeresés (${topicLabel}): ${effectiveQuery}...`);

    const res = await Promise.race([
      channelsController.fetchLiveWebData(effectiveQuery, topic, subtopic, jobFilter),
      new Promise(resolve => setTimeout(() => resolve({ sources: [] }), 5000))
    ]);

    const sources = Array.isArray(res?.sources) ? res.sources : [];
    const lines = [];
    for (const s of sources) {
      if (s.type === 'local_kb') lines.push(s.fact);
      else if (s.type === 'overpass_poi' || s.type === 'place') {
        for (const p of filterNearbyPlaces(s.places || [], MAX_NEARBY_KM, loc.queryCity, loc.lat, loc.lon)) lines.push(p);
      } else if (s.type === 'jobs') {
        for (const l of (s.listings || [])) lines.push(l);
      } else if (s.type === 'weather') lines.push(`${s.placeName}: ${s.temp} °C`);
      else if (s.type === 'fx') lines.push(`1 ${s.pair.split('/')[0]} = ${s.rate} ${s.pair.split('/')[1]}`);
      else if (s.type === 'holidays') lines.push(`${s.year}: ${(s.holidays || []).join(' · ')}`);
      else if (s.type === 'wiki') lines.push(`${s.title}: ${s.summary}`);
      else if (s.type === 'wikidata') lines.push(`${s.label}: ${s.description}`);
      else if (s.message) lines.push(s.message);
    }

    const uniqueLines = [...new Set(lines.map(l => safeTrim(l)).filter(Boolean))];
    const linkEntry = CHANNEL_LINKS[topic]?.[0];
    const actionUrl = linkEntry ? linkEntry.url(effectiveQuery, loc.queryCity || loc.city) : '';
    const actionLabel = linkEntry ? `${linkEntry.label} (${effectiveQuery})` : '';
    const tipText = pickKodexTip(topic, effectiveQuery);

    await appendMessage({
      sender: `Csatornakereső · ${topicLabel}`,
      modelTag: `Kulcsszó: ${effectiveQuery}`,
      text: uniqueLines.length
        ? formatLillaKodexCard(`ezeket találtam erre (${effectiveQuery}):`, uniqueLines.slice(0, 6), tipText, loc.displayLabel)
        : formatLillaKodexCard(`ezt a célcsatornát ajánlom erre (${effectiveQuery}):`, actionUrl ? [actionLabel] : [], tipText, loc.displayLabel),
      actionUrl,
      actionLabel,
      styleClass: 'text-cyan-300',
      borderClass: 'border-cyan-500/40',
      channelCitation: topicLabel,
      showDisclaimer: true
    });
    setStatus(`Csatornakeresés kész · ${topicLabel}`);
  } finally {
    isActionBusy = false;
  }
}

async function handleMapSearch() {
  const rawQuery = safeTrim(dom.geoSearchInput?.value);
  const loc = getEffectiveLocationContext();
  const anchor = (typeof loc.lat === 'number' && typeof loc.lon === 'number')
    ? { lat: loc.lat, lon: loc.lon }
    : { lat: DEFAULT_REGIONAL_ANCHOR.lat, lon: DEFAULT_REGIONAL_ANCHOR.lon };

  if (!rawQuery) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Aktuális helyadat: ${loc.displayLabel}. Írj be egy célpontot.`;
    return;
  }

  await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
  mapController?.ensureSalonMap?.();
  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Keresés: ${rawQuery}...`;

  const osmItems = await fetchFastOsmCompanies(rawQuery, loc.queryCity, anchor);
  const regionalItems = buildRegionalTradeCandidates(rawQuery, loc.queryCity, anchor);
  const combined = [...osmItems, ...regionalItems].slice(0, 5);
  lastMapPlaces = combined.map(c => `${c.name} – ${c.addr}`);

  const poiEntries = combined.map(c => ({
    name: c.name,
    city: c.city,
    addr: c.mapQuery,
    lat: c.lat,
    lon: c.lon
  }));

  if (poiEntries.length) {
    await mapController.renderPoiMarkers(poiEntries);
    const first = poiEntries[0];
    selectedDestination = { label: first.addr, lat: first.lat, lon: first.lon };
    updateExternalNavLinks(first.addr, first.lat, first.lon);
    await focusMapNow(first.lat, first.lon, first.addr, 13);
    if (dom.geoStatusSub) {
      const errNote = !osmItems.length && lastOverpassError ? ` · OSM: ${lastOverpassError}` : '';
      dom.geoStatusSub.textContent = `${poiEntries.length} találat a térképen · Kiindulópont: ${loc.displayLabel}${errNote}`;
    }
  }
}

async function triggerUserPrompt(textToSend, options = {}) {
  const cleaned = safeTrim(textToSend);
  if (!cleaned || isRoundBusy) return;

  panelsMarketController?.closeTopDrawers?.();

  if (options.topic && dom.topicSelect) {
    dom.topicSelect.value = options.topic;
    populateSubtopics();
  }
  if (options.subtopic && dom.subtopicSelect) dom.subtopicSelect.value = options.subtopic;

  await appendMessage({ sender: 'Te', text: cleaned, styleClass: 'text-emerald-300', borderClass: 'border-emerald-500/30' });

  if (dom.userInput && !options.keepInput) {
    dom.userInput.value = '';
    dom.userInput.style.height = 'auto';
  }

  const loc = getEffectiveLocationContext();
  const locLine = loc.coordsText ? `Aktuális GPS helyadat: ${loc.displayLabel} (${loc.coordsText}).` : `Aktuális helyadat: ${loc.displayLabel}.`;
  await roundController.runRound(`${cleaned}\n[${locLine}]`);
  scrollChatToBottom();
}

function wireEvents() {
  const bindSafe = (el, eventName, handler) => {
    if (!el) return;
    el.addEventListener(eventName, async (e) => {
      try {
        await handler(e);
      } catch (err) {
        if (err?.name === 'AbortError' || /abort/i.test(String(err?.message || ''))) return;
        console.error(err);
      }
    });
  };

  try {
    wireCandidateButtonsFocus();
  } catch (err) {
    console.error(err);
  }

  bindSafe(dom.toggleGeoBtn, 'click', async () => {
    await panelsMarketController?.togglePanel?.(dom.geoPanel, null, () => handleGeoPanelOpen());
    if (dom.geoPanel && !dom.geoPanel.classList.contains('hidden')) {
      await handleGeoPanelOpen();
    }
  });
  bindSafe(dom.toggleCompanyBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.companyPanel));
  bindSafe(dom.closeGeoBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.geoPanel, false));
  bindSafe(dom.leadThereBtn, 'click', handleLeadThere);
  bindSafe(dom.toggleMarketBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.marketPanel));
  bindSafe(dom.toggleKbBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.kbPanel));
  bindSafe(dom.toggleSettingsBtn, 'click', () => {
    syncSettingsForm();
    panelsMarketController?.togglePanel?.(dom.settingsPanel);
  });

  bindSafe(dom.companySearchBtn, 'click', handleCompanySearch);
  for (const inp of [dom.companySectorInput, dom.companyCityInput]) {
    bindSafe(inp, 'keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleCompanySearch();
      }
    });
  }

  bindSafe(dom.topicSelect, 'change', populateSubtopics);
  bindSafe(dom.channelSearchBtn, 'click', handleChannelSearch);
  bindSafe(dom.channelSearchInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleChannelSearch();
    }
  });

  bindSafe(dom.currentLocBtn, 'click', () => autoLocateDeviceGps(false, true));
  bindSafe(dom.liveGpsBtn, 'click', async () => {
    if (!mapController) return;
    if (activeGpsState.active) {
      activeGpsState.active = false;
      persistGpsState(activeGpsState);
      mapController.stopLiveGps?.();
    } else {
      await autoLocateDeviceGps(false, true);
      mapController.startLiveGps?.();
    }
  });
  bindSafe(dom.clearPinBtn, 'click', () => {
    lastMapPlaces = [];
    lastOverpassError = '';
    activeGpsState = { lat: null, lon: null, city: '', label: '', active: false };
    persistGpsState(null);
    selectedDestination = { label: '', lat: null, lon: null };
    if (dom.companyTradeSelect) dom.companyTradeSelect.value = '';
    if (routeLayer && mapController?.getMapInstance?.()) {
      mapController.getMapInstance().removeLayer(routeLayer);
      routeLayer = null;
    }
    if (dom.routeSummaryBar) {
      dom.routeSummaryBar.classList.add('hidden');
      dom.routeSummaryBar.textContent = '';
    }
    updateExternalNavLinks('', null, null);
    mapController?.clearPin?.();
    mapController?.clearPoiMarkers?.();
    panelsMarketController?.updateCityPlaceholder?.();
    setStatus('Pont törölve · GPS tartózkodási hely alap');
  });
  bindSafe(dom.geoSearchBtn, 'click', handleMapSearch);
  bindSafe(dom.geoSearchInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleMapSearch();
    }
  });

  bindSafe(dom.marketItemInput, 'input', () => panelsMarketController?.refreshMarketLinks?.());
  bindSafe(dom.marketCityInput, 'input', () => panelsMarketController?.updateCityPlaceholder?.());
  bindSafe(dom.marketApplyBtn, 'click', () => panelsMarketController?.applyMarketFilters?.());
  bindSafe(dom.marketMapShopBtn, 'click', () => panelsMarketController?.runMarketShopOnMap?.());

  bindSafe(dom.kbSearchInput, 'input', renderKbList);
  bindSafe(dom.kbAddBtn, 'click', () => {
    const fact = safeTrim(dom.kbFactInput?.value);
    if (!fact) return;
    const keywords = safeTrim(dom.kbKeywordsInput?.value).split(',').map(s => safeTrim(s)).filter(Boolean);
    const res = addFactToKnowledgeBase(fact, keywords);
    if (res.added) {
      if (dom.kbKeywordsInput) dom.kbKeywordsInput.value = '';
      if (dom.kbFactInput) dom.kbFactInput.value = '';
      setStatus('Új tétel hozzáadva a saját tudásbázishoz.');
    }
  });

  for (const tab of document.querySelectorAll('.member-tab')) {
    bindSafe(tab, 'click', () => {
      activeOverrideMember = tab.dataset.member || 'lilla';
      for (const t of document.querySelectorAll('.member-tab')) {
        const active = t === tab;
        t.classList.toggle('bg-gray-800', active);
        t.classList.toggle('text-white', active);
        t.classList.toggle('text-gray-400', !active);
      }
      syncMemberOverrideForm();
    });
  }

  bindSafe(dom.clearMemberOverrideBtn, 'click', () => {
    appConfig.overrides[activeOverrideMember] = { endpoint: '', model: '', apiKey: '' };
    saveConfig();
    syncMemberOverrideForm();
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Egyéni felülírás törölve.';
  });

  bindSafe(dom.saveSettingsBtn, 'click', () => {
    readSettingsFromForm();
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Beállítások elmentve.';
  });

  bindSafe(dom.testApiBtn, 'click', runApiTest);
  bindSafe(dom.sendBtn, 'click', () => triggerUserPrompt(dom.userInput?.value || ''));
  bindSafe(dom.userInput, 'keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerUserPrompt(dom.userInput?.value || '');
    }
  });
  bindSafe(dom.stopBtn, 'click', () => roundController?.stopRound?.());
  bindSafe(dom.clearBtn, 'click', () => {
    messages = [];
    memorySummary = '';
    saveMessages();
    localStorage.removeItem(STORAGE_KEYS.memory);
    renderAllMessages();
  });

  bindSafe(dom.exportChatBtn, 'click', () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), messages, memorySummary, knowledgeBase }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether-szalon-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  bindSafe(dom.importChatBtn, 'click', () => dom.importFileInput?.click());
  bindSafe(dom.importFileInput, 'change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.messages)) {
        messages = data.messages.slice(-40);
        saveMessages();
        renderAllMessages();
      }
      if (typeof data.memorySummary === 'string') {
        memorySummary = data.memorySummary;
        localStorage.setItem(STORAGE_KEYS.memory, memorySummary);
      }
      if (Array.isArray(data.knowledgeBase)) {
        knowledgeBase = data.knowledgeBase;
        saveKb();
        renderKbList();
      }
      setStatus('Import sikeres.');
    } catch (_) {
      setStatus('Hibás import fájl.');
    } finally {
      e.target.value = '';
    }
  });
}

function initApp() {
  const runStep = (fn) => {
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
  };

  runStep(initCompanyTradeDropdown);
  runStep(populateSubtopics);
  runStep(renderKbList);
  runStep(syncSettingsForm);
  runStep(renderAllMessages);

  runStep(() => {
    panelsMarketController = createPanelsMarketController({
      dom,
      storageKey: STORAGE_KEYS.market,
      getEffectiveLocationContext,
      getSubtopicValue: () => dom.subtopicSelect?.value || 'buy',
      onAfterMarketApply: async ({ itemText, displayLabel, formatted }) => {
        setStatus(`Piaci linkek frissítve · Helyadat: ${displayLabel}`);
        if (itemText) {
          await appendMessage({
            sender: 'Csatornakereső · Piac',
            modelTag: `Tárgy: ${itemText} · ${displayLabel}`,
            text: formatted,
            styleClass: 'text-amber-300',
            borderClass: 'border-amber-500/40',
            channelCitation: 'Vatera / Jófogás / Temu / eBay keresőlinkek',
            showDisclaimer: true
          });
        }
      },
      onShopOnMap: async ({ itemPart, displayLabel }) => {
        if (dom.geoSearchInput) dom.geoSearchInput.value = `${itemPart} szaküzlet`;
        await handleMapSearch();
        await appendMessage({
          sender: 'Csatornakereső · Térkép & Útvonal',
          modelTag: `Kiindulópont: ${displayLabel}`,
          text: lastMapPlaces.length
            ? formatLillaKodexCard(`ezeket a közeli helyeket találtam (${itemPart}):`, lastMapPlaces, pickKodexTip('geo', itemPart), displayLabel)
            : `Lilla (${displayLabel}): Térképes keresés elindítva: ${itemPart} szaküzlet.`,
          styleClass: 'text-cyan-300',
          borderClass: 'border-cyan-500/40',
          channelCitation: 'OpenStreetMap',
          showDisclaimer: true
        });
      }
    });
    panelsMarketController.loadMarketInputs();
  });

  runStep(() => {
    mapController = createMapController({
      fetchViaProxyOrDirect: async (url, opts) => {
        const res = await fetchWithTimeout(url, opts, 3500);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      },
      dom
    });
  });

  runStep(() => {
    channelsController = createChannelsController({
      getKnowledgeBase: () => knowledgeBase,
      getTradeSurveyData: () => panelsMarketController?.getTradeSurveyData?.() || { item: '', city: '' },
      buildMarketplaceLinks: (q) => panelsMarketController?.refreshMarketLinks?.(q),
      formatTradeSurveyText: (u, sub) => formatTradeSurveyText(u, sub, panelsMarketController?.getTradeSurveyData?.()),
      openMarketPanel: () => panelsMarketController?.togglePanel?.(dom.marketPanel, true),
      mapController
    });
  });

  runStep(() => {
    roundController = createRoundController({
      getMessages: () => messages,
      getMemorySummary: () => memorySummary,
      setMemorySummary: async (nextSum) => {
        memorySummary = nextSum;
        localStorage.setItem(STORAGE_KEYS.memory, nextSum);
      },
      appendMessage,
      setRoundBusy,
      setStatus,
      channelsController,
      mapController,
      dom
    });
  });

  wireEvents();

  runStep(() => {
    mapController?.ensureSalonMap?.();
    if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
      renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
    } else {
      autoLocateDeviceGps(true, false);
    }
  });
  setStatus('Kész · Gyors mód aktív');
}

initApp();
