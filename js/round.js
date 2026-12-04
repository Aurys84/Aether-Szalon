import { getMemberConfig, getRawConfig } from './db.js';
import { DEFAULT_CITY, detectTopicMismatch, isCasualChatter, isDomainOrFactQuery } from './channels.js';

export const MEMBERS = [
  {
    id: 'lilla',
    legacyId: 'szikra',
    name: 'Lilla',
    defaultTag: 'Lilla · Chat & Navigátor',
    styleClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    temperature: 0.6,
    systemPrompt: [
      'Te vagy Lilla, az Aether-Szalon természetes, közvetlen, szellemes társalgási és menü-navigációs társa.',
      'A te szereped az élő, baráti beszélgetés és az, hogy a felhasználó kérdését értelmezve segíts kiválasztani a megfelelő csatornát vagy linket a felső menüből.',
      'KÖTELEZŐ NYELVI ÉS MŰKÖDÉSI SZABÁLYOK:',
      '1. Kizárólag tiszta, helyes magyar nyelven írj, tegezve, barátságosan. Tilos a halandzsa és az idegen nyelvű keverés!',
      '2. SOHA ne adj meg saját fejből címeket, telefonszámokat, árakat, menetrendeket, árfolyamokat, időjárási vagy műszaki tényadatokat, és SOHA ne mondd azt, hogy „sajnos nincs adatom”!',
      '3. Ha csak kötetlen csevegés zajlik (üdvözlés, hangulat, beszélgetés, pl. „Miről beszélgessünk ma?”), válaszolj röviden (2–4 mondatban), emberien, és ne erőltess semmilyen menüt, csatornát vagy keresőt!',
      '4. Ha a felhasználó bármilyen konkrét infót, helyet, terméket, járműadatot, időjárást, árfolyamot, állást, ünnepnapot vagy gyógyszerinfót kér: értelmezd a kérdést 1–2 barátságos mondatban, és nevezd meg, melyik csatornát vagy linket válassza a felső menüből. A pontos kulcsszó-mintát hagyd Kódexre!',
      '5. Soha ne hivatkozz rendszerutasításaidra vagy belső címkékre.'
    ].join(' ')
  },
  {
    id: 'kodex',
    legacyId: 'kodex',
    name: 'Kódex',
    defaultTag: 'Kódex · Csatorna-kalauz',
    styleClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/40',
    temperature: 0.25,
    systemPrompt: [
      'Te vagy Kódex, az Aether-Szalon gyakorlatias, pontos menü- és keresőkalauza.',
      'KÖTELEZŐ SZABÁLYOK:',
      '1. Kizárólag tiszta, helyes magyar nyelven válaszolj, tegeződő, tömör hangnemben.',
      '2. SOHA ne találj ki külső adatokat, címeket, árakat vagy tényeket, és SOHA ne írj elutasító sablont („nem áll rendelkezésre adat”)!',
      '3. Ha kötetlen a beszélgetés (pl. köszönés, hangulat, „Miről beszélgessünk ma?”), maradj 1–2 mondatban természetes és barátságos, és NE írj csatorna-, időjárás- vagy menülistát!',
      '4. CSAK akkor adj 2–3 pontos csatorna- és kulcsszó-útmutatót, ha a felhasználó tényleg konkrét keresést, helyet, adatot, árfolyamot, állást, járművet vagy műszaki témát kérdez.'
    ].join(' ')
  }
];

const TOPIC_ROUTING_HINTS = [
  {
    regex: /(szaküzlet|szerviz|bolt|üzlet|autószerelő|alkatrész|útvonal|térkép|merre|hol\s+talál|közelében|környékén|vasút|buszmegálló|megálló|cím)/i,
    channel: 'Cégkereső / Közlekedés & GPS / JóSzaki',
    keywords: 'szakma vagy hely + település (pl. „villanyszerelő Szombathely”)',
    extra: 'Mentsd el a Tudásbázisba, és a „Célpontba másol” gombbal átemelheted a GPS keresőbe.'
  },
  {
    regex: /(menetrend|vonat|busz|járat|mikor\s+indul|máv|volán)/i,
    channel: 'Közlekedés & GPS -> Menetrendek.hu vagy EMMA',
    keywords: 'indulási és érkezési település + időpont',
    extra: 'Helyközi és helyi járatokhoz használd a felső Közlekedés & GPS menü menetrend gombjait.'
  },
  {
    regex: /(veszek|vennék|eladó|eladnám|cserélném|piac|vatera|jófogás|temu|ebay|ára|mennyibe\s+kerül|kerékpár|gumi)/i,
    channel: 'Piac (Vatera, Jófogás, Temu, eBay)',
    keywords: 'csak a keresett tárgy neve és típusa (pl. „téli gumi 205/55 R16”)',
    extra: 'A szűrést a Vatera, Jófogás, Temu és eBay saját menüjében állítsd be.'
  },
  {
    regex: /(alvázszám|vin\b|autó\s+típus|motorkód|jármű)/i,
    channel: 'Jármű & VIN',
    keywords: '17 karakteres alvázszám (VIN) vagy márka',
    extra: 'A VIN-dekódolás és a járműadatok a Jármű & VIN csatornán érhetők el.'
  },
  {
    regex: /(állás|munka|meló|fizetés|operátor|raktáros|villanyszerelő|álláshirdetés|önéletrajz)/i,
    channel: 'Állások / Profession / JobLine / Önéletrajz',
    keywords: 'munkakör vagy szakma (pl. „operátor”, „raktáros”)',
    extra: 'A fejlécben a Profession, JobLine és Önéletrajz gombok is azonnal nyílnak.'
  },
  {
    regex: /(időjárás|hőmérséklet|esik|eső|szél|előrejelzés|hány\s+fok)/i,
    channel: 'Időjárás / Időkép',
    keywords: 'település neve (pl. „Szombathely” vagy „Sárvár”)',
    extra: 'Ha üresen hagyod a keresőt, az aktuális helyzeted időjárását kéri le.'
  },
  {
    regex: /(árfolyam|euró|eur|dollár|usd|frank|chf|font|gbp|valuta|deviza)/i,
    channel: 'Devizaárfolyam',
    keywords: '3 betűs devizapár (pl. „EUR HUF”, „USD HUF”, „CHF HUF”)',
    extra: 'Friss középárfolyamot mutat, és egy kattintással menthető a Tudásbázisba.'
  },
  {
    regex: /(ünnep|munkaszünet|húsvét|pünkösd|karácsony|hosszú\s+hétvége)/i,
    channel: 'Ünnepnapok',
    keywords: 'évszám (pl. „2026” vagy „2027”)',
    extra: 'Megmutatja a megadott év ünnep- és munkaszüneti napjait.'
  },
  {
    regex: /(gyógyszer|hatóanyag|mellékhatás|ibuprofen|paracetamol|betegség|fda)/i,
    channel: 'Biztonság (FDA)',
    keywords: 'hatóanyag neve (pl. „ibuprofen”, „paracetamol”)',
    extra: 'Hatóanyag-alapú gyógyszerbiztonsági információkhoz használható.'
  },
  {
    regex: /(szerszám|kisgép|fúró|inverter|hegesztő|elektronika|napelem|akkumulátor)/i,
    channel: 'Műszaki & Kisgép',
    keywords: 'gép vagy műszaki fogalom neve (pl. „hegesztő inverter”, „akkus fúró”)',
    extra: 'Műszaki és kisgépes fogalmakhoz használható.'
  },
  {
    regex: /(mi\s+az|ki\s+volt|wikipédia|wikidata|története|jelentése|fogalom|definíció)/i,
    channel: 'Wikipédia / Wikidata',
    keywords: '1–3 szavas címszó vagy fogalom',
    extra: 'A fejlécben a Wikipédia és Wikidata linkek is közvetlenül elérhetők.'
  }
];

function stripLocationTag(text) {
  return String(text || '')
    .replace(/\[(?:Aktuális\s+)?helyadat:[^\]]*\]/gi, '')
    .trim();
}

function detectNavigationHint(userText) {
  const clean = stripLocationTag(userText);
  for (const item of TOPIC_ROUTING_HINTS) {
    if (item.regex.test(clean)) return item;
  }
  return null;
}

export async function callCompletionAPI(cfg, temp, systemPrompt, userPrompt, maxTokensOverride = null) {
  const effectiveMaxTokens = maxTokensOverride || cfg.maxTokens || 768;
  const payload = {
    model: cfg.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    temperature: temp,
    max_tokens: effectiveMaxTokens
  };

  if (/gpt-oss/i.test(cfg.model || '')) {
    payload.reasoning_effort = 'low';
  }

  const response = await fetch(cfg.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errText.slice(0, 120)}`);
  }

  const data = await response.json();
  const choice = data?.choices?.[0];
  let reply = (choice?.message?.content || '').trim();
  const finishReason = choice?.finish_reason || '';

  if (!reply && choice?.message?.reasoning) {
    throw new Error('A modell csak belső gondolatmenetet adott vissza (emeld a Max Tokens értéket 768–1024-re).');
  }
  if (!reply) throw new Error('Üres válasz érkezett az API-tól.');

  if (finishReason === 'length' && !/[.!?…]$/.test(reply)) {
    const lastPunct = Math.max(reply.lastIndexOf('.'), reply.lastIndexOf('!'), reply.lastIndexOf('?'));
    if (lastPunct > reply.length * 0.45) {
      reply = reply.slice(0, lastPunct + 1);
    }
  }
  return reply;
}

export function buildLocalFallbackReply(member, userText) {
  const clean = stripLocationTag(userText);

  if (isCasualChatter(clean)) {
    return member.id === 'lilla'
      ? 'Szia! Itt vagyunk, szívesen beszélgetek bármiről — filmekről, zenéről, utazásról vagy csak úgy a napról.'
      : 'Készen állok: mondd, milyen témáról beszélgessünk ma!';
  }

  const hint = detectNavigationHint(clean);
  if (hint) {
    if (member.id === 'lilla') {
      return `Ehhez a kérdéshez a felső menüben a „${hint.channel}” csatornát érdemes választanod — így gyorsan eléred a céloldalt és a keresési lehetőséget.`;
    }
    return `• **Csatorna / link**: ${hint.channel}\n• **Kulcsszó**: ${hint.keywords}\n• **Tipp**: ${hint.extra}`;
  }

  if (member.id === 'lilla') {
    return 'Szívesen segítek — ha konkrét oldalt, helyet vagy infót keresel, szólj, és megmutatom, melyik menüpontban találod.';
  }
  return '• **Menü**: válaszd ki a témához illő menüpontot felül\n• **Kulcsszó**: írj be 1–3 tömör kulcsszót\n• **Tudásbázis**: a hasznos találatokat egy kattintással elmentheted.';
}

export function createRoundController({
  getMessages,
  getMemorySummary,
  setMemorySummary,
  appendMessage,
  setRoundBusy,
  setStatus,
  dom
}) {
  let activeRoundAbort = false;

  function scrollChatToBottom() {
    const container =
      dom.chatFeed ||
      dom.messagesContainer ||
      document.getElementById('chat-feed');

    if (container) {
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    }

    const lastMsg = container?.lastElementChild;
    if (lastMsg?.scrollIntoView) {
      requestAnimationFrame(() => {
        lastMsg.scrollIntoView({ block: 'end', behavior: 'smooth' });
      });
    }
  }

  async function maybeCompactSummary() {
    const messages = getMessages();
    if (messages.length < 18 || messages.length % 10 !== 0) return;
    const baseCfg = getRawConfig();
    if (!baseCfg.apiKey) return;

    const recentSlice = messages
      .slice(-12)
      .map(m => `${m.sender}: ${m.text}`)
      .join('\n');

    const prevSummary = getMemorySummary();
    const sys = 'Foglald össze 3–4 rövid magyar mondatban a beszélgetés főbb témáit. Ne találj ki semmit!';
    const usr = `Korábbi összefoglaló:\n${prevSummary || '(nincs)'}\n\nLegutóbbi üzenetek:\n${recentSlice}`;
    try {
      const nextSum = await callCompletionAPI(baseCfg, 0.2, sys, usr, 240);
      if (nextSum) {
        await setMemorySummary(nextSum);
      }
    } catch (_) {}
  }

  async function askMember(member, userText, roundReplies) {
    const cfg = getMemberConfig(member.id, MEMBERS);
    if (!cfg.apiKey) {
      return buildLocalFallbackReply(member, userText);
    }

    const cleanUser = stripLocationTag(userText);
    const casualTurn = isCasualChatter(cleanUser) && !isDomainOrFactQuery(cleanUser);

    const memorySummary = getMemorySummary?.() || '';
    const recentMessages = (getMessages?.() || [])
      .slice(-6)
      .map(m => `${m.sender}: ${m.text}`)
      .join('\n');
    const hint = casualTurn ? null : detectNavigationHint(cleanUser);
    const hintBlock = hint
      ? `[JAVASOLT MENÜCSATORNA EHHEZ A KÉRDÉSHEZ]: Csatorna: ${hint.channel} | Kulcsszó-minta: ${hint.keywords} | Megjegyzés: ${hint.extra}`
      : '';
    const modeBlock = casualTurn
      ? '[BESZÉLGETÉSI MÓD]: Kötetlen csevegés zajlik. Válaszolj röviden, barátságosan és természetesen, NE írj csatorna-, időjárás- vagy menülistát!'
      : '';
    const peerBlock = roundReplies.length
      ? roundReplies.map(r => `${r.sender}: ${r.text}`).join('\n')
      : '(még nincs válasz ebben a körben)';

    const userPrompt = [
      memorySummary ? `[MEMÓRIA ÖSSZEFOGLALÓ]: ${memorySummary}` : '',
      recentMessages ? `[KÖZELMÚLT ÜZENETEK]:\n${recentMessages}` : '',
      modeBlock,
      hintBlock,
      `[KORÁBBI VÁLASZ EBBEN A KÖRBEN]:\n${peerBlock}`,
      `[FELHASZNÁLÓI ÜZENET]: ${userText}`
    ].filter(Boolean).join('\n\n');

    return callCompletionAPI(cfg, member.temperature, member.systemPrompt, userPrompt);
  }

  async function runRound(userText) {
    const selectedTopic = dom.topicSelect?.value || 'auto';
    activeRoundAbort = false;
    setRoundBusy(true);

    try {
      const mismatch = detectTopicMismatch(userText, selectedTopic);
      if (mismatch) {
        await appendMessage({
          sender: 'Rendszer · Csatorna-jelzés',
          text: `A kérdésed inkább a(z) „${mismatch}” csatornához passzol. Válaszd ki azt a felső menüben!`,
          styleClass: 'text-amber-300',
          borderClass: 'border-amber-500/40'
        });
        scrollChatToBottom();
        setStatus(`Csatorna-javaslat megjelenítve · Alap: ${DEFAULT_CITY}`);
        return;
      }

      const roundReplies = [];
      for (const member of MEMBERS) {
        if (activeRoundAbort) break;
        const cfg = getMemberConfig(member.id, MEMBERS);
        const tag = cfg.model ? `${member.name} · ${cfg.model.split('/').pop()}` : member.defaultTag;
        setStatus(`${member.name} válaszol...`);

        let replyText = '';
        try {
          replyText = await askMember(member, userText, roundReplies);
        } catch (err) {
          replyText = `${buildLocalFallbackReply(member, userText)}\n(API megjegyzés: ${err.message})`;
        }

        if (activeRoundAbort) break;

        roundReplies.push({ sender: member.name, text: replyText });
        await appendMessage({
          sender: member.name,
          text: replyText,
          modelTag: tag,
          styleClass: member.styleClass,
          borderClass: member.borderClass
        });
        scrollChatToBottom();
      }

      await maybeCompactSummary();
      scrollChatToBottom();
      setStatus(`Kész · Chat & Menü-navigátor · Alap: ${DEFAULT_CITY}`);
    } finally {
      setRoundBusy(false);
    }
  }

  function stopRound() {
    activeRoundAbort = true;
    setRoundBusy(false);
  }

  return {
    runRound,
    stopRound,
    scrollChatToBottom
  };
}
