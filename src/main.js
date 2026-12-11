/* Connects the input, world model, renderer, and interface. */
(async () => {
  const ui = LanternInterface.create();
  const fightUi = LanternBattleInterface.create();
  const groveUi = LanternGroveInterface.create();
  const sound = LanternInterface.createSound();
  const save = LanternSave.create(() => window.localStorage);
  const restored = save.load();
  let world = LanternWorld.create(restored.field);
  let grove = LanternGrove.create(restored.grove);
  let scene = 'field';
  let battle;
  let painter;
  try {
    painter = LanternPainting.create(ui.canvas, await LanternPainting.loadAssets());
  } catch (error) {
    ui.showLoadError();
    console.error(error);
    return;
  }
  ui.finishLoading();

  const directions = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
  };
  const keys = new Set();
  const attackKeys = { j: 'quick', k: 'heavy', l: 'light' };
  let pending;
  let lastTime;
  let warnedAboutStorage = false;

  function clearInput() {
    keys.clear();
    pending = undefined;
    world.stop();
    grove.stop();
    battle?.cancelTarget();
  }

  function movement() {
    let dx = 0;
    let dy = 0;
    for (const key of keys) {
      dx += directions[key][0];
      dy += directions[key][1];
    }
    return [Math.sign(dx), Math.sign(dy)];
  }

  function refreshProgress() {
    ui.setBrambleShards(world.state.brambleShards);
    groveUi.update(world.state, grove.state);
  }

  function saveProgress() {
    refreshProgress();
    if (!save.write(world.state, grove.state, scene) && !warnedAboutStorage) {
      warnedAboutStorage = true;
      ui.notify('此瀏覽器無法儲存進度。');
    }
  }

  function exploration() {
    return scene === 'grove' ? grove : world;
  }

  function paintScene() {
    if (battle) painter.renderBattle(battle.state);
    else if (scene === 'grove') painter.renderGrove(grove.state);
    else painter.render(world.state);
  }

  function changeScene(next, persist = true) {
    if (next === 'grove' && !world.state.guideLantern) return;
    clearInput();
    ui.reset();
    painter.setHover(undefined);
    scene = next;
    battle = next === 'battle' ? LanternBattle.create({ guideLantern: world.state.guideLantern }) : undefined;
    ui.update(world.state, world.nearest());
    ui.setScene(scene);
    fightUi.setScene(Boolean(battle), world.state.guideLantern);
    fightUi.setEntryVisible(scene === 'field');
    groveUi.setScene(scene === 'grove');
    if (persist) saveProgress();
    else refreshProgress();
    paintScene();
    if (persist) ui.canvas.scrollIntoView({ block: 'nearest' });
    ui.canvas.focus({ preventScroll: true });
  }

  function interact(object) {
    const result = exploration().use(object);
    switch (result.type) {
      case 'talk':
        clearInput();
        painter.setHover(undefined);
        ui.talk(result.phase);
        break;
      case 'seed':
        painter.setHover(undefined);
        ui.notify(result.last ? '星種已收齊，去點亮古祭壇。' : '拾取星種 · ' + result.count + ' / ' + LanternWorld.count);
        saveProgress();
        sound.chime(false);
        break;
      case 'restored':
        ui.notify('任務完成 · 石燈重新亮了');
        saveProgress();
        sound.chime(true);
        break;
      case 'unready':
        ui.notify('這盞石燈需要三顆星種。');
        break;
      case 'lit':
        ui.notify('石燈照亮了回家的路。');
        break;
      case 'lamp-lit':
      case 'grove-restored':
        ui.notify(result.type === 'grove-restored' ? '任務完成 · 螢火回到了石環' : '點亮' + result.name);
        saveProgress();
        sound.chime(result.type === 'grove-restored');
        break;
      case 'already-lit':
        ui.notify('這盞路燈已經亮了。');
        break;
      default:
        ui.notify('靠近角色或發光的道具即可互動。');
    }
  }

  function advanceTalk() {
    if (ui.advanceTalk() === 0) {
      world.acceptQuest();
      saveProgress();
      ui.notify('任務開始 · 喚醒林間石燈');
    }
  }

  function approach(explorer, object) {
    pending = undefined;
    if (explorer.canReach(object)) interact(object);
    else if (explorer.moveTo(object, false)) pending = object;
    else ui.notify('請從小徑靠近再互動。');
  }

  ui.bindPanels(clearInput);
  fightUi.bind({
    enter: () => { if (!ui.talking()) changeScene('battle'); },
    leave: () => changeScene('field'),
    attack: kind => battle?.attack(kind),
    dodge: () => battle?.dodge(...movement())
  });
  groveUi.bind({
    enter: () => { if (!ui.talking()) changeScene('grove'); },
    leave: () => changeScene('field'),
    visit: post => {
      if (scene !== 'grove') return;
      ui.canvas.scrollIntoView({ block: 'nearest' });
      ui.canvas.focus({ preventScroll: true });
      approach(grove, post);
    },
    repair: () => {
      if (!world.repairGuideLantern()) return;
      ui.notify('引路燈修好了，可以前往螢燈林');
      saveProgress();
      sound.chime(true);
    }
  });
  ui.advance.addEventListener('click', advanceTalk);
  ui.action.addEventListener('click', () => interact());
  document.getElementById('restart').addEventListener('click', () => {
    const { phase, brambleShards, guideLantern } = world.state;
    if ((phase || brambleShards || guideLantern) && !window.confirm('清除已儲存的旅程並重新開始？')) return;
    const cleared = save.clear();
    world = LanternWorld.create();
    grove = LanternGrove.create();
    document.getElementById('help').close();
    changeScene('field', false);
    if (!cleared) ui.notify('本次旅程已重設。瀏覽器無法清除存檔。');
  });

  ui.canvas.addEventListener('pointermove', event => {
    if (!battle && event.pointerType !== 'touch') painter.setHover(exploration().pick(painter.pointFromEvent(event)));
  });
  ui.canvas.addEventListener('pointerleave', () => painter.setHover(undefined));
  ui.canvas.addEventListener('click', event => {
    if (ui.talking()) return;
    const point = painter.pointFromEvent(event);
    ui.canvas.focus({ preventScroll: true });
    if (battle) {
      battle.driveTo(point);
      return;
    }
    const explorer = exploration();
    const object = explorer.pick(point);
    if (object) approach(explorer, object);
    else {
      pending = undefined;
      explorer.moveTo(point);
    }
  });

  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (ui.modalOpen()) {
      const bag = document.getElementById('bag');
      if (key === 'i' && bag.open && !event.repeat) bag.close();
      return;
    }
    if (key === 'i' && !event.repeat) {
      event.preventDefault();
      document.getElementById('open-bag').click();
      return;
    }
    if (ui.talking()) {
      if (key === 'escape') ui.cancelTalk();
      if (key === 'e' && !event.repeat) advanceTalk();
      return;
    }
    if (Object.hasOwn(directions, key)) {
      event.preventDefault();
      pending = undefined;
      keys.add(key);
    }
    if (battle) {
      if (Object.hasOwn(attackKeys, key) && !event.repeat) battle.attack(attackKeys[key]);
      if (key === ' ' && !event.target.closest?.('button')) {
        event.preventDefault();
        if (!event.repeat) battle.dodge(...movement());
      }
      return;
    }
    if (key === 'e' && !event.repeat) {
      event.preventDefault();
      interact();
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInput();
  });

  function frame(now) {
    const dt = lastTime === undefined ? 0 : Math.min(.033, (now - lastTime) / 1000);
    lastTime = now;
    const [dx, dy] = movement();
    const paused = ui.talking() || ui.modalOpen();
    requestAnimationFrame(frame);
    if (battle) {
      const wasFinished = Boolean(battle.state.result);
      if (battle.update(dt, dx, dy, paused || document.hidden)) {
        world.addBrambleShard();
        saveProgress();
        sound.chime(false);
      }
      if (!wasFinished && battle.state.result === 'victory') sound.chime(true);
      painter.renderBattle(battle.state);
      fightUi.update(battle);
      return;
    }
    const explorer = exploration();
    explorer.update(dt, dx, dy, paused);
    if (pending && !paused && explorer.canReach(pending)) {
      const target = pending;
      pending = undefined;
      interact(target);
    } else if (pending && !explorer.hasRoute()) {
      pending = undefined;
    }
    paintScene();
    if (scene === 'grove') {
      ui.updateAction(grove.nearest());
      groveUi.updateMap(grove.state.player);
    } else {
      ui.update(world.state, world.nearest());
      fightUi.setEntryVisible(!ui.talking());
    }
  }

  changeScene(restored.scene ?? 'field', false);
  requestAnimationFrame(frame);
})();
