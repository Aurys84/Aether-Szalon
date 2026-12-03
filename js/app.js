import {
  DEFAULT_CITY,
  buildMarketplaceLinks,
  formatTradeSurveyText,
  createChannelsController
} from './channels.js';
import { createMapController } from './map.js';
import { createRoundController } from './round.js';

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

const MAX_NEARBY_KM = 40;

const SERVICE_TRADES_100 = [
  { label: 'Gázszerelő', query: 'gázszerelő', aliases: ['gázkészülék szerviz', 'gázvezeték szerelő', 'gázszerelés', 'gáz'] },
  { label: 'Villanyszerelő', query: 'villanyszerelő', aliases: ['villanyszerelés', 'épületvillamosság', 'villamossági szerelő', 'villany'] },
  { label: 'Autószerelő', query: 'autószerelő', aliases: ['autószerviz', 'autójavító', 'autójavítás', 'autószervíz', 'szerviz'] },
  { label: 'Ács', query: 'ács', aliases: ['ácsmester', 'tetőács', 'ácsmunka'] },
  { label: 'Állványozó', query: 'állványozó', aliases: ['állványozás', 'homlokzati állványozás'] },
  { label: 'Vízvezeték-szerelő', query: 'vízvezeték-szerelő', aliases: ['vízszerelő', 'vízvezeték szerelés', 'épületgépész', 'víz'] },
  { label: 'Fűtésszerelő', query: 'fűtésszerelő', aliases: ['fűtésszerelés', 'kazánszerelő', 'hőszivattyú szerelő', 'fűtés'] },
  { label: 'Duguláselhárító', query: 'duguláselhárító', aliases: ['duguláselhárítás', 'csatornatisztítás', 'dugulás'] },
  { label: 'Klímaszerelő', query: 'klímaszerelő', aliases: ['klíma szerviz', 'klímaszerelés', 'klímatechnika', 'hűtéstechnika', 'klíma'] },
  { label: 'Kőműves', query: 'kőműves', aliases: ['kőművesmunka', 'kőműves mester', 'kőművesmester'] },
  { label: 'Hidegburkoló', query: 'hidegburkoló', aliases: ['hidegburkolás', 'csempeburkoló', 'burkoló'] },
  { label: 'Melegburkoló', query: 'melegburkoló', aliases: ['melegburkolás', 'parkettázó', 'padlóburkoló'] },
  { label: 'Festő-mázoló', query: 'festő-mázoló', aliases: ['szobafestő', 'mázoló', 'szobafestés', 'festő', 'mázolás'] },
  { label: 'Tetőfedő', query: 'tetőfedő', aliases: ['tetőfedés', 'tetőjavítás', 'tető'] },
  { label: 'Bádogos', query: 'bádogos', aliases: ['épületbádogos', 'ereszcsatorna szerelő', 'bádog'] },
  { label: 'Szigetelő', query: 'szigetelő', aliases: ['hőszigetelő', 'vízszigetelő', 'homlokzatszigetelés', 'szigetelés'] },
  { label: 'Gipszkartonos', query: 'gipszkartonos', aliases: ['gipszkarton szerelés', 'szárazépítő', 'gipszkarton'] },
  { label: 'Lakatos', query: 'lakatos', aliases: ['épületlakatos', 'lakatosmunka'] },
  { label: 'Hegesztő', query: 'hegesztő', aliases: ['hegesztés', 'hegesztőműhely'] },
  { label: 'Asztalos', query: 'asztalos', aliases: ['bútorasztalos', 'épületasztalos', 'asztalosműhely'] },
  { label: 'Nyílászáró beépítő', query: 'nyílászáró', aliases: ['nyílászáró beépítés', 'ablakcsere', 'ajtóbeépítés', 'ablak', 'ajtó'] },
  { label: 'Redőnyös', query: 'redőnyös', aliases: ['redőnyjavítás', 'árnyékolástechnika', 'redőny'] },
  { label: 'Üveges', query: 'üveges', aliases: ['üvegesmester', 'üvegezés'] },
  { label: 'Kárpitos', query: 'kárpitos', aliases: ['bútorkárpitos', 'autókárpitos', 'kárpitozás'] },
  { label: 'Gépi földmunka', query: 'gépi földmunka', aliases: ['földmunka', 'földmunkagép'] },
  { label: 'Kertépítő', query: 'kertépítő', aliases: ['kertépítés', 'kertgondozás', 'öntözőrendszer'] },
  { label: 'Favágó / Kertész', query: 'favágó', aliases: ['fakivágás', 'alpintechnika favágás', 'kertész'] },
  { label: 'Gumiszerviz', query: 'gumiszerviz', aliases: ['gumis', 'gumijavítás', 'centírozás', 'gumiszervíz'] },
  { label: 'Autóvillamossági szerelő', query: 'autóvillamosság', aliases: ['autóvillamossági szerelő', 'autóelektronika'] },
  { label: 'Autóüveges', query: 'autóüveges', aliases: ['szélvédő javítás', 'szélvédőcsere'] },
  { label: 'Autófényező', query: 'autófényező', aliases: ['autófényezés', 'karosszérialakatos', 'fényező'] },
  { label: 'Autómentő', query: 'autómentő', aliases: ['autómentés', 'autószállítás tréler'] },
  { label: 'Műszaki vizsgáztatás', query: 'műszaki vizsga', aliases: ['műszaki vizsgáztatás', 'eredetiségvizsgálat'] },
  { label: 'Autómosó / Kozmetika', query: 'autómosó', aliases: ['autókozmetika', 'autópolírozás'] },
  { label: 'Motorkerékpár szerviz', query: 'motorszerviz', aliases: ['motoszerelő', 'motorkerékpár szerviz'] },
  { label: 'Kerékpárszerviz', query: 'kerékpárszerviz', aliases: ['kerékpár szerviz', 'bicikliszerviz', 'kerékpár'] },
  { label: 'Futár / Csomagszállítás', query: 'futár', aliases: ['futárszolgálat', 'csomagszállítás'] },
  { label: 'Könyvelő', query: 'könyvelő', aliases: ['könyvelőiroda', 'könyvelés', 'adótanácsadó'] },
  { label: 'Ügyvéd', query: 'ügyvéd', aliases: ['ügyvédi iroda', 'jogi képviselet'] },
  { label: 'Ingatlanközvetítő', query: 'ingatlanközvetítő', aliases: ['ingatlaniroda', 'ingatlanközvetítés'] },
  { label: 'Értékbecslő', query: 'értékbecslő', aliases: ['ingatlan értékbecslés', 'értékbecslés'] },
  { label: 'Energetikai tanúsító', query: 'energetikai tanúsítvány', aliases: ['energetikai tanúsító'] },
  { label: 'Tervező / Építész', query: 'építész', aliases: ['építésziroda', 'épülettervezés', 'statikus'] },
  { label: 'Földmérő', query: 'földmérő', aliases: ['földmérés', 'földmérő iroda'] },
  { label: 'Kéményseprő', query: 'kéményseprő', aliases: ['kéményseprőipari'] },
  { label: 'Tűzvédelmi / Munkavédelmi', query: 'munkavédelem', aliases: ['tűzvédelem', 'munkavédelmi tanácsadás'] },
  { label: 'Rendszergazda / IT szerviz', query: 'számítógép szerviz', aliases: ['laptop szerviz', 'it szerviz', 'rendszergazda'] },
  { label: 'Telefon / Mobil szerviz', query: 'mobiltelefon szerviz', aliases: ['telefonszerviz', 'mobil szerviz'] },
  { label: 'Háztartásigép szerviz', query: 'háztartásigép szerviz', aliases: ['mosógép szerviz', 'hűtőgép szerviz'] },
  { label: 'Kávégép szerviz', query: 'kávégép szerviz', aliases: ['kávéfőző szerviz'] },
  { label: 'Varrónő / Szabó', query: 'varrónő', aliases: ['szabó', 'szabóság', 'ruhajavítás'] },
  { label: 'Cipész', query: 'cipész', aliases: ['cipőjavítás', 'cipészműhely'] },
  { label: 'Kulcsmásoló / Záras', query: 'kulcsmásoló', aliases: ['zárszerviz', 'kulcsmásolás', 'zárnyitás'] },
  { label: 'Órás / Ékszerész', query: 'órás', aliases: ['ékszerész', 'órajavítás', 'ékszerüzlet'] },
  { label: 'Fodrász', query: 'fodrász', aliases: ['fodrászat', 'borbély', 'fodrászszalon'] },
  { label: 'Kozmetikus', query: 'kozmetikus', aliases: ['kozmetika', 'kozmetikai szalon'] },
  { label: 'Manikűrös / Pedikűrös', query: 'pedikűrös', aliases: ['manikűrös', 'manikűr', 'pedikűr'] },
  { label: 'Masszőr', query: 'masszőr', aliases: ['masszázsszalon', 'gyógymasszőr'] },
  { label: 'Gyógytornász / Fizioterápia', query: 'gyógytornász', aliases: ['gyógytorna', 'fizioterápia'] },
  { label: 'Fogorvos', query: 'fogorvos', aliases: ['fogászat', 'fogorvosi rendelő'] },
  { label: 'Optikus / Látszerész', query: 'látszerész', aliases: ['optika', 'optikai szalon'] },
  { label: 'Állatorvos', query: 'állatorvos', aliases: ['állatorvosi rendelő', 'állatklinika'] },
  { label: 'Kutyakozmetikus', query: 'kutyakozmetikus', aliases: ['kutyakozmetika'] },
  { label: 'Kutyapanzió / Kiképzés', query: 'kutyapanzió', aliases: ['kutyaiskola', 'kutyakiképzés'] },
  { label: 'Takarító szolgáltatás', query: 'takarítás', aliases: ['takarítócég', 'irodatakarítás'] },
  { label: 'Ablaktisztító', query: 'ablaktisztítás', aliases: ['ablaktisztító'] },
  { label: 'Kárpittisztító', query: 'kárpittisztítás', aliases: ['kárpittisztító', 'matractisztítás'] },
  { label: 'Rovar- és rágcsálóirtó', query: 'rovarirtás', aliases: ['rágcsálóirtás', 'rovarirtó'] },
  { label: 'Költöztetés', query: 'költöztetés', aliases: ['költöztető'] },
  { label: 'Teherfuvarozás', query: 'fuvarozás', aliases: ['teherfuvarozás', 'árufuvarozás'] },
  { label: 'Személyszállítás / Taxi', query: 'személyszállítás', aliases: ['taxi', 'transzfer'] },
  { label: 'Autóbérlés / Autókölcsönző', query: 'autóbérlés', aliases: ['autókölcsönző', 'autókölcsönzés'] },
  { label: 'Gépkölcsönző', query: 'gépkölcsönző', aliases: ['szerszámbérlés', 'gépkölcsönzés'] },
  { label: 'Biztosítási tanácsadó', query: 'biztosítási tanácsadó', aliases: ['biztosítási alkusz'] },
  { label: 'Hitelügyintéző / Pénzügy', query: 'hitelügyintézés', aliases: ['hitelközvetítő', 'pénzügyi tanácsadó'] },
  { label: 'Fotós', query: 'fotós', aliases: ['fotóstúdió', 'fotográfus'] },
  { label: 'Videós / Vágó', query: 'videós', aliases: ['videókészítés', 'videógyártás'] },
  { label: 'Grafikus / Webdesigner', query: 'grafikus', aliases: ['webdesigner', 'grafikai stúdió'] },
  { label: 'Nyomda / Reklámdekoráció', query: 'nyomda', aliases: ['reklámdekoráció', 'nyomdaipar'] },
  { label: 'Rendezvényszervező', query: 'rendezvényszervező', aliases: ['rendezvényszervezés', 'hangtechnika'] },
  { label: 'Catering / Rendezvényétkeztetés', query: 'catering', aliases: ['rendezvényétkeztetés'] },
  { label: 'Étterem / Vendéglő', query: 'étterem', aliases: ['vendéglő', 'pizzéria', 'csárda'] },
  { label: 'Kávézó / Cukrászda', query: 'cukrászda', aliases: ['kávézó', 'fagyizó'] },
  { label: 'Pékség', query: 'pékség', aliases: ['péksütemény', 'kenyérgyár'] },
  { label: 'Hentes / Húsbolt', query: 'hentes', aliases: ['húsbolt', 'mészárszék'] },
  { label: 'Zöldség-gyümölcs', query: 'zöldséges', aliases: ['zöldség-gyümölcs', 'gyümölcsös'] },
  { label: 'Virágüzlet / Koszorú', query: 'virágüzlet', aliases: ['virágbolt', 'virágkötészet'] },
  { label: 'Temetkezési szolgáltatás', query: 'temetkezés', aliases: ['temetkezési vállalkozó'] },
  { label: 'Biztonsági őr / Vagyonvédelem', query: 'vagyonvédelem', aliases: ['biztonsági szolgálat', 'vagyonőr'] },
  { label: 'Kamerarendszer / Riasztó', query: 'kamerarendszer', aliases: ['riasztó szerelés', 'biztonságtechnika'] },
  { label: 'Napelem telepítés', query: 'napelem', aliases: ['napelem telepítés', 'napelemes rendszer'] },
  { label: 'Kútfúrás / Szivattyú', query: 'kútfúrás', aliases: ['fúrt kút', 'szivattyú szerviz'] },
  { label: 'Medenceépítés / Karbantartás', query: 'medenceépítés', aliases: ['medencetechnika', 'medence karbantartás'] },
  { label: 'Szauna / Gőzkabin', query: 'szauna', aliases: ['infraszauna', 'szaunaépítés'] },
  { label: 'Faanyag / Fatelep', query: 'fatelep', aliases: ['fűrészáru', 'faanyag kereskedés'] },
  { label: 'Építőanyag kereskedés', query: 'építőanyag', aliases: ['tüzép', 'építőanyag kereskedés'] },
  { label: 'Vas- és műszaki bolt', query: 'vasbolt', aliases: ['szerszámbolt', 'vas- és műszaki bolt'] },
  { label: 'Festékbolt', query: 'festékbolt', aliases: ['festéküzlet', 'színkeverés'] },
  { label: 'Gazdabolt', query: 'gazdabolt', aliases: ['mezőgazdasági bolt', 'állateledel'] },
  { label: 'Oktatás / Magántanár', query: 'magántanár', aliases: ['nyelvoktatás', 'korrepetálás', 'autósiskola'] }
];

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

let activeGpsState = {
  lat: null,
  lon: null,
  city: '',
  label: ''
};

let selectedDestination = {
  label: '',
  lat: null,
  lon: null
};

let routeLayer = null;
let mapController = null;
let channelsController = null;
let roundController = null;

function safeTrim(val) {
  if (typeof val === 'string') return val.trim();
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    return String(val.label || val.name || val.query || val.text || val.value || '').trim();
  }
  return String(val).trim();
}

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeCityName(rawCity) {
  const cleaned = safeTrim(rawCity);
  if (!cleaned) return '';
  if (/aktuális gps-helyzet|nincs rögzített pont|alapértelmezett|gps hely|tartózkodási hely/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

function cityMatchesTarget(candidateCity, targetCity, extraText = '') {
  const target = sanitizeCityName(targetCity).toLowerCase();
  if (!target) return true;
  const cand = sanitizeCityName(candidateCity).toLowerCase();
  if (cand) {
    return cand === target || cand.includes(target) || target.includes(cand);
  }
  const blob = String(extraText || '').toLowerCase();
  return blob.includes(target);
}

function buildJoSzakiSearchUrl() {
  return 'https://joszaki.hu/';
}

function haversineKm(lat1, lon1, lat2, lon2) {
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

function parseKmFromLine(line) {
  const match = String(line || '').match(/\(~?(\d+(?:[.,]\d+)?)\s*km\)/i);
  if (!match) return null;
  const val = Number(match[1].replace(',', '.'));
  return Number.isNaN(val) ? null : val;
}

function normalizePlaceLineKey(line) {
  return String(line || '')
    .replace(/\s*\(~?\d+(?:[.,]\d+)?\s*km\)\s*$/i, '')
    .toLowerCase()
    .replace(/[;,–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function filterNearbyPlaces(rawLines, hasGps = false) {
  const seen = new Set();
  const out = [];
  for (const raw of (rawLines || [])) {
    const text = safeTrim(raw);
    if (!text) continue;
    const km = parseKmFromLine(text);
    if (hasGps && typeof km === 'number' && km > MAX_NEARBY_KM) continue;
    const key = normalizePlaceLineKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.slice(0, 10);
}

function formatLillaKodexCard(titleIntro, items, tipText, originLabel) {
  const safeItems = Array.isArray(items) && items.length ? items : [];
  const listPart = safeItems.map(x => `• ${x}`).join('\n');
  const lillaLine = safeItems.length
    ? `Lilla (${originLabel || 'közelben'}): ${titleIntro}\n${listPart}`
    : `Lilla (${originLabel || 'közelben'}): Most nem jött be közeli találat erre a keresésre.`;
  const kodexLine = `Kódex: ${tipText}`;
  return `${lillaLine}\n\n${kodexLine}`;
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
  if (isFactInKnowledgeBase(fact)) {
    return { added: false, reason: 'duplicate' };
  }

  const autoWords = fact
    .split(/[\s,·\-–—()/]+/)
    .map(w => w.trim())
    .filter(w => w.length > 2);

  const keywords = [...new Set([
    ...extraKeywords.map(k => safeTrim(k)).filter(Boolean),
    ...autoWords.slice(0, 6)
  ])];

  knowledgeBase.unshift({
    id: `kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    keywords,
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
    const displayLabel = safeTrim(activeGpsState.label) || city || coordsText;
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel,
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
    const displayLabel = safeTrim(liveCoords.label) || city || coordsText;
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel,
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
    const displayLabel = safeTrim(pinnedCoords.label) || city || coordsText;
    return {
      city: city || coordsText,
      queryCity: city,
      displayLabel,
      source: 'pin',
      coordsText,
      lat: pinnedCoords.lat,
      lon: pinnedCoords.lon
    };
  }

  const fallbackCity = sanitizeCityName(DEFAULT_CITY);
  return {
    city: fallbackCity || 'GPS helyadat',
    queryCity: fallbackCity,
    displayLabel: fallbackCity || 'GPS helyadat',
    source: 'gps_pending',
    coordsText: '',
    lat: null,
    lon: null
  };
}

function getTradeSurveyData() {
  const loc = getEffectiveLocationContext();
  return {
    item: safeTrim(dom.marketItemInput?.value),
    city: safeTrim(loc.queryCity || loc.city),
    minPrice: safeTrim(dom.marketMinPriceInput?.value),
    maxPrice: safeTrim(dom.marketMaxPriceInput?.value)
  };
}

function saveMarketInputs() {
  localStorage.setItem(STORAGE_KEYS.market, JSON.stringify({
    item: safeTrim(dom.marketItemInput?.value),
    city: '',
    minPrice: safeTrim(dom.marketMinPriceInput?.value),
    maxPrice: safeTrim(dom.marketMaxPriceInput?.value)
  }));
  refreshMarketLinks();
}

function loadMarketInputs() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.market) || '{}');
    if (dom.marketItemInput && data.item) dom.marketItemInput.value = safeTrim(data.item);
    if (dom.marketMinPriceInput && data.minPrice) dom.marketMinPriceInput.value = safeTrim(data.minPrice);
    if (dom.marketMaxPriceInput && data.maxPrice) dom.marketMaxPriceInput.value = safeTrim(data.maxPrice);
  } catch (_) {}
  updateCityPlaceholder();
  refreshMarketLinks();
}

function getLocationHintLabel() {
  const loc = getEffectiveLocationContext();
  if (loc.source === 'gps' || loc.source === 'map_gps' || loc.source === 'pin') {
    return loc.queryCity || loc.coordsText;
  }
  return 'GPS tartózkodási hely';
}

function updateCityPlaceholder() {
  const hint = getLocationHintLabel();
  if (dom.marketCityInput) {
    dom.marketCityInput.value = '';
    dom.marketCityInput.placeholder = `Település (alap: ${hint})`;
  }
  if (dom.companyCityInput) {
    dom.companyCityInput.placeholder = `Település (alap: ${hint})`;
  }
  if (dom.companySectorInput) {
    dom.companySectorInput.placeholder = 'Szakma vagy cégkulcsszó...';
  }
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
        dom.companyStatusLine.textContent = `Kiválasztott szakma: ${chosen} — kattints a „Cégkeresés” gombra.`;
      }
    }
  });
}

function normalizeSectorInput(rawSector) {
  const cleaned = safeTrim(rawSector);
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();

  for (const trade of SERVICE_TRADES_100) {
    if (trade.label.toLowerCase() === lower || trade.query.toLowerCase() === lower) {
      return trade.query;
    }
    if ((trade.aliases || []).some(a => a.toLowerCase() === lower)) {
      return trade.query;
    }
  }
  return cleaned;
}

function buildKeywordVariants(sector) {
  const base = safeTrim(sector);
  const lower = base.toLowerCase();
  const matchedTrade = SERVICE_TRADES_100.find(
    t => t.label.toLowerCase() === lower || t.query.toLowerCase() === lower || (t.aliases || []).some(a => a.toLowerCase() === lower)
  );

  if (matchedTrade) {
    return [...new Set([
      matchedTrade.query,
      matchedTrade.label,
      ...(matchedTrade.aliases || []),
      base
    ].map(s => safeTrim(s)).filter(Boolean))];
  }

  return base ? [base] : [];
}

function refreshMarketLinks(overrideQuery = '') {
  const survey = getTradeSurveyData();
  const itemStr = safeTrim(overrideQuery || survey.item);
  const effectiveSurvey = {
    ...survey,
    item: itemStr,
    city: safeTrim(survey.city),
    minPrice: safeTrim(survey.minPrice),
    maxPrice: safeTrim(survey.maxPrice)
  };
  return buildMarketplaceLinks(effectiveSurvey, {
    vateraLink: dom.vateraLink,
    jofogasLink: dom.jofogasLink,
    temuLink: dom.temuLink,
    ebayLink: dom.ebayLink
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
  const coordStr = hasCoords ? `${lat.toFixed(6)},${lon.toFixed(6)}` : '';
  const queryTarget = cleanLabel || coordStr;

  if (dom.openGmapsLink) {
    dom.openGmapsLink.href = queryTarget
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(queryTarget)}&travelmode=driving`
      : 'https://www.google.com/maps';
  }
  if (dom.openWazeLink) {
    dom.openWazeLink.href = hasCoords
      ? `https://waze.com/ul?ll=${encodeURIComponent(`${lat.toFixed(6)},${lon.toFixed(6)}`)}&navigate=yes`
      : (cleanLabel
        ? `https://waze.com/ul?q=${encodeURIComponent(cleanLabel)}&navigate=yes`
        : 'https://waze.com/ul');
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
    routeLayer = L.polyline(latLngs, {
      color: '#38bdf8',
      weight: 5,
      opacity: 0.9
    }).addTo(map);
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
  await togglePanel(dom.geoPanel, true);
  mapController?.ensureSalonMap?.();
  if (typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat) && !Number.isNaN(lon)) {
    await mapController?.setMapPin?.(lat, lon, label, true, true);
    if (dom.pinnedCoordLabel) {
      dom.pinnedCoordLabel.textContent = safeTrim(label) || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    }
    forceMapResize(lat, lon, zoom);
    setTimeout(() => forceMapResize(lat, lon, zoom), 200);
  }
}

function wireCandidateButtonsFocus() {
  const geoSection = dom.geoPanel || document;
  geoSection.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn === dom.geoSearchBtn || btn === dom.currentLocBtn || btn === dom.liveGpsBtn || btn === dom.clearPinBtn || btn === dom.leadThereBtn || btn === dom.closeGeoBtn) {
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
      selectedDestination = { label: safeTrim(hit.label) || labelText, lat: hit.lat, lon: hit.lon };
      updateExternalNavLinks(hit.label || labelText, hit.lat, hit.lon);
      await focusMapNow(hit.lat, hit.lon, hit.label || labelText, 15);
      if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
        await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, hit.lat, hit.lon, hit.label || labelText);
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

  if (dom.geoStatusSub) {
    dom.geoStatusSub.textContent = `Útvonal kijelölve ide: ${finalLabel}`;
  }
  if (dom.openGmapsLink?.href) {
    window.open(dom.openGmapsLink.href, '_blank', 'noopener,noreferrer');
  }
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

        if (dom.pinnedCoordLabel) {
          dom.pinnedCoordLabel.textContent = `${resolvedLabel} (±${acc} m)`;
        }
        if (dom.geoStatusSub) {
          dom.geoStatusSub.textContent = `GPS helyadat rögzítve: ${resolvedLabel} (±${acc} m)`;
        }
        setStatus(`GPS aktív · ${resolvedLabel}`);
        updateCityPlaceholder();
        refreshMarketLinks();
        resolve(true);
      },
      async () => {
        if (!silent && dom.geoStatusSub) {
          dom.geoStatusSub.textContent = 'GPS helyadat nem érhető el — írj be települést vagy engedélyezd a helymeghatározást.';
        }
        resolve(false);
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
    );
  });
}

async function togglePanel(targetPanel, openState = null) {
  const allPanels = [dom.companyPanel, dom.marketPanel, dom.kbPanel, dom.geoPanel, dom.settingsPanel];
  const willOpen = openState !== null ? openState : targetPanel?.classList.contains('hidden');

  for (const p of allPanels) {
    if (!p) continue;
    p.classList.toggle('hidden', !(p === targetPanel && willOpen));
  }

  if (willOpen && targetPanel) {
    targetPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  if (willOpen && targetPanel === dom.geoPanel) {
    mapController?.ensureSalonMap?.();
    setTimeout(() => forceMapResize(), 120);
    if (activeGpsState.lat === null && activeGpsState.lon === null) {
      await autoLocateDeviceGps(false, false);
    }
    return;
  }

  if (willOpen && (targetPanel === dom.marketPanel || targetPanel === dom.companyPanel)) {
    updateCityPlaceholder();
  }
}

function closeTopDrawers() {
  for (const d of [dom.companyPanel, dom.marketPanel, dom.kbPanel, dom.geoPanel, dom.settingsPanel]) {
    d?.classList.add('hidden');
  }
}

function scrollChatToBottom() {
  if (!dom.chatFeed) return;
  requestAnimationFrame(() => {
    dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
  });
}

function renderMessageElement(msg) {
  const card = document.createElement('article');
  const borderCls = msg.borderClass || 'border-gray-800';
  const styleCls = msg.styleClass || 'text-gray-100';
  card.className = `rounded-2xl border ${borderCls} bg-gray-900/85 p-3 space-y-1.5`;

  const header = document.createElement('div');
  header.className = 'flex flex-wrap items-center justify-between gap-2 text-xs';

  const senderSpan = document.createElement('span');
  senderSpan.className = `font-semibold ${styleCls}`;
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
    const compactFact = safeTrim(msg.text)
      .replace(/\s+/g, ' ')
      .slice(0, 260);
    const alreadySaved = isFactInKnowledgeBase(compactFact);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = alreadySaved
      ? 'text-xs bg-purple-950/80 text-purple-200 border border-purple-700/60 px-3 py-1.5 rounded-lg font-medium cursor-pointer'
      : 'text-xs bg-purple-700 hover:bg-purple-600 text-white px-3 py-1.5 rounded-lg font-medium cursor-pointer';
    saveBtn.textContent = alreadySaved ? '✓ Tudásbázisban' : 'Mentés tudásbázisba';
    saveBtn.addEventListener('click', () => {
      const res = addFactToKnowledgeBase(compactFact, [
        msg.sender || '',
        msg.modelTag || '',
        msg.channelCitation || ''
      ]);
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

  if (hasAction) {
    card.appendChild(actionRow);
  }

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
  for (const msg of messages) {
    frag.appendChild(renderMessageElement(msg));
  }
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
    if (!anyDrawerOpen) {
      scrollChatToBottom();
    }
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
  if (dom.channelSearchInput) {
    dom.channelSearchInput.placeholder = meta.placeholder;
  }
  if (dom.channelGuideText) {
    dom.channelGuideText.textContent = meta.guide;
  }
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
  if (dom.jobFilterWrap) {
    dom.jobFilterWrap.classList.toggle('hidden', topic !== 'jobs');
  }
  updateChannelSearchGuide();
}

function syncSettingsForm() {
  if (dom.endpointInput) dom.endpointInput.value = appConfig.endpoint || '';
  if (dom.modelInput) dom.modelInput.value = appConfig.model || '';
  if (dom.maxTokensInput) dom.maxTokensInput.value = appConfig.maxTokens || 768;
  if (dom.apiKeyInput) dom.apiKeyInput.value = appConfig.apiKey || '';
  syncMemberOverrideForm();
}

function syncMemberOverrideForm() {
  const ov = appConfig.overrides?.[activeOverrideMember] || { endpoint: '', model: '', apiKey: '' };
  const labelName = activeOverrideMember === 'lilla' ? 'Lilla' : 'Kódex';
  if (dom.memberOverrideLabel) {
    const hasCustom = Boolean(ov.endpoint || ov.model || ov.apiKey);
    dom.memberOverrideLabel.textContent = hasCustom
      ? `${labelName} egyéni beállításai aktívak.`
      : `${labelName} az alap beállításokat használja.`;
  }
  if (dom.memberEndpointInput) dom.memberEndpointInput.value = ov.endpoint || '';
  if (dom.memberModelInput) dom.memberModelInput.value = ov.model || '';
  if (dom.memberApiKeyInput) dom.memberApiKeyInput.value = ov.apiKey || '';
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
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: 'user', content: 'Mondj egyetlen szót: OK' }],
        temperature: 0.1,
        max_tokens: 32
      })
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`HTTP ${res.status}: ${txt.slice(0, 100)}`);
    }
    const data = await res.json();
    const out = safeTrim(data?.choices?.[0]?.message?.content) || 'Válasz érkezett';
    if (dom.settingsStatus) dom.settingsStatus.textContent = `Sikeres kapcsolat (${cfg.model}): ${out}`;
  } catch (err) {
    if (dom.settingsStatus) dom.settingsStatus.textContent = `API hiba: ${err.message}`;
  }
}

function captureMapPlacesFromSources(sources, gpsCoords = null) {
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
        const placePart = city && !name.toLowerCase().includes(city.toLowerCase())
          ? `${name} – ${city}${distPart}`
          : `${name}${distPart}`;
        collected.push(placePart);
      }
    }
  }

  const filtered = filterNearbyPlaces(collected, hasGps);
  lastMapPlaces = filtered;
  return filtered;
}

function buildKeywordRescueNote(topic, queryText, targetCity = '') {
  const cleanQuery = safeTrim(queryText);
  const cityLabel = sanitizeCityName(targetCity) || 'a tartózkodási helyed';

  if (topic === 'geo' || topic === 'company') {
    return [
      `Lilla (${cityLabel}): A „${cleanQuery}” keresésre most nincs közeli (${MAX_NEARBY_KM} km-en belüli) találat itt.`,
      `Kódex: Nézd meg a JóSzaki oldalt az alábbi gombbal, vagy mentsd el a Saját tudásbázisba, amit már ismersz.`
    ].join('\n\n');
  }

  if (topic === 'wiki') {
    return [
      `Lilla: A „${cleanQuery}” kifejezésre most nem adott találatot a Wikipédia / Wikidata.`,
      `Kódex: Írj be 1–2 szavas, letisztult címszót.`
    ].join('\n\n');
  }

  if (topic === 'jobs') {
    return [
      `Lilla: A „${cleanQuery}” keresésre most nem jelent meg állástalálat ezen a szűrésen.`,
      `Kódex: Próbálj pontosabb munkakört vagy tágabb térséget a szűrőben.`
    ].join('\n\n');
  }

  if (topic === 'trade') {
    return [
      `Lilla: A „${cleanQuery}” kifejezésre most nem érkezett találat.`,
      `Kódex: Próbálj pontosabb tárgynevet, és nyisd meg a Piac panel linkjeit.`
    ].join('\n\n');
  }

  return [
    `Lilla: A „${cleanQuery}” kulcsszóra most nem adott találatot a kiválasztott csatorna.`,
    `Kódex: Próbálj 1–3 konkrét kulcsszót, vagy válts „Automata” csatornára.`
  ].join('\n\n');
}

function resolveEffectiveCitation(sources, fallbackTopicLabel) {
  const names = (sources || [])
    .map(s => s?.source || s?.type)
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i);
  if (names.length) return names.join(' · ');
  if (/wikipédia/i.test(fallbackTopicLabel)) return 'Wikipédia / Wikidata';
  if (/térkép|cégkereső/i.test(fallbackTopicLabel)) return 'Saját tudásbázis · Wikidata · OpenStreetMap';
  return fallbackTopicLabel || 'Külső csatorna';
}

function normalizeCompanyDedupKey(name, city) {
  const cleanName = safeTrim(name)
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[.,\-–—_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanCity = sanitizeCityName(city).toLowerCase();
  return `${cleanName}|${cleanCity}`;
}

function buildOsmCategorySelectors(sector, targetFilter) {
  const lower = String(sector || '').toLowerCase();
  const clauses = [];

  if (lower.includes('autószerelő') || lower.includes('autószerviz') || lower.includes('autójavít') || lower.includes('szerviz')) {
    clauses.push(`node${targetFilter}["shop"="car_repair"];`);
    clauses.push(`way${targetFilter}["shop"="car_repair"];`);
  }

  if (lower.includes('villanyszerelő') || lower.includes('villanyszerelés') || lower.includes('villamosság')) {
    clauses.push(`node${targetFilter}["craft"="electrician"];`);
    clauses.push(`way${targetFilter}["craft"="electrician"];`);
  }

  if (lower.includes('gumiszerviz') || lower.includes('gumis')) {
    clauses.push(`node${targetFilter}["shop"="tyres"];`);
    clauses.push(`way${targetFilter}["shop"="tyres"];`);
  }

  if (lower.includes('vízvezeték') || lower.includes('gázszerelő') || lower.includes('fűtésszerelő')) {
    clauses.push(`node${targetFilter}["craft"="plumber"];`);
    clauses.push(`way${targetFilter}["craft"="plumber"];`);
    clauses.push(`node${targetFilter}["craft"="hvac"];`);
    clauses.push(`way${targetFilter}["craft"="hvac"];`);
  }

  if (lower.includes('festő') || lower.includes('mázoló') || lower.includes('szobafestő')) {
    clauses.push(`node${targetFilter}["craft"="painter"];`);
    clauses.push(`way${targetFilter}["craft"="painter"];`);
  }

  if (lower.includes('klíma') || lower.includes('hűtéstechnika')) {
    clauses.push(`node${targetFilter}["craft"="hvac"];`);
    clauses.push(`way${targetFilter}["craft"="hvac"];`);
  }

  if (lower.includes('ács') || lower.includes('asztalos')) {
    clauses.push(`node${targetFilter}["craft"="carpenter"];`);
    clauses.push(`way${targetFilter}["craft"="carpenter"];`);
  }

  if (lower.includes('kerékpár') || lower.includes('bicikli')) {
    clauses.push(`node${targetFilter}["shop"="bicycle"];`);
    clauses.push(`way${targetFilter}["shop"="bicycle"];`);
  }

  return clauses;
}

function fetchLocalKbCompanies(sector, targetCity, gpsCoords = null) {
  const variants = buildKeywordVariants(sector).map(v => v.toLowerCase());
  const cleanCity = sanitizeCityName(targetCity).toLowerCase();
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cleanCity && !hasGps) return [];

  const hits = [];

  for (const item of knowledgeBase) {
    const kwStr = (item.keywords || []).join(' ').toLowerCase();
    const factStr = safeTrim(item.fact).toLowerCase();
    const combined = `${kwStr} ${factStr}`;

    const matchesSector = variants.some(v => v && combined.includes(v));
    if (!matchesSector) continue;
    if (cleanCity && !combined.includes(cleanCity)) continue;

    hits.push({
      name: item.fact,
      city: sanitizeCityName(targetCity),
      addr: (item.keywords || []).join(', '),
      mapQuery: [item.fact, sanitizeCityName(targetCity)].filter(Boolean).join(', '),
      source: 'Saját tudásbázis'
    });
  }

  return hits.slice(0, 10);
}

async function fetchWikidataCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cityPart && !hasGps) return [];

  const term = [sector, cityPart].filter(Boolean).join(' ');
  if (!term) return [];

  try {
    const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(term)}&language=hu&limit=8&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const rows = Array.isArray(data?.search) ? data.search : [];
    const found = [];
    const seen = new Set();

    for (const r of rows) {
      if (!r?.label) continue;
      const label = safeTrim(r.label);
      const desc = safeTrim(r?.description);
      if (cityPart && !cityMatchesTarget('', cityPart, `${label} ${desc}`)) continue;

      const key = normalizeCompanyDedupKey(label, cityPart);
      if (seen.has(key)) continue;
      seen.add(key);

      found.push({
        name: label,
        city: cityPart,
        addr: desc,
        mapQuery: [label, cityPart].filter(Boolean).join(', '),
        source: 'Wikidata'
      });
    }
    return found.slice(0, 8);
  } catch (_) {
    return [];
  }
}

async function fetchNominatimCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cityPart && !hasGps) return [];

  const variants = buildKeywordVariants(sector).slice(0, 2);
  const queries = variants.map(kw => (cityPart ? `${kw} ${cityPart}` : kw));

  const found = [];
  const seen = new Set();

  let viewboxParam = '';
  if (hasGps) {
    const delta = 0.25;
    const left = (gpsCoords.lon - delta).toFixed(5);
    const right = (gpsCoords.lon + delta).toFixed(5);
    const top = (gpsCoords.lat + delta).toFixed(5);
    const bottom = (gpsCoords.lat - delta).toFixed(5);
    viewboxParam = `&viewbox=${left},${top},${right},${bottom}&bounded=${cityPart ? '0' : '1'}`;
  }

  for (const q of queries) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=12&accept-language=hu${viewboxParam}&q=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const rows = await res.json();
      if (!Array.isArray(rows)) continue;

      for (const r of rows) {
        const displayName = safeTrim(r?.display_name);
        const firstPart = safeTrim(r?.name || displayName.split(',')[0]);
        if (!firstPart) continue;

        const addr = r?.address || {};
        const resolvedCity = sanitizeCityName(addr.city || addr.town || addr.village || addr.municipality);
        const latNum = Number(r?.lat);
        const lonNum = Number(r?.lon);

        if (hasGps && !Number.isNaN(latNum) && !Number.isNaN(lonNum)) {
          const distKm = haversineKm(gpsCoords.lat, gpsCoords.lon, latNum, lonNum);
          if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) continue;
        }

        if (cityPart && !cityMatchesTarget(resolvedCity, cityPart, displayName)) {
          continue;
        }

        const effectiveCity = resolvedCity || cityPart;
        const key = normalizeCompanyDedupKey(firstPart, effectiveCity);
        if (seen.has(key)) continue;
        seen.add(key);

        const roadLine = [addr.road, addr.house_number].filter(Boolean).join(' ');
        const mapQuery = [firstPart, roadLine, effectiveCity].filter(Boolean).join(', ');
        found.push({
          name: firstPart,
          city: effectiveCity,
          addr: roadLine || '',
          mapQuery,
          lat: latNum,
          lon: lonNum,
          source: 'OpenStreetMap / Nominatim'
        });
      }
    } catch (_) {}
    if (found.length >= 12) break;
  }

  return found.slice(0, 12);
}

async function fetchOverpassCompanies(sector, targetCity, gpsCoords = null) {
  const cityPart = sanitizeCityName(targetCity);
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  if (!cityPart && !hasGps) return [];

  const variants = buildKeywordVariants(sector)
    .slice(0, 4)
    .map(v => escapeRegex(v))
    .filter(Boolean);
  const regexPattern = variants.join('|');
  if (!regexPattern) return [];

  const blocks = [];

  if (cityPart) {
    const escapedCity = cityPart.replace(/"/g, '');
    const catSelectors = buildOsmCategorySelectors(sector, '(area.a)');
    blocks.push(`area["name"="${escapedCity}"]["boundary"~"administrative|place"]->.a;`);
    blocks.push(`(${[
      ...catSelectors,
      `node(area.a)["name"~"${regexPattern}",i];`,
      `way(area.a)["name"~"${regexPattern}",i];`
    ].join('')});`);
  } else if (hasGps) {
    const around = `(around:${MAX_NEARBY_KM * 1000},${gpsCoords.lat},${gpsCoords.lon})`;
    const catAround = buildOsmCategorySelectors(sector, around);
    blocks.push(`(${[
      ...catAround,
      `node${around}["name"~"${regexPattern}",i];`,
      `way${around}["name"~"${regexPattern}",i];`
    ].join('')});`);
  }

  if (!blocks.length) return [];

  const overpassQuery = `[out:json][timeout:10];${blocks.join('')}out center 25;`;
  const varLower = buildKeywordVariants(sector).map(v => v.toLowerCase());

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(overpassQuery)}`
    });
    if (!res.ok) return [];
    const data = await res.json();
    const elements = Array.isArray(data?.elements) ? data.elements : [];
    const items = [];
    const seen = new Set();

    for (const el of elements) {
      const tags = el?.tags || {};
      const name = safeTrim(tags.name || tags['name:hu'] || tags.operator || tags.brand);
      if (!name) continue;

      const roadLine = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
      const tagBlob = `${name} ${roadLine} ${tags.craft || ''} ${tags.shop || ''} ${tags.description || ''}`.toLowerCase();
      const matchesTerm = varLower.some(t => t && tagBlob.includes(t));
      const isCraftOrShop = Boolean(tags.craft || tags.shop);

      if (!matchesTerm && !isCraftOrShop) continue;

      const lat = typeof el?.lat === 'number' ? el.lat : el?.center?.lat;
      const lon = typeof el?.lon === 'number' ? el.lon : el?.center?.lon;

      if (hasGps && typeof lat === 'number' && typeof lon === 'number') {
        const distKm = haversineKm(gpsCoords.lat, gpsCoords.lon, lat, lon);
        if (typeof distKm === 'number' && distKm > MAX_NEARBY_KM) continue;
      }

      const resolvedCity = sanitizeCityName(tags['addr:city']);
      if (cityPart && resolvedCity && !cityMatchesTarget(resolvedCity, cityPart)) continue;

      const effectiveCity = resolvedCity || cityPart;
      const key = normalizeCompanyDedupKey(name, effectiveCity);
      if (seen.has(key)) continue;
      seen.add(key);

      const mapQuery = [name, roadLine, effectiveCity].filter(Boolean).join(', ');

      items.push({
        name,
        city: effectiveCity,
        addr: roadLine || (tags.craft || tags.shop || ''),
        mapQuery,
        lat,
        lon,
        source: 'OpenStreetMap / Overpass'
      });
    }

    return items.slice(0, 20);
  } catch (_) {
    return [];
  }
}

function renderCompanyResults(companies, sectorQuery, targetCity, citationText, rescueText = '') {
  if (!dom.companyResultsList) return;
  dom.companyResultsList.innerHTML = '';

  const cityDisplay = sanitizeCityName(targetCity) || 'GPS tartózkodási hely';
  const joSzakiUrl = buildJoSzakiSearchUrl(sectorQuery, targetCity);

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

    const factSummary = [
      c.name,
      c.addr && c.addr !== c.name ? c.addr : '',
      c.city || cityDisplay
    ].filter(Boolean).join(' · ');
    const alreadySaved = isFactInKnowledgeBase(factSummary);

    const saveKbBtn = document.createElement('button');
    saveKbBtn.type = 'button';
    saveKbBtn.className = alreadySaved
      ? 'text-[11px] bg-purple-950/80 text-purple-200 border border-purple-700/60 px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer'
      : 'text-[11px] bg-purple-700 hover:bg-purple-600 text-white px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer';
    saveKbBtn.textContent = alreadySaved ? '✓ Tudásbázisban' : 'Mentés tudásbázisba';
    saveKbBtn.addEventListener('click', () => {
      const res = addFactToKnowledgeBase(factSummary, [
        sectorQuery,
        c.city || cityDisplay,
        c.source
      ]);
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
      if (dom.geoSearchInput) {
        dom.geoSearchInput.value = c.mapQuery;
      }
      if (typeof c.lat === 'number' && typeof c.lon === 'number' && !Number.isNaN(c.lat) && !Number.isNaN(c.lon)) {
        selectedDestination = { label: c.mapQuery, lat: c.lat, lon: c.lon };
        updateExternalNavLinks(c.mapQuery, c.lat, c.lon);
        await focusMapNow(c.lat, c.lon, c.mapQuery, 15);
        if (activeGpsState.lat !== null && activeGpsState.lon !== null) {
          await drawOsrmRoute(activeGpsState.lat, activeGpsState.lon, c.lat, c.lon, c.mapQuery);
        }
        if (dom.geoStatusSub) {
          dom.geoStatusSub.textContent = `Célpont kiválasztva: ${c.mapQuery}`;
        }
      } else {
        await togglePanel(dom.geoPanel, true);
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
    const rawSector = safeTrim(dom.companySectorInput?.value || dom.companyTradeSelect?.value);
    const sector = normalizeSectorInput(rawSector);
    if (dom.companySectorInput && sector && safeTrim(dom.companySectorInput.value) !== sector) {
      dom.companySectorInput.value = sector;
    }

    const explicitCity = sanitizeCityName(dom.companyCityInput?.value);

    if (!sector) {
      if (dom.companyStatusLine) {
        dom.companyStatusLine.textContent = 'Válassz szakmát a 100-as listából, vagy írj be szakmát/kulcsszót.';
      }
      dom.companySectorInput?.focus();
      return;
    }

    if (!explicitCity && activeGpsState.lat === null && activeGpsState.lon === null) {
      await autoLocateDeviceGps(true, false);
    }

    const loc = getEffectiveLocationContext();
    const hasGps = typeof loc.lat === 'number' && typeof loc.lon === 'number' && !Number.isNaN(loc.lat) && !Number.isNaN(loc.lon);
    const targetCity = explicitCity || loc.queryCity || '';

    if (!targetCity && !hasGps) {
      const noLocMsg = [
        `Lilla: A „${sector}” kereséshez még nincs GPS-helyadatod és település sincs megadva.`,
        `Kódex: Kattints a „Jelenlegi helyadat” gombra, vagy írj be egy települést a Település mezőbe.`
      ].join('\n\n');

      if (dom.companyStatusLine) {
        dom.companyStatusLine.textContent = 'Adj meg települést, vagy engedélyezd a GPS helyadatot.';
      }
      renderCompanyResults([], sector, 'GPS helyadat', 'Saját tudásbázis · Wikidata · OpenStreetMap', noLocMsg);
      await appendMessage({
        sender: 'Cégkereső · Lilla & Kódex',
        modelTag: `${sector} · Helyadat hiányzik`,
        text: noLocMsg,
        actionUrl: buildJoSzakiSearchUrl(),
        actionLabel: `Nézd meg a JóSzaki oldalon (${sector})`,
        styleClass: 'text-teal-300',
        borderClass: 'border-teal-500/40',
        channelCitation: 'Saját tudásbázis · Wikidata · OpenStreetMap',
        showDisclaimer: true
      });
      setStatus('Helyadat szükséges a kereséshez');
      return;
    }

    const locationLabelForUi = targetCity || loc.coordsText || 'GPS helyadat';

    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = `Cégkeresés (${sector} · ${locationLabelForUi})...`;
    }
    setStatus(`Cégkeresés · ${sector} · ${locationLabelForUi}`);

    const gpsFilter = hasGps ? { lat: loc.lat, lon: loc.lon } : null;
    const kbItems = fetchLocalKbCompanies(sector, targetCity, gpsFilter);
    const [overpassItems, nominatimItems, wikidataItems] = await Promise.all([
      fetchOverpassCompanies(sector, targetCity, gpsFilter),
      fetchNominatimCompanies(sector, targetCity, gpsFilter),
      fetchWikidataCompanies(sector, targetCity, gpsFilter)
    ]);

    const merged = [];
    const pushUnique = (list) => {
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
    };

    pushUnique(kbItems);
    pushUnique(overpassItems);
    pushUnique(nominatimItems);
    pushUnique(wikidataItems);

    const companies = merged.slice(0, 20);
    const activeSources = [];
    if (kbItems.length) activeSources.push({ source: 'Saját tudásbázis' });
    if (overpassItems.length) activeSources.push({ source: 'OpenStreetMap / Overpass' });
    if (nominatimItems.length) activeSources.push({ source: 'OpenStreetMap / Nominatim' });
    if (wikidataItems.length) activeSources.push({ source: 'Wikidata' });

    const citationText = resolveEffectiveCitation(activeSources, 'Saját tudásbázis · Wikidata · OpenStreetMap');
    const rescueText = buildKeywordRescueNote('company', sector, targetCity || locationLabelForUi);
    const joSzakiUrl = buildJoSzakiSearchUrl(sector, targetCity || locationLabelForUi);

    renderCompanyResults(companies, sector, targetCity || locationLabelForUi, citationText, rescueText);

    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = companies.length
        ? `${companies.length} találat (${locationLabelForUi}) — kattints a „Mentés tudásbázisba” vagy a „Térkép keresőbe” gombra.`
        : `Nincs közeli találat erre: ${sector} (${locationLabelForUi}) — nézd meg a JóSzaki oldalon.`;
    }

    const formattedList = companies
      .slice(0, 10)
      .map(c => {
        const distStr = hasGps && typeof c.lat === 'number' && typeof c.lon === 'number'
          ? ` (~${haversineKm(loc.lat, loc.lon, c.lat, c.lon).toFixed(1)} km)`
          : '';
        return `${c.name}${c.addr ? ' – ' + c.addr : ''}${c.city ? ' (' + c.city + ')' : ''}${distStr}`;
      });

    const cardText = companies.length
      ? formatLillaKodexCard(
        `ezeket találtam erre (${sector}):`,
        formattedList,
        'Kattints a „Térkép keresőbe” gombra az útvonalhoz, vagy mentsd el a jó helyeket a Tudásbázisba.',
        locationLabelForUi
      )
      : rescueText;

    await appendMessage({
      sender: 'Cégkereső · Lilla & Kódex',
      modelTag: `${sector} · ${locationLabelForUi}`,
      text: cardText,
      actionUrl: joSzakiUrl,
      actionLabel: companies.length
        ? `További szakemberek a JóSzaki oldalon (${sector})`
        : `Nézd meg a JóSzaki oldalon (${sector} · ${locationLabelForUi})`,
      styleClass: 'text-teal-300',
      borderClass: 'border-teal-500/40',
      channelCitation: citationText,
      showDisclaimer: true
    });
    setStatus(`Cégkeresés kész · ${locationLabelForUi}`);
  } catch (err) {
    if (dom.companyStatusLine) {
      dom.companyStatusLine.textContent = `Cégkeresési hiba: ${err.message}`;
    }
    setStatus('Cégkeresési hiba');
  } finally {
    isActionBusy = false;
  }
}

function formatChannelSearchResult(sources, gpsCoords = null) {
  const hasGps = gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lon === 'number';
  const lines = [];
  const sourceNames = [];

  for (const s of (sources || [])) {
    const srcTitle = s.source || s.type || 'Külső csatorna';
    if (!sourceNames.includes(srcTitle)) sourceNames.push(srcTitle);

    if (s.type === 'local_kb') {
      lines.push(s.fact);
    } else if (s.type === 'overpass_poi' || s.type === 'place') {
      const nearby = filterNearbyPlaces(s.places || [], hasGps);
      for (const p of nearby) lines.push(p);
    } else if (s.type === 'jobs') {
      for (const l of (s.listings || [])) lines.push(l);
    } else if (s.type === 'jobs_no_match') {
      lines.push(s.note);
    } else if (s.type === 'trade_survey') {
      lines.push(s.message);
    } else if (s.type === 'vehicle_vin') {
      lines.push(`VIN (${s.vin}): ${s.details}`);
    } else if (s.type === 'vehicle_recalls') {
      lines.push(`${s.vehicle}: ${s.items.join(' · ')}`);
    } else if (s.type === 'vehicle_make') {
      lines.push(`${s.make} modellek: ${s.models.join(', ')}`);
    } else if (s.type === 'tech_tools') {
      for (const t of (s.items || [])) lines.push(t);
    } else if (s.type === 'weather') {
      lines.push(`${s.placeName}: ${s.temp} °C (hőérzet: ${s.feelsLike} °C, szél: ${s.wind} km/h)`);
    } else if (s.type === 'fx') {
      lines.push(`1 ${s.pair.split('/')[0]} = ${s.rate} ${s.pair.split('/')[1]}${s.date ? ' (' + s.date + ')' : ''}`);
    } else if (s.type === 'holidays') {
      lines.push(`${s.year} ünnepnapok: ${s.holidays.join(' · ')}`);
    } else if (s.type === 'safety_fda') {
      lines.push(`${s.subject}: ${s.info}`);
    } else if (s.type === 'wikidata') {
      lines.push(`${s.label}: ${s.description}`);
    } else if (s.type === 'wiki') {
      lines.push(`${s.title}: ${s.summary}`);
    } else if (s.message) {
      lines.push(s.message);
    }
  }

  const uniqueLines = [...new Set(lines.map(l => safeTrim(l)).filter(Boolean))];
  return {
    bodyText: uniqueLines.join('\n'),
    uniqueLines,
    citationText: sourceNames.join(' · ')
  };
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
      saveMarketInputs();
      await togglePanel(dom.marketPanel, true);
    }

    const res = await channelsController.fetchLiveWebData(effectiveQuery, topic, subtopic, jobFilter);
    const sources = Array.isArray(res?.sources) ? res.sources : [];
    const { uniqueLines, citationText } = formatChannelSearchResult(sources, hasGps ? { lat: loc.lat, lon: loc.lon } : null);
    const finalCitation = citationText || resolveEffectiveCitation(sources, topicLabel);
    const isTradeOrGeo = topic === 'geo' || topic === 'auto';

    const cardBody = uniqueLines.length
      ? formatLillaKodexCard(
        `ezeket találtam erre (${effectiveQuery}):`,
        uniqueLines,
        'Ha valamelyik hasznos, mentsd el a Tudásbázisba, vagy pontosíts kulcsszóval.',
        loc.displayLabel
      )
      : buildKeywordRescueNote(topic, effectiveQuery, loc.queryCity);

    await appendMessage({
      sender: `Csatornakereső · ${topicLabel}`,
      modelTag: `Kulcsszó: ${effectiveQuery}`,
      text: cardBody,
      actionUrl: !uniqueLines.length && isTradeOrGeo ? buildJoSzakiSearchUrl(effectiveQuery, loc.queryCity) : '',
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

  if (!rawQuery) {
    if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Aktuális helyadat: ${loc.displayLabel}. Írj be egy célpontot.`;
    return;
  }

  await togglePanel(dom.geoPanel, true);
  mapController?.ensureSalonMap?.();

  if (hasGps) {
    await focusMapNow(loc.lat, loc.lon, loc.displayLabel, 14);
  }

  if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Keresés innen (${loc.displayLabel}): ${rawQuery}...`;

  try {
    const poiRes = await channelsController.fetchLiveWebData(rawQuery, 'geo', 'poi', '');
    const sources = Array.isArray(poiRes?.sources) ? poiRes.sources : [];
    captureMapPlacesFromSources(sources, hasGps ? { lat: loc.lat, lon: loc.lon } : null);

    const allEntries = sources
      .flatMap(s => Array.isArray(s.rawEntries) ? s.rawEntries : [])
      .filter(p => typeof p?.lat === 'number' && typeof p?.lon === 'number')
      .filter(p => {
        if (!hasGps) return true;
        const distKm = haversineKm(loc.lat, loc.lon, p.lat, p.lon);
        return typeof distKm === 'number' ? distKm <= MAX_NEARBY_KM : true;
      });

    const firstPlace = allEntries[0];

    if (firstPlace) {
      const singleLabel = safeTrim(firstPlace.addr || firstPlace.name) || rawQuery;
      selectedDestination = { label: singleLabel, lat: firstPlace.lat, lon: firstPlace.lon };
      updateExternalNavLinks(singleLabel, firstPlace.lat, firstPlace.lon);
      await focusMapNow(firstPlace.lat, firstPlace.lon, singleLabel, 15);
      if (hasGps) {
        await drawOsrmRoute(loc.lat, loc.lon, firstPlace.lat, firstPlace.lon, singleLabel);
      }
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Találatok megjelentek · Aktuális hely: ${loc.displayLabel}`;
      return;
    }

    const hit = await mapController.geocodePlaceHungary(rawQuery);
    if (hit) {
      const distKm = hasGps ? haversineKm(loc.lat, loc.lon, hit.lat, hit.lon) : null;
      if (hasGps && typeof distKm === 'number' && distKm > MAX_NEARBY_KM) {
        if (dom.geoStatusSub) {
          dom.geoStatusSub.textContent = `A „${rawQuery}” találat túl messze van (${distKm.toFixed(0)} km > ${MAX_NEARBY_KM} km).`;
        }
        return;
      }
      const hitLabel = safeTrim(hit.label) || rawQuery;
      selectedDestination = { label: hitLabel, lat: hit.lat, lon: hit.lon };
      updateExternalNavLinks(hitLabel, hit.lat, hit.lon);
      await focusMapNow(hit.lat, hit.lon, hitLabel, 15);
      if (hasGps) {
        await drawOsrmRoute(loc.lat, loc.lon, hit.lat, hit.lon, hitLabel);
      }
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

  closeTopDrawers();

  if (options.topic && dom.topicSelect) {
    dom.topicSelect.value = options.topic;
    populateSubtopics();
  }
  if (options.subtopic && dom.subtopicSelect) {
    dom.subtopicSelect.value = options.subtopic;
  }

  await appendMessage({
    sender: 'Te',
    text: cleaned,
    styleClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/30'
  });

  if (dom.userInput && !options.keepInput) {
    dom.userInput.value = '';
    dom.userInput.style.height = 'auto';
  }

  const loc = getEffectiveLocationContext();
  const locLine = loc.coordsText
    ? `Aktuális GPS helyadat: ${loc.displayLabel} (${loc.coordsText}).`
    : `Aktuális helyadat: ${loc.displayLabel}.`;
  const contextualPrompt = `${cleaned}\n[${locLine}]`;

  await roundController.runRound(contextualPrompt);
  scrollChatToBottom();
}

async function handleMarketShopOnMap() {
  saveMarketInputs();
  const survey = getTradeSurveyData();
  const loc = getEffectiveLocationContext();
  const itemPart = safeTrim(survey.item) || 'szaküzlet';

  if (dom.geoSearchInput) {
    dom.geoSearchInput.value = `${itemPart} szaküzlet`;
  }
  if (dom.topicSelect) {
    dom.topicSelect.value = 'geo';
    populateSubtopics();
  }
  if (dom.channelSearchInput) {
    dom.channelSearchInput.value = `${itemPart} szaküzlet`;
  }

  await handleMapSearch();

  const cardText = lastMapPlaces.length
    ? formatLillaKodexCard(
      `ezeket a közeli helyeket találtam (${itemPart}):`,
      lastMapPlaces,
      'A térképen megnézheted a pontos pontot, és ha kell, elmentheted a Tudásbázisba.',
      loc.displayLabel
    )
    : `Lilla (${loc.displayLabel}): Elindítottam a térképes keresést erre: ${itemPart} szaküzlet.\n\nKódex: Ha nem jelenik meg közeli találat, nézd meg a Piac panel külső linkjeit.`;

  await appendMessage({
    sender: 'Csatornakereső · Térkép & Útvonal',
    modelTag: `Kiindulópont: ${loc.displayLabel}`,
    text: cardText,
    styleClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/40',
    channelCitation: 'OpenStreetMap / Overpass / Nominatim',
    showDisclaimer: true
  });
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

  bindSafe(dom.toggleGeoBtn, 'click', () => togglePanel(dom.geoPanel));
  bindSafe(dom.toggleCompanyBtn, 'click', () => togglePanel(dom.companyPanel));
  bindSafe(dom.closeGeoBtn, 'click', () => togglePanel(dom.geoPanel, false));
  bindSafe(dom.leadThereBtn, 'click', handleLeadThere);
  bindSafe(dom.toggleMarketBtn, 'click', () => togglePanel(dom.marketPanel));
  bindSafe(dom.toggleKbBtn, 'click', () => togglePanel(dom.kbPanel));
  bindSafe(dom.toggleSettingsBtn, 'click', () => {
    syncSettingsForm();
    togglePanel(dom.settingsPanel);
  });

  bindSafe(dom.companySearchBtn, 'click', handleCompanySearch);
  bindSafe(dom.companySectorInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCompanySearch();
    }
  });
  bindSafe(dom.companyCityInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCompanySearch();
    }
  });

  bindSafe(dom.topicSelect, 'change', populateSubtopics);
  bindSafe(dom.channelSearchBtn, 'click', handleChannelSearch);
  bindSafe(dom.channelSearchInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleChannelSearch();
    }
  });

  bindSafe(dom.currentLocBtn, 'click', async () => {
    await autoLocateDeviceGps(false, true);
  });
  bindSafe(dom.liveGpsBtn, 'click', () => {
    if (!mapController) return;
    if (mapController.isLiveGpsActive?.()) {
      mapController.stopLiveGps?.();
    } else {
      mapController.startLiveGps?.();
    }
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
    updateCityPlaceholder();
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
    bindSafe(inp, 'input', () => refreshMarketLinks());
  }
  bindSafe(dom.marketCityInput, 'input', updateCityPlaceholder);

  bindSafe(dom.marketApplyBtn, 'click', async () => {
    saveMarketInputs();
    const survey = getTradeSurveyData();
    const itemText = safeTrim(survey.item);
    const loc = getEffectiveLocationContext();
    const formatted = formatTradeSurveyText(
      itemText,
      dom.subtopicSelect?.value || 'buy',
      { ...survey, item: itemText }
    );
    setStatus(`Piaci szűrők frissítve · Helyadat: ${loc.displayLabel}`);
    closeTopDrawers();
    if (itemText) {
      await appendMessage({
        sender: 'Csatornakereső · Piac',
        modelTag: `Helyadat: ${loc.displayLabel}`,
        text: safeTrim(formatted),
        styleClass: 'text-amber-300',
        borderClass: 'border-amber-500/40',
        channelCitation: 'Vatera / Jófogás / Temu / eBay keresőlinkek',
        showDisclaimer: true
      });
    }
  });

  bindSafe(dom.marketMapShopBtn, 'click', handleMarketShopOnMap);

  bindSafe(dom.kbAddBtn, 'click', () => {
    const rawKw = safeTrim(dom.kbKeywordsInput?.value);
    const fact = safeTrim(dom.kbFactInput?.value);
    if (!fact) return;
    const keywords = rawKw
      ? rawKw.split(',').map(s => safeTrim(s)).filter(Boolean)
      : [];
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

  bindSafe(dom.sendBtn, 'click', () => {
    triggerUserPrompt(dom.userInput?.value || '');
  });

  bindSafe(dom.userInput, 'keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerUserPrompt(dom.userInput?.value || '');
    }
  });

  bindSafe(dom.stopBtn, 'click', () => {
    roundController?.stopRound?.();
  });

  bindSafe(dom.clearBtn, 'click', () => {
    messages = [];
    memorySummary = '';
    saveMessages();
    localStorage.removeItem(STORAGE_KEYS.memory);
    renderAllMessages();
  });

  bindSafe(dom.exportChatBtn, 'click', () => {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      messages,
      memorySummary,
      knowledgeBase
    }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether-szalon-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  bindSafe(dom.importChatBtn, 'click', () => {
    dom.importFileInput?.click();
  });

  bindSafe(dom.importFileInput, 'change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const data = JSON.parse(txt);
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
  runStep(loadMarketInputs);
  runStep(renderKbList);
  runStep(syncSettingsForm);
  runStep(renderAllMessages);

  runStep(() => {
    mapController = createMapController({
      fetchViaProxyOrDirect: async (url, opts) => {
        const res = await fetch(url, opts);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      },
      dom
    });
  });

  runStep(() => {
    channelsController = createChannelsController({
      getKnowledgeBase: () => knowledgeBase,
      getTradeSurveyData,
      buildMarketplaceLinks: (q) => refreshMarketLinks(q),
      formatTradeSurveyText: (u, sub) => formatTradeSurveyText(u, sub, getTradeSurveyData()),
      openMarketPanel: () => togglePanel(dom.marketPanel, true),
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
