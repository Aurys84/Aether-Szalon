import {
  LEGACY_ROOM_KEY,
  STARTER_KB_FACTS,
  nowTime,
  openSalonDB,
  idbGetAll,
  idbAddItem,
  idbDeleteItem,
  idbReplaceAllMessages,
  idbClearMessages,
  idbGetMeta,
  idbSetMeta,
  getRawConfig,
  getMemberConfig,
  saveConfig,
  buildExportPayload,
  importSalonBundleFromText
} from './db.js';
import {
  DEFAULT_CITY,
  isCasualChatter,
  fetchViaProxyOrDirect,
  createChannelsController
} from './channels.js';
import { createMapController } from './map.js';
import { MEMBERS, callCompletionAPI, createRoundController } from './round.js';

const MAX_STORED_MESSAGES = 120;

const TOPIC_SUBTOPICS = {
  auto: [
    { value: 'all', label: 'Automata felismerés (minden csatorna)' }
  ],
  jobs: [
    { value: 'hu_jobs', label: 'Magyar állások (város/megye szűrővel)' },
    { value: 'eu_jobs', label: 'EU / Külföldi állások (ország szűrővel)' }
  ],
  trade: [
    { value: 'buy', label: 'Vétel / Keresek (piactér)' },
    { value: 'sell', label: 'Eladás / Kínálok (piactér)' },
    { value: 'swap', label: 'Csere (piactér)' }
  ],
  vehicle: [
    { value: 'all', label: 'Minden jármű-adat (VIN / Modell / Visszahívás)' },
    { value: 'vin', label: 'Alvázszám (VIN) dekódolás' },
    { value: 'recalls', label: 'Gyártói visszahívások (NHTSA)' },
    { value: 'models', label: 'Gyártó / Modell lista' }
  ],
  tech: [
    { value: 'all', label: 'Minden műszaki & kisgép adat' },
    { value: 'small_tools', label: 'Kisgépek & szerszámok (fűrész, fűnyíró, akkus)' },
    { value: 'electronics', label: 'Elektronika, táp & műszaki paraméterek' }
  ],
  geo: [
    { value: 'all', label: 'GPS, Térkép & Útvonal' },
    { value: 'route', label: 'Útvonaltervezés (Google Maps / Waze / OSRM)' },
    { value: 'poi', label: 'Helyi POI / Szaküzlet / Boltok' },
    { value: 'transit', label: 'Vasút & Buszmegállók' }
  ],
  weather: [
    { value: 'current', label: 'Aktuális hőmérséklet, hőérzet & szél' }
  ],
  fx: [
    { value: 'rates', label: 'Devizaárfolyamok (EUR / USD / GBP -> HUF)' }
  ],
  holidays: [
    { value: 'hu_year', label: 'Magyar hivatalos ünnepnapok & munkaszüneti napok' }
  ],
  safety: [
    { value: 'recalls_fda', label: 'Termék- és gyógyszer-biztonsági adatok' }
  ],
  wiki: [
    { value: 'summary', label: 'Wikipédia, Wikidata & Könyv (OpenLibrary)' }
  ],
  local_kb: [
    { value: 'all', label: 'Csak saját mentett tudásbázis' }
  ]
};

const dom = {
  chatFeed: document.getElementById('chat-feed'),
  userInput: document.getElementById('user-input'),
  sendBtn: document.getElementById('send-btn'),
  stopBtn: document.getElementById('stop-btn'),
  clearBtn: document.getElementById('clear-btn'),
  statusLine: document.getElementById('status-line'),
  topicSelect: document.getElementById('topic-select'),
  subtopicSelect: document.getElementById('subtopic-select'),
  jobFilterWrap: document.getElementById('job-filter-wrap'),
  jobFilterInput: document.getElementById('job-filter-input'),

  toggleGeoBtn: document.getElementById('toggle-geo-btn'),
  geoPanel: document.getElementById('geo-panel'),
  geoStatusSub: document.getElementById('geo-status-sub'),
  pinnedCoordLabel: document.getElementById('pinned-coord-label'),
  currentLocBtn: document.getElementById('current-loc-btn'),
  liveGpsBtn: document.getElementById('live-gps-btn'),
  clearPinBtn: document.getElementById('clear-pin-btn'),
  openGmapsLink: document.getElementById('open-gmaps-link'),
  openWazeLink: document.getElementById('open-waze-link'),
  geoSearchInput: document.getElementById('geo-search-input'),
  geoSearchBtn: document.getElementById('geo-search-btn'),
  routeSummaryBar: document.getElementById('route-summary-bar'),
  salonMap: document.getElementById('salon-map'),

  toggleMarketBtn: document.getElementById('toggle-market-btn'),
  marketPanel: document.getElementById('market-panel'),
  marketItemInput: document.getElementById('market-item-input'),
  marketCityInput: document.getElementById('market-city-input'),
  marketMinPriceInput: document.getElementById('market-min-price-input'),
  marketMaxPriceInput: document.getElementById('market-max-price-input'),
  marketApplyBtn: document.getElementById('market-apply-btn'),
  vateraLink: document.getElementById('vatera-link'),
  jofogasLink: document.getElementById('jofogas-link'),
  temuLink: document.getElementById('temu-link'),
  ebayLink: document.getElementById('ebay-link'),

  toggleKbBtn: document.getElementById('toggle-kb-btn'),
  kbPanel: document.getElementById('kb-panel'),
  kbKeywordsInput: document.getElementById('kb-keywords-input'),
  kbFactInput: document.getElementById('kb-fact-input'),
  kbAddBtn: document.getElementById('kb-add-btn'),
  kbList: document.getElementById('kb-list'),

  exportChatBtn: document.getElementById('export-chat-btn'),
  importChatBtn: document.getElementById('import-chat-btn'),
  importFileInput: document.getElementById('import-file-input'),

  toggleSettingsBtn: document.getElementById('toggle-settings-btn'),
  settingsPanel: document.getElementById('settings-panel'),
  endpointInput: document.getElementById('endpoint-input'),
  modelInput: document.getElementById('model-input'),
  apiKeyInput: document.getElementById('api-key-input'),
  maxTokensInput: document.getElementById('max-tokens-input'),
  memberTabs: document.querySelectorAll('.member-tab'),
  memberOverrideLabel: document.getElementById('member-override-label'),
  memberEndpointInput: document.getElementById('member-endpoint-input'),
  memberModelInput: document.getElementById('member-model-input'),
  memberApiKeyInput: document.getElementById('member-api-key-input'),
  clearMemberOverrideBtn: document.getElementById('clear-member-override-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),
  testApiBtn: document.getElementById('test-api-btn'),
  settingsStatus: document.getElementById('settings-status')
};

let dbInstance = null;
let messages = [];
let knowledgeBase = [];
let memorySummary = '';
let activeOverrideMemberId = 'lilla';

const mapController = createMapController({
  fetchViaProxyOrDirect,
  dom
});

function getTradeSurveyData() {
  return {
    item: (dom.marketItemInput?.value || '').trim(),
    city: (dom.marketCityInput?.value || '').trim(),
    minPrice: (dom.marketMinPriceInput?.value || '').trim(),
    maxPrice: (dom.marketMaxPriceInput?.value || '').trim()
  };
}

function buildMarketplaceLinks(overrideItem = '') {
  const s = getTradeSurveyData();
  const q = (overrideItem || s.item || '').trim();
  const city = s.city;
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

  if (dom.vateraLink) dom.vateraLink.href = vateraUrl;
  if (dom.jofogasLink) dom.jofogasLink.href = jofogasUrl;
  if (dom.temuLink) dom.temuLink.href = temuUrl;
  if (dom.ebayLink) dom.ebayLink.href = ebayUrl;

  return { vateraUrl, jofogasUrl, temuUrl, ebayUrl };
}

function formatTradeSurveyText(userText = '', subtopic = 'buy') {
  const s = getTradeSurveyData();
  const mode = subtopic === 'sell' ? 'Eladás' : (subtopic === 'swap' ? 'Csere' : 'Vétel');
  const item = userText.trim() || s.item || 'piactéri keresés';
  const parts = [`[${mode}] ${item}`];
  if (s.city) parts.push(`hely: ${s.city}`);
  if (s.minPrice || s.maxPrice) {
    parts.push(`ár: ${s.minPrice || '0'}–${s.maxPrice || '∞'} Ft`);
  }
  return parts.join(' | ');
}

function openMarketPanel() {
  if (dom.marketPanel?.classList.contains('hidden')) {
    dom.marketPanel.classList.remove('hidden');
  }
}

const channelsController = createChannelsController({
  getKnowledgeBase: () => knowledgeBase,
  getTradeSurveyData,
  buildMarketplaceLinks,
  formatTradeSurveyText,
  openMarketPanel,
  mapController,
  callCompletionAPI,
  getRawConfig
});

function setStatus(text) {
  if (dom.statusLine) dom.statusLine.textContent = text;
}

function setRoundBusy(busy) {
  if (dom.sendBtn) dom.sendBtn.disabled = busy;
  if (dom.stopBtn) dom.stopBtn.classList.toggle('hidden', !busy);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMessageElement(msg) {
  const wrap = document.createElement('div');
  const isUser = msg.role === 'user' || msg.sender === 'Te';
  const borderClass = isUser ? 'border-emerald-500/40 bg-emerald-950/20' : (msg.borderClass || 'border-gray-700 bg-gray-900/70');
  const titleClass = isUser ? 'text-emerald-300' : (msg.styleClass || 'text-gray-200');

  wrap.className = `rounded-xl border ${borderClass} px-3.5 py-2.5 text-sm leading-relaxed`;

  const metaParts = [];
  if (msg.modelTag) metaParts.push(escapeHtml(msg.modelTag));
  if (msg.time) metaParts.push(escapeHtml(msg.time));

  const actionHtml = msg.actionUrl
    ? `<div class="mt-2"><a href="${escapeHtml(msg.actionUrl)}" target="_blank" rel="noopener noreferrer" class="inline-block rounded-lg bg-cyan-700 hover:bg-cyan-600 px-3 py-1 text-xs font-medium text-white">${escapeHtml(msg.actionLabel || 'Megnyitás')}</a></div>`
    : '';

  wrap.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-1">
      <span class="font-semibold ${titleClass}">${escapeHtml(msg.sender || (isUser ? 'Te' : 'Rendszer'))}</span>
      <span class="text-[11px] text-gray-400">${metaParts.join(' · ')}</span>
    </div>
    <div class="whitespace-pre-wrap break-words text-gray-100">${escapeHtml(msg.text || '')}</div>
    ${actionHtml}
  `;
  return wrap;
}

function renderAllMessages() {
  if (!dom.chatFeed) return;
  dom.chatFeed.innerHTML = '';
  for (const m of messages) {
    dom.chatFeed.appendChild(renderMessageElement(m));
  }
  dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
}

async function appendMessage(msg) {
  const fullMsg = {
    time: msg.time || nowTime(),
    ...msg
  };
  messages.push(fullMsg);
  if (messages.length > MAX_STORED_MESSAGES) {
    messages = messages.slice(-MAX_STORED_MESSAGES);
  }
  if (dbInstance) {
    try {
      const id = await idbAddItem(dbInstance, 'messages', fullMsg);
      fullMsg.id = id;
    } catch (_) {
      await idbReplaceAllMessages(dbInstance, messages);
    }
  } else {
    localStorage.setItem(LEGACY_ROOM_KEY, JSON.stringify({ messages, memorySummary }));
  }
  if (dom.chatFeed) {
    dom.chatFeed.appendChild(renderMessageElement(fullMsg));
    dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
  }
}

const roundController = createRoundController({
  getMessages: () => messages,
  getMemorySummary: () => memorySummary,
  setMemorySummary: async (nextSummary) => {
    memorySummary = nextSummary;
    if (dbInstance) {
      await idbSetMeta(dbInstance, 'summary', nextSummary);
    } else {
      localStorage.setItem(LEGACY_ROOM_KEY, JSON.stringify({ messages, memorySummary }));
    }
  },
  appendMessage,
  setRoundBusy,
  setStatus,
  channelsController,
  mapController,
  dom
});

function renderKnowledgeList() {
  if (!dom.kbList) return;
  dom.kbList.innerHTML = '';
  if (!knowledgeBase.length) {
    dom.kbList.innerHTML = '<div class="text-xs text-gray-400">Még nincs mentett bejegyzés a helyi tudásbázisban.</div>';
    return;
  }

  for (const item of knowledgeBase) {
    const row = document.createElement('div');
    row.className = 'flex items-start justify-between gap-2 rounded-lg border border-gray-700 bg-gray-900/80 px-2.5 py-2 text-xs';
    const kwBadges = (item.keywords || []).map(k => `<span class="rounded bg-gray-800 px-1.5 py-0.5 text-[11px] text-amber-300">${escapeHtml(k)}</span>`).join(' ');
    row.innerHTML = `
      <div class="space-y-1">
        <div class="flex flex-wrap gap-1">${kwBadges}</div>
        <div class="text-gray-200">${escapeHtml(item.fact)}</div>
      </div>
      <button type="button" data-kb-id="${escapeHtml(item.id)}" class="kb-del-btn rounded bg-rose-900/70 hover:bg-rose-800 px-2 py-1 text-[11px] text-rose-100 shrink-0">Törlés</button>
    `;
    row.querySelector('.kb-del-btn')?.addEventListener('click', async () => {
      knowledgeBase = knowledgeBase.filter(k => String(k.id) !== String(item.id));
      if (dbInstance && item.id !== undefined) {
        await idbDeleteItem(dbInstance, 'knowledge', item.id);
      }
      renderKnowledgeList();
    });
    dom.kbList.appendChild(row);
  }
}

function populateSubtopics(topicKey, preferredValue = '') {
  if (!dom.subtopicSelect) return;
  const list = TOPIC_SUBTOPICS[topicKey] || TOPIC_SUBTOPICS.auto;
  dom.subtopicSelect.innerHTML = '';
  for (const opt of list) {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    dom.subtopicSelect.appendChild(el);
  }
  if (preferredValue && list.some(o => o.value === preferredValue)) {
    dom.subtopicSelect.value = preferredValue;
  }
  if (dom.jobFilterWrap) {
    dom.jobFilterWrap.classList.toggle('hidden', topicKey !== 'jobs');
  }
}

function loadMemberOverrideForm(memberId) {
  activeOverrideMemberId = memberId || 'lilla';
  const cfg = getRawConfig();
  const ov = cfg.members?.[activeOverrideMemberId] || {};
  const memberObj = MEMBERS.find(m => m.id === activeOverrideMemberId);

  if (dom.memberOverrideLabel) {
    dom.memberOverrideLabel.textContent = `${memberObj?.name || activeOverrideMemberId} egyedi beállítása (üresen hagyva az alapértelmezettet használja)`;
  }
  if (dom.memberEndpointInput) dom.memberEndpointInput.value = ov.endpoint || '';
  if (dom.memberModelInput) dom.memberModelInput.value = ov.model || '';
  if (dom.memberApiKeyInput) dom.memberApiKeyInput.value = ov.apiKey || '';

  dom.memberTabs?.forEach(btn => {
    const active = btn.getAttribute('data-member') === activeOverrideMemberId;
    btn.classList.toggle('bg-cyan-700', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('bg-gray-800', !active);
    btn.classList.toggle('text-gray-300', !active);
  });
}

function loadSettingsForm() {
  const cfg = getRawConfig();
  if (dom.endpointInput) dom.endpointInput.value = cfg.endpoint || '';
  if (dom.modelInput) dom.modelInput.value = cfg.model || '';
  if (dom.apiKeyInput) dom.apiKeyInput.value = cfg.apiKey || '';
  if (dom.maxTokensInput) dom.maxTokensInput.value = cfg.maxTokens || 768;
  loadMemberOverrideForm(activeOverrideMemberId);
}

function handleSaveSettings() {
  const current = getRawConfig();
  const membersMap = { ...(current.members || {}) };
  const mEp = (dom.memberEndpointInput?.value || '').trim();
  const mMod = (dom.memberModelInput?.value || '').trim();
  const mKey = (dom.memberApiKeyInput?.value || '').trim();

  if (mEp || mMod || mKey) {
    membersMap[activeOverrideMemberId] = { endpoint: mEp, model: mMod, apiKey: mKey };
  } else {
    delete membersMap[activeOverrideMemberId];
  }

  const nextCfg = {
    endpoint: (dom.endpointInput?.value || '').trim(),
    model: (dom.modelInput?.value || '').trim(),
    apiKey: (dom.apiKeyInput?.value || '').trim(),
    maxTokens: Number(dom.maxTokensInput?.value) || 768,
    members: membersMap
  };

  saveConfig(nextCfg);
  if (dom.settingsStatus) {
    dom.settingsStatus.textContent = 'Beállítások mentve a böngészőben.';
  }
}

async function handleTestApi() {
  handleSaveSettings();
  const cfg = getMemberConfig(activeOverrideMemberId, MEMBERS);
  if (!cfg.apiKey) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = 'Adj meg előbb egy API-kulcsot a teszteléshez.';
    return;
  }
  if (dom.settingsStatus) dom.settingsStatus.textContent = 'API kapcsolat tesztelése...';
  try {
    const out = await callCompletionAPI(cfg, 0.2, 'Válaszolj egyetlen rövid magyar szóval: OK.', 'Teszt', 32);
    if (dom.settingsStatus) dom.settingsStatus.textContent = `Kapcsolat OK (${cfg.model}): ${out}`;
  } catch (err) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = `API hiba: ${err.message}`;
  }
}

async function handleSendMessage() {
  const rawText = (dom.userInput?.value || '').trim();
  const selectedTopic = dom.topicSelect?.value || 'auto';
  if (!rawText && selectedTopic !== 'trade') return;

  const displayText = rawText || formatTradeSurveyText('', dom.subtopicSelect?.value || 'buy');
  if (dom.userInput) {
    dom.userInput.value = '';
    dom.userInput.style.height = 'auto';
  }

  await appendMessage({
    role: 'user',
    sender: 'Te',
    text: displayText
  });

  if (selectedTopic === 'auto' && isCasualChatter(displayText)) {
    const pinned = mapController.getPinnedCoords();
    if (!pinned) {
      mapController.clearPoiMarkers();
    }
  }

  await roundController.runRound(displayText);
}

function handleExportBundle() {
  const payload = buildExportPayload({
    memorySummary,
    knowledgeBase,
    messages
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `aether-szalon-mentes-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  setStatus('Beszélgetés és tudásbázis exportálva.');
}

async function handleImportFile(e) {
  const file = e.target?.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const res = await importSalonBundleFromText(text, dbInstance);
    messages = res.messages.slice(-MAX_STORED_MESSAGES);
    knowledgeBase = res.knowledgeBase;
    memorySummary = res.memorySummary;
    renderAllMessages();
    renderKnowledgeList();
    setStatus('Mentés sikeresen importálva.');
  } catch (err) {
    setStatus(`Import hiba: ${err.message}`);
  } finally {
    e.target.value = '';
  }
}

function bindEvents() {
  dom.sendBtn?.addEventListener('click', handleSendMessage);
  dom.stopBtn?.addEventListener('click', () => roundController.stopRound());

  dom.userInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  });

  dom.clearBtn?.addEventListener('click', async () => {
    roundController.stopRound();
    if (dbInstance) await idbClearMessages(dbInstance);
    messages = [];
    renderAllMessages();
    setStatus('Üzenetelőzmény törölve.');
  });

  dom.topicSelect?.addEventListener('change', () => {
    populateSubtopics(dom.topicSelect.value);
    if (dom.topicSelect.value === 'trade') {
      buildMarketplaceLinks();
      openMarketPanel();
    }
  });

  dom.subtopicSelect?.addEventListener('change', () => {
    if (dom.topicSelect?.value === 'jobs' && dom.jobFilterInput) {
      dom.jobFilterInput.placeholder = dom.subtopicSelect.value === 'eu_jobs'
        ? 'Ország (pl. Ausztria, Németország, Hollandia)...'
        : 'Város vagy megye (pl. Szombathely, Sárvár, Vas)...';
    }
  });

  dom.toggleGeoBtn?.addEventListener('click', () => {
    dom.geoPanel?.classList.toggle('hidden');
    if (!dom.geoPanel?.classList.contains('hidden')) {
      mapController.ensureSalonMap();
      setTimeout(() => mapController.getMapInstance()?.invalidateSize(), 100);
    }
  });

  dom.currentLocBtn?.addEventListener('click', async () => {
    await mapController.switchToCurrentLocation();
  });

  dom.liveGpsBtn?.addEventListener('click', () => {
    if (mapController.isLiveGpsActive()) {
      mapController.stopLiveGps();
      return;
    }
    mapController.startLiveGps();
  });

  dom.clearPinBtn?.addEventListener('click', () => {
    mapController.clearPin();
    mapController.clearPoiMarkers();
  });

  dom.geoSearchBtn?.addEventListener('click', async () => {
    const q = (dom.geoSearchInput?.value || '').trim();
    if (!q) return;
    const hit = await mapController.geocodePlaceHungary(q);
    if (hit) {
      await mapController.setMapPin(hit.lat, hit.lon, hit.label, true, true);
      setStatus(`Célpont beállítva: ${hit.label}`);
    } else {
      setStatus('Nem találtam ilyen címet a térképen.');
    }
  });

  dom.toggleMarketBtn?.addEventListener('click', () => {
    buildMarketplaceLinks();
    dom.marketPanel?.classList.toggle('hidden');
  });
  dom.marketApplyBtn?.addEventListener('click', () => {
    buildMarketplaceLinks();
    setStatus('Piactéri szűrők frissítve.');
  });
  [dom.marketItemInput, dom.marketCityInput, dom.marketMinPriceInput, dom.marketMaxPriceInput].forEach(inp => {
    inp?.addEventListener('input', () => buildMarketplaceLinks());
  });

  dom.toggleKbBtn?.addEventListener('click', () => {
    dom.kbPanel?.classList.toggle('hidden');
  });

  dom.kbAddBtn?.addEventListener('click', async () => {
    const kwRaw = (dom.kbKeywordsInput?.value || '').trim();
    const fact = (dom.kbFactInput?.value || '').trim();
    if (!fact) return;
    const keywords = kwRaw
      ? kwRaw.split(/[,;]+/).map(s => s.trim()).filter(Boolean)
      : fact.split(/\s+/).slice(0, 3);

    const entry = { keywords, fact };
    if (dbInstance) {
      const id = await idbAddItem(dbInstance, 'knowledge', entry);
      entry.id = id;
    } else {
      entry.id = Date.now();
    }
    knowledgeBase.push(entry);
    if (dom.kbKeywordsInput) dom.kbKeywordsInput.value = '';
    if (dom.kbFactInput) dom.kbFactInput.value = '';
    renderKnowledgeList();
    setStatus('Új bejegyzés mentve a helyi tudásbázisba.');
  });

  dom.exportChatBtn?.addEventListener('click', handleExportBundle);
  dom.importChatBtn?.addEventListener('click', () => dom.importFileInput?.click());
  dom.importFileInput?.addEventListener('change', handleImportFile);

  dom.toggleSettingsBtn?.addEventListener('click', () => {
    loadSettingsForm();
    dom.settingsPanel?.classList.toggle('hidden');
  });
  dom.memberTabs?.forEach(tab => {
    tab.addEventListener('click', () => loadMemberOverrideForm(tab.getAttribute('data-member') || 'lilla'));
  });
  dom.clearMemberOverrideBtn?.addEventListener('click', () => {
    if (dom.memberEndpointInput) dom.memberEndpointInput.value = '';
    if (dom.memberModelInput) dom.memberModelInput.value = '';
    if (dom.memberApiKeyInput) dom.memberApiKeyInput.value = '';
  });
  dom.saveSettingsBtn?.addEventListener('click', handleSaveSettings);
  dom.testApiBtn?.addEventListener('click', handleTestApi);
}

async function initApp() {
  populateSubtopics(dom.topicSelect?.value || 'auto');
  buildMarketplaceLinks();
  bindEvents();
  setStatus(`Betöltés · Alapértelmezett város: ${DEFAULT_CITY}`);

  try {
    dbInstance = await openSalonDB();
    messages = (await idbGetAll(dbInstance, 'messages')).slice(-MAX_STORED_MESSAGES);
    knowledgeBase = await idbGetAll(dbInstance, 'knowledge');
    if (!knowledgeBase.length) {
      for (const starter of STARTER_KB_FACTS) {
        const id = await idbAddItem(dbInstance, 'knowledge', starter);
        knowledgeBase.push({ ...starter, id });
      }
    }
    memorySummary = (await idbGetMeta(dbInstance, 'summary')) || '';
  } catch (_) {
    try {
      const raw = localStorage.getItem(LEGACY_ROOM_KEY);
      const fallback = raw ? JSON.parse(raw) : {};
      messages = Array.isArray(fallback?.messages) ? fallback.messages.slice(-MAX_STORED_MESSAGES) : [];
      memorySummary = typeof fallback?.memorySummary === 'string' ? fallback.memorySummary : '';
    } catch (__) {
      messages = [];
    }
    if (!knowledgeBase.length) {
      knowledgeBase = STARTER_KB_FACTS.map((s, idx) => ({ ...s, id: idx + 1 }));
    }
  }

  renderAllMessages();
  renderKnowledgeList();
  loadSettingsForm();
  setStatus(`Kész · Alapértelmezett város: ${DEFAULT_CITY}`);
}

initApp();
