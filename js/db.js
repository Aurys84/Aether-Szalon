export const LEGACY_ROOM_KEY = 'aether_echo_room_v1';
export const CONFIG_KEY = 'aether_echo_config_v1';
export const SALON_CONFIG_V2_KEY = 'aether_salon_config_v2';
export const DB_NAME = 'AetherSalonDB';
export const DB_VERSION = 2;
export const DEFAULT_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_MAX_TOKENS = 768;

export const STARTER_KB_FACTS = [
  {
    keywords: ['aether', 'szalon', 'echo-kör', 'karakterek'],
    fact: 'Az Aether-Szalon Echo-Kör két aktív szereplője: Lilla és Kódex — csoportokkal, almenükkel, cél-linkekkel, GPS-térképpel, Google Maps/Waze gombokkal, Piac gombbal (Vatera/Jófogás/Temu/eBay), valamint Menetrendek.hu és EMMA linkekkel.'
  },
  {
    keywords: ['szombathely', 'söptei', 'schaeffler', 'operátor', 'állás', 'vas megye'],
    fact: 'Szombathely, Söptei út 64. – Schaeffler Savaria / Emobility telephely (Vas megye; a cég hivatalos karrieroldalán ellenőrizhető az aktuális operátori felvétel).'
  },
  {
    keywords: ['sárvár', 'alapértelmezett', 'város', 'vas megye'],
    fact: 'Sárvár Vas megyei fürdőváros; a szalon alapértelmezett helyi referenciapontja, ha nincs külön rögzített pont vagy megadott város.'
  }
];

export function nowTime() {
  return new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
}

export function openSalonDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('messages')) {
        db.createObjectStore('messages', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('knowledge')) {
        db.createObjectStore('knowledge', { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbGetAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export function idbAddItem(db, storeName, entry) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).add(entry);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbDeleteItem(db, storeName, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function idbReplaceAllMessages(db, items) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('messages', 'readwrite');
    const store = tx.objectStore('messages');
    store.clear();
    for (const item of items) {
      store.add({
        sender: item.sender || 'Ismeretlen',
        text: item.text || '',
        time: item.time || nowTime(),
        modelTag: item.modelTag || '',
        styleClass: item.styleClass || 'text-gray-200',
        borderClass: item.borderClass || 'border-gray-800',
        actionUrl: item.actionUrl || '',
        actionLabel: item.actionLabel || ''
      });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function idbReplaceAllKnowledge(db, items) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('knowledge', 'readwrite');
    const store = tx.objectStore('knowledge');
    store.clear();
    for (const item of items) {
      if (item && item.fact) {
        store.add({
          keywords: Array.isArray(item.keywords) ? item.keywords : [],
          fact: String(item.fact).trim()
        });
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function idbClearMessages(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('messages', 'readwrite');
    const req = tx.objectStore('messages').clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function idbGetMeta(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const req = tx.objectStore('meta').get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

export function idbSetMeta(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    const req = tx.objectStore('meta').put({ key, value });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function safeParseJson(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function getRawConfig() {
  const parsedV1 = safeParseJson(localStorage.getItem(CONFIG_KEY));
  const parsedV2 = safeParseJson(localStorage.getItem(SALON_CONFIG_V2_KEY));
  const parsed = {
    ...parsedV1,
    ...parsedV2,
    members: {
      ...(parsedV1.members || {}),
      ...(parsedV2.members || {})
    },
    overrides: {
      ...(parsedV1.overrides || {}),
      ...(parsedV2.overrides || {})
    }
  };

  const parsedTokens = Number(parsed.maxTokens);
  const apiKey = (parsedV2.apiKey || parsed.apiKey || parsedV1.apiKey || '').trim();

  return {
    endpoint: (parsed.endpoint || '').trim() || DEFAULT_ENDPOINT,
    model: (parsed.model || '').trim() || DEFAULT_MODEL,
    maxTokens: Number.isFinite(parsedTokens) && parsedTokens >= 128 ? parsedTokens : DEFAULT_MAX_TOKENS,
    apiKey,
    members: parsed.members,
    overrides: parsed.overrides
  };
}

export function getMemberConfig(memberId, membersList = []) {
  const base = getRawConfig();
  const memberObj = membersList.find(m => m.id === memberId);
  const legacyId = memberObj?.legacyId || (memberId === 'lilla' ? 'szikra' : '');
  const memCustom = base.members?.[memberId] || (legacyId ? base.members?.[legacyId] : null) || {};
  const ovCustom = base.overrides?.[memberId] || (legacyId ? base.overrides?.[legacyId] : null) || {};
  const custom = { ...memCustom, ...ovCustom };

  return {
    endpoint: (custom.endpoint || '').trim() || base.endpoint,
    model: (custom.model || '').trim() || base.model,
    maxTokens: base.maxTokens,
    apiKey: (custom.apiKey || '').trim() || base.apiKey
  };
}

export function saveConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

export function buildExportPayload({ memorySummary, knowledgeBase, messages }) {
  return {
    app: 'Aether-Szalon',
    version: '4.3-modular-links-kb',
    exportedAt: new Date().toISOString(),
    mode: 'duo-modular-links-kb',
    memorySummary,
    knowledgeBase,
    messages
  };
}

export async function importSalonBundleFromText(rawText, dbInstance) {
  const parsed = JSON.parse(rawText);
  const importedMessages = Array.isArray(parsed) ? parsed : parsed.messages;
  const importedKb = Array.isArray(parsed.knowledgeBase) ? parsed.knowledgeBase : null;

  if (!Array.isArray(importedMessages) && !importedKb) {
    throw new Error('Érvénytelen JSON szobaszerkezet.');
  }

  const importedSummary = typeof parsed.memorySummary === 'string' ? parsed.memorySummary : '';
  let messages = [];
  let knowledgeBase = [];

  if (dbInstance) {
    if (Array.isArray(importedMessages)) {
      await idbReplaceAllMessages(dbInstance, importedMessages);
      messages = await idbGetAll(dbInstance, 'messages');
    }
    if (importedKb) {
      await idbReplaceAllKnowledge(dbInstance, importedKb);
      knowledgeBase = await idbGetAll(dbInstance, 'knowledge');
    }
    await idbSetMeta(dbInstance, 'summary', importedSummary);
  } else {
    if (Array.isArray(importedMessages)) messages = importedMessages;
    if (importedKb) knowledgeBase = importedKb;
  }

  return {
    messages,
    knowledgeBase,
    memorySummary: importedSummary
  };
}
