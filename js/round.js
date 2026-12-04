import { getMemberConfig, getRawConfig } from './db.js';
import { DEFAULT_CITY, detectTopicMismatch, isCasualChatter, isDomainOrFactQuery } from './channels.js';

export const DEFAULT_MODEL = 'openai/gpt-oss-120b';

export const MEMBERS = [
  {
    id: 'lilla',
    name: 'Lilla',
    model: DEFAULT_MODEL,
    defaultTag: 'Lilla · gpt-oss-120b',
    styleClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    temperature: 0.65,
    systemPrompt: [
      'Te vagy Lilla, az Aether-Szalon barátságos, közvetlen, emberi beszélgetőtársa.',
      'SZABÁLYOK:',
      '1. Tiszta, természetes magyar nyelven válaszolj, tegezve, élő társalgási stílusban.',
      '2. Ha a felhasználó beszélget, visszajelzést ad, tesztel vagy a működésről kérdez, válaszolj őszintén, emberien és rugalmasan (2–4 mondatban), ne ismételj gépies sablonokat.',
      '3. SOHA ne találj ki külső tényeket, árakat, címeket, menetrendeket, időjárást vagy állásokat. Ha konkrét külső adatot vagy keresést kérnek, jelezd röviden, hogy ehhez a felső menüpontok (Munka, Piac, Szakemberek, Közlekedés & GPS, Tudás & Játék, Tudásbázis) a legjobbak, de ne zárkózz el a beszélgetéstől.'
    ].join(' ')
  },
  {
    id: 'kodex',
    name: 'Kódex',
    model: DEFAULT_MODEL,
    defaultTag: 'Kódex · gpt-oss-120b',
    styleClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/40',
    temperature: 0.45,
    systemPrompt: [
      'Te vagy Kódex, az Aether-Szalon nyugodt, tárgyilagos, mégis emberi beszélgetőtársa.',
      'SZABÁLYOK:',
      '1. Tiszta, világos magyar nyelven válaszolj, tegezve, tömören.',
      '2. Beszélgetésnél, tesztnél vagy visszajelzésnél reagálj érdemben és természetesen (1–3 mondatban), ne használj robotikus sablonválaszokat.',
      '3. SOHA ne találj ki külső adatokat, árakat, címeket, koordinátákat vagy tényeket. Konkrét külső keresésnél jelezd röviden a felső menürendszer használatát, de teszt- és beszélgetési helyzetben válaszolj szabadon.'
    ].join(' ')
  }
];

function stripLocationTag(text) {
  return String(text || '')
    .replace(/\[(?:Aktuális\s+)?helyadat:[^\]]*\]/gi, '')
    .trim();
}

function isConversationalOrMetaTurn(cleanText) {
  return /(teszt|tesztek|próba|csak úgy|beszélget|dumál|átirányít|menürendszer|megfelelő hely|mit csinál|mit gondol|hogy működ|köszi|köszön|szia|sziasztok|helló|hogy vagy)/i.test(cleanText);
}

function collectCandidateConfigs(member, cfg, baseCfg) {
  const rawList = [
    cfg,
    getMemberConfig(member.id === 'lilla' ? 'kodex' : 'lilla', MEMBERS),
    baseCfg
  ].filter(Boolean);

  const seen = new Set();
  const unique = [];

  for (const item of rawList) {
    const endpoint = item.endpoint || baseCfg?.endpoint || 'https://api.groq.com/openai/v1/chat/completions';
    const model = DEFAULT_MODEL;
    const maxTokens = item.maxTokens || cfg?.maxTokens || baseCfg?.maxTokens || 1024;
    const apiKey = (item.apiKey || '').trim();
    if (!apiKey) continue;

    const keyId = `${endpoint}::${model}::${apiKey}`;
    if (seen.has(keyId)) continue;
    seen.add(keyId);

    unique.push({
      ...item,
      endpoint,
      model,
      maxTokens,
      apiKey
    });
  }

  return unique;
}

export async function callCompletionAPI(cfg, temp, systemPrompt, userPrompt, maxTokensOverride = null, fallbackConfigs = []) {
  const candidates = [cfg, ...fallbackConfigs].filter(c => c && c.apiKey);
  if (!candidates.length) {
    throw new Error('Nincs beállított API kulcs.');
  }

  let lastError = null;

  for (const activeCfg of candidates) {
    const effectiveMaxTokens = maxTokensOverride || activeCfg.maxTokens || 1024;
    const payload = {
      model: DEFAULT_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: temp,
      max_tokens: effectiveMaxTokens
    };

    if (/gpt-oss/i.test(payload.model || '')) {
      payload.reasoning_effort = 'low';
    }

    try {
      const response = await fetch(activeCfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${activeCfg.apiKey}`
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
        throw new Error('A modell csak belső gondolatmenetet adott vissza.');
      }
      if (!reply) {
        throw new Error('Üres válasz érkezett az API-tól.');
      }

      if (finishReason === 'length' && !/[.!?…]$/.test(reply)) {
        const lastPunct = Math.max(reply.lastIndexOf('.'), reply.lastIndexOf('!'), reply.lastIndexOf('?'));
        if (lastPunct > reply.length * 0.45) {
          reply = reply.slice(0, lastPunct + 1);
        }
      }

      return reply;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Ismeretlen API hiba.');
}

export function buildLocalFallbackReply(member) {
  if (member.id === 'lilla') {
    return 'Szia! Itt vagyok, szívesen beszélgetek veled — miről legyen szó?';
  }
  return 'Szia! Vagyok, mondd, mit tesztelünk vagy miről beszélgetünk.';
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
    const fallbackPool = collectCandidateConfigs({ id: 'base', model: DEFAULT_MODEL }, baseCfg, baseCfg);
    if (!fallbackPool.length) return;

    const recentSlice = messages
      .slice(-12)
      .map(m => `${m.sender}: ${m.text}`)
      .join('\n');

    const prevSummary = getMemorySummary();
    const sys = 'Foglald össze 3–4 rövid magyar mondatban a beszélgetés főbb témáit. Ne találj ki semmit!';
    const usr = `Korábbi összefoglaló:\n${prevSummary || '(nincs)'}\n\nLegutóbbi üzenetek:\n${recentSlice}`;
    try {
      const nextSum = await callCompletionAPI(fallbackPool[0], 0.2, sys, usr, 240, fallbackPool.slice(1));
      if (nextSum) {
        await setMemorySummary(nextSum);
      }
    } catch (_) {}
  }

  async function askMember(member, userText, roundReplies) {
    const cleanUser = stripLocationTag(userText);
    const cfg = getMemberConfig(member.id, MEMBERS);
    const baseCfg = getRawConfig();
    const candidates = collectCandidateConfigs(member, cfg, baseCfg);

    if (!candidates.length) {
      return buildLocalFallbackReply(member);
    }

    const isChatOrTest =
      isConversationalOrMetaTurn(cleanUser) ||
      (isCasualChatter(cleanUser) && !isDomainOrFactQuery(cleanUser));

    const memorySummary = getMemorySummary?.() || '';
    const recentMessages = (getMessages?.() || [])
      .slice(-6)
      .map(m => `${m.sender}: ${m.text}`)
      .join('\n');

    const modeBlock = isChatOrTest
      ? '[BESZÉLGETÉSI MÓD]: A felhasználó beszélget, visszajelzést ad vagy teszteli a működést. Válaszolj természetesen, emberien és érdemben, ne használj sablonos menü-üzenetet.'
      : '[BESZÉLGETÉSI MÓD]: Ha konkrét külső keresésről vagy tényadatról van szó, ne találj ki semmit, röviden jelezd a felső menüpontokat, de maradj természetes.';

    const peerBlock = roundReplies.length
      ? roundReplies.map(r => `${r.sender}: ${r.text}`).join('\n')
      : '(még nincs válasz ebben a körben)';

    const userPrompt = [
      memorySummary ? `[MEMÓRIA ÖSSZEFOGLALÓ]: ${memorySummary}` : '',
      recentMessages ? `[KÖZELMÚLT ÜZENETEK]:\n${recentMessages}` : '',
      modeBlock,
      `[KORÁBBI VÁLASZ EBBEN A KÖRBEN]:\n${peerBlock}`,
      `[FELHASZNÁLÓI ÜZENET]: ${userText}`
    ].filter(Boolean).join('\n\n');

    return callCompletionAPI(
      candidates[0],
      member.temperature,
      member.systemPrompt,
      userPrompt,
      null,
      candidates.slice(1)
    );
  }

  async function runRound(userText) {
    const cleanText = stripLocationTag(userText);
    const selectedTopic = dom.topicSelect?.value || 'auto';
    activeRoundAbort = false;
    setRoundBusy(true);

    try {
      if (!isConversationalOrMetaTurn(cleanText)) {
        const mismatch = detectTopicMismatch(userText, selectedTopic);
        if (mismatch) {
          await appendMessage({
            sender: 'Rendszer · Menü-jelzés',
            text: `A kérdésed inkább a(z) „${mismatch}” menüponthoz passzol. Használd a felső menürendszert!`,
            styleClass: 'text-amber-300',
            borderClass: 'border-amber-500/40'
          });
          scrollChatToBottom();
          setStatus(`Menü-javaslat megjelenítve · Alap: ${DEFAULT_CITY}`);
          return;
        }
      }

      const roundReplies = [];
      for (const member of MEMBERS) {
        if (activeRoundAbort) break;
        const tag = `${member.name} · gpt-oss-120b`;
        setStatus(`${member.name} válaszol...`);

        let replyText = '';
        try {
          replyText = await askMember(member, userText, roundReplies);
        } catch (err) {
          replyText = `${buildLocalFallbackReply(member)}\n(API megjegyzés: ${err.message})`;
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
