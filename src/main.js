/* Connects the input, world model, renderer, and interface. */
(async () => {
  const ui = LanternInterface.create();
  const fightUi = LanternBattleInterface.create();
  const sound = LanternInterface.createSound();
  let world = LanternWorld.create();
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
  let pending;
  let lastTime;

  function clearInput() {
    keys.clear();
    pending = undefined;
    world.stop();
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

  function changeScene(active) {
    clearInput();
    ui.reset();
    painter.setHover(undefined);
    battle = active ? LanternBattle.create() : undefined;
    fightUi.setScene(active);
    if (battle) painter.renderBattle(battle.state);
    else painter.render(world.state);
    ui.canvas.focus({ preventScroll: true });
  }

  function interact(object) {
    const result = world.use(object);
    switch (result.type) {
      case 'talk':
        clearInput();
        painter.setHover(undefined);
        ui.talk(result.phase);
        break;
      case 'seed':
        painter.setHover(undefined);
        ui.notify(result.last ? '星種已收齊，去點亮古祭壇。' : '拾取星種 · ' + result.count + ' / ' + LanternWorld.count);
        sound.chime(false);
        break;
      case 'restored':
        ui.notify('任務完成 · 石燈重新亮了');
        sound.chime(true);
        break;
      case 'unready':
        ui.notify('這盞石燈需要三顆星種。');
        break;
      case 'lit':
        ui.notify('石燈照亮了回家的路。');
        break;
      default:
        ui.notify('靠近角色或發光的道具即可互動。');
    }
  }

  function advanceTalk() {
    if (ui.advanceTalk() === 0) {
      world.acceptQuest();
      ui.notify('任務開始 · 喚醒林間石燈');
    }
  }

  ui.bindPanels(clearInput);
  fightUi.bind({
    enter: () => { if (!ui.talking()) changeScene(true); },
    leave: () => changeScene(false),
    attack: () => battle?.attack(),
    dodge: () => battle?.dodge(...movement())
  });
  ui.advance.addEventListener('click', advanceTalk);
  ui.action.addEventListener('click', () => interact());
  document.getElementById('restart').addEventListener('click', () => {
    world = LanternWorld.create();
    document.getElementById('help').close();
    changeScene(false);
  });

  ui.canvas.addEventListener('pointermove', event => {
    if (!battle && event.pointerType !== 'touch') painter.setHover(world.pick(painter.pointFromEvent(event)));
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
    const object = world.pick(point);
    pending = undefined;
    if (object && world.canReach(object)) {
      interact(object);
    } else if (object) {
      if (world.moveTo(object, false)) pending = object;
      else ui.notify('請從小徑靠近再互動。');
    } else {
      world.moveTo(point);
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
    if (key in directions) {
      event.preventDefault();
      pending = undefined;
      keys.add(key);
    }
    if (battle) {
      if (key === 'j' && !event.repeat) battle.attack();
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
      battle.update(dt, dx, dy, paused || document.hidden);
      if (!wasFinished && battle.state.result === 'victory') sound.chime(true);
      painter.renderBattle(battle.state);
      fightUi.update(battle);
      return;
    }
    world.update(dt, dx, dy, paused);
    if (pending && !paused && world.canReach(pending)) {
      const target = pending;
      pending = undefined;
      interact(target);
    } else if (pending && !world.hasRoute()) {
      pending = undefined;
    }
    painter.render(world.state);
    ui.update(world.state, world.nearest());
    fightUi.setEntryVisible(!ui.talking());
  }

  requestAnimationFrame(frame);
})();
