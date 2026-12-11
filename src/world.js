/* The world owns navigation and quest state. Positions use the painting's native pixels. */
const LanternWorld = (() => {
  const width = 1536;
  const height = 1024;
  const start = { x: 488, y: 653 };
  const npc = { id: 'herbalist', x: 609, y: 503, height: 89, label: '交談' };
  const shrine = { id: 'shrine', x: 945, y: 279, height: 108, hitWidth: 63, label: '點亮祭壇' };
  const seeds = [
    { id: 'mill-seed', x: 416, y: 401, height: 30, label: '拾取星種' },
    { id: 'spring-seed', x: 987, y: 438, height: 30, label: '拾取星種' },
    { id: 'meadow-seed', x: 763, y: 804, height: 30, label: '拾取星種' }
  ];
  const count = seeds.length;
  const walkSpeed = 192;
  const strideLength = { down: 102, up: 102, side: 118 };
  const walkable = [
    [108, 937], [185, 875], [197, 821], [242, 765], [284, 700], [297, 653],
    [263, 561], [215, 505], [203, 466], [262, 426], [301, 398], [368, 373],
    [490, 365], [632, 341], [705, 294], [809, 297], [855, 278], [876, 246],
    [1016, 247], [1062, 297], [1104, 304], [1072, 371], [1059, 411], [1012, 449],
    [957, 482], [885, 538], [852, 590], [798, 657], [792, 712], [846, 764],
    [945, 820], [1106, 854], [1252, 811], [1335, 800], [1374, 844], [1305, 893],
    [1189, 916], [1034, 924], [871, 936], [716, 937], [612, 888], [529, 865],
    [460, 876], [389, 907], [316, 937], [243, 976], [138, 978]
  ];
  const obstacles = [
    { x: 511, y: 506, rx: 28, ry: 17 },
    { x: 791, y: 390, rx: 35, ry: 22 },
    { x: 556, y: 858, rx: 44, ry: 18 }
  ];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function recordStep(player, movedX, movedY) {
    const traveled = Math.hypot(movedX, movedY);
    player.moving = traveled > .04;
    if (!player.moving) return;
    const threshold = player.direction === 'side' ? .87 : 1.14;
    const sideward = Math.abs(movedX) > Math.abs(movedY) * threshold;
    player.direction = sideward ? 'side' : movedY > 0 ? 'down' : 'up';
    if (sideward) player.facing = Math.sign(movedX);
    player.stride = (player.stride + traveled / strideLength[player.direction]) % 1;
  }

  function settleGait(player, dt) {
    const rate = player.moving ? 23 : 17;
    player.pace += (Number(player.moving) - player.pace) * (1 - Math.exp(-dt * rate));
  }

  function createNavigation(walkable, obstacles) {
    function canStand({ x, y }) {
      let inside = false;
      for (let i = 0, j = walkable.length - 1; i < walkable.length; j = i++) {
        const [ax, ay] = walkable[i];
        const [bx, by] = walkable[j];
        if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
      }
      return inside && !obstacles.some(rock => ((x - rock.x) / rock.rx) ** 2 + ((y - rock.y) / rock.ry) ** 2 < 1);
    }

    function clearSegment(from, to) {
      const checks = Math.max(1, Math.ceil(distance(from, to) / 8));
      for (let i = 1; i <= checks; i++) {
        const weight = i / checks;
        if (!canStand({ x: from.x + (to.x - from.x) * weight, y: from.y + (to.y - from.y) * weight })) return false;
      }
      return true;
    }

    const gridSize = 24;
    const columns = Math.ceil(width / gridSize);
    const grid = Array.from({ length: columns * Math.ceil(height / gridSize) }, (_, i) => {
      const point = { x: (i % columns + .5) * gridSize, y: (Math.floor(i / columns) + .5) * gridSize, i };
      return canStand(point) ? point : null;
    });
    const cells = grid.filter(Boolean);
    const neighbors = cells.map(cell => {
      const offsets = [-columns - 1, -columns, -columns + 1, -1, 1, columns - 1, columns, columns + 1];
      return offsets.map(offset => grid[cell.i + offset]).filter(point => point && clearSegment(cell, point));
    });
    const edges = new Map(cells.map((cell, i) => [cell, neighbors[i]]));

    function closestCell(point, requireClear = false) {
      let best = null;
      let bestDistance = Infinity;
      for (const cell of cells) {
        const length = distance(cell, point);
        if (length < bestDistance && (!requireClear || clearSegment(point, cell))) {
          best = cell;
          bestDistance = length;
        }
      }
      return best;
    }

    function findRoute(from, target) {
      if (clearSegment(from, target)) return [target];
      const origin = closestCell(from, true);
      const goal = closestCell(target, canStand(target));
      if (!origin || !goal) return [];
      const frontier = new Set([origin]);
      const previous = new Map();
      const cost = new Map([[origin, 0]]);
      const estimate = new Map([[origin, distance(origin, goal)]]);
      while (frontier.size) {
        let node;
        for (const cell of frontier) {
          if (!node || estimate.get(cell) < estimate.get(node)) node = cell;
        }
        if (node === goal) {
          const route = canStand(target) ? [target] : [];
          for (let cell = goal; cell; cell = previous.get(cell)) route.push(cell);
          route.reverse();
          const smooth = [];
          let anchor = from;
          for (let i = 0; i < route.length; i++) {
            if (i + 1 < route.length && clearSegment(anchor, route[i + 1])) continue;
            smooth.push(route[i]);
            anchor = route[i];
          }
          return smooth;
        }
        frontier.delete(node);
        for (const next of edges.get(node)) {
          const nextCost = cost.get(node) + distance(node, next);
          if (nextCost >= (cost.get(next) ?? Infinity)) continue;
          cost.set(next, nextCost);
          previous.set(next, node);
          estimate.set(next, nextCost + distance(next, goal));
          frontier.add(next);
        }
      }
      return [];
    }

    return { canStand, clearSegment, findRoute };
  }

  function createExplorer(start, walkable, obstacles = []) {
    const { canStand, clearSegment, findRoute } = createNavigation(walkable, obstacles);
    const state = {
      time: 0, spark: null, marker: null,
      player: { ...start, direction: 'down', facing: 1, moving: false, stride: 0, pace: 0 },
      wisp: { x: start.x + 62, y: start.y + 23 }
    };
    let route = [];
    const reach = 83;

    function nearest(objects) {
      return objects.filter(object => distance(state.player, object) <= reach)
        .sort((a, b) => distance(state.player, a) - distance(state.player, b))[0];
    }

    function pick(point, objects) {
      return objects.find(object => Math.abs(point.x - object.x) <= (object.hitWidth ?? 32)
        && point.y >= object.y - object.height - 15 && point.y <= object.y + 25);
    }

    function stop() {
      route = [];
      state.player.moving = false;
    }

    function moveTo(point, mark = true) {
      route = findRoute(state.player, point);
      if (mark && route.length) state.marker = { ...route.at(-1), at: state.time };
      return route.length > 0;
    }

    function move(dx, dy, dt) {
      const player = state.player;
      const length = Math.hypot(dx, dy);
      if (!length) return;
      const step = Math.min(length, walkSpeed * dt);
      const x = dx / length * step;
      const y = dy / length * step;
      const next = { x: player.x + x, y: player.y + y };
      const before = { x: player.x, y: player.y };
      if (clearSegment(player, next)) {
        Object.assign(player, next);
      } else {
        if (canStand({ x: next.x, y: player.y })) player.x = next.x;
        if (canStand({ x: player.x, y: next.y })) player.y = next.y;
      }
      recordStep(player, player.x - before.x, player.y - before.y);
    }

    function update(dt, dx, dy, paused) {
      state.time += dt;
      const player = state.player;
      player.moving = false;
      if (!paused) {
        if (dx || dy) {
          route = [];
          move(dx * width, dy * width, dt);
        } else if (route.length) {
          const next = route[0];
          move(next.x - player.x, next.y - player.y, dt);
          if (distance(player, next) < 1) route.shift();
        }
      }
      settleGait(player, dt);
      const wisp = state.wisp;
      if (!paused && distance(player, wisp) > 68) {
        const weight = Math.min(1, dt * 3.75);
        wisp.x += (player.x - wisp.x) * weight;
        wisp.y += (player.y - wisp.y) * weight;
      }
    }

    return { state, update, moveTo, stop, nearest, pick,
      canReach: object => distance(state.player, object) <= reach, hasRoute: () => route.length > 0 };
  }

  function create(progress = {}) {
    const explorer = createExplorer(start, walkable, obstacles);
    const { state } = explorer;
    state.phase = progress.phase ?? 0;
    state.collected = new Set(progress.seeds);
    state.brambleShards = progress.brambleShards ?? 0;
    state.guideLantern = progress.guideLantern ?? false;

    function objects() {
      return [npc, ...(state.phase === 1 ? seeds.filter(seed => !state.collected.has(seed.id)) : []), shrine];
    }

    const nearest = () => explorer.nearest(objects());
    const pick = point => explorer.pick(point, objects());

    function use(object = nearest()) {
      if (!object || !explorer.canReach(object)) return { type: 'far' };
      explorer.stop();
      if (object === npc) return { type: 'talk', phase: state.phase };
      if (object === shrine) {
        if (state.phase === 2) {
          state.phase = 3;
          state.spark = { x: 948, y: 177, at: state.time };
          return { type: 'restored' };
        }
        return { type: state.phase === 3 ? 'lit' : 'unready' };
      }
      if (state.phase !== 1 || state.collected.has(object.id)) return { type: 'far' };
      state.collected.add(object.id);
      state.spark = { x: object.x, y: object.y - 19, at: state.time };
      if (state.collected.size === count) state.phase = 2;
      return { type: 'seed', count: state.collected.size, last: state.phase === 2 };
    }

    function acceptQuest() {
      if (state.phase === 0) state.phase = 1;
    }

    function addBrambleShard() {
      state.brambleShards++;
      return state.brambleShards;
    }

    function repairGuideLantern() {
      if (state.guideLantern || state.brambleShards < 1) return false;
      state.brambleShards--;
      state.guideLantern = true;
      return true;
    }

    return { ...explorer, nearest, pick, use, acceptQuest, addBrambleShard, repairGuideLantern };
  }

  return { width, height, npc, shrine, seeds, count, create, createExplorer, walkSpeed, recordStep, settleGait };
})();
