/* The encounter owns movement, attack timing, and hit resolution. */
const LanternBattle = (() => {
  const { walkSpeed, recordStep, settleGait } = LanternWorld;
  const limits = { x: 773, y: 566, rx: 593, ry: 265 };
  const timing = {
    dodgeEnd: .36, windup: .64, lungeEnd: .26, recover: .58,
    heroHurt: .31, beastHurt: .32, fall: .66, pickup: .46
  };
  const attacks = {
    quick: { hit: .14, follow: .28, end: .48, range: 113, cone: .35, damage: 1 },
    heavy: { hit: .38, follow: .56, end: .78, range: 137, cone: .12, damage: 2 },
    light: { hit: .32, follow: .48, end: .59, range: 295, cone: .84, damage: 1, cooldown: 1.48 }
  };
  const maxLife = { player: 4, beast: 3 };
  const contactRange = 55;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function direction(x, y) {
    const length = Math.hypot(x, y);
    return length ? { x: x / length, y: y / length } : null;
  }

  function toward(from, to) {
    return direction(to.x - from.x, to.y - from.y);
  }

  function inside(x, y) {
    const r = Math.hypot((x - limits.x) / limits.rx, (y - limits.y) / limits.ry);
    const scale = Math.max(1, r);
    return { x: limits.x + (x - limits.x) / scale, y: limits.y + (y - limits.y) / scale };
  }

  function slide(actor, aim, step, obstacle, gap) {
    if (!aim) return;
    const next = inside(actor.x + aim.x * step, actor.y + aim.y * step);
    if (obstacle && distance(next, obstacle) < gap && distance(next, obstacle) < distance(actor, obstacle)) {
      const away = toward(obstacle, next) ?? { x: -aim.x, y: -aim.y };
      const edge = inside(obstacle.x + away.x * gap, obstacle.y + away.y * gap);
      Object.assign(actor, edge);
      return;
    }
    Object.assign(actor, next);
  }

  function pose(actor, action) {
    actor.action = action;
    actor.age = 0;
  }

  function create({ guideLantern = false } = {}) {
    const player = {
      x: 526, y: 674, hp: maxLife.player, action: 'idle', age: 0,
      facing: 1, aim: { x: 1, y: 0 }, direction: 'down', stride: 0, pace: 0, moving: false,
      rollReadyAt: 0, protectedUntil: 0, attackKind: 'quick', lightReadyAt: 0
    };
    const beast = {
      x: 1006, y: 457, hp: maxLife.beast, action: 'idle', age: 0,
      facing: -1, aim: { x: -1, y: 0 }, stride: 0, readyAt: .85, contact: false
    };
    const state = { player, beast, time: 0, target: null, impact: null, loot: null, result: null, finishedAt: Infinity };

    function ready() {
      return !state.result && player.action === 'idle';
    }

    function canDodge() {
      return ready() && state.time >= player.rollReadyAt;
    }

    function driveTo(point) {
      if (state.result !== 'defeat') state.target = inside(point.x, point.y);
    }

    function cancelTarget() {
      state.target = null;
    }

    function canAttack(kind) {
      return Object.hasOwn(attacks, kind) && ready() &&
        (kind !== 'light' || (guideLantern && state.time >= player.lightReadyAt));
    }

    function attack(kind = 'quick') {
      if (!canAttack(kind)) return;
      const move = attacks[kind];
      if (distance(player, beast) < move.range * 1.35) {
        player.aim = toward(player, beast) ?? player.aim;
      }
      if (kind === 'light') player.lightReadyAt = state.time + move.cooldown;
      player.attackKind = kind;
      if (Math.abs(player.aim.x) > .08) player.facing = Math.sign(player.aim.x);
      cancelTarget();
      pose(player, 'attack');
    }

    function dodge(dx, dy) {
      if (!canDodge()) return;
      const queuedDirection = state.target && toward(player, state.target);
      player.aim = direction(dx, dy) ?? queuedDirection ?? toward(beast, player) ?? player.aim;
      if (Math.abs(player.aim.x) > .08) player.facing = Math.sign(player.aim.x);
      player.rollReadyAt = state.time + .72;
      cancelTarget();
      pose(player, 'dodge');
    }

    function impact(kind, actor) {
      state.impact = { kind, x: actor.x, y: actor.y, at: state.time };
    }

    function dropShard() {
      const { x: fromX, y: fromY, recoil } = beast;
      const landing = inside(fromX + recoil.x * 42, fromY + recoil.y * 42);
      const dropsAt = state.time + .25;
      state.loot = { ...landing, fromX, fromY, dropsAt, landsAt: dropsAt + .52, collectedAt: null };
    }

    function collectShard() {
      const loot = state.loot;
      if (!loot || loot.collectedAt !== null || state.time < loot.landsAt || distance(player, loot) > 70) {
        return false;
      }
      loot.collectedAt = state.time;
      return true;
    }

    function hurt(actor, attacker, damage = 1) {
      const isPlayer = actor === player;
      if (isPlayer && (actor.action === 'dodge' || state.time < actor.protectedUntil)) {
        if (actor.action === 'dodge') impact('evade', actor);
        return;
      }
      actor.hp = Math.max(0, actor.hp - damage);
      actor.recoil = toward(attacker, actor) ?? attacker.aim;
      actor.facing = Math.sign(-actor.recoil.x) || actor.facing;
      impact(isPlayer ? 'player' : 'beast', actor);
      if (isPlayer) {
        actor.protectedUntil = state.time + .56;
        cancelTarget();
      }
      if (actor.hp === 0) {
        pose(actor, 'fall');
        state.result = isPlayer ? 'defeat' : 'victory';
        state.finishedAt = state.time + timing.fall;
        cancelTarget();
        if (!isPlayer) dropShard();
      } else {
        pose(actor, 'hurt');
      }
    }

    function strike(move) {
      const targetAim = toward(player, beast);
      if (distance(player, beast) > move.range) return;
      if (targetAim && player.aim.x * targetAim.x + player.aim.y * targetAim.y < move.cone) return;
      hurt(beast, player, move.damage);
    }

    function updatePlayer(dt, dx, dy, elapsed) {
      if (player.action === 'attack') {
        const move = attacks[player.attackKind];
        if (elapsed < move.hit && player.age >= move.hit) strike(move);
        if (!state.result && player.age >= move.end) pose(player, 'idle');
        return;
      }
      if (player.action === 'dodge') {
        slide(player, player.aim, Math.max(0, 600 * (1 - player.age / .49)) * dt, beast, 29);
        if (player.age >= timing.dodgeEnd) pose(player, 'idle');
        return;
      }
      if (player.action === 'hurt') {
        if (player.age < .16) slide(player, player.recoil, 165 * dt, beast, 40);
        if (player.age >= timing.heroHurt) pose(player, 'idle');
        return;
      }
      walkPlayer(dt, dx, dy);
    }

    function walkPlayer(dt, dx, dy) {
      const fromKeys = direction(dx, dy);
      if (fromKeys) cancelTarget();
      const aim = fromKeys ?? (state.target && toward(player, state.target));
      const before = { x: player.x, y: player.y };
      const step = state.target ? Math.min(distance(player, state.target), walkSpeed * dt) : walkSpeed * dt;
      slide(player, aim, step, beast.hp > 0 ? beast : null, 43);
      recordStep(player, player.x - before.x, player.y - before.y);
      if (aim) player.aim = aim;
      if (state.target && (distance(player, state.target) < 1 || (!player.moving && dt > 0))) {
        cancelTarget();
      }
    }

    function updateBeast(dt) {
      const gap = distance(beast, player);
      if (beast.action === 'hurt') {
        if (beast.age < .16) slide(beast, beast.recoil, 185 * dt, player, 43);
        if (beast.age >= timing.beastHurt) {
          beast.readyAt = state.time + .22;
          pose(beast, 'recover');
        }
        return;
      }
      if (beast.action === 'windup') {
        if (beast.age >= timing.windup) {
          beast.contact = false;
          pose(beast, 'lunge');
        }
        return;
      }
      if (beast.action === 'lunge') {
        slide(beast, beast.aim, 438 * dt, player, 36);
        if (!beast.contact && distance(beast, player) <= contactRange) {
          beast.contact = true;
          hurt(player, beast);
        }
        if (!state.result && beast.age >= timing.lungeEnd) {
          beast.readyAt = state.time + timing.recover;
          pose(beast, 'recover');
        }
        return;
      }
      if (state.time < beast.readyAt) return;

      beast.aim = toward(beast, player) ?? beast.aim;
      if (Math.abs(beast.aim.x) > .05) beast.facing = Math.sign(beast.aim.x);
      if (gap <= 86) {
        pose(beast, 'windup');
        return;
      }
      const step = 137 * dt;
      slide(beast, beast.aim, step, player, 43);
      if (beast.action !== 'chase') pose(beast, 'chase');
      beast.stride += step / 94;
    }

    function update(dt, dx, dy, paused) {
      if (paused) return false;
      state.time += dt;
      const previous = player.age;
      player.age += dt;
      beast.age += dt;
      player.moving = false;
      if (!state.result) {
        updatePlayer(dt, dx, dy, previous);
        if (!state.result) updateBeast(dt);
      } else if (player.action === 'attack' && player.age >= attacks[player.attackKind].end) {
        pose(player, 'idle');
      } else if (beast.action === 'lunge' && beast.age >= timing.lungeEnd) {
        pose(beast, 'idle');
      } else if (state.result === 'victory' && state.time >= state.finishedAt) {
        walkPlayer(dt, dx, dy);
      }
      settleGait(player, dt);
      return collectShard();
    }

    return { state, update, attack, dodge, canDodge, canAttack, ready, driveTo, cancelTarget };
  }

  return { create, timing, attacks };
})();
