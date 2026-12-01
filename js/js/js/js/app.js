import {
  LEGACY_ROOM_KEY,
  nowTime,
  openSalonDB,
  idbGetAll,
  idbAddItem,
  idbDeleteItem,
  idbReplaceAllMessages,
  idbReplaceAllKnowledge,
  idbClearMessages,
  idbGetMeta,
  idbSetMeta,
  getRawConfig,
  getMemberConfig,
  saveConfig,
  buildExportPayload,
  importSalonBundleFromText,
  STARTER_KB_FACTS
} from './db.js';
import { createMapController, GMAPS_URL, WAZE_URL } from './map.js';
import { DEFAULT_CITY, createChannelsController, fetchViaProxyOrDirect } from './channels.js';
import { MEMBERS, callCompletionAPI, createRoundController } from './round.js';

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
  currentLocBtn: document.getElementById('current-loc-btn'),
  liveGpsBtn: document.getElementById('live-gps-btn'),
  clearPinBtn: document.getElementById('clear-pin-btn'),
  geoStatusSub: document.getElementById('geo-status-sub'),
  pinnedCoordLabel: document.getElementById('pinned-coord-label'),
  openGmapsLink: document.getElementById('open-gmaps-link'),
  openWazeLink: document.getElementById('open-waze-link'),
  routeSummaryBar: document.getElementById('route-summary-bar'),

  toggleMarketBtn: document.getElementById('toggle-market-btn'),
  marketPanel: document.getElementById('market-panel'),
  marketItemInput: document.getElementById('market-item-input'),
  marketCityInput: document.getElementById('market-city-input'),
  marketMinPriceInput: document.getElementById('market-min-price-input'),
  marketMaxPriceInput: document.getElementById('market-max-price-input'),
  marketApplyBtn: document.getElementById('market-apply-btn'),
  linkVatera: document.getElementById('link-vatera'),
  linkJofogas: document.getElementById('link-jofogas'),
  linkTemu: document.getElementById('link-temu'),
  linkEbay: document.getElementById('link-ebay'),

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
  maxTokensInput: document.getElementById('max-tokens-input'),
  apiKeyInput: document.getElementById('api-key-input'),
  memberTabs: document.querySelectorAll('.member-tab'),
  memberEndpointInput: document.getElementById('member-endpoint-input'),
  memberModelInput: document.getElementById('member-model-input'),
  memberApiKeyInput: document.getElementById('member-api-key-input'),
  clearMemberOverrideBtn: document.getElementById('clear-member-override-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),
  testApiBtn: document.getElementById('test-api-btn'),
  settingsStatus: document.getElementById('settings-status')
};

const SUBTOPIC_OPTIONS = {
  auto: [{ value: 'all', label: 'Minden automatikus csatorna' }],
  local_kb: [{ value: 'all', label: 'Helyi tények és szabályok' }],
  geo: [
    { value: 'route', label: 'Útvonal & Navigáció (Maps/Waze)' },
    { value: 'poi', label: 'Helyi pontok / Szaküzletek (OSM)' },
    { value: 'transit', label: 'Vasút & Buszmegállók (OSM)' }
  ],
  jobs: [
    { value: 'hu_jobs', label: 'Magyar állások (város/megye szűrő)' },
    { value: 'eu_jobs', label: 'EU / Külföldi állások (ország szűrő)' }
  ],
  trade: [
    { value: 'buy', label: 'Vétel (Keresek)' },
    { value: 'sell', label: 'Eladás (Kínálok)' },
    { value: 'swap', label: 'Csere' }
  ],
  vehicle: [
    { value: 'all', label: 'Típus & Alvázszám (VIN) & Visszahívás' },
    { value: 'vin', label: 'Csak 17 jegyű VIN dekódolás' },
    { value: 'recalls', label: 'Csak gyártói visszahívások' }
  ],
  tech: [
    { value: 'all', label: 'Kisgépek, szerszámok & műszaki' },
    { value: 'small_tools', label: 'Kisgépek / kerti & műhelygépek' },
    { value: 'electronics', label: 'Elektronika / akku / inverter' }
  ],
  weather: [{ value: 'all', label: 'Aktuális hőmérséklet & szél' }],
  fx: [{ value: 'all', label: 'Devizaárfolyamok' }],
  holidays: [{ value: 'all', label: 'Magyar hivatalos ünnepnapok' }],
  safety: [{ value: 'all', label: 'Gyógyszer / biztonsági tájékoztató' }],
  wiki: [{ value: 'all', label: 'Wikipédia / Wikidata / Könyv' }]
};

let dbInstance = null;
let messages = [];
let knowledgeBase = [];
let memorySummary = '';
let activeMemberTab = 'lilla';
let roundBusy = false;

function setStatus(text) {
  if (dom.statusLine) dom.statusLine.textContent = text;
}

function setRoundBusy(busy) {
  roundBusy = busy;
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

function formatMessageHtml(text) {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

function scrollFeedToBottom() {
  if (!dom.chatFeed) return;
  dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
}

function renderMessageCard(msg) {
  if (!dom.chatFeed) return;
  const div = document.createElement('div');
  const isUser = msg.sender === 'Te';
  const borderClass = msg.borderClass || (isUser ? 'border-emerald-500/40' : 'border-gray-800');
  const styleClass = msg.styleClass || (isUser ? 'text-emerald-300 font-semibold' : 'text-gray-200 font-semibold');

  div.className = `bg-gray-900/90 border ${borderClass} rounded-xl p-3.5 text-sm leading-relaxed`;

  const tagHtml = msg.modelTag
    ? `<span class="text-[11px] text-gray-400 bg-gray-800 px-2 py-0.5 rounded-md">${escapeHtml(msg.modelTag)}</span>`
    : '';

  const actionHtml = msg.actionUrl
    ? `<div class="mt-2.5"><a href="${escapeHtml(msg.actionUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 text-xs bg-sky-700 hover:bg-sky-600 text-white px-3 py-1.5 rounded-lg font-medium">${escapeHtml(msg.actionLabel || 'Megnyitás')}</a></div>`
    : '';

  div.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-1.5">
      <span class="${styleClass}">${escapeHtml(msg.sender || 'Ismeretlen')}</span>
      <div class="flex items-center gap-2">
        ${tagHtml}
        <span class="text-[11px] text-gray-500">${escapeHtml(msg.time || nowTime())}</span>
      </div>
    </div>
    <div class="text-gray-200">${formatMessageHtml(msg.text || '')}</div>
    ${actionHtml}
  `;

  dom.chatFeed.appendChild(div);
  scrollFeedToBottom();
}

function renderAllMessages() {
  if (!dom.chatFeed) return;
  dom.chatFeed.innerHTML = '';
  for (const m of messages) {
    renderMessageCard(m);
  }
}

async function appendMessage(entry) {
  const fullEntry = {
    sender: entry.sender || 'Rendszer',
    text: entry.text || '',
    time: entry.time || nowTime(),
    modelTag: entry.modelTag || '',
    styleClass: entry.styleClass || 'text-gray-200',
    borderClass: entry.borderClass || 'border-gray-800',
    actionUrl: entry.actionUrl || '',
    actionLabel: entry.actionLabel || ''
  };

  if (dbInstance) {
    const id = await idbAddItem(dbInstance, 'messages', fullEntry);
    fullEntry.id = id;
  }
  messages.push(fullEntry);
  renderMessageCard(fullEntry);
  return fullEntry;
}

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

function buildMarketplaceLinks(customItem = '') {
  const s = getTradeSurveyData();
  const query = encodeURIComponent((customItem || s.item || '').trim());
  const city = encodeURIComponent((s.city || '').trim());
  const minP = encodeURIComponent((s.minPrice || '').trim());
  const maxP = encodeURIComponent((s.maxPrice || '').trim());

  const vateraUrl = query
    ? `https://www.vatera.hu/listings/index.php?q=${query}${minP ? `&min_price=${minP}` : ''}${maxP ? `&max_price=${maxP}` : ''}`
    : 'https://www.vatera.hu/';
  const jofogasUrl = query
    ? `https://www.jofogas.hu/magyarorszag?q=${query}${city ? `&ca=${city}` : ''}${minP ? `&min_price=${minP}` : ''}${maxP ? `&max_price=${maxP}` : ''}`
    : 'https://www.jofogas.hu/';
  const temuUrl = query
    ? `https://www.temu.com/hu/search_result.html?search_key=${query}`
    : 'https://www.temu.com/hu/';
  const ebayUrl = query
    ? `https://www.ebay.com/sch/i.html?_nkw=${query}${minP ? `&_udlo=${minP}` : ''}${maxP ? `&_udhi=${maxP}` : ''}`
    : 'https://www.ebay.com/';

  if (dom.linkVatera) dom.linkVatera.href = vateraUrl;
  if (dom.linkJofogas) dom.linkJofogas.href = jofogasUrl;
  if (dom.linkTemu) dom.linkTemu.href = temuUrl;
  if (dom.linkEbay) dom.linkEbay.href = ebayUrl;

  return { vateraUrl, jofogasUrl, temuUrl, ebayUrl };
}

function formatTradeSurveyText(rawText, subtopic = 'buy') {
  const s = getTradeSurveyData();
  const modeLabel = subtopic === 'sell' ? 'Eladás' : (subtopic === 'swap' ? 'Csere' : 'Vétel');
  const parts = [`Piactér (${modeLabel})`];
  if (s.item) parts.push(`tétel: ${s.item}`);
  if (s.city) parts.push(`hely: ${s.city}`);
  if (s.minPrice || s.maxPrice) parts.push(`ár: ${s.minPrice || '0'} - ${s.maxPrice || 'max'} Ft`);
  if (rawText) parts.push(`megjegyzés: ${rawText}`);
  return parts.join(', ');
}

function openMarketPanel() {
  if (dom.marketPanel) dom.marketPanel.classList.remove('hidden');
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

const roundController = createRoundController({
  getMessages: () => messages,
  getMemorySummary: () => memorySummary,
  setMemorySummary: async (nextSum) => {
    memorySummary = nextSum;
    if (dbInstance) await idbSetMeta(dbInstance, 'summary', nextSum);
  },
  appendMessage,
  setRoundBusy,
  setStatus,
  channelsController,
  mapController,
  dom
});

function populateSubtopics(topicValue) {
  if (!dom.subtopicSelect) return;
  const opts = SUBTOPIC_OPTIONS[topicValue] || [{ value: 'all', label: 'Alapértelmezett' }];
  dom.subtopicSelect.innerHTML = opts
    .map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`)
    .join('');

  if (dom.jobFilterWrap) {
    dom.jobFilterWrap.classList.toggle('hidden', topicValue !== 'jobs');
  }
  if (dom.jobFilterInput && topicValue === 'jobs') {
    dom.jobFilterInput.placeholder = dom.subtopicSelect.value === 'eu_jobs'
      ? 'Ország (pl. Ausztria, Németország, Hollandia)...'
      : 'Város vagy megye (pl. Szombathely, Sárvár, Vas)...';
  }
}

function renderKnowledgeList() {
  if (!dom.kbList) return;
  if (!knowledgeBase.length) {
    dom.kbList.innerHTML = '<div class="text-xs text-gray-500">Nincs még helyi tudásbázis-bejegyzés.</div>';
    return;
  }

  dom.kbList.innerHTML = knowledgeBase.map(item => {
    const kwBadges = (item.keywords || [])
      .map(k => `<span class="text-[11px] bg-gray-800 text-emerald-300 px-2 py-0.5 rounded">${escapeHtml(k)}</span>`)
      .join(' ');
    return `
      <div class="flex items-start justify-between gap-2 bg-gray-900 border border-gray-800 rounded-lg p-2.5 text-xs">
        <div class="space-y-1">
          <div class="flex flex-wrap gap-1">${kwBadges}</div>
          <div class="text-gray-200">${escapeHtml(item.fact)}</div>
        </div>
        <button data-kb-id="${item.id}" class="kb-del-btn text-rose-400 hover:text-rose-300 px-2 py-1 rounded bg-gray-800/80 shrink-0" title="Törlés">✕</button>
      </div>
    `;
  }).join('');

  dom.kbList.querySelectorAll('.kb-del-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.getAttribute('data-kb-id'));
      if (!Number.isFinite(id)) return;
      if (dbInstance) await idbDeleteItem(dbInstance, 'knowledge', id);
      knowledgeBase = knowledgeBase.filter(k => k.id !== id);
      renderKnowledgeList();
    });
  });
}

function loadSettingsForm() {
  const base = getRawConfig();
  if (dom.endpointInput) dom.endpointInput.value = base.endpoint;
  if (dom.modelInput) dom.modelInput.value = base.model;
  if (dom.maxTokensInput) dom.maxTokensInput.value = String(base.maxTokens);
  if (dom.apiKeyInput) dom.apiKeyInput.value = base.apiKey;
  loadMemberOverrideForm(activeMemberTab);
}

function loadMemberOverrideForm(memberId) {
  activeMemberTab = memberId;
  dom.memberTabs?.forEach(tab => {
    const isActive = tab.getAttribute('data-member') === memberId;
    tab.classList.toggle('bg-gray-800', isActive);
    tab.classList.toggle('text-white', isActive);
    tab.classList.toggle('text-gray-400', !isActive);
  });

  const raw = getRawConfig();
  const memberObj = MEMBERS.find(m => m.id === memberId);
  const legacyId = memberObj?.legacyId || '';
  const override = raw.members[memberId] || (legacyId ? raw.members[legacyId] : null) || {};

  if (dom.memberEndpointInput) dom.memberEndpointInput.value = override.endpoint || '';
  if (dom.memberModelInput) dom.memberModelInput.value = override.model || '';
  if (dom.memberApiKeyInput) dom.memberApiKeyInput.value = override.apiKey || '';
}

function handleSaveSettings() {
  const raw = getRawConfig();
  const parsedTokens = Number(dom.maxTokensInput?.value);
  const nextCfg = {
    endpoint: (dom.endpointInput?.value || '').trim(),
    model: (dom.modelInput?.value || '').trim(),
    maxTokens: Number.isFinite(parsedTokens) && parsedTokens >= 128 ? parsedTokens : 768,
    apiKey: (dom.apiKeyInput?.value || '').trim(),
    members: { ...(raw.members || {}) }
  };

  const mEp = (dom.memberEndpointInput?.value || '').trim();
  const mMod = (dom.memberModelInput?.value || '').trim();
  const mKey = (dom.memberApiKeyInput?.value || '').trim();

  if (mEp || mMod || mKey) {
    nextCfg.members[activeMemberTab] = { endpoint: mEp, model: mMod, apiKey: mKey };
  } else {
    delete nextCfg.members[activeMemberTab];
  }

  saveConfig(nextCfg);
  if (dom.settingsStatus) {
    dom.settingsStatus.textContent = 'Beállítások elmentve (localStorage).';
    dom.settingsStatus.className = 'text-xs text-emerald-400';
  }
}

async function handleTestApi() {
  handleSaveSettings();
  const cfg = getMemberConfig(activeMemberTab, MEMBERS);
  if (!cfg.apiKey) {
    if (dom.settingsStatus) {
      dom.settingsStatus.textContent = 'Adj meg előbb egy érvényes API-kulcsot!';
      dom.settingsStatus.className = 'text-xs text-rose-400';
    }
    return;
  }
  if (dom.settingsStatus) {
    dom.settingsStatus.textContent = 'Kapcsolat tesztelése...';
    dom.settingsStatus.className = 'text-xs text-sky-400';
  }
  try {
    await callCompletionAPI(cfg, 0.2, 'Válaszolj egyetlen szóval: OK', 'Teszt', 32);
    if (dom.settingsStatus) {
      dom.settingsStatus.textContent = `Sikeres API-kapcsolat (${cfg.model})!`;
      dom.settingsStatus.className = 'text-xs text-emerald-400';
    }
  } catch (err) {
    if (dom.settingsStatus) {
      dom.settingsStatus.textContent = `Hiba: ${err.message}`;
      dom.settingsStatus.className = 'text-xs text-rose-400';
    }
  }
}

async function handleSendMessage() {
  if (roundBusy) return;
  const rawText = (dom.userInput?.value || '').trim();
  const selectedTopic = dom.topicSelect?.value || 'auto';
  const selectedSubtopic = dom.subtopicSelect?.value || 'all';

  const finalText = rawText || (selectedTopic === 'trade' ? formatTradeSurveyText('', selectedSubtopic) : '');
  if (!finalText) return;

  dom.userInput.value = '';
  await appendMessage({
    sender: 'Te',
    text: finalText,
    styleClass: 'text-emerald-300 font-semibold',
    borderClass: 'border-emerald-500/40'
  });

  await roundController.runRound(finalText);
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
  a.download = `aether-szalon-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function handleImportFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const res = await importSalonBundleFromText(text, dbInstance);
    if (res.messages.length) messages = res.messages;
    if (res.knowledgeBase.length) knowledgeBase = res.knowledgeBase;
    memorySummary = res.memorySummary || '';
    renderAllMessages();
    renderKnowledgeList();
    setStatus('JSON szobacsomag sikeresen importálva.');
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
    const loc = mapController.getLiveGpsCoords() || mapController.getAnchorCoords();
    if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon)) {
      await mapController.setMapPin(loc.lat, loc.lon, loc.label || '', false, false);
      const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.lat},${loc.lon}`)}`;
      const waze = `https://waze.com/ul?ll=${encodeURIComponent(`${loc.lat},${loc.lon}`)}&navigate=yes`;
      if (dom.openGmapsLink) dom.openGmapsLink.href = gmaps;
      if (dom.openWazeLink) dom.openWazeLink.href = waze;
    }
  });

  dom.liveGpsBtn?.addEventListener('click', async () => {
    if (mapController.isLiveGpsActive()) {
      mapController.stopLiveGps();
      return;
    }
    mapController.startLiveGps();
    const loc = mapController.getLiveGpsCoords() || mapController.getAnchorCoords();
    if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon)) {
      await mapController.setMapPin(loc.lat, loc.lon, loc.label || '', false, false);
      const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.lat},${loc.lon}`)}`;
      const waze = `https://waze.com/ul?ll=${encodeURIComponent(`${loc.lat},${loc.lon}`)}&navigate=yes`;
      if (dom.openGmapsLink) dom.openGmapsLink.href = gmaps;
      if (dom.openWazeLink) dom.openWazeLink.href = waze;
    }
  });

  dom.clearPinBtn?.addEventListener('click', () => {
    mapController.clearPin();
    mapController.clearPoiMarkers();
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
  if (dom.openGmapsLink) dom.openGmapsLink.href = GMAPS_URL;
  if (dom.openWazeLink) dom.openWazeLink.href = WAZE_URL;
  bindEvents();
  loadSettingsForm();

  try {
    dbInstance = await openSalonDB();
    messages = await idbGetAll(dbInstance, 'messages');
    knowledgeBase = await idbGetAll(dbInstance, 'knowledge');
    memorySummary = (await idbGetMeta(dbInstance, 'summary')) || '';

    if (!knowledgeBase.length) {
      await idbReplaceAllKnowledge(dbInstance, STARTER_KB_FACTS);
      knowledgeBase = await idbGetAll(dbInstance, 'knowledge');
    }

    if (!messages.length) {
      const legacyRaw = localStorage.getItem(LEGACY_ROOM_KEY);
      if (legacyRaw) {
        try {
          const parsedLegacy = JSON.parse(legacyRaw);
          if (Array.isArray(parsedLegacy) && parsedLegacy.length) {
            await idbReplaceAllMessages(dbInstance, parsedLegacy);
            messages = await idbGetAll(dbInstance, 'messages');
          }
        } catch (_) {}
      }
    }
  } catch (err) {
    setStatus(`Tárhely infó: ${err.message}`);
  }

  if (!messages.length) {
    await appendMessage({
      sender: 'Lilla',
      text: 'Szia! Készen állunk a több fájlos Aether-Szalonban — kérdezz bármit, keressünk helyet, állást vagy piactéri cuccot!',
      modelTag: 'Lilla · Chat & Kereső',
      styleClass: 'text-amber-300 font-semibold',
      borderClass: 'border-amber-500/40'
    });
    await appendMessage({
      sender: 'Kódex',
      text: 'A modulok felépültek: db.js, map.js, channels.js, round.js és app.js. Ha beillesztjük az új index.html-t, már élesben is tesztelhető a modular-v2 ág.',
      modelTag: 'Kódex · Kód & Térkép',
      styleClass: 'text-cyan-300 font-semibold',
      borderClass: 'border-cyan-500/40'
    });
  } else {
    renderAllMessages();
  }

  renderKnowledgeList();
  setStatus(`Kész · Alapértelmezett város: ${DEFAULT_CITY}`);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
