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

      setStatus('Csatornák lekérdezése...');
      const livePayload = await channelsController.fetchLiveWebData(
        userText,
        selectedTopic,
        selectedSubtopic,
        jobFilterVal
      );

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
          replyText = await askMember(member, userText, livePayload, roundReplies);
        } catch (err) {
          replyText = `${buildLocalFallbackReply(member, userText, livePayload)}\n(API megjegyzés: ${err.message})`;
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
