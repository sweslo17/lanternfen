/* The interface handles the journal, dialogs, and feedback outside the canvas. */
const LanternInterface = (() => {
  const byId = id => document.getElementById(id);
  const questDescriptions = [
    '溪谷的石燈熄了。到小徑上找蘆婆婆，她知道如何讓石燈重新發亮。',
    '找出三顆發光的星種。它們落在風車旁、月牙泉邊和南面的草地。',
    '星種已收齊。沿著小徑往北，將它們放進古祭壇的石燈。',
    '林間石燈重新亮了。霧起時，旅人也能循著燈光走出溪谷。'
  ];
  const speeches = [
    ['你也看見石燈熄了嗎？昨晚起了霧，路過的旅人差點踏進月牙泉。',
      '帶三顆星種到北邊的祭壇吧。風車、泉邊和南面的草地各有一顆。'],
    ['星種會在草裡發光。沿著水邊走時，記得留意腳下的石頭。'],
    ['把星種放進祭壇上的石燈。聽說第一盞燈，就是這樣點起來的。'],
    ['多虧你，今夜穿過溪谷的旅人又有燈光可以跟著走了。']
  ];

  function create() {
    const canvas = byId('world');
    const speech = byId('speech');
    const line = byId('speech-line');
    const advance = byId('advance');
    const action = byId('interact');
    const notice = byId('game-notice');
    const panels = [byId('bag'), byId('help')];
    const mapPlayer = byId('map-player');
    const objectives = [...byId('objectives').children];
    let conversation;
    let noticeTimer;
    let lastQuest = '';

    function talk(phase) {
      conversation = { index: 0, phase };
      line.textContent = speeches[phase][0];
      speech.hidden = false;
      advance.firstChild.textContent = speeches[phase].length === 1 ? '結束 ' : '繼續 ';
      action.hidden = true;
      advance.focus({ preventScroll: true });
    }

    function cancelTalk() {
      conversation = null;
      speech.hidden = true;
      action.hidden = false;
      canvas.focus({ preventScroll: true });
    }

    function advanceTalk() {
      if (!conversation) return;
      const { index, phase } = conversation;
      const next = index + 1;
      const lines = speeches[phase];
      if (next < lines.length) {
        conversation.index = next;
        line.textContent = lines[next];
        advance.firstChild.textContent = phase === 0 ? '接受任務 ' : '結束 ';
        return;
      }
      cancelTalk();
      return phase;
    }

    function notify(message) {
      clearTimeout(noticeTimer);
      notice.textContent = message;
      notice.hidden = false;
      noticeTimer = setTimeout(() => { notice.hidden = true; }, 3300);
    }

    function updateAction(nearest) {
      const label = nearest?.label ?? '互動';
      if (action.lastElementChild.textContent !== label) action.lastElementChild.textContent = label;
      if (action.hidden !== Boolean(conversation)) action.hidden = Boolean(conversation);
    }

    function setScene(scene) {
      const place = { field: '苔燈溪谷', battle: '荊棘空地', grove: '螢燈林' }[scene];
      const battle = scene === 'battle';
      byId('place-name').textContent = place;
      canvas.parentElement.dataset.scene = scene;
      canvas.setAttribute('aria-label', place + '。用方向鍵或 WASD 移動。' +
        (battle ? '按 J 快斬、K 重斬、L 燈光、空白鍵閃避。' : '按 E 互動。'));
      byId('field-journal').hidden = scene !== 'field';
      for (const id of ['interact', 'interact-hint', 'touch-hint']) byId(id).hidden = battle;
    }

    function update(state, nearest) {
      const { phase, player, collected } = state;
      mapPlayer.style.left = player.x / LanternWorld.width * 100 + '%';
      mapPlayer.style.top = player.y / LanternWorld.height * 100 + '%';
      updateAction(nearest);
      const questKey = phase + '/' + collected.size;
      if (lastQuest === questKey) return;
      lastQuest = questKey;
      byId('quest-detail').textContent = questDescriptions[phase];
      byId('progress').textContent = collected.size + ' / ' + LanternWorld.count;
      byId('bag-count').textContent = '× ' + (phase === 3 ? 0 : collected.size);
      byId('bag-description').textContent = [
        '跟蘆婆婆聊聊，再到溪谷找星種。',
        '讓林間石燈重新亮起的種子。',
        '星種已收齊。把它們帶到古祭壇。',
        '星種已放入古祭壇的石燈。'
      ][phase];
      objectives.forEach((row, i) => {
        row.classList.toggle('done', i < phase);
        if (i === phase) row.setAttribute('aria-current', 'step');
        else row.removeAttribute('aria-current');
      });
      byId('field-journal').querySelector('.category').textContent = phase === 3 ? '任務完成' : '當前任務';
    }

    function bindPanels(onOpen) {
      panels.forEach(panel => {
        byId('open-' + panel.id).addEventListener('click', () => {
          onOpen();
          panel.showModal();
        });
        panel.querySelector('.close-dialog').addEventListener('click', () => panel.close());
        panel.addEventListener('click', event => {
          if (event.target !== panel) return;
          const rect = panel.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
        });
      });
    }

    function reset() {
      if (conversation) cancelTalk();
      clearTimeout(noticeTimer);
      notice.hidden = true;
    }

    return {
      canvas, action, advance, talk, advanceTalk, cancelTalk, notify, setScene, update, updateAction, bindPanels, reset,
      setBrambleShards: count => { byId('bramble-shard-count').textContent = '× ' + count; },
      talking: () => Boolean(conversation), modalOpen: () => panels.some(panel => panel.open),
      finishLoading: () => { byId('loading').hidden = true; },
      showLoadError: () => { byId('loading').textContent = '場景讀取失敗。請重新整理，或確認素材資料夾仍在。'; }
    };
  }

  function createSound() {
    const button = byId('sound');
    let audio;
    let volume;
    let playing = false;

    function start() {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      volume = audio.createGain();
      volume.gain.value = 0;
      volume.connect(audio.destination);
      const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      let value = 0;
      for (let i = 0; i < samples.length; i++) {
        value = (value + .042 * (Math.random() * 2 - 1)) / 1.042;
        const edge = Math.min(1, i / 6000, (samples.length - i - 1) / 6000);
        samples[i] = value * edge;
      }
      const ambient = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      ambient.buffer = buffer;
      ambient.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = 670;
      ambient.connect(filter).connect(volume);
      ambient.start();
    }

    button.addEventListener('click', async () => {
      try {
        if (!audio) start();
        await audio.resume();
        playing = !playing;
        volume.gain.setTargetAtTime(playing ? .42 : 0, audio.currentTime, .08);
        button.setAttribute('aria-pressed', String(playing));
        button.querySelector('use').setAttribute('href', playing ? '#i-sound' : '#i-mute');
      } catch {
        button.setAttribute('title', '此瀏覽器無法播放環境音效');
      }
    });

    function chime(complete) {
      if (!playing || !audio) return;
      const notes = complete ? [392, 493.88, 587.33, 783.99] : [587.33, 783.99];
      notes.forEach((pitch, i) => {
        const at = audio.currentTime + i * .10;
        const tone = audio.createOscillator();
        const envelope = audio.createGain();
        tone.frequency.value = pitch;
        tone.type = 'sine';
        envelope.gain.setValueAtTime(.001, at);
        envelope.gain.exponentialRampToValueAtTime(.15, at + .027);
        envelope.gain.exponentialRampToValueAtTime(.001, at + .51);
        tone.connect(envelope).connect(volume);
        tone.start(at);
        tone.stop(at + .53);
      });
    }

    return { chime };
  }

  return { create, createSound };
})();
