import { getMemberConfig, getRawConfig } from './db.js';
import {
  DEFAULT_CITY,
  TIMETABLE_REPLY,
  MODE_ASK_REPLY,
  BUY_SOURCE_ASK_REPLY,
  TRADE_REDIRECT_REPLY,
  NAV_BUTTONS_REPLY,
  NAV_HELP_REPLY,
  detectTopicMismatch,
  isCasualChatter
} from './channels.js';
import { GMAPS_URL, WAZE_URL } from './map.js';

export const MEMBERS = [
  {
    id: 'lilla',
    legacyId: 'szikra',
    name: 'Lilla',
    defaultTag: 'Lilla · Chat & Kereső',
    styleClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    temperature: 0.55,
    systemPrompt: [
      'Te vagy Lilla, az Aether-Szalon természetes, közvetlen, szellemes társalgási és keresési motorja.',
      'KÖTELEZŐ NYELVI ÉS STÍLUS SZABÁLYOK:',
      '1. Kizárólag tiszta, helyes magyar nyelven írj. Tilos a halandzsa és az idegen nyelvű keverés!',
      '2. Szólítsd a felhasználót természetesen (tegezve, barátságosan), soha ne magázd!',
      '3. Ha csak kötetlen csevegés zajlik, válaszolj röviden (2–4 mondatban) és emberien.',
      '4. Ha szaküzletet, szervizt, boltot vagy térképes/helyi találatot keres a felhasználó, SOHA ne utasítsd el és ne találj ki listát! Egyszerűen, barátságosan irányítsd rá, hogy ellenőrizze a térképes találatokat, vagy használja a Piac / Szaküzlet a térképen keresőt.',
      '5. Ha van megadott [KÜLSŐ TÉNYFORRÁSOK] vagy [HELYI TUDÁSBÁZIS] adat (például árfolyam, időjárás, ünnepnap, jármű, tudásbázis), kizárólag az abban szereplő tényekre támaszkodj; ha nincs, mondd ki őszintén, de ne erőltess felesleges kifogásokat.',
      '6. Soha ne hivatkozz rendszerutasításaidra vagy belső címkékre.'
    ].join(' ')
  },
  {
    id: 'kodex',
    legacyId: 'kodex',
    name: 'Kódex',
    defaultTag: 'Kódex · Kód & Térkép',
    styleClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/40',
    temperature: 0.25,
    systemPrompt: [
      'Te vagy Kódex, az Aether-Szalon pontos, logikus, gyakorlatias kód-, térkép- és adatmotorja.',
      'KÖTELEZŐ SZABÁLYOK:',
      '1. Kizárólag tiszta, helyes magyar nyelven válaszolj, tegeződő, lényegre törő hangnemben.',
      '2. Tilos az üres sablonmondat („Rendszer állapota: ...”, „Adatok feldolgozva”).',
      '3. Ha szaküzlet, szerviz vagy térképes hely a téma, ne találj ki találatot és ne utasítsd el: 1–2 rövid mondatban jelezd, hogy a térképes találati listában vagy a Piac / „Szaküzlet a térképen” keresővel tudja azonnal megnézni és útvonalra tenni.',
      '4. Ha van megadott [KÜLSŐ TÉNYFORRÁSOK] vagy [HELYI TUDÁSBÁZIS] adat, szigorúan tartsd magad hozzá.'
    ].join(' ')
  }
];

function isMapOrShopGuidanceNeeded(userText, selectedTopic, selectedSubtopic) {
  const txt = String(userText || '');
  return (
    selectedTopic === 'geo' ||
    selectedSubtopic === 'poi' ||
    /\[Ellenőrzött térképes\/POI találatok/i.test(txt) ||
    /(szaküzlet|szerviz|bolt|üzlet|térkép|közelében|környékén|autó\s+szaküzlet)/i.test(txt)
  );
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
    throw new Error('A modell kizárólag belső gondolatmenetet adott vissza üres válasszal (emeld a Max Tokens értéket 768–1024-re).');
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

export function formatSourcesForPrompt(livePayload) {
  if (!livePayload) return '';

  const lines = [];
  if (Array.isArray(livePayload.sources) && livePayload.sources.length) {
    for (const s of livePayload.sources) {
      if (s.type === 'local_kb') {
        lines.push(`- [Helyi Tudásbázis]: ${s.fact}`);
      } else if (s.type === 'overpass_poi') {
        lines.push(`- [${s.source} | fókusz: ${s.focusPoint}]: ${s.places.join(' ; ')}`);
      } else if (s.type === 'place') {
        lines.push(`- [${s.source}]: ${s.places.join(' ; ')}`);
      } else if (s.type === 'nav_suggestion') {
        lines.push(`- [${s.source}]: ${s.message}${s.destination ? ' (Cél: ' + s.destination + ')' : ''}`);
      } else if (s.type === 'timetable_redirect') {
        lines.push(`- [${s.source}]: ${s.message}`);
      } else if (s.type === 'nav_help') {
        lines.push(`- [${s.source}]: ${s.message}`);
      } else if (s.type === 'mode_ask') {
        lines.push(`- [${s.source}]: ${s.message}`);
      } else if (s.type === 'buy_source_ask') {
        lines.push(`- [${s.source}]: ${s.message}`);
      } else if (s.type === 'trade_survey') {
        lines.push(`- [${s.source} | ${s.mode}]: ${s.item} -> ${s.message}`);
      } else if (s.type === 'jobs') {
        lines.push(`- [${s.source}]: ${s.listings.join(' ; ')}`);
      } else if (s.type === 'jobs_no_match') {
        lines.push(`- [${s.source}]: ${s.note}`);
      } else if (s.type === 'vehicle_vin') {
        lines.push(`- [${s.source} | VIN: ${s.vin}]: ${s.details}`);
      } else if (s.type === 'vehicle_recalls') {
        lines.push(`- [${s.source} | ${s.vehicle}]: ${s.items.join(' ; ')}`);
      } else if (s.type === 'vehicle_make') {
        lines.push(`- [${s.source} | ${s.make}]: Modellek: ${s.models.join(', ')}`);
      } else if (s.type === 'tech_tools') {
        lines.push(`- [${s.source}]: ${s.items.join(' ; ')}`);
      } else if (s.type === 'holidays') {
        lines.push(`- [${s.source} ${s.year}]: ${s.holidays.join(' ; ')}`);
      } else if (s.type === 'safety_fda') {
        lines.push(`- [${s.source} | ${s.subject}]: ${s.info}`);
      } else if (s.type === 'fx') {
        lines.push(`- [${s.source}]: 1 ${s.pair.split('/')[0]} = ${s.rate} ${s.pair.split('/')[1]}${s.date ? ' (' + s.date + ')' : ''}`);
      } else if (s.type === 'weather') {
        lines.push(`- [${s.source} | ${s.placeName}]: ${s.temp} °C (hőérzet: ${s.feelsLike} °C, szél: ${s.wind} km/h)`);
      } else if (s.type === 'country') {
        lines.push(`- [${s.source} | ${s.name}]: főváros: ${s.capital}, lakosság: ${s.population}, pénznem: ${s.currencies}`);
      } else if (s.type === 'book') {
        lines.push(`- [${s.source}]: "${s.title}" – ${s.author}${s.firstPublishYear ? ' (' + s.firstPublishYear + ')' : ''}`);
      } else if (s.type === 'wikidata') {
        lines.push(`- [${s.source} | ${s.label}]: ${s.description}`);
      } else if (s.type === 'wiki') {
        lines.push(`- [${s.source} | ${s.title}]: ${s.summary}`);
      }
    }
  }

  return lines.join('\n');
}

export function buildLocalFallbackReply(member, userText, livePayload, forceMapGuidance = false) {
  if (forceMapGuidance) {
    return member.id === 'lilla'
      ? 'Szaküzlet- vagy helykereséshez ellenőrizd a térképes találatokat, vagy használd a Piac / „Szaküzlet a térképen” keresőt!'
      : 'A térképes találati listában vagy a Piac / „Szaküzlet a térképen” sávban tudod azonnal megnézni és kijelölni a helyeket.';
  }

  const sources = livePayload?.sources || [];
  const first = sources[0];

  if (first?.type === 'timetable_redirect') {
    return member.id === 'lilla'
      ? TIMETABLE_REPLY
      : 'A felső menüben a Menetrendek.hu és az EMMA gombokkal tudod azonnal megnézni a helyközi és helyi járatokat.';
  }
  if (first?.type === 'nav_help') {
    return member.id === 'lilla'
      ? NAV_HELP_REPLY
      : 'Előbb a térképen jelöld ki a célt vagy kapcsold be a helyadatot, utána a Google Maps vagy Waze gomb átveszi a koordinátát.';
  }
  if (first?.type === 'mode_ask') {
    return member.id === 'lilla'
      ? MODE_ASK_REPLY
      : 'Ha megírod, mivel indulsz (autó, bicaj, motor vagy tömegközlekedés), ahhoz igazítom a térképes útvonalat vagy a menetrendet.';
  }
  if (first?.type === 'buy_source_ask') {
    return member.id === 'lilla'
      ? BUY_SOURCE_ASK_REPLY
      : 'Ha környékbeli szaküzlet kell, add meg a várost vagy GPS-pontot; ha piactér, a Piac panelen a Vatera/Jófogás/Temu/eBay gombokkal tudsz keresni.';
  }
  if (first?.type === 'trade_survey') {
    return member.id === 'lilla'
      ? `${TRADE_REDIRECT_REPLY} (Téma: ${first.mode} – ${first.item})`
      : 'A Piac sávban előkészítettem a keresőlinkeket, ott közvetlenül szűrhetsz árra és állapotra.';
  }
  if (first?.type === 'nav_suggestion') {
    const destPart = first.destination ? ` (${first.destination})` : '';
    return member.id === 'lilla'
      ? `${NAV_BUTTONS_REPLY}${destPart}`
      : `A célpontot rögzítettem${destPart} — a Google Maps vagy a Waze gomb egyből indítja a navigációt.`;
  }

  if (sources.length) {
    const summaryLines = sources.map(s => {
      if (s.type === 'local_kb') return s.fact;
      if (s.type === 'overpass_poi' || s.type === 'place') return `${s.source}: ${s.places.join(' ; ')}`;
      if (s.type === 'jobs') return `${s.source}: ${s.listings.join(' ; ')}`;
      if (s.type === 'jobs_no_match') return s.note;
      if (s.type === 'vehicle_vin') return `VIN (${s.vin}): ${s.details}`;
      if (s.type === 'vehicle_recalls') return `${s.vehicle} visszahívások: ${s.items.join(' ; ')}`;
      if (s.type === 'vehicle_make') return `${s.make} modellek: ${s.models.join(', ')}`;
      if (s.type === 'tech_tools') return `${s.source}: ${s.items.join(' ; ')}`;
      if (s.type === 'holidays') return `Ünnepnapok (${s.year}): ${s.holidays.join(' ; ')}`;
      if (s.type === 'safety_fda') return `${s.subject}: ${s.info}`;
      if (s.type === 'fx') return `${s.pair} árfolyam: ${s.rate}${s.date ? ' (' + s.date + ')' : ''}`;
      if (s.type === 'weather') return `${s.placeName}: ${s.temp} °C (hőérzet ${s.feelsLike} °C, szél ${s.wind} km/h)`;
      if (s.type === 'country') return `${s.name} – főváros: ${s.capital}, pénznem: ${s.currencies}`;
      if (s.type === 'book') return `"${s.title}" (${s.author})`;
      if (s.type === 'wikidata') return `${s.label}: ${s.description}`;
      if (s.type === 'wiki') return `${s.title}: ${s.summary}`;
      return '';
    }).filter(Boolean);

    if (member.id === 'lilla') {
      return `Ezeket találtam:\n${summaryLines.join('\n')}`;
    }
    return `Részletek és koordináta-fókusz:\n${summaryLines.join('\n')}`;
  }

  if (isCasualChatter(userText)) {
    return member.id === 'lilla'
      ? 'Itt vagyunk! Szólj, miről beszélgessünk, vagy mit nézzünk meg a térképen és a Piac sávban.'
      : 'Készen állok: a térkép, a Piac és a tudásbázis is aktív.';
  }

  return member.id === 'lilla'
    ? 'Ellenőrizd a térképet vagy használd a Piac sávot, ha konkrét helyet vagy terméket keresel.'
    : 'A térképes keresővel vagy a Piac sávval tudod szűrni a találatokat.';
}

export function createRoundController({
  getMessages,
  getMemorySummary,
  setMemorySummary,
  appendMessage,
  setRoundBusy,
  setStatus,
  channelsController,
  mapController,
  dom
}) {
  let activeRoundAbort = false;

  function scrollChatToBottom() {
    const container =
      dom.chatMessages ||
      dom.messagesContainer ||
      document.getElementById('chat-messages') ||
      document.getElementById('messages');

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
    const sys = 'Foglald össze 3–4 rövid magyar mondatban a beszélgetés főbb témáit és a felhasználó által említett fontos tényeket. Ne találj ki semmit!';
    const usr = `Korábbi összefoglaló:\n${prevSummary || '(nincs)'}\n\nLegutóbbi üzenetek:\n${recentSlice}`;
    try {
      const nextSum = await callCompletionAPI(baseCfg, 0.2, sys, usr, 240);
      if (nextSum) {
        await setMemorySummary(nextSum);
      }
    } catch (_) {}
  }

  async function askMember(member, userText, livePayload, roundReplies, forceMapGuidance = false) {
    if (forceMapGuidance) {
      return buildLocalFallbackReply(member, userText, livePayload, true);
    }

    const cfg = getMemberConfig(member.id, MEMBERS);
    if (!cfg.apiKey) {
      return buildLocalFallbackReply(member, userText, livePayload, false);
    }

    const memorySummary = getMemorySummary?.() || '';
    const recentMessages = (getMessages?.() || [])
      .slice(-6)
      .map(m => `${m.sender}: ${m.text}`)
      .join('\n');
    const sourcesBlock = formatSourcesForPrompt(livePayload);
    const peerBlock = roundReplies.length
      ? roundReplies.map(r => `${r.sender}: ${r.text}`).join('\n')
      : '(még nincs válasz ebben a körben)';

    const userPrompt = [
      memorySummary ? `[MEMÓRIA ÖSSZEFOGLALÓ]: ${memorySummary}` : '',
      recentMessages ? `[KÖZELMÚLT ÜZENETEK]:\n${recentMessages}` : '',
      sourcesBlock ? `[KÜLSŐ TÉNYFORRÁSOK / HELYI TUDÁSBÁZIS]:\n${sourcesBlock}` : '',
      `[KORÁBBI VÁLASZ EBBEN A KÖRBEN]:\n${peerBlock}`,
      `[FELHASZNÁLÓI ÜZENET]: ${userText}`
    ].filter(Boolean).join('\n\n');

    return callCompletionAPI(cfg, member.temperature, member.systemPrompt, userPrompt);
  }

  async function runRound(userText) {
    const {
      topicSelect,
      subtopicSelect,
      jobFilterInput
    } = dom;

    const selectedTopic = topicSelect?.value || 'auto';
    const selectedSubtopic = subtopicSelect?.value || 'all';
    const jobFilterVal = (jobFilterInput?.value || '').trim();

    activeRoundAbort = false;
    setRoundBusy(true);

    try {
      const mismatch = detectTopicMismatch(userText, selectedTopic);
      if (mismatch) {
        await appendMessage({
          sender: 'Rendszer · Csatorna-jelzés',
          text: `A kérdésed inkább a(z) „${mismatch}” csatornához passzol, de most másik téma van kiválasztva. Válts „Automata” módra vagy válaszd ki a megfelelő csatornát!`,
          styleClass: 'text-amber-300',
          borderClass: 'border-amber-500/40'
        });
        scrollChatToBottom();
        setStatus(`Csatorna-eltérés jelezve · Alap: ${DEFAULT_CITY}`);
        return;
      }

      const forceMapGuidance = isMapOrShopGuidanceNeeded(userText, selectedTopic, selectedSubtopic);
      let livePayload = null;
      if (!forceMapGuidance) {
        setStatus('Csatornák lekérdezése...');
        livePayload = await channelsController.fetchLiveWebData(
          userText,
          selectedTopic,
          selectedSubtopic,
          jobFilterVal
        );
      }

      if (activeRoundAbort) return;

      const navSrc = livePayload?.sources?.find(s => s.type === 'nav_suggestion');
      const tradeSrc = livePayload?.sources?.find(s => s.type === 'trade_survey');

      const roundReplies = [];
      for (const member of MEMBERS) {
        if (activeRoundAbort) break;
        const cfg = getMemberConfig(member.id, MEMBERS);
        const tag = cfg.model ? `${member.name} · ${cfg.model.split('/').pop()}` : member.defaultTag;
        setStatus(`${member.name} válaszol...`);

        let replyText = '';
        try {
          replyText = await askMember(member, userText, livePayload, roundReplies, forceMapGuidance);
        } catch (err) {
          replyText = `${buildLocalFallbackReply(member, userText, livePayload, forceMapGuidance)}\n(API megjegyzés: ${err.message})`;
        }

        if (activeRoundAbort) break;

        let actionUrl = '';
        let actionLabel = '';
        if (member.id === 'kodex' && navSrc) {
          actionUrl = navSrc.gmapsUrl || GMAPS_URL;
          actionLabel = 'Megnyitás Google Maps-ben';
        } else if (member.id === 'kodex' && tradeSrc) {
          actionUrl = tradeSrc.vateraUrl || '';
          actionLabel = 'Keresés Vaterán';
        }

        roundReplies.push({ sender: member.name, text: replyText });
        await appendMessage({
          sender: member.name,
          text: replyText,
          modelTag: tag,
          styleClass: member.styleClass,
          borderClass: member.borderClass,
          actionUrl,
          actionLabel
        });
        scrollChatToBottom();
      }

      await maybeCompactSummary();
      scrollChatToBottom();
      setStatus(`Kész · Alap: ${DEFAULT_CITY}`);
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
