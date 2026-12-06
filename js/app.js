import {
  DEFAULT_CITY,
  formatTradeSurveyText,
  createChannelsController
} from './channels.js';
import { createMapController } from './map.js';
import { createRoundController } from './round.js';
import { safeTrim, sanitizeCityName } from './location-filter.js';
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
  model: 'openai/gpt-oss-120b',
  maxTokens: 768,
  apiKey: '',
  overrides: {
    lilla: { endpoint: '', model: '', apiKey: '' },
    kodex: { endpoint: '', model: '', apiKey: '' }
  }
};

const DEFAULT_ANCHOR = {
  lat: 47.26843,
  lon: 16.63565,
  city: 'Szombathely',
  label: 'GPS helyadat'
};

const WAZE_LIVE_MAP_URL = 'https://www.waze.com/hu/live-map';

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

  companyPanel: document.getElementById('company-panel'),
  companySectorInput: document.getElementById('company-sector-input'),
  companySearchBtn: document.getElementById('company-search-btn'),
  companyStatusLine: document.getElementById('company-status-line'),
  companyResultsList: document.getElementById('company-results-list'),

  geoPanel: document.getElementById('geo-panel'),
  currentLocBtn: document.getElementById('current-loc-btn'),
  liveGpsBtn: document.getElementById('live-gps-btn'),
  clearPinBtn: document.getElementById('clear-pin-btn'),
  openGmapsLink: document.getElementById('open-gmaps-link'),
  openWazeLink: document.getElementById('open-waze-link'),
  openWazeLiveLink: document.getElementById('open-waze-live-link'),
  geoSearchInput: document.getElementById('geo-search-input'),
  geoSearchBtn: document.getElementById('geo-search-btn'),
  geoStatusSub: document.getElementById('geo-status-sub'),
  pinnedCoordLabel: document.getElementById('pinned-coord-label'),
  routeSummaryBar: document.getElementById('route-summary-bar'),
  salonMap: document.getElementById('salon-map'),

  marketPanel: document.getElementById('market-panel'),
  marketItemInput: document.getElementById('market-item-input'),
  marketApplyBtn: document.getElementById('market-apply-btn'),
  vateraLink: document.getElementById('vatera-link'),
  jofogasLink: document.getElementById('jofogas-link'),
  temuLink: document.getElementById('temu-link'),
  ebayLink: document.getElementById('ebay-link'),
  arukeresoLink: document.getElementById('arukereso-link'),
  youtubeLink: document.getElementById('youtube-link'),
  videaLink: document.getElementById('videa-link'),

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
        active: raw.active === true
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
        label: safeTrim(raw.label) || `${state.lat.toFixed(5)}, ${state.lon.toFixed(5)}`,
        active: state.active === true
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

let activeGpsState = loadSavedGpsState();
let isLiveGpsWatching = false;
let selectedDestination = { label: '', lat: null, lon: null };
let preferredNavProvider = 'gmaps';
let routeLayer = null;
let clickCopyBarEl = null;

let mapController = null;
let channelsController = null;
let roundController = null;
let panelsMarketController = null;

async function copyAddressToClipboard(text) {
  const clean = safeTrim(text);
  if (!clean) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch (_) {}

  try {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

function ensureClickCopyBar() {
  if (!dom.geoPanel || !dom.geoSearchInput) return null;
  if (clickCopyBarEl && clickCopyBarEl.isConnected) return clickCopyBarEl;

  const existing = document.getElementById('waze-click-copy-bar');
  if (existing) {
    clickCopyBarEl = existing;
    return clickCopyBarEl;
  }

  const bar = document.createElement('button');
  bar.id = 'waze-click-copy-bar';
  bar.type = 'button';
  bar.className =
    'w-full text-left text-xs bg-sky-950/70 hover:bg-sky-900/75 text-sky-200 border border-sky-700/60 rounded-xl px-3 py-2 transition cursor-pointer select-text';
  bar.textContent = 'Kattints ide a cél másolásához (vagy jobb klikk / Ctrl+C)';

  bar.addEventListener('click', async () => {
    const target = safeTrim(dom.geoSearchInput?.value) || safeTrim(selectedDestination.label);
    if (!target) {
      bar.textContent = 'Előbb írd be a célcímet a keresősávba, majd kattints ide a másoláshoz.';
      return;
    }
    const ok = await copyAddressToClipboard(target);
    bar.textContent = ok
      ? `Másolva vágólapra: ${target} — a Waze-ben illeszd be (Ctrl+V)`
      : `Cél: ${target} — jelöld ki (jobb klikk / Ctrl+C) és illeszd be a Waze-ben.`;
    if (dom.geoStatusSub && ok) {
      dom.geoStatusSub.textContent = `Cím másolva vágólapra: ${target}`;
    }
  });

  dom.geoSearchInput.insertAdjacentElement('afterend', bar);
  clickCopyBarEl = bar;
  return clickCopyBarEl;
}

function updateClickCopyBarText() {
  const bar = ensureClickCopyBar();
  if (!bar) return;
  const target = safeTrim(dom.geoSearchInput?.value) || safeTrim(selectedDestination.label);
  bar.textContent = target
    ? `Kattints ide a cél másolásához (vagy jobb klikk / Ctrl+C): ${target}`
    : 'Kattints ide a cél másolásához (vagy jobb klikk / Ctrl+C)';
}

function cleanOutdatedGeoHints() {
  if (dom.geoSearchBtn) dom.geoSearchBtn.remove();
  if (dom.clearPinBtn) dom.clearPinBtn.remove();

  if (!dom.geoPanel) return;
  const candidates = dom.geoPanel.querySelectorAll('div, p, span, section');
  for (const el of candidates) {
    if (el.id === 'waze-click-copy-bar') continue;
    const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const isHintBanner =
      /írd be a címet így\s*:\s*település, utca név, házszám/i.test(raw) ||
      /ha az adott házszám nincs benne a térképadatban/i.test(raw) ||
      /utcát jelöli ki, és jelzi, ha a házszám nem volt külön pontosítható/i.test(raw);

    if (isHintBanner && !el.contains(dom.geoSearchInput) && !el.contains(dom.openGmapsLink) && !el.contains(dom.openWazeLink)) {
      el.remove();
    }
  }
}

function setLiveGpsButtonState(isOn) {
  isLiveGpsWatching = Boolean(isOn);
  activeGpsState.active = isLiveGpsWatching;
  if (dom.liveGpsBtn) {
    dom.liveGpsBtn.textContent = isLiveGpsWatching ? 'Élő GPS: BE' : 'Élő GPS: KI';
    dom.liveGpsBtn.classList.toggle('bg-emerald-600', isLiveGpsWatching);
    dom.liveGpsBtn.classList.toggle('bg-emerald-800', !isLiveGpsWatching);
  }
}

function setActiveGpsAndLock(lat, lon, city = '', label = '', keepWatchFlag = isLiveGpsWatching) {
  if (typeof lat !== 'number' || typeof lon !== 'number' || Number.isNaN(lat) || Number.isNaN(lon)) return;
  const cleanCity = sanitizeCityName(city);
  const cleanLabel = safeTrim(label) || cleanCity || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  activeGpsState = { lat, lon, city: cleanCity, label: cleanLabel, active: Boolean(keepWatchFlag) };
  persistGpsState(activeGpsState);
  if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = cleanLabel;
}

function fetchWithTimeout(url, opts = {}, ms = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...opts, signal: controller.signal })
    .finally(() => clearTimeout(timer));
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

function syncDestinationFromInput() {
  const q = safeTrim(dom.geoSearchInput?.value);
  selectedDestination = { label: q, lat: null, lon: null };
  updateExternalNavLinks(q, null, null);
  updateClickCopyBarText();
  if (q && dom.pinnedCoordLabel) {
    dom.pinnedCoordLabel.textContent = q;
  }
  if (q && dom.geoStatusSub) {
    dom.geoStatusSub.textContent = `Célpont: ${q}`;
  }
}

async function copyTextToGeoSearch(placeText) {
  const clean = safeTrim(placeText);
  if (!clean) return;
  if (dom.geoSearchInput) dom.geoSearchInput.value = clean;
  selectedDestination = { label: clean, lat: null, lon: null };
  updateExternalNavLinks(clean, null, null);
  updateClickCopyBarText();
  if (dom.pinnedCoordLabel) dom.pinnedCoordLabel.textContent = clean;
  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Célpontba másolva: ${clean}`;
  setStatus(`Célpont frissítve: ${clean}`);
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

  const fallbackCity = sanitizeCityName(DEFAULT_CITY) || DEFAULT_ANCHOR.city;
  return {
    city: fallbackCity,
    queryCity: fallbackCity,
    displayLabel: DEFAULT_ANCHOR.label,
    source: 'anchor',
    coordsText: `${DEFAULT_ANCHOR.lat.toFixed(5)}, ${DEFAULT_ANCHOR.lon.toFixed(5)}`,
    lat: DEFAULT_ANCHOR.lat,
    lon: DEFAULT_ANCHOR.lon
  };
}

function setStatus(text) {
  if (dom.statusLine) dom.statusLine.textContent = safeTrim(text);
}

function resizeUserInput() {
  if (!dom.userInput) return;
  dom.userInput.style.height = 'auto';
  const maxHeight = 140;
  const nextHeight = Math.min(dom.userInput.scrollHeight, maxHeight);
  dom.userInput.style.height = `${nextHeight}px`;
  dom.userInput.style.overflowY = dom.userInput.scrollHeight > maxHeight ? 'auto' : 'hidden';
}

function setRoundBusy(busy) {
  isRoundBusy = busy;
  if (dom.sendBtn) dom.sendBtn.classList.toggle('hidden', busy);
  if (dom.stopBtn) dom.stopBtn.classList.toggle('hidden', !busy);
  if (dom.userInput) dom.userInput.disabled = busy;
}

function buildWazeAndroidUrl(queryTarget) {
  if (!queryTarget) return 'https://waze.com/ul';
  return `https://waze.com/ul?q=${encodeURIComponent(queryTarget)}&navigate=yes`;
}

function buildWazePcLiveUrl() {
  return WAZE_LIVE_MAP_URL;
}

function buildWazeUrl(queryTarget) {
  return buildWazeAndroidUrl(queryTarget);
}

function buildGmapsUrl(queryTarget) {
  if (!queryTarget) return 'https://www.google.com/maps';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(queryTarget)}&travelmode=driving`;
}

function updateExternalNavLinks(destLabel, lat, lon) {
  const cleanLabel = safeTrim(destLabel);
  const hasCoords = typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat) && !Number.isNaN(lon);
  const queryTarget = cleanLabel || (hasCoords ? `${lat.toFixed(6)},${lon.toFixed(6)}` : '');

  if (dom.openGmapsLink) {
    dom.openGmapsLink.href = buildGmapsUrl(queryTarget);
  }
  if (dom.openWazeLink) {
    dom.openWazeLink.href = buildWazeAndroidUrl(queryTarget);
  }
  if (dom.openWazeLiveLink) {
    dom.openWazeLiveLink.href = buildWazePcLiveUrl();
  }
}

async function openDestinationViaLink(provider = preferredNavProvider) {
  const rawInput = safeTrim(dom.geoSearchInput?.value);
  const targetLabel = rawInput || safeTrim(selectedDestination.label) || safeTrim(dom.pinnedCoordLabel?.textContent);
  preferredNavProvider = provider === 'waze' ? 'waze' : 'gmaps';

  if (preferredNavProvider === 'waze') {
    updateExternalNavLinks(targetLabel, null, null);
    if (targetLabel && !/nincs rögzített pont/i.test(targetLabel)) {
      await copyAddressToClipboard(targetLabel);
    }
    window.open(buildWazeAndroidUrl(targetLabel), '_blank', 'noopener,noreferrer');
    return;
  }

  if (!targetLabel || /nincs rögzített pont/i.test(targetLabel)) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'Írd be a címet a keresősávba, majd válaszd a Google Maps vagy Waze gombot.';
    return;
  }

  selectedDestination = { label: targetLabel, lat: null, lon: null };
  updateExternalNavLinks(targetLabel, null, null);
  window.open(buildGmapsUrl(targetLabel), '_blank', 'noopener,noreferrer');
}

async function handleLeadThere() {
  await openDestinationViaLink(preferredNavProvider);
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

async function autoLocateDeviceGps(silent = false) {
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
  }

  if (!('geolocation' in navigator)) return false;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);
        const placeLabel = activeGpsState.label || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        setActiveGpsAndLock(lat, lon, activeGpsState.city, placeLabel, isLiveGpsWatching);
        renderImmediateGpsDisplay(lat, lon, acc, placeLabel);
        resolve(true);
      },
      async () => {
        if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
          renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
          resolve(true);
          return;
        }
        if (!silent && dom.geoStatusSub) {
          dom.geoStatusSub.textContent = 'GPS nem elérhető — írd be a címet a keresősávba.';
        }
        resolve(false);
      },
      { enableHighAccuracy: false, timeout: 3000, maximumAge: 300000 }
    );
  });
}

async function handleGeoPanelOpen() {
  cleanOutdatedGeoHints();
  ensureClickCopyBar();
  syncDestinationFromInput();
  if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
    renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
  }
  await autoLocateDeviceGps(false);
}

function handleKbQuickSearch() {
  const q = safeTrim(dom.companySectorInput?.value).toLowerCase();
  if (!dom.companyResultsList) return;
  dom.companyResultsList.innerHTML = '';

  if (!q) {
    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = 'Írj be kulcsszót a tudásbázisban való kereséshez, vagy nyisd meg a JóSzaki / Arany Oldalak oldalakat.';
    }
    return;
  }

  const hits = knowledgeBase.filter(item => {
    const hay = `${(item.keywords || []).join(' ')} ${item.fact || ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (!hits.length) {
    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = `Nincs találat a tudásbázisban erre: „${q}”.`;
    }
    return;
  }

  if (dom.companyStatusLine) {
    dom.companyStatusLine.textContent = `${hits.length} találat a tudásbázisban:`;
  }

  const frag = document.createDocumentFragment();
  for (const h of hits.slice(0, 8)) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 text-xs bg-gray-800/85 border border-gray-700 rounded-lg px-2.5 py-2';

    const txt = document.createElement('div');
    txt.className = 'text-gray-200 truncate';
    txt.textContent = h.fact;

    const toGeoBtn = document.createElement('button');
    toGeoBtn.type = 'button';
    toGeoBtn.className = 'text-[11px] bg-sky-700 hover:bg-sky-600 text-white px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
    toGeoBtn.textContent = 'Célpontba';
    toGeoBtn.addEventListener('click', async () => {
      await copyTextToGeoSearch(h.fact);
      await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
    });

    row.appendChild(txt);
    row.appendChild(toGeoBtn);
    frag.appendChild(row);
  }
  dom.companyResultsList.appendChild(frag);
}

function scrollChatToBottom() {
  if (!dom.chatFeed) return;
  requestAnimationFrame(() => {
    dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
  });
}

function appendInlineBoldText(container, text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = document.createElement('strong');
      strong.className = 'font-semibold text-white';
      strong.textContent = part.slice(2, -2);
      container.appendChild(strong);
    } else {
      container.appendChild(document.createTextNode(part));
    }
  }
}

function renderFormattedMessageBody(container, rawText) {
  const clean = safeTrim(rawText);
  if (!clean) return;

  const lines = clean.split(/\r?\n/);
  let currentList = null;

  const flushList = () => {
    if (currentList) {
      container.appendChild(currentList);
      currentList = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList) {
        currentList = document.createElement('ul');
        currentList.className = 'list-disc pl-5 space-y-1 text-sm text-gray-100';
      }
      const li = document.createElement('li');
      appendInlineBoldText(li, bulletMatch[1]);
      currentList.appendChild(li);
      continue;
    }

    flushList();
    const p = document.createElement('p');
    p.className = 'text-sm text-gray-100 leading-relaxed';
    appendInlineBoldText(p, line);
    container.appendChild(p);
  }

  flushList();
}

function looksLikeAddressOrPlace(text) {
  const t = safeTrim(text);
  if (!t || t.length > 160) return false;
  return /\b(utca|út|tér|útja|u\.|krt\.|körút|sétány|köz|szombathely|sárvár|meggyeskovácsi|budapest|cím|célpont)\b/i.test(t);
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
  body.className = 'space-y-1.5';
  renderFormattedMessageBody(body, msg.text);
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

  const trimmedText = safeTrim(msg.text);
  if (trimmedText && msg.sender !== 'Te') {
    const compactFact = trimmedText.replace(/\s+/g, ' ').slice(0, 260);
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

    if (looksLikeAddressOrPlace(compactFact)) {
      const copyGeoBtn = document.createElement('button');
      copyGeoBtn.type = 'button';
      copyGeoBtn.className = 'text-xs bg-sky-800 hover:bg-sky-700 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer';
      copyGeoBtn.textContent = 'Célpontba másol';
      copyGeoBtn.addEventListener('click', async () => {
        await copyTextToGeoSearch(compactFact);
        await panelsMarketController?.togglePanel?.(dom.geoPanel, true);
      });
      actionRow.appendChild(copyGeoBtn);
    }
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
      : '<div class="text-xs text-gray-400">A saját tudásbázis jelenleg üres.</div>';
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
    toGeoBtn.textContent = 'Célpontba';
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
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Nincs API-kulcs megadva.';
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

async function triggerUserPrompt(textToSend, options = {}) {
  const cleaned = safeTrim(textToSend);
  if (!cleaned || isRoundBusy) return;

  panelsMarketController?.closeTopDrawers?.();

  await appendMessage({ sender: 'Te', text: cleaned, styleClass: 'text-emerald-300', borderClass: 'border-emerald-500/30' });

  if (dom.userInput && !options.keepInput) {
    dom.userInput.value = '';
    resizeUserInput();
  }

  const loc = getEffectiveLocationContext();
  const locLine = loc.coordsText ? `Helyadat: ${loc.displayLabel} (${loc.coordsText}).` : `Helyadat: ${loc.displayLabel}.`;
  await roundController.runRound(`${cleaned}\n[${locLine}]`);
  scrollChatToBottom();
}

function wireGroupMenus() {
  const groupBtns = document.querySelectorAll('[data-group-toggle]');
  const groupBars = document.querySelectorAll('[data-group-bar]');

  for (const btn of groupBtns) {
    btn.addEventListener('click', () => {
      const targetKey = btn.dataset.groupToggle;
      for (const bar of groupBars) {
        if (bar.dataset.groupBar === targetKey) {
          bar.classList.toggle('hidden');
        } else {
          bar.classList.add('hidden');
        }
      }
    });
  }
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
    wireGroupMenus();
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
  bindSafe(dom.openGmapsLink, 'click', () => {
    preferredNavProvider = 'gmaps';
    syncDestinationFromInput();
  });
  bindSafe(dom.openWazeLink, 'click', async () => {
    preferredNavProvider = 'waze';
    syncDestinationFromInput();
    const targetLabel = safeTrim(dom.geoSearchInput?.value) || safeTrim(selectedDestination.label);
    if (targetLabel) {
      await copyAddressToClipboard(targetLabel);
    }
  });
  bindSafe(dom.openWazeLiveLink, 'click', async () => {
    syncDestinationFromInput();
    const targetLabel = safeTrim(dom.geoSearchInput?.value) || safeTrim(selectedDestination.label);
    if (targetLabel) {
      await copyAddressToClipboard(targetLabel);
    }
  });
  bindSafe(dom.toggleMarketBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.marketPanel));
  bindSafe(dom.toggleKbBtn, 'click', () => panelsMarketController?.togglePanel?.(dom.kbPanel));
  bindSafe(dom.toggleSettingsBtn, 'click', () => {
    syncSettingsForm();
    panelsMarketController?.togglePanel?.(dom.settingsPanel);
  });

  bindSafe(dom.companySearchBtn, 'click', handleKbQuickSearch);
  bindSafe(dom.companySectorInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleKbQuickSearch();
    }
  });

  bindSafe(dom.currentLocBtn, 'click', () => autoLocateDeviceGps(false));
  bindSafe(dom.liveGpsBtn, 'click', async () => {
    if (!mapController) return;
    if (isLiveGpsWatching) {
      setLiveGpsButtonState(false);
      persistGpsState(activeGpsState);
      mapController.stopLiveGps?.();
    } else {
      setLiveGpsButtonState(true);
      persistGpsState(activeGpsState);
      mapController.startLiveGps?.();
      await autoLocateDeviceGps(false);
    }
  });
  bindSafe(dom.clearPinBtn, 'click', () => {
    setLiveGpsButtonState(false);
    activeGpsState = { lat: null, lon: null, city: '', label: '', active: false };
    persistGpsState(null);
    selectedDestination = { label: '', lat: null, lon: null };
    if (routeLayer && mapController?.getMapInstance?.()) {
      mapController.getMapInstance().removeLayer(routeLayer);
      routeLayer = null;
    }
    if (dom.routeSummaryBar) {
      dom.routeSummaryBar.classList.add('hidden');
      dom.routeSummaryBar.textContent = '';
    }
    updateExternalNavLinks('', null, null);
    updateClickCopyBarText();
    mapController?.clearPin?.();
    mapController?.clearPoiMarkers?.();
    setStatus('Pont törölve · GPS tartózkodási hely alap');
  });
  bindSafe(dom.geoSearchInput, 'input', () => syncDestinationFromInput());
  bindSafe(dom.geoSearchInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      openDestinationViaLink(preferredNavProvider);
    }
  });

  bindSafe(dom.marketItemInput, 'input', () => panelsMarketController?.refreshMarketLinks?.());
  bindSafe(dom.marketApplyBtn, 'click', () => panelsMarketController?.applyMarketFilters?.());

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
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Egyéni felülírás törlése kész.';
  });

  bindSafe(dom.saveSettingsBtn, 'click', () => {
    readSettingsFromForm();
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Beállítások elmentve.';
  });

  bindSafe(dom.testApiBtn, 'click', runApiTest);
  bindSafe(dom.sendBtn, 'click', () => triggerUserPrompt(dom.userInput?.value || ''));
  bindSafe(dom.userInput, 'input', resizeUserInput);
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

  bindSafe(dom.exportChatBtn, 'click', async () => {
    const payloadText = JSON.stringify(
      { exportedAt: new Date().toISOString(), messages, memorySummary, knowledgeBase },
      null,
      2
    );
    const fileName = `aether-szalon-export-${new Date().toISOString().slice(0, 10)}.json`;

    try {
      const blob = new Blob([payloadText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Export elindítva: ${fileName}`);
    } catch (_) {
      const copied = await copyAddressToClipboard(payloadText);
      setStatus(
        copied
          ? 'A letöltést a környezet blokkolta — a JSON export vágólapra másolva.'
          : 'A letöltés nem indítható ebben a környezetben; próbáld a böngészőben.'
      );
    }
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

  resizeUserInput();
}

function initApp() {
  const runStep = (fn) => {
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
  };

  runStep(renderKbList);
  runStep(syncSettingsForm);
  runStep(renderAllMessages);

  runStep(() => {
    panelsMarketController = createPanelsMarketController({
      dom,
      storageKey: STORAGE_KEYS.market,
      getEffectiveLocationContext,
      getSubtopicValue: () => 'buy',
      onAfterMarketApply: async ({ itemText, formatted }) => {
        setStatus(`Piaci linkek frissítve · ${itemText || 'Alap'}`);
        if (itemText) {
          await appendMessage({
            sender: 'Piac · Lilla & Kódex',
            modelTag: `Tárgy: ${itemText}`,
            text: formatted,
            styleClass: 'text-amber-300',
            borderClass: 'border-amber-500/40',
            channelCitation: 'Vatera / Jófogás / Temu / eBay keresőlinkek',
            showDisclaimer: true
          });
        }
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
    cleanOutdatedGeoHints();
    ensureClickCopyBar();
    syncDestinationFromInput();
    if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
      renderImmediateGpsDisplay(activeGpsState.lat, activeGpsState.lon, null, activeGpsState.label);
    } else {
      autoLocateDeviceGps(true);
    }
  });
  setStatus('Kész · Linkes célpont mód aktív');
}

initApp();
