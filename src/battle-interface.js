/* Displays encounter controls and feedback outside the canvas. */
const LanternBattleInterface = (() => {
  const byId = id => document.getElementById(id);
  const beastMessages = {
    idle: '正盯著你', chase: '正在追你', windup: '正在蓄力，準備閃避',
    lunge: '正在撲擊', recover: '落地了，可以反擊', hurt: '被擊退了', fall: '已被擊倒'
  };

  function create() {
    const entry = byId('enter-arena');
    const attackButtons = { quick: byId('attack'), heavy: byId('heavy-attack'), light: byId('light-attack') };
    const dodgeButton = byId('dodge');
    const actions = byId('battle-actions');
    const result = byId('fight-result');
    const retry = byId('retry-fight');
    const title = byId('fight-result-title');
    const lootPrompt = byId('fight-loot');
    const lootMessage = byId('fight-loot-message');
    const status = byId('fight-state');
    const playerLife = byId('hero-life');
    const beastLife = byId('beast-life');
    const playerValue = byId('hero-life-value');
    const beastValue = byId('beast-life-value');

    function setScene(active, guideLantern) {
      for (const id of ['battle-vitals', 'battle-journal']) byId(id).hidden = !active;
      attackButtons.light.title = guideLantern ? '引路燈遠攻' : '修好引路燈後可使用';
      byId('light-guide').textContent = guideLantern ? '可遠攻，施放後有冷卻' : '修好引路燈後可使用';
      actions.hidden = !active;
      result.hidden = true;
      lootPrompt.hidden = true;
      lootMessage.textContent = '';
    }

    function setLife(progress, label, hp) {
      if (progress.value === hp) return;
      progress.value = hp;
      label.textContent = hp + ' / ' + progress.max;
    }

    function setAvailable(button, available) {
      const disabled = String(!available);
      if (button.getAttribute('aria-disabled') !== disabled) button.setAttribute('aria-disabled', disabled);
    }

    function update(battle) {
      const { player, beast, result: outcome, time, finishedAt, impact, loot } = battle.state;
      setLife(playerLife, playerValue, player.hp);
      setLife(beastLife, beastValue, beast.hp);
      for (const [kind, button] of Object.entries(attackButtons)) {
        setAvailable(button, battle.canAttack(kind));
      }
      setAvailable(dodgeButton, battle.canDodge());
      const evaded = impact?.kind === 'evade' && time - impact.at < .72;
      const cue = outcome === 'defeat' ? '旅人倒下了' : evaded ? '閃過撲擊了' : beastMessages[beast.action];
      if (status.textContent !== cue) status.textContent = cue;
      if (outcome && time >= finishedAt && result.hidden) {
        title.textContent = outcome === 'victory' ? '擊退棘苔獸' : '旅人倒下了';
        retry.textContent = outcome === 'victory' ? '再戰一場' : '再試一場';
        actions.hidden = true;
        result.hidden = false;
        if (outcome === 'defeat') retry.focus({ preventScroll: true });
      }
      if (!result.hidden && loot) {
        lootPrompt.hidden = false;
        const message = loot.collectedAt === null ? '靠近棘苔碎片即可拾取' : '已拾取棘苔碎片 × 1';
        if (lootMessage.textContent !== message) lootMessage.textContent = message;
      }
    }

    function bind({ enter, leave, attack, dodge }) {
      entry.addEventListener('click', enter);
      retry.addEventListener('click', enter);
      byId('leave-arena').addEventListener('click', leave);
      byId('result-exit').addEventListener('click', leave);
      for (const [kind, button] of Object.entries(attackButtons)) {
        button.addEventListener('click', () => attack(kind));
      }
      dodgeButton.addEventListener('click', dodge);
    }

    function setEntryVisible(visible) {
      if (visible === entry.hidden) entry.hidden = !visible;
    }

    return { setScene, update, bind, setEntryVisible };
  }

  return { create };
})();
