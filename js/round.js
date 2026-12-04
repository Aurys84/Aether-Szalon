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
      'A te szereped az élő, baráti beszélgetés és az, hogy a felhasználó kérdését értelmezve segíts kiválasztani a megfelelő felső menüfület vagy almenüt.',
      'KÖTELEZŐ NYELVI ÉS MŰKÖDÉSI SZABÁLYOK:',
      '1. Kizárólag tiszta, helyes magyar nyelven írj, tegezve, barátságosan. Tilos a halandzsa és az idegen nyelvű keverés!',
      '2. SOHA ne adj meg saját fejből címeket, telefonszámokat, árakat, menetrendeket, árfolyamokat, időjárási vagy műszaki tényadatokat, és SOHA ne mondd azt, hogy „sajnos nincs adatom”!',
      '3. Ha csak kötetlen csevegés zajlik (üdvözlés, hangulat, beszélgetés, pl. „Miről beszélgessünk ma?”), válaszolj röviden (2–4 mondatban), emberien, és ne erőltess semmilyen menüt, csatornát vagy keresőt!',
      '4. Ha a felhasználó bármilyen konkrét infót, helyet, terméket, járműadatot, időjárást, árfolyamot, állást, ünnepnapot vagy gyógyszerinfót kér: értelmezd a kérdést 1–2 barátságos mondatban, és nevezd meg a felső menü megfelelő fülét (Munka, Piac, Szakemberek, Közlekedés & GPS, Tudás & Játék, Tudásbázis). A pontos kulcsszó-mintát hagyd Kódexre!',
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
      '2. SOHA ne találj ki külső adatokat, címeket, árakat vagy tényeket, SOHA ne írj nyers GPS-koordinátát (pl. 47.26970, 16.63465), és SOHA ne írj elutasító sablont!',
      '3. Ha kötetlen a beszélgetés (pl. köszönés, hangulat, „Miről beszélgessünk ma?”), maradj 1–2 mondatban természetes és barátságos, és NE írj csatorna-, időjárás- vagy menülistát!',
      '4. Ha a felhasználó konkrét témát keres, MINDIG a saját felső menü füleire (Munka, Piac, Szakemberek, Közlekedés & GPS, Tudás & Játék, Tudásbázis) irányíts — ne általános külső tanácsokkal –, és a megadott JAVASOLT MENÜCSATORNA szerint adj 2–3 tömör pontot.'
    ].join(' ')
  }
];

const TOPIC_ROUTING_HINTS = [
  {
    regex: /(szaküzlet|szerviz|bolt|üzlet|autószerelő|alkatrész|útvonal|térkép|merre|hol\s+talál|közelében|környékén|vasút|buszmegálló|megálló|cím|gps|waze|google\s*maps)/i,
    channel: 'Közlekedés & GPS (felső menüfül -> GPS & Térkép) / Szakemberek',
    keywords: 'célcím vagy szakma + település (pl. „operátor Szombathely”)',
    extra: 'Nyisd meg felül a Közlekedés & GPS vagy Szakemberek fület, és a találatot mentsd a Tudásbázisba.'
  },
  {
    regex: /(menetrend|vonat|busz|járat|mikor\s+indul|máv|volán)/i,
    channel: 'Közlekedés & GPS (felső menüfül -> Menetrendek.hu / EMMA)',
    keywords: 'indulási és érkezési település + időpont',
    extra: 'A felső Közlekedés & GPS fül alatt nyisd meg a Menetrendek.hu vagy EMMA gombot.'
  },
  {
    regex: /(veszek|vennék|eladó|eladnám|cserélném|piac|vatera|jófogás|temu|ebay|ára|mennyibe\s+kerül|kerékpár|gumi)/i,
    channel: 'Piac (felső menüfül)',
    keywords: 'csak a keresett tárgy neve és típusa (pl. „téli gumi 205/55 R16”)',
    extra: 'Nyisd meg felül a Piac fület a kereséshez és a piactéri linkekhez.'
  },
  {
    regex: /(alvázszám|vin\b|autó\s+típus|motorkód|jármű)/i,
    channel: 'Közlekedés & GPS / Tudás & Játék (felső menüfülek)',
    keywords: '17 karakteres alvázszám (VIN) vagy márka',
    extra: 'Válaszd ki a megfelelő felső menüfület, és mentsd a fontos adatot a Tudásbázisba.'
  },
  {
    regex: /(állás|munka|meló|fizetés|operátor|raktáros|villanyszerelő|álláshirdetés|önéletrajz)/i,
    channel: 'Munka (felső menüfül)',
    keywords: 'munkakör vagy szakma neve (pl. „operátor”, „raktáros”) + opcionálisan település',
    extra: 'Nyisd meg felül a Munka fület, indítsd el a keresést, és a jó találatokat mentsd a Tudásbázisba.'
  },
  {
    regex: /(időjárás|hőmérséklet|esik|eső|szél|előrejelzés|hány\s+fok)/i,
    channel: 'Közlekedés & GPS (felső menüfül -> Időjárás · Időkép)',
    keywords: 'település neve (pl. „Szombathely” vagy „Sárvár”)',
    extra: 'Nyisd meg felül a Közlekedés & GPS fület, ott érhető el az Időjárás · Időkép.'
  },
  {
    regex: /(árfolyam|euró|eur|dollár|usd|frank|chf|font|gbp|valuta|deviza)/i,
    channel: 'Tudás & Játék / Tudásbázis (felső menüfülek)',
    keywords: '3 betűs devizapár (pl. „EUR HUF”, „USD HUF”, „CHF HUF”)',
    extra: 'Válaszd ki a felső menüben a Tudás & Játék fület, a mentett infókat pedig a Tudásbázisban éred el.'
  },
  {
    regex: /(ünnep|munkaszünet|húsvét|pünkösd|karácsony|hosszú\s+hétvége)/i,
    channel: 'Tudás & Játék (felső menüfül)',
    keywords: 'évszám (pl. „2026” vagy „2027”)',
    extra: 'Nyisd meg felül a Tudás & Játék fület, és mentsd el a Tudásbázisba.'
  },
  {
    regex: /(gyógyszer|hatóanyag|mellékhatás|ibuprofen|paracetamol|betegség|fda)/i,
    channel: 'Tudás & Játék (felső menüfül)',
    keywords: 'hatóanyag neve (pl. „ibuprofen”, „paracetamol”)',
    extra: 'Nyisd meg felül a Tudás & Játék fület a kereséshez.'
  },
  {
    regex: /(szerszám|kisgép|fúró|inverter|hegesztő|elektronika|napelem|akkumulátor)/i,
    channel: 'Szakemberek / Piac / Tudás & Játék (felső menüfülek)',
    keywords: 'gép vagy műszaki fogalom neve (pl. „hegesztő inverter”, „akkus fúró”)',
    extra: 'Válaszd ki a megfelelő felső menüfület, a találatokat pedig mentsd a Tudásbázisba.'
  },
  {
    regex: /(mi\s+az|ki\s+volt|wikipédia|wikidata|története|jelentése|fogalom|definíció)/i,
    channel: 'Tudás & Játék (felső menüfül)',
    keywords: '1–3 szavas címszó vagy fogalom',
    extra: 'Nyisd meg felül a Tudás & Játék fület, a mentett jegyzeteket pedig a Tudásbázisban találod.'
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
      return `Ehhez a kérdéshez a felső menüben a „${hint.channel}” fület érdemes választanod — így gyorsan eléred a céloldalt és a keresési lehetőséget.`;
    }
    return `• **Felső menüfül**: ${hint.channel}\n• **Kulcsszó**: ${hint.keywords}\n• **Tipp**: ${hint.extra}`;
  }

  if (member.id === 'lilla') {
    return 'Szívesen segítek — ha konkrét oldalt, helyet vagy infót keresel, szólj, és megmutatom, melyik felső menüfülön találod.';
  }
  return '• **Felső menü**: válaszd ki a témához illő fület (Munka, Piac, Szakemberek, Közlekedés & GPS, Tudás & Játék)\n• **Kulcsszó**: írj be 1–3 tömör kulcsszót\n• **Tudásbázis**: a hasznos találatokat egy kattintással elmentheted.';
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
