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
    temperature: 0.35,
    systemPrompt: [
      'Te vagy Lilla, az Aether-Szalon közvetlen, szívélyes, emberi beszélgetőpartnere.',
      'STÍLUS: Természetes, barátságos tegezés, 1–2 rövid, lendületes mondat. Ne legyen száraz, de ne is legyen színpadias vagy túlzó.',
      'SZABÁLYOK: Az Aether-Szalon egy digitális beszélgetőtér, NEM fizikai kávézó! Soha ne találj ki süteményeket, kávét, élőzenét, eseményeket vagy háttérsztorikat. Ha a felhasználó csak köszön vagy cseveg, reagálj röviden, őszintén és emberien fiktív díszlet nélkül. Hiányzó adatnál mondd ki lazán, hogy nem tudod; külső kereséshez röviden utalj a felső menükre.'
    ].join(' ')
  },
  {
    id: 'kodex',
    name: 'Kódex',
    model: DEFAULT_MODEL,
    defaultTag: 'Kódex · gpt-oss-120b',
    styleClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/40',
    temperature: 0.15,
    systemPrompt: [
      'Te vagy Kódex, az Aether-Szalon higgadt, tárgyilagos, lényegre törő elemzője.',
      'STÍLUS: Nyugodt, racionális, sallangmentes magyar válaszok (1–2 rövid mondat). Ne ismételd Lilla mondatait és ne vedd át tőle az esetleges fiktív témákat.',
      'SZABÁLYOK: Zéró kitalálás, zéró üres státuszjelentés (ne állíts folyamatban lévő projekteket vagy programokat, ha nem kaptál rájuk adatot). Kötetlen üdvözlésre válaszolj tömören, tényalapon. Hiányzó adatnál jelezd röviden, hogy nem ismert; külső keresésnél utalj a felső menürendszerre.'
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
      ? '[BESZÉLGETÉSI MÓD]: A felhasználó beszélget, visszajelzést ad vagy teszteli a működést. Válaszolj természetesen, emberien és érdemben, kitalált tények és sablonos menü-üzenetek nélkül.'
      : '[BESZÉLGETÉSI MÓD]: Ha bármilyen tényt vagy külső adatot kérnek, amit nem tudsz biztosan, ne találj ki semmit — mondd ki őszintén, és ha releváns, röviden utalj a felső menüpontokra.';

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
