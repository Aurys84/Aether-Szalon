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
  cityMatchesTarget,
  haversineKm,
  filterNearbyPlaces
} from './location-filter.js';
import { createPanelsMarketController } from './panels-market.js';

const STORAGE_KEYS = {
  config: 'aether_salon_config_v2',
  messages: 'aether_salon_messages_v2',
  memory: 'aether_salon_memory_v2',
  kb: 'aether_salon_kb_v2',
  market: 'aether_salon_market_v2'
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

const SUBTOPICS_BY_TOPIC = {
  auto: [{ value: 'all', label: 'Minden automatikus csatorna' }],
  local_kb: [{ value: 'all', label: 'Minden helyi tétel' }],
  geo: [
    { value: 'route', label: 'Útvonal & Távolság (OSRM / Maps / Waze)' },
    { value: 'poi', label: 'Szaküzlet / Hely / POI a térképen' },
    { value: 'transit', label: 'Vasút- és buszmegállók a közelben' }
  ],
  jobs: [
    { value: 'hu_jobs', label: 'Magyar állások & Tudásbázis' },
    { value: 'eu_jobs', label: 'EU / Remote állások' }
  ],
  trade: [
    { value: 'buy', label: 'Vétel / Keresek (piactér & szaküzlet)' },
    { value: 'sell', label: 'Eladás / Kínálok' },
    { value: 'swap', label: 'Csere' }
  ],
  vehicle: [
    { value: 'all', label: 'Összes járműinfó' },
    { value: 'vin', label: 'Alvázszám (VIN) dekódolás' },
    { value: 'recalls', label: 'Gyártói visszahívások' }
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
    placeholder: 'Kulcsszó bármely témához (pl. autószerelő, EUR HUF, időjárás)...',
    guide: 'Tipp: Írj be 1–3 konkrét kulcsszót (pl. tárgy + város, devizapár vagy alvázszám), és az automata kiválasztja a megfelelő csatornát.'
  },
  local_kb: {
    placeholder: 'Kulcsszó a saját tudásbázisodhoz (pl. nyitvatartás, szabály)...',
    guide: 'Tipp: A saját rögzített tételeid között keres kulcsszavak alapján. Új tételt a fenti „Tudásbázis” gombbal vehetsz fel.'
  },
  geo: {
    placeholder: 'Kulcsszó: hely típusa + város (pl. autószerelő, vasútállomás)...',
    guide: 'Tipp: Használj rövid kulcsszavakat (pl. „autószerelő”, „villanyszerelő”, „gyógyszertár”). A GPS-helyzeted környékét és a térképet is frissíti.'
  },
  jobs: {
    placeholder: 'Kulcsszó: munkakör vagy szakma (pl. operátor, villanyszerelő, raktáros)...',
    guide: 'Tipp: Írd be a munkakört kulcsszóként, mellette a szűrőben pedig megadhatod a várost vagy megyét.'
  },
  trade: {
    placeholder: 'Kulcsszó: termék neve (pl. téli gumi 205/55 R16, kerékpár, fúrógép)...',
    guide: 'Tipp: Add meg a keresett/eladó tárgy nevét kulcsszóként; a Piac sávban árkeretet és piactereket (Vatera, Jófogás) is kapsz.'
  },
  vehicle: {
    placeholder: 'Kulcsszó: 17 jegyű alvázszám (VIN) vagy márka + évjárat (pl. Opel Astra 2016)...',
    guide: 'Tipp: Pontos műszaki adatokhoz írd be a 17 karakteres VIN-kódot, visszahívásokhoz pedig a márkát, típust és évjáratot.'
  },
  tech: {
    placeholder: 'Kulcsszó: gép, szerszám vagy műszaki fogalom (pl. inverter, akkus fúró)...',
    guide: 'Tipp: Használj pontos műszaki kulcsszavakat vagy típusszámokat (pl. „hegesztő inverter”, „napelem töltésvezérlő”).'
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
    placeholder: 'Kulcsszó: évszám vagy ünnep (pl. 2026, húsvét, munkaszüneti napok)...',
    guide: 'Tipp: Írj be egy évszámot (pl. 2026) a hivatalos magyar munkaszüneti napok listájához.'
  },
  safety: {
    placeholder: 'Kulcsszó: hatóanyag vagy gyógyszer neve angolul/latinul (pl. ibuprofen, paracetamol)...',
    guide: 'Tipp: A nemzetközi FDA gyógyszerbiztonsági csatorna hatóanyagnévre (pl. ibuprofen, amoxicillin) adja a legpontosabb találatot.'
  },
  wiki: {
    placeholder: 'Kulcsszó: fogalom, személy, település vagy szakkifejezés...',
    guide: 'Tipp: Használj tömör címszavakat (1–3 szó), hogy a Wikipédia és Wikidata kivonat azonnal megtalálja a szócikket.'
  }
};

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
  marketMinPriceInput: document.getElementById('market-min-price-input'),
  marketMaxPriceInput: document.getElementById('market-max-price-input'),
  marketApplyBtn: document.getElementById('market-apply-btn'),
  marketMapShopBtn: document.getElementById('market-map-shop-btn'),
  vateraLink: document.getElementById('vatera-link'),
  jofogasLink: document.getElementById('jofogas-link'),
  temuLink: document.getElementById('temu-link'),
  ebayLink: document.getElementById('ebay-link'),

  kbPanel: document.getElementById('kb-panel'),
  kbKeywordsInput: document.getElementById('kb-keywords-input'),
  kbFactInput: document.getElementById('kb-fact-input'),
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

let appConfig = loadConfig();
let messages = loadMessages();
let memorySummary = localStorage.getItem(STORAGE_KEYS.memory) || '';
let knowledgeBase = loadKb();
let activeOverrideMember = 'lilla';
let isRoundBusy = false;
let isActionBusy = false;
let lastMapPlaces = [];

let activeGpsState = { lat: null, lon: null, city: '', label: '' };
let selectedDestination = { label: '', lat: null, lon: null };
let routeLayer = null;

let mapController = null;
let channelsController = null;
let roundController = null;
let panelsMarketController = null;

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
    : `Lilla (${originLabel || 'közelben'}): Most nem jött be közeli találat erre a keresésre.`;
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

function getEffectiveLocationContext() {
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    const city = sanitizeCityName(activeGpsState.city);
    const coordsText = `${activeGpsState.lat.toFixed(5)}, ${activeGpsState.lon.toFixed(5)}`;
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel: safeTrim(activeGpsState.label) || city || coordsText,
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
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel: safeTrim(liveCoords.label) || city || coordsText,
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
      if (dom.companyStatusLine) {
        dom.companyStatusLine.textContent = `Kiválasztott szakma: ${chosen} — keresés a környéken...`;
      }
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
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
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
    await mapController?.setMapPin?.(lat, lon, label, true, true);
    if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = safeTrim(label) || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    forceMapResize(lat, lon, zoom);
    setTimeout(() => forceMapResize(lat, lon, zoom), 200);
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
      return;
    }

    const hit = await mapController?.geocodePlaceHungary?.(labelText);
    if (hit) {
      const finalLabel = safeTrim(hit.label) || labelText;
      selectedDestination = { label: finalLabel, lat: hit.lat, lon: hit.lon };
      updateExternalNavLinks(finalLabel, hit.lat, hit.lon);
      await focusMapNow(hit.lat, hit.lon, finalLabel, 15);
      if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
        await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, hit.lat, hit.lon, finalLabel);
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

  const hit = await mapController.geocodePlaceHungary(targetLabel);
  const destLat = hit?.lat ?? selectedDestination.lat;
  const destLon = hit?.lon ?? selectedDestination.lon;
  const finalLabel = safeTrim(hit?.label) || targetLabel;

  selectedDestination = { label: finalLabel, lat: destLat, lon: destLon };
  updateExternalNavLinks(finalLabel, destLat, destLon);

  if (typeof destLat === 'number' && typeof destLon === 'number') {
    await focusMapNow(destLat, destLon, finalLabel, 15);
    if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
      await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, destLat, destLon, finalLabel);
    }
  }

  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Útvonal kijelölve ide: ${finalLabel}`;
  if (dom.openGmapsLink?.href) window.open(dom.openGmapsLink.href, '_blank', 'noopener,noreferrer');
}

async function autoLocateDeviceGps(silent = false, focusOnSuccess = true) {
  if (!('geolocation' in navigator)) {
    if (!silent && dom.geoStatusSub) {
      dom.geoStatusSub.textContent = 'A böngésző nem támogatja a GPS-t — add meg a települést kézzel.';
    }
    return false;
  }

  if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'GPS tartózkodási hely lekérése...';

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);

        let resolvedCity = '';
        let resolvedLabel = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        try {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&accept-language=hu`
          );
          if (revRes.ok) {
            const rev = await revRes.json();
            const addr = rev.address || {};
            resolvedCity = sanitizeCityName(addr.city || addr.town || addr.village || addr.municipality || '');
            const road = safeTrim(addr.road);
            resolvedLabel = [resolvedCity, road].filter(Boolean).join(', ') || resolvedLabel;
          }
        } catch (_) {}

        activeGpsState = { lat, lon, city: resolvedCity, label: resolvedLabel };

        if (focusOnSuccess) {
          await focusMapNow(lat, lon, resolvedLabel, 15);
        } else if (mapController?.setMapPin) {
          mapController?.ensureSalonMap?.();
          await mapController.setMapPin(lat, lon, resolvedLabel, true, false);
        }

        if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = `${resolvedLabel} (±${acc} m)`;
        if (dom.geoStatusSub) dom.geoStatusSub.textContent = `GPS helyadat rögzítve: ${resolvedLabel} (±${acc} m)`;
        setStatus(`GPS aktív · ${resolvedLabel}`);
        panelsMarketController?.updateCityPlaceholder?.();
        panelsMarketController?.refreshMarketLinks?.();
        resolve(true);
      },
      async () => {
        if (!silent && dom.geoStatusSub) {
          dom.geoStatusSub.textContent = 'GPS helyadat nem érhető el — Szombathely/Sárvár alap-horgony vagy kézi település aktív.';
        }
        resolve(false);
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
    );
  });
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

  const canSaveToKb = Boolean(
    safeTrim(msg.text) &&
    msg.sender !== 'Te' &&
    !/hiba/i.test(msg.modelTag || '') &&
    !/nincs rögzített találat|nincs találat|nem adott találatot|most nem jött be|nincs helyi találat|nincs közeli találat/i.test(msg.text)
  );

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

  if (canSaveToKb) {
    const compactFact = safeTrim(msg.text).replace(/\s+/g, ' ').slice(0, 260);
    const alreadySaved = isFactInKnowledgeBase(compactFact);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = alreadySaved
      ? 'text-xs bg-purple-950/80 text-purple-200 border border-purple-700/60 px-3 py-1.5 rounded-lg font-medium cursor-pointer'
      : 'text-xs bg-purple-700 hover:bg-purple-600 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer';
    saveBtn.textContent = alreadySaved ? '✓ Tudásbázisban' : 'Mentés tudásbázisba';
    saveBtn.addEventListener('click', () => {
      const res = addFactToKnowledgeBase(compactFact, [msg.sender || '', msg.modelTag || '', msg.channelCitation || '']);
      if (res.added) {
        saveBtn.textContent = '✓ Tudásbázisban';
        saveBtn.className = 'text-xs bg-purple-950/80 text-purple-200 border border-purple-700/60 px-3 py-1.5 rounded-lg font-medium cursor-pointer';
        setStatus('Találat gyorsan elmentve a tudásbázisba.');
      } else if (res.reason === 'duplicate') {
        saveBtn.textContent = '✓ Tudásbázisban';
        setStatus('Ez a bejegyzés már szerepel a tudásbázisban.');
      }
    });
    actionRow.appendChild(saveBtn);
    hasAction = true;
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
    const anyDrawerOpen = [dom.companyPanel, dom.marketPanel, dom.kbPanel, dom.geoPanel, dom.settingsPanel]
      .some(p => p && !p.classList.contains('hidden'));
    if (!anyDrawerOpen) scrollChatToBottom();
  }
}

function renderKbList() {
  if (!dom.kbList) return;
  dom.kbList.innerHTML = '';
  if (!knowledgeBase.length) {
    dom.kbList.innerHTML = '<div class="text-xs text-gray-400">A saját tudásbázis jelenleg üres — vegyél fel tételeket a fenti űrlapon vagy a találati kártyákon.</div>';
    return;
  }
  const frag = document.createDocumentFragment();
  for (const item of knowledgeBase) {
    const row = document.createElement('div');
    row.className = 'flex items-start justify-between gap-2 text-xs bg-gray-800/80 border border-gray-700 rounded-lg px-2.5 py-2';

    const textWrap = document.createElement('div');
    textWrap.className = 'space-y-0.5';
    const kw = document.createElement('div');
    kw.className = 'text-[11px] text-purple-300 font-medium';
    kw.textContent = (item.keywords || []).join(', ');
    const fact = document.createElement('div');
    fact.className = 'text-gray-200';
    fact.textContent = item.fact;
    textWrap.appendChild(kw);
    textWrap.appendChild(fact);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-[11px] text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer';
    delBtn.textContent = 'Törlés';
    delBtn.addEventListener('click', () => {
      knowledgeBase = knowledgeBase.filter(k => k.id !== item.id);
      saveKb();
      renderKbList();
    });

    row.appendChild(textWrap);
    row.appendChild(delBtn);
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
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: 'user', content: 'Mondj egyetlen szót: OK' }],
        temperature: 0.1,
        max_tokens: 32
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 100)}`);
    const data = await res.json();
    if (dom.settingsStatus) {
      dom.settingsStatus.textContent = `Sikeres kapcsolat (${cfg.model}): ${safeTrim(data?.choices?.[0]?.message?.content) || 'Válasz érkezett'}`;
    }
  } catch (err) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = `API hiba: ${err.message}`;
  }
}

function captureMapPlacesFromSources(sources, gpsCoords = null, targetCity = '') {
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  const collected = [];

  for (const s of (sources || [])) {
    if (Array.isArray(s?.places) && s.places.length) {
      for (const p of s.places) {
        const line = safeTrim(p);
        if (line) collected.push(line);
      }
    }
    if (Array.isArray(s?.rawEntries) && s.rawEntries.length) {
      for (const e of s.rawEntries) {
        const latNum = Number(e?.lat);
        const lonNum = Number(e?.lon);
        let distPart = '';
        if (hasGps && !Number.isNaN(latNum) && !Number.isNaN(lonNum)) {
          const distKm = haversineKm(gpsCoords.lat, gpsCoords.lon, latNum, lonNum);
          if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) continue;
          if (typeof distKm === 'number') distPart = ` (~${distKm.toFixed(1)} km)`;
        }
        const city = sanitizeCityName(e?.city);
        const name = safeTrim(e?.name || e?.addr);
        if (!name) continue;
        collected.push(city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name} – ${city}${distPart}` : `${name}${distPart}`);
      }
    }
  }

  const filtered = filterNearbyPlaces(collected, hasGps ? gpsCoords : null, targetCity);
  lastMapPlaces = filtered;
  return filtered;
}

function buildKeywordRescueNote(topic, queryText, targetCity = '') {
  const cleanQuery = safeTrim(queryText);
  const cityLabel = sanitizeCityName(targetCity) || 'a tartózkodási helyed';
  if (topic === 'geo' || topic === 'company') {
    return `Lilla (${cityLabel}): A „${cleanQuery}” keresésre most nincs közeli (${MAX_NEARBY_KM} km-en belüli) találat itt.\n\nKódex: Nézd meg a JóSzaki oldalt az alábbi gombbal, vagy mentsd el a Saját tudásbázisba, amit már ismersz.`;
  }
  if (topic === 'wiki') {
    return `Lilla: A „${cleanQuery}” kifejezésre most nem adott találatot a Wikipédia / Wikidata.\n\nKódex: Írj be 1–2 szavas, letisztult címszót.`;
  }
  if (topic === 'jobs') {
    return `Lilla: A „${cleanQuery}” keresésre most nem jelent meg állástalálat ezen a szűrésen.\n\nKódex: Próbálj pontosabb munkakört vagy tágabb térséget a szűrőben.`;
  }
  if (topic === 'trade') {
    return `Lilla: A „${cleanQuery}” kifejezésre most nem érkezett találat.\n\nKódex: Próbálj pontosabb tárgynevet, és nyisd meg a Piac panel linkjeit.`;
  }
  return `Lilla: A „${cleanQuery}” kulcsszóra most nem adott találatot a kiválasztott csatorna.\n\nKódex: Próbálj 1–3 konkrét kulcsszót, vagy válts „Automata” csatornára.`;
}

function resolveEffectiveCitation(sources, fallbackTopicLabel) {
  const names = (sources || []).map(s => s?.source || s?.type).filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i);
  if (names.length) return names.join(' · ');
  if (/wikipédia/i.test(fallbackTopicLabel)) return 'Wikipédia / Wikidata';
  if (/térkép|cégkereső/i.test(fallbackTopicLabel)) return 'Saját tudásbázis · Wikidata · OpenStreetMap';
  return fallbackTopicLabel || 'Külső csatorna';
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
    [['gumiszerviz', 'gumis'], ['shop"="tyres']],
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
    [['ingatlan'], ['office"="estate_agent']],
    [['fotós'], ['craft"="photographer', 'shop"="photo']],
    [['nyomda'], ['craft"="printer', 'shop"="copyshop']],
    [['kulcsmásoló', 'záras'], ['craft"="locksmith', 'craft"="key_cutter']],
    [['cipész'], ['craft"="shoemaker']],
    [['varrónő', 'szabó'], ['craft"="tailor']],
    [['órás', 'ékszerész'], ['craft"="watchmaker', 'shop"="jewelry']],
    [['virág'], ['shop"="florist']],
    [['pékség'], ['shop"="bakery']],
    [['hentes', 'hús'], ['shop"="butcher']],
    [['építőanyag', 'tüzép', 'vasbolt', 'festékbolt', 'gazdabolt'], ['shop"="doityourself', 'shop"="hardware', 'shop"="paint', 'shop"="agrarian']]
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

function fetchLocalKbCompanies(sector, targetCity, gpsCoords = null) {
  const variants = buildKeywordVariants(sector).map(v => v.toLowerCase());
  const cleanCity = sanitizeCityName(targetCity).toLowerCase();
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cleanCity && !hasGps) return [];

  return knowledgeBase
    .filter(item => {
      const combined = `${(item.keywords || []).join(' ')} ${safeTrim(item.fact)}`.toLowerCase();
      return variants.some(v => v && combined.includes(v)) && (!cleanCity || combined.includes(cleanCity));
    })
    .slice(0, 10)
    .map(item => ({
      name: item.fact,
      city: sanitizeCityName(targetCity),
      addr: (item.keywords || []).join(', '),
      mapQuery: [item.fact, sanitizeCityName(targetCity)].filter(Boolean).join(', '),
      source: 'Saját tudásbázis'
    }));
}

async function fetchWikidataCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cityPart && !hasGps) return [];
  const term = [sector, cityPart].filter(Boolean).join(' ');
  if (!term) return [];

  try {
    const res = await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=hu&limit=8&format=json&origin=*`);
    if (!res.ok) return [];
    const data = await res.json();
    const seen = new Set();
    const found = [];
    for (const r of (data?.search || [])) {
      const label = safeTrim(r?.label);
      const desc = safeTrim(r?.description);
      if (!label) continue;
      const key = normalizeCompanyDedupKey(label, cityPart);
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ name: label, city: cityPart, addr: desc, mapQuery: [label, cityPart].filter(Boolean).join(', '), source: 'Wikidata' });
    }
    return found.slice(0, 8);
  } catch (_) {
    return [];
  }
}

async function fetchNominatimCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const anchor = (gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number')
    ? gpsCoords
    : DEFAULT_REGIONAL_ANCHOR;

  const variants = buildKeywordVariants(sector).slice(0, 4);
  const citiesToTry = [cityPart, ...LOCAL_REGION_CITIES].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i);
  const queries = [];
  for (const kw of variants.slice(0, 2)) {
    for (const c of citiesToTry.slice(0, 4)) {
      queries.push(`${kw} ${c}`);
    }
  }

  const viewboxParam = `&viewbox=${(anchor.lon - 0.45).toFixed(5)},${(anchor.lat + 0.35).toFixed(5)},${(anchor.lon + 0.45).toFixed(5)},${(anchor.lat - 0.35).toFixed(5)}`;
  const found = [];
  const seen = new Set();

  for (const q of queries) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&countrycodes=hu&accept-language=hu${viewboxParam}&q=${encodeURIComponent(q)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) continue;
      const rows = await res.json();
      for (const r of (Array.isArray(rows) ? rows : [])) {
        const displayName = safeTrim(r?.display_name);
        const firstPart = safeTrim(r?.name || displayName.split(',')[0]);
        if (!firstPart) continue;
        const addr = r?.address || {};
        const resolvedCity = sanitizeCityName(addr.city || addr.town || addr.village || addr.municipality);
        const latNum = Number(r?.lat);
        const lonNum = Number(r?.lon);

        if (!Number.isNaN(latNum) && !Number.isNaN(lonNum)) {
          const distKm = haversineKm(anchor.lat, anchor.lon, latNum, lonNum);
          if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) continue;
        }

        const effectiveCity = resolvedCity || cityPart || DEFAULT_REGIONAL_ANCHOR.city;
        const key = normalizeCompanyDedupKey(firstPart, effectiveCity);
        if (seen.has(key)) continue;
        seen.add(key);

        const roadLine = [addr.road, addr.house_number].filter(Boolean).join(' ');
        found.push({
          name: firstPart,
          city: effectiveCity,
          addr: roadLine,
          mapQuery: [firstPart, roadLine, effectiveCity].filter(Boolean).join(', '),
          lat: latNum,
          lon: lonNum,
          source: 'OpenStreetMap / Nominatim'
        });
      }
    } catch (_) {}
    if (found.length >= 10) break;
  }
  return found.slice(0, 10);
}

async function fetchOverpassCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const anchor = (gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number')
    ? gpsCoords
    : DEFAULT_REGIONAL_ANCHOR;

  const aroundClause = `(around:${MAX_NEARBY_KM * 1000},${anchor.lat},${anchor.lon})`;
  const regexPattern = buildKeywordVariants(sector).slice(0, 5).map(v => escapeRegex(v)).filter(Boolean).join('|');
  const categoryClauses = buildOsmCategorySelectors(sector, aroundClause).join('');
  const nameClauses = regexPattern
    ? `node${aroundClause}["name"~"${regexPattern}",i];way${aroundClause}["name"~"${regexPattern}",i];`
    : '';

  if (!categoryClauses && !nameClauses) return [];

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(`[out:json][timeout:10];(${categoryClauses}${nameClauses});out center 25;`)}`
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = [];
    const seen = new Set();

    for (const el of (Array.isArray(data?.elements) ? data.elements : [])) {
      const tags = el?.tags || {};
      const fallbackLabel = normalizeSectorInput(sector) || 'Szakember / Cég';
      const name = safeTrim(tags.name || tags['name:hu'] || tags.operator || tags.brand || fallbackLabel);
      if (!name) continue;
      const roadLine = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');

      const lat = typeof el?.lat === 'number' ? el.lat : el?.center?.lat;
      const lon = typeof el?.lon === 'number' ? el.lon : el?.center?.lon;
      if (typeof lat === 'number' && typeof lon === 'number') {
        const distKm = haversineKm(anchor.lat, anchor.lon, lat, lon);
        if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) continue;
      }

      const resolvedCity = sanitizeCityName(tags['addr:city']);
      const effectiveCity = resolvedCity || cityPart || DEFAULT_REGIONAL_ANCHOR.city;
      const key = normalizeCompanyDedupKey(name, effectiveCity);
      if (seen.has(key)) continue;
      seen.add(key);

      items.push({
        name,
        city: effectiveCity,
        addr: roadLine || (tags.craft || tags.shop || ''),
        mapQuery: [name, roadLine, effectiveCity].filter(Boolean).join(', '),
        lat,
        lon,
        source: 'OpenStreetMap / Overpass'
      });
    }
    return items.slice(0, 15);
  } catch (_) {
    return [];
  }
}

function renderCompanyResults(companies, sectorQuery, targetCity, citationText, rescueText = '') {
  if (!dom.companyResultsList) return;
  dom.companyResultsList.innerHTML = '';

  const cityDisplay = sanitizeCityName(targetCity) || DEFAULT_REGIONAL_ANCHOR.label;
  const joSzakiUrl = buildJoSzakiSearchUrl();

  if (!companies.length) {
    const emptyWrap = document.createElement('div');
    emptyWrap.className = 'text-xs text-gray-300 bg-gray-800/80 border border-gray-700 rounded-lg px-2.5 py-2 space-y-2';

    const msgEl = document.createElement('div');
    msgEl.className = 'whitespace-pre-line';
    msgEl.textContent = rescueText || `Nincs közeli találat erre (${sectorQuery} · ${cityDisplay}).`;
    emptyWrap.appendChild(msgEl);

    const joSzakiBtn = document.createElement('a');
    joSzakiBtn.href = joSzakiUrl;
    joSzakiBtn.target = '_blank';
    joSzakiBtn.rel = 'noopener noreferrer';
    joSzakiBtn.className = 'inline-block bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium px-3 py-1.5 rounded-lg';
    joSzakiBtn.textContent = `Nézd meg a JóSzaki oldalon (${sectorQuery} · ${cityDisplay})`;
    emptyWrap.appendChild(joSzakiBtn);

    dom.companyResultsList.appendChild(emptyWrap);
    return;
  }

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
    metaEl.textContent = [c.city || cityDisplay, c.addr && c.addr !== c.name ? c.addr : '', `Forrás: ${c.source}`].filter(Boolean).join(' · ');

    info.appendChild(titleEl);
    info.appendChild(metaEl);

    const btnGroup = document.createElement('div');
    btnGroup.className = 'flex items-center gap-1.5 shrink-0';

    const factSummary = [c.name, c.addr && c.addr !== c.name ? c.addr : '', c.city || cityDisplay].filter(Boolean).join(' · ');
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
        saveKbBtn.className = 'text-[11px] bg-purple-950/80 text-purple-200 border border-purple-700/60 px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
        setStatus(`Elmentve a tudásbázisba: ${c.name}`);
      } else if (res.reason === 'duplicate') {
        saveKbBtn.textContent = '✓ Tudásbázisban';
        setStatus(`Már szerepel a tudásbázisban: ${c.name}`);
      }
    });

    const toMapBtn = document.createElement('button');
    toMapBtn.type = 'button';
    toMapBtn.className = 'text-[11px] bg-sky-700 hover:bg-sky-600 text-white px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
    toMapBtn.textContent = 'Térkép keresőbe';
    toMapBtn.addEventListener('click', async () => {
      if (dom.geoSearchInput) dom.geoSearchInput.value = c.mapQuery;
      if (typeof c.lat === 'number' && typeof c.lon === 'number' && !Number.isNaN(c.lat) && !Number.isNaN(c.lon)) {
        selectedDestination = { label: c.mapQuery, lat: c.lat, lon: c.lon };
        updateExternalNavLinks(c.mapQuery, c.lat, c.lon);
        await focusMapNow(c.lat, c.lon, c.mapQuery, 15);
        if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
          await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, c.lat, c.lon, c.mapQuery);
        }
        if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Célpont kiválasztva: ${c.mapQuery}`;
      } else {
        await panelsMarketController?.togglePanel?.(dom.geoPanel, true, () => autoLocateDeviceGps(false, false));
        await handleMapSearch();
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
  notice.textContent = `Forrás: ${citationText || 'Saját tudásbázis · Wikidata · OpenStreetMap'} — ${SOURCE_DISCLAIMER_TEXT}`;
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

    const explicitCity = sanitizeCityName(dom.companyCityInput?.value);

    if (!sector) {
      if (dom.companyStatusLine) dom.companyStatusLine.textContent = 'Válassz szakmát a 100-as listából, vagy írj be szakmát/kulcsszót.';
      dom.companySectorInput?.focus();
      return;
    }

    if (!explicitCity && activeGpsState.lat === null && activeGpsState.lon === null) {
      await autoLocateDeviceGps(true, false);
    }

    const loc = getEffectiveLocationContext();
    const hasGps = typeof loc.lat === 'number' && typeof loc.lon === 'number' && !Number.isNaN(loc.lat) && !Number.isNaN(loc.lon);
    const targetCity = explicitCity || loc.queryCity || DEFAULT_REGIONAL_ANCHOR.city;
    const locationLabelForUi = targetCity || loc.displayLabel || DEFAULT_REGIONAL_ANCHOR.label;

    if (dom.companyStatusLine) dom.companyStatusLine.textContent = `Cégkeresés (${sector} · ${locationLabelForUi} környéke)...`;
    setStatus(`Cégkeresés · ${sector} · ${locationLabelForUi}`);

    const gpsFilter = hasGps ? { lat: loc.lat, lon: loc.lon } : { lat: DEFAULT_REGIONAL_ANCHOR.lat, lon: DEFAULT_REGIONAL_ANCHOR.lon };
    const kbItems = fetchLocalKbCompanies(sector, targetCity, gpsFilter);
    const [overpassItems, nominatimItems, wikidataItems] = await Promise.all([
      fetchOverpassCompanies(sector, targetCity, gpsFilter),
      fetchNominatimCompanies(sector, targetCity, gpsFilter),
      fetchWikidataCompanies(sector, targetCity, gpsFilter)
    ]);

    const merged = [];
    for (const list of [kbItems, overpassItems, nominatimItems, wikidataItems]) {
      for (const item of (list || [])) {
        if (!item?.name) continue;
        const key = normalizeCompanyDedupKey(item.name, item.city || targetCity);
        const existingIdx = merged.findIndex(m => normalizeCompanyDedupKey(m.name, m.city || targetCity) === key);
        if (existingIdx !== -1) {
          if (!merged[existingIdx].addr && item.addr) merged[existingIdx].addr = item.addr;
          if (!merged[existingIdx].lat && typeof item.lat === 'number') {
            merged[existingIdx].lat = item.lat;
            merged[existingIdx].lon = item.lon;
          }
          continue;
        }
        merged.push(item);
      }
    }

    const companies = merged.slice(0, 12);
    const activeSources = [
      kbItems.length ? { source: 'Saját tudásbázis' } : null,
      overpassItems.length ? { source: 'OpenStreetMap / Overpass' } : null,
      nominatimItems.length ? { source: 'OpenStreetMap / Nominatim' } : null,
      wikidataItems.length ? { source: 'Wikidata' } : null
    ].filter(Boolean);

    const citationText = resolveEffectiveCitation(activeSources, 'Saját tudásbázis · Wikidata · OpenStreetMap');
    const rescueText = buildKeywordRescueNote('company', sector, targetCity || locationLabelForUi);
    renderCompanyResults(companies, sector, targetCity || locationLabelForUi, citationText, rescueText);

    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = companies.length
        ? `${companies.length} találat (${locationLabelForUi} · max. ${MAX_NEARBY_KM} km) — kattints a „Mentés tudásbázisba” vagy a „Térkép keresőbe” gombra.`
        : `Nincs közeli találat erre: ${sector} (${locationLabelForUi}) — nézd meg a JóSzaki oldalon.`;
    }

    const formattedList = companies.slice(0, 6).map(c => {
      const distStr = typeof c.lat === 'number' && typeof c.lon === 'number'
        ? ` (~${haversineKm(gpsFilter.lat, gpsFilter.lon, c.lat, c.lon).toFixed(1)} km)`
        : '';
      return `${c.name}${c.addr ? ' – ' + c.addr : ''}${c.city ? ' (' + c.city + ')' : ''}${distStr}`;
    });

    await appendMessage({
      sender: 'Cégkereső · Lilla & Kódex',
      modelTag: `${sector} · ${locationLabelForUi}`,
      text: companies.length
        ? formatLillaKodexCard(`ezeket találtam erre (${sector}):`, formattedList, 'Kattints a „Térkép keresőbe” gombra az útvonalhoz, vagy mentsd el a jó helyeket a Tudásbázisba.', locationLabelForUi)
        : rescueText,
      actionUrl: buildJoSzakiSearchUrl(),
      actionLabel: companies.length ? `További szakemberek a JóSzaki oldalon (${sector})` : `Nézd meg a JóSzaki oldalon (${sector} · ${locationLabelForUi})`,
      styleClass: 'text-teal-300',
      borderClass: 'border-teal-500/40',
      channelCitation: citationText,
      showDisclaimer: true
    });
    setStatus(`Cégkeresés kész · ${locationLabelForUi}`);
  } catch (err) {
    if (dom.companyStatusLine) dom.companyStatusLine.textContent = `Cégkeresési hiba: ${err.message}`;
    setStatus('Cégkeresési hiba');
  } finally {
    isActionBusy = false;
  }
}

function formatChannelSearchResult(sources, gpsCoords = null, targetCity = '') {
  const lines = [];
  const sourceNames = [];

  for (const s of (sources || [])) {
    const srcTitle = s.source || s.type || 'Külső csatorna';
    if (!sourceNames.includes(srcTitle)) sourceNames.push(srcTitle);

    if (s.type === 'local_kb') lines.push(s.fact);
    else if (s.type === 'overpass_poi' || s.type === 'place') {
      for (const p of filterNearbyPlaces(s.places || [], gpsCoords, targetCity)) lines.push(p);
    } else if (s.type === 'jobs') {
      for (const l of (s.listings || [])) lines.push(l);
    } else if (s.type === 'jobs_no_match') lines.push(s.note);
    else if (s.type === 'trade_survey') lines.push(s.message);
    else if (s.type === 'vehicle_vin') lines.push(`VIN (${s.vin}): ${s.details}`);
    else if (s.type === 'vehicle_recalls') lines.push(`${s.vehicle}: ${s.items.join(' · ')}`);
    else if (s.type === 'vehicle_make') lines.push(`${s.make} modellek: ${s.models.join(', ')}`);
    else if (s.type === 'tech_tools') {
      for (const t of (s.items || [])) lines.push(t);
    } else if (s.type === 'weather') lines.push(`${s.placeName}: ${s.temp} °C (hőérzet: ${s.feelsLike} °C, szél: ${s.wind} km/h)`);
    else if (s.type === 'fx') lines.push(`1 ${s.pair.split('/')[0]} = ${s.rate} ${s.pair.split('/')[1]}${s.date ? ' (' + s.date + ')' : ''}`);
    else if (s.type === 'holidays') lines.push(`${s.year} ünnepnapok: ${s.holidays.join(' · ')}`);
    else if (s.type === 'safety_fda') lines.push(`${s.subject}: ${s.info}`);
    else if (s.type === 'wikidata') lines.push(`${s.label}: ${s.description}`);
    else if (s.type === 'wiki') lines.push(`${s.title}: ${s.summary}`);
    else if (s.message) lines.push(s.message);
  }

  const uniqueLines = [...new Set(lines.map(l => safeTrim(l)).filter(Boolean))];
  return { uniqueLines, citationText: sourceNames.join(' · ') };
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

    if (activeGpsState.lat === null && activeGpsState.lon === null) {
      await autoLocateDeviceGps(true, false);
    }

    const loc = getEffectiveLocationContext();
    const hasGps = typeof loc.lat === 'number' && typeof loc.lon === 'number' && !Number.isNaN(loc.lat) && !Number.isNaN(loc.lon);

    if (!kw && topic !== 'weather' && topic !== 'holidays') {
      setStatus('Írj be kulcsszavakat a csatornakeresőbe.');
      dom.channelSearchInput?.focus();
      return;
    }

    const effectiveQuery = kw || loc.queryCity || loc.city;
    setStatus(`Csatornakeresés (${topicLabel}): ${effectiveQuery}...`);

    if (topic === 'geo' && dom.geoSearchInput) {
      dom.geoSearchInput.value = effectiveQuery;
      await handleMapSearch();
    }

    if (topic === 'trade' && dom.marketItemInput) {
      dom.marketItemInput.value = effectiveQuery;
      panelsMarketController?.saveMarketInputs?.();
      await panelsMarketController?.togglePanel?.(dom.marketPanel, true);
    }

    const res = await channelsController.fetchLiveWebData(effectiveQuery, topic, subtopic, jobFilter);
    const sources = Array.isArray(res?.sources) ? res.sources : [];
    const { uniqueLines, citationText } = formatChannelSearchResult(
      sources,
      hasGps ? { lat: loc.lat, lon: loc.lon } : null,
      loc.queryCity
    );
    const finalCitation = citationText || resolveEffectiveCitation(sources, topicLabel);
    const isTradeOrGeo = topic === 'geo' || topic === 'auto';

    await appendMessage({
      sender: `Csatornakereső · ${topicLabel}`,
      modelTag: `Kulcsszó: ${effectiveQuery}`,
      text: uniqueLines.length
        ? formatLillaKodexCard(`ezeket találtam erre (${effectiveQuery}):`, uniqueLines, 'Ha valamelyik hasznos, mentsd el a Tudásbázisba, vagy pontosíts kulcsszóval.', loc.displayLabel)
        : buildKeywordRescueNote(topic, effectiveQuery, loc.queryCity),
      actionUrl: !uniqueLines.length && isTradeOrGeo ? buildJoSzakiSearchUrl() : '',
      actionLabel: !uniqueLines.length && isTradeOrGeo ? `Nézd meg a JóSzaki oldalon (${effectiveQuery})` : '',
      styleClass: 'text-cyan-300',
      borderClass: 'border-cyan-500/40',
      channelCitation: finalCitation,
      showDisclaimer: true
    });
    setStatus(`Csatornakeresés kész · ${topicLabel}`);
  } catch (err) {
    const topic = dom.topicSelect?.value || 'auto';
    const topicLabel = dom.topicSelect?.options?.[dom.topicSelect.selectedIndex]?.textContent || topic;
    const loc = getEffectiveLocationContext();
    const effectiveQuery = safeTrim(dom.channelSearchInput?.value) || loc.queryCity || loc.city;
    await appendMessage({
      sender: `Csatornakereső · ${topicLabel}`,
      modelTag: 'Hiba',
      text: `A csatorna lekérdezése sikertelen volt: ${err.message}\n\n${buildKeywordRescueNote(topic, effectiveQuery, loc.queryCity)}`,
      styleClass: 'text-rose-300',
      borderClass: 'border-rose-500/40',
      channelCitation: resolveEffectiveCitation([], topicLabel),
      showDisclaimer: true
    });
    setStatus(`Csatorna hiba · ${topicLabel}`);
  } finally {
    isActionBusy = false;
  }
}

async function handleMapSearch() {
  if (activeGpsState.lat === null && activeGpsState.lon === null) {
    await autoLocateDeviceGps(true, false);
  }

  const rawQuery = safeTrim(dom.geoSearchInput?.value);
  const loc = getEffectiveLocationContext();
  const hasGps = typeof loc.lat === 'number' && typeof loc.lon === 'number' && !Number.isNaN(loc.lat) && !Number.isNaN(loc.lon);
  const anchor = hasGps ? { lat: loc.lat, lon: loc.lon } : { lat: DEFAULT_REGIONAL_ANCHOR.lat, lon: DEFAULT_REGIONAL_ANCHOR.lon };

  if (!rawQuery) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Aktuális helyadat: ${loc.displayLabel}. Írj be egy célpontot.`;
    return;
  }

  await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
  mapController?.ensureSalonMap?.();
  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Keresés innen (${loc.displayLabel}): ${rawQuery}...`;

  try {
    const poiRes = await channelsController.fetchLiveWebData(rawQuery, 'geo', 'poi', '');
    const sources = Array.isArray(poiRes?.sources) ? poiRes.sources : [];
    captureMapPlacesFromSources(sources, anchor, loc.queryCity);

    let allEntries = sources
      .flatMap(s => Array.isArray(s.rawEntries) ? s.rawEntries : [])
      .filter(p => typeof p?.lat === 'number' && typeof p?.lon === 'number')
      .filter(p => {
        const distKm = haversineKm(anchor.lat, anchor.lon, p.lat, p.lon);
        return typeof distKm === 'number' ? distKm <= MAX_NEARBY_KM : true;
      });

    if (allEntries.length < 5) {
      const extraCompanies = await fetchNominatimCompanies(rawQuery, loc.queryCity, anchor);
      for (const c of extraCompanies) {
        if (typeof c.lat === 'number' && typeof c.lon === 'number' && !allEntries.some(e => e.name === c.name)) {
          allEntries.push({
            name: c.name,
            city: c.city,
            addr: c.mapQuery,
            lat: c.lat,
            lon: c.lon
          });
        }
      }
    }

    if (allEntries.length < 5) {
      const fallbackTerms = ['szaküzlet', 'szerviz', 'bolt'];
      for (const ft of fallbackTerms) {
        if (allEntries.length >= 5) break;
        const more = await fetchNominatimCompanies(`${rawQuery} ${ft}`, loc.queryCity, anchor);
        for (const c of more) {
          if (typeof c.lat === 'number' && typeof c.lon === 'number' && !allEntries.some(e => e.name === c.name)) {
            allEntries.push({
              name: c.name,
              city: c.city,
              addr: c.mapQuery,
              lat: c.lat,
              lon: c.lon
            });
          }
          if (allEntries.length >= 5) break;
        }
      }
    }

    allEntries = allEntries.slice(0, 5);

    if (allEntries.length) {
      await mapController.renderPoiMarkers(allEntries);
      const firstPlace = allEntries[0];
      const singleLabel = safeTrim(firstPlace.addr || firstPlace.name) || rawQuery;
      selectedDestination = { label: singleLabel, lat: firstPlace.lat, lon: firstPlace.lon };
      updateExternalNavLinks(singleLabel, firstPlace.lat, firstPlace.lon);
      await focusMapNow(firstPlace.lat, firstPlace.lon, singleLabel, 14);
      if (hasGps) await drawOsrmRoute(loc.lat, loc.lon, firstPlace.lat, firstPlace.lon, singleLabel);
      if (dom.geoStatusSub) {
        dom.geoStatusSub.textContent = `${allEntries.length} közeli találat megjelent · Kiindulópont: ${loc.displayLabel}`;
      }
      return;
    }

    const hit = await mapController.geocodePlaceHungary(rawQuery);
    if (hit) {
      const distKm = haversineKm(anchor.lat, anchor.lon, hit.lat, hit.lon);
      if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) {
        if (dom.geoStatusSub) dom.geoStatusSub.textContent = `A „${rawQuery}” találat túl messze van (${distKm.toFixed(0)} km > ${MAX_NEARBY_KM} km).`;
        return;
      }
      const hitLabel = safeTrim(hit.label) || rawQuery;
      selectedDestination = { label: hitLabel, lat: hit.lat, lon: hit.lon };
      updateExternalNavLinks(hitLabel, hit.lat, hit.lon);
      await focusMapNow(hit.lat, hit.lon, hitLabel, 15);
      if (hasGps) await drawOsrmRoute(loc.lat, loc.lon, hit.lat, hit.lon, hitLabel);
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Célpont kiválasztva: ${hitLabel}`;
    } else if (dom.geoStatusSub) {
      dom.geoStatusSub.textContent = `Nincs közeli térképes találat erre: ${rawQuery}`;
    }
  } catch (err) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Keresési hiba: ${err.message}`;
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
        console.error(err);
        setStatus(`Hiba: ${err?.message || err}`);
      }
    });
  };

  try {
    wireCandidateButtonsFocus();
  } catch (err) {
    console.error(err);
  }

  bindSafe(dom.toggleGeoBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.geoPanel, null, () => autoLocateDeviceGps(false, false)));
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
  bindSafe(dom.liveGpsBtn, 'click', () => {
    if (!mapController) return;
    mapController.isLiveGpsActive?.() ? mapController.stopLiveGps?.() : mapController.startLiveGps?.();
  });
  bindSafe(dom.clearPinBtn, 'click', () => {
    lastMapPlaces = [];
    activeGpsState = { lat: null, lon: null, city: '', label: '' };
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

  for (const inp of [dom.marketItemInput, dom.marketMinPriceInput, dom.marketMaxPriceInput]) {
    bindSafe(inp, 'input', () => panelsMarketController?.refreshMarketLinks?.());
  }
  bindSafe(dom.marketCityInput, 'input', () => panelsMarketController?.updateCityPlaceholder?.());
  bindSafe(dom.marketApplyBtn, 'click', () => panelsMarketController?.applyMarketFilters?.());
  bindSafe(dom.marketMapShopBtn, 'click', () => panelsMarketController?.runMarketShopOnMap?.());

  bindSafe(dom.kbAddBtn, 'click', () => {
    const fact = safeTrim(dom.kbFactInput?.value);
    if (!fact) return;
    const keywords = safeTrim(dom.kbKeywordsInput?.value).split(',').map(s => safeTrim(s)).filter(Boolean);
    const res = addFactToKnowledgeBase(fact, keywords);
    if (res.added) {
      if (dom.kbKeywordsInput) dom.kbKeywordsInput.value = '';
      if (dom.kbFactInput) dom.kbFactInput.value = '';
      setStatus('Új tétel hozzáadva a saját tudásbázishoz.');
    } else {
      setStatus('Ez a tétel már szerepel a saját tudásbázisban.');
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
        setStatus(`Piaci szűrők frissítve · Helyadat: ${displayLabel}`);
        if (itemText) {
          await appendMessage({
            sender: 'Csatornakereső · Piac',
            modelTag: `Helyadat: ${displayLabel}`,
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
        if (dom.topicSelect) {
          dom.topicSelect.value = 'geo';
          populateSubtopics();
        }
        if (dom.channelSearchInput) dom.channelSearchInput.value = `${itemPart} szaküzlet`;
        await handleMapSearch();

        await appendMessage({
          sender: 'Csatornakereső · Térkép & Útvonal',
          modelTag: `Kiindulópont: ${displayLabel}`,
          text: lastMapPlaces.length
            ? formatLillaKodexCard(`ezeket a közeli helyeket találtam (${itemPart}):`, lastMapPlaces, 'A térképen megnézheted a pontos pontot, és ha kell, elmentheted a Tudásbázisba.', displayLabel)
            : `Lilla (${displayLabel}): Elindítottam a térképes keresést erre: ${itemPart} szaküzlet.\n\nKódex: Ha nem jelenik meg közeli találat, nézd meg a Piac panel külső linkjeit.`,
          styleClass: 'text-cyan-300',
          borderClass: 'border-cyan-500/40',
          channelCitation: 'OpenStreetMap / Overpass / Nominatim',
          showDisclaimer: true
        });
      }
    });
    panelsMarketController.loadMarketInputs();
  });

  runStep(() => {
    mapController = createMapController({
      fetchViaProxyOrDirect: async (url, opts) => {
        const res = await fetch(url, opts);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      },
      dom
    });
    mapController.stopLiveGps();
  });

  runStep(() => {
    channelsController = createChannelsController({
      getKnowledgeBase: () => knowledgeBase,
      getTradeSurveyData: () => panelsMarketController?.getTradeSurveyData?.() || { item: '', city: '', minPrice: '', maxPrice: '' },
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

  runStep(() => mapController?.ensureSalonMap?.());
  setStatus('Kész · GPS tartózkodási hely alap');
}

initApp();
