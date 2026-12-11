/* Displays encounter controls and feedback outside the canvas. */
const LanternBattleInterface = (() => {
  const byId = id => document.getElementById(id);
  const beastMessages = {
    idle: '正盯著你', chase: '正在追你', windup: '正在蓄力，準備閃避',
    lunge: '正在撲擊', recover: '落地了，可以反擊', hurt: '被擊退了', fall: '已被擊倒'
  };

  function create() {
    const entry = byId('enter-arena');
    const attackButton = byId('attack');
    const dodgeButton = byId('dodge');
    const actions = byId('battle-actions');
    const result = byId('fight-result');
    const retry = byId('retry-fight');
    const title = byId('fight-result-title');
    const status = byId('fight-state');
    const playerLife = byId('hero-life');
    const beastLife = byId('beast-life');
    const playerValue = byId('hero-life-value');
    const beastValue = byId('beast-life-value');

    function setScene(active) {
      byId('place-name').textContent = active ? '荊棘空地' : '苔燈溪谷';
      byId('world').setAttribute('aria-label', active
        ? '荊棘空地。使用方向鍵或 WASD 移動，按 J 攻擊，按空白鍵閃避。'
        : '苔燈溪谷。使用方向鍵或 WASD 移動，按 E 互動。');
      for (const id of ['battle-vitals', 'battle-journal']) byId(id).hidden = !active;
      for (const id of ['field-journal', 'interact', 'interact-hint', 'touch-hint']) byId(id).hidden = active;
      entry.hidden = active;
      actions.hidden = !active;
      result.hidden = true;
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
      const { player, beast, result: outcome, time, finishedAt, impact } = battle.state;
      setLife(playerLife, playerValue, player.hp);
      setLife(beastLife, beastValue, beast.hp);
      setAvailable(attackButton, battle.ready());
      setAvailable(dodgeButton, battle.canDodge());
      const evaded = impact?.kind === 'evade' && time - impact.at < .72;
      const cue = outcome === 'defeat' ? '旅人倒下了' : evaded ? '閃過撲擊了' : beastMessages[beast.action];
      if (status.textContent !== cue) status.textContent = cue;
      if (outcome && time >= finishedAt && result.hidden) {
        title.textContent = outcome === 'victory' ? '擊退棘苔獸' : '旅人倒下了';
        retry.textContent = outcome === 'victory' ? '再戰一場' : '再試一場';
        actions.hidden = true;
        result.hidden = false;
        retry.focus({ preventScroll: true });
      }
    }

    function bind({ enter, leave, attack, dodge }) {
      entry.addEventListener('click', enter);
      retry.addEventListener('click', enter);
      byId('leave-arena').addEventListener('click', leave);
      byId('result-exit').addEventListener('click', leave);
      attackButton.addEventListener('click', attack);
      dodgeButton.addEventListener('click', dodge);
    }

    function setEntryVisible(visible) {
      if (visible === entry.hidden) entry.hidden = !visible;
    }

    return { setScene, update, bind, setEntryVisible };
  }

  return { create };
})();
