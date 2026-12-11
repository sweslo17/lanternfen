/* Paints the scene and transforms pointer coordinates. It never changes quest state. */
const LanternPainting = (() => {
  const { width, height, npc, shrine, seeds } = LanternWorld;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const assetNames = ['lanternfen', 'mill-clean', 'mill-sails', 'traveler-idle', 'traveler-back',
    'traveler-idle-side', 'traveler-walk', 'herbalist', 'wisp', 'lantern', 'starseed',
    'bramble-hollow', 'traveler-combat', 'brambleback', 'bramble-shard', 'traveler-heavy',
    'firelantern-grove', 'waylamp'];
  const rotor = { x: 457, y: 139, artX: 290, artY: 0, projection: .88 };
  const walkSheet = { width: 172, height: 192, sole: 183, figureHeight: 172 };
  const poses = {
    down: { row: 0, idle: 'traveler-idle' },
    up: { row: 1, idle: 'traveler-back' },
    side: { row: 2, idle: 'traveler-idle-side' }
  };

  async function loadAssets() {
    return Object.fromEntries(await Promise.all(assetNames.map(name => new Promise((resolve, reject) => {
      const sprite = new Image();
      sprite.onload = () => resolve([name, sprite]);
      sprite.onerror = () => reject(new Error('Missing artwork: ' + name));
      sprite.src = 'assets/' + name + '.webp';
    }))));
  }

  const foliage = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 367.19) % width, y: (i * 141.61) % height,
    size: 1.3 + i % 4 * .66, rate: 9 + i % 5 * 4, phase: i * 2.57
  }));
  const waterfallLines = [
    [1473, 195, 1426, 233, 1417, 291], [1454, 198, 1409, 229, 1403, 304],
    [1427, 210, 1394, 252, 1380, 300], [1387, 311, 1350, 367, 1345, 419],
    [1412, 305, 1378, 351, 1366, 418], [1400, 302, 1374, 355, 1354, 414],
    [1375, 316, 1341, 372, 1335, 426], [1394, 308, 1368, 362, 1354, 412]
  ];
  const waterPoints = [[1368, 413], [1390, 450], [1337, 483], [1301, 518], [1247, 569],
    [1230, 609], [1300, 655], [1312, 692], [1259, 758], [1122, 750],
    [1003, 720], [970, 659], [946, 600], [975, 553], [1012, 527],
    [1059, 511], [1105, 467], [1199, 436], [1271, 420]];
  const lamps = [{ x: 357, y: 753 }, { x: 697, y: 476 }, { x: 1087, y: 349 }];

  function create(canvas, art) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const camera = { x: 0, y: 0, w: width, h: height };
    let lastWidth = 0;
    let lastHeight = 0;
    let hover;
    const pond = new Path2D();
    waterPoints.forEach(([x, y], i) => i ? pond.lineTo(x, y) : pond.moveTo(x, y));
    pond.closePath();

    function syncCamera(player) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      const dpi = Math.min(window.devicePixelRatio || 1, 2);
      const displayWidth = Math.round(rect.width * dpi);
      const displayHeight = Math.round(rect.height * dpi);
      if (lastWidth !== displayWidth || lastHeight !== displayHeight) {
        canvas.width = displayWidth;
        canvas.height = displayHeight;
        lastWidth = displayWidth;
        lastHeight = displayHeight;
      }
      const aspect = rect.width / rect.height;
      camera.w = Math.min(width, height * aspect);
      camera.h = Math.min(height, width / aspect);
      camera.x = Math.max(0, Math.min(width - camera.w, player.x - camera.w * .37));
      camera.y = Math.max(0, Math.min(height - camera.h, player.y - camera.h * .60));
      ctx.setTransform(canvas.width / camera.w, 0, 0, canvas.height / camera.h,
        -camera.x * canvas.width / camera.w, -camera.y * canvas.height / camera.h);
      return true;
    }

    function pointFromEvent(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: camera.x + (event.clientX - rect.left) / rect.width * camera.w,
        y: camera.y + (event.clientY - rect.top) / rect.height * camera.h
      };
    }

    function oval(x, y, rx, ry, fill) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function halo(x, y, size, alpha) {
      const light = ctx.createRadialGradient(x, y, 0, x, y, size);
      light.addColorStop(0, 'rgba(255, 214, 119, ' + alpha + ')');
      light.addColorStop(1, '#ffb64a00');
      ctx.fillStyle = light;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }

    function sprite(name, x, y, h, { flip = false, angle = 0, squash = 1 } = {}) {
      const bitmap = art[name];
      const w = bitmap.width / bitmap.height * h * squash;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(bitmap, -w / 2, -h, w, h);
      ctx.restore();
    }

    function water(t) {
      ctx.save();
      ctx.clip(pond);
      for (let y = 407; y < 782; y += 11) {
        const offset = Math.sin(y * .071 + t * 2.1) * 1.65;
        ctx.drawImage(art.lanternfen, 924, y, 496, 11, 924 + offset, y, 496, 11);
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < 36; i++) {
        const progress = (t * (.11 + i % 3 * .018) + i * .127) % 1;
        const x = 958 + (i * 81.8) % 422 + progress * 18;
        const y = 419 + (i * 47.7) % 348 + progress * 13;
        const fade = Math.sin(progress * Math.PI) * (.07 + i % 4 * .044);
        ctx.strokeStyle = 'rgba(219, 244, 215, ' + fade + ')';
        ctx.lineWidth = 1 + i % 3 * .65;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 9, y - 1, x + 12 + i % 14, y + 1);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.lineCap = 'round';
      waterfallLines.forEach(([x0, y0, x1, y1, x2, y2], i) => {
        for (let streak = 0; streak < 2; streak++) {
          const a = (t * (1.4 + i % 3 * .15) + i * .163 + streak * .51) % 1;
          const b = Math.min(1, a + .12);
          const px = v => (1 - v) ** 2 * x0 + 2 * (1 - v) * v * x1 + v * v * x2;
          const py = v => (1 - v) ** 2 * y0 + 2 * (1 - v) * v * y1 + v * v * y2;
          ctx.strokeStyle = 'rgba(245, 250, 218, ' + Math.sin(a * Math.PI) * .43 + ')';
          ctx.lineWidth = i % 2 ? 1.4 : 2.4;
          ctx.beginPath();
          ctx.moveTo(px(a), py(a));
          ctx.lineTo(px(b), py(b));
          ctx.stroke();
        }
      });
      for (let i = 0; i < 5; i++) {
        const r = (t * .64 + i / 5) % 1;
        ctx.strokeStyle = 'rgba(225, 249, 237, ' + (1 - r) * .45 + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(1356, 431 + r * 9, 8 + r * 58, 3 + r * 14, .06, .13, Math.PI - .25);
        ctx.stroke();
      }
      ctx.restore();
    }

    function lamp({ x, y }, t) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x - 6, y - 58);
      ctx.quadraticCurveTo(x - 4, y - 65, x + 8, y - 60);
      ctx.lineTo(x + 8, y - 55);
      ctx.strokeStyle = '#4e3a22';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#c09450';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      const sway = Math.sin(t * 2.35 + x) * 2.1;
      halo(x + 8 + sway, y - 43, 31 + Math.sin(t * 8 + x) * 2, .29);
      sprite('lantern', x + 8 + sway, y - 25, 30, { angle: sway / 20 });
      ctx.restore();
    }

    function windmill(t) {
      ctx.drawImage(art['mill-clean'], 265, 0);
      const angle = t * .55 + .19 * Math.sin(t * .81);
      ctx.save();
      ctx.translate(rotor.x, rotor.y);
      ctx.scale(1, rotor.projection);
      ctx.rotate(angle);
      ctx.scale(1, 1 / rotor.projection);
      ctx.drawImage(art['mill-sails'], rotor.artX - rotor.x, rotor.artY - rotor.y);
      ctx.restore();
    }

    function hero(player, t) {
      const { x, y, moving, direction, facing, stride, pace } = player;
      const flip = direction === 'side' && facing < 0;
      const pose = poses[direction];
      const clock = stride * Math.PI * 2;
      const rise = (1 - Math.cos(2 * clock)) * 1.2 * pace;
      oval(x, y + 1, 28 - rise, 8, '#2925195a');
      oval(x, y + 1, 17 - rise, 4, '#251e185c');

      if (!moving && pace < .35) {
        sprite(pose.idle, x, y, 94 + Math.sin(t * 2.6) * .9, { flip });
        return;
      }

      const { width: frameWidth, height: frameHeight, sole, figureHeight } = walkSheet;
      const frame = Math.floor(stride * 4);
      const scale = 94 / figureHeight;
      const sway = Math.sin(clock) * 1.4 * pace;
      ctx.save();
      ctx.translate(x + sway, y - rise);
      ctx.rotate(Math.sin(clock) * .019 * pace);
      ctx.scale(flip ? -scale : scale, scale);
      ctx.drawImage(art['traveler-walk'], frame * frameWidth, pose.row * frameHeight,
        frameWidth, frameHeight, -frameWidth / 2, -sole, frameWidth, frameHeight);
      ctx.restore();
    }

    function diamond(x, y, radius, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x, y - radius);
      ctx.lineTo(x + radius * .78, y);
      ctx.lineTo(x, y + radius);
      ctx.lineTo(x - radius * .78, y);
      ctx.closePath();
      ctx.fill();
    }

    function herbalist(t, phase) {
      oval(npc.x, npc.y + 1, 28, 8, '#29251952');
      sprite('herbalist', npc.x, npc.y, npc.height + Math.sin(t * 2.3) * 1.8,
        { angle: Math.sin(t * 1.7) * .014 });
      if (phase !== 0) return;
      const y = npc.y - 108 + Math.sin(t * 3.15) * 3.5;
      diamond(npc.x, y, 12, '#463820e0');
      diamond(npc.x, y, 8, '#f9d587');
      diamond(npc.x, y, 3, '#fff5cc');
    }

    function wisp({ x, y }, t) {
      const leap = Math.max(0, Math.sin(t * 3.1)) ** 1.45;
      oval(x, y + 1, 15 - leap * 4, 5, '#29251950');
      sprite('wisp', x, y - leap * 21, 41 + leap * 4,
        { angle: Math.sin(t * 3.1) * .08, squash: 1.08 - leap * .15 });
    }

    function star(seed, t) {
      const { x, y } = seed;
      const float = Math.sin(t * 3.6 + x) * 5;
      oval(x, y + 2, 14, 4, '#53442055');
      halo(x, y - 22 + float, 44, .34 + float * .016);
      sprite('starseed', x, y - 6 + float, seed.height, { angle: Math.sin(t * 1.8 + x) * .15 });
      diamond(x + 17, y - 33 + float, 2.8 + Math.abs(float) * .3, '#fff3c5');
    }

    function altar(t, phase) {
      if (phase < 2) return;
      const lit = phase === 3;
      const x = 948;
      const y = 173;
      const pulse = Math.sin(t * 4.4);
      halo(x, y - 24, lit ? 134 + pulse * 6 : 50, lit ? .51 : .17);
      sprite('lantern', x, y + 3, 45);
      if (!lit) {
        ctx.fillStyle = '#352d1d66';
        oval(x, y - 15, 11, 16, '#251d1538');
      } else {
        for (let i = 0; i < 9; i++) {
          const rise = (t * .27 + i / 9) % 1;
          const drift = Math.sin(i * 2.3 + rise * 3.1) * (12 + rise * 44);
          oval(x + drift, y - 24 - rise * 108, 2.5 - rise, 2.5 - rise,
            'rgba(255, 236, 169, ' + Math.sin(rise * Math.PI) * .86 + ')');
        }
      }
    }

    function motes(t) {
      ctx.save();
      for (const particle of foliage) {
        const x = (particle.x + particle.rate * t) % width;
        const y = (particle.y + t * 6 + Math.cos(t * .9 + particle.phase) * 21 + height) % height;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t * 1.9 + particle.phase) * 2);
        const alpha = .44 + Math.sin(t * 2 + particle.phase) * .19;
        oval(0, 0, particle.size * 1.7, particle.size * .62, 'rgba(238, 214, 137, ' + alpha + ')');
        ctx.restore();
      }
      for (let i = 0; i < 4; i++) {
        const x = 325 + i * 230 + Math.sin(t * .8 + i * 1.7) * 43;
        const y = 432 + i % 2 * 272 + Math.cos(t * 1.17 + i * 2) * 25;
        const wings = 1 + Math.abs(Math.sin(t * 21 + i)) * 4;
        oval(x - wings / 2, y, wings, 2.1, i % 2 ? '#e5d6a1' : '#e9ae72');
        oval(x + wings / 2, y - .8, wings, 1.9, i % 2 ? '#fbecb2' : '#f6c388');
      }
      ctx.restore();
    }

    function feedback(state) {
      const marker = state.marker;
      if (marker && state.time - marker.at < .7) {
        const age = (state.time - marker.at) / .7;
        ctx.strokeStyle = 'rgba(255, 239, 172, ' + (1 - age) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(marker.x, marker.y, 10 + age * 14, 5 + age * 7, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }
      if (!state.spark) return;
      const { x, y, at } = state.spark;
      const age = state.time - at;
      if (age >= 1.1) return;
      const radius = 9 + age * 80;
      ctx.save();
      ctx.globalAlpha = 1 - age / 1.1;
      for (let i = 0; i < 12; i++) {
        const theta = i * Math.PI / 6;
        diamond(x + Math.cos(theta) * radius, y + Math.sin(theta) * radius * .64 - age * 35, i % 2 + 2, '#fff1ac');
      }
      ctx.restore();
    }

    function render(state) {
      if (!syncCamera(state.player)) return;
      const t = reducedMotion.matches ? 0 : state.time;
      ctx.drawImage(art.lanternfen, 0, 0);
      windmill(t);
      water(t);
      altar(t, state.phase);
      const layers = [
        { y: state.player.y, draw: () => hero(state.player, t) },
        { y: state.wisp.y, draw: () => wisp(state.wisp, t) },
        { y: npc.y, draw: () => herbalist(t, state.phase) },
        ...lamps.map(post => ({ y: post.y, draw: () => lamp(post, t) }))
      ];
      if (state.phase === 1) {
        for (const seed of seeds) {
          if (!state.collected.has(seed.id)) layers.push({ y: seed.y, draw: () => star(seed, t) });
        }
      }
      if (hover) {
        ctx.strokeStyle = '#fff1b1d9';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(hover.x, hover.y + 3, 24, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      layers.sort((a, b) => a.y - b.y).forEach(layer => layer.draw());
      motes(t);
      feedback(state);
    }

    const encounter = LanternBattlePainting.create(ctx, art, { oval, halo, sprite, hero, motes });

    function renderBattle(state) {
      if (syncCamera(state.player)) encounter.render(state, reducedMotion.matches);
    }

    function renderGrove(state) {
      if (!syncCamera(state.player)) return;
      const { posts } = LanternGrove;
      const t = reducedMotion.matches ? 0 : state.time;
      ctx.drawImage(art['firelantern-grove'], 0, 0);

      const layers = [
        { y: state.player.y, draw: () => hero(state.player, t) },
        { y: state.wisp.y, draw: () => wisp(state.wisp, t) }
      ];
      for (const post of posts) {
        const lit = state.lit.has(post.id);
        const y = post.y - 88;
        const flicker = 1 + Math.sin(t * 5 + post.x) * .12;
        if (lit) halo(post.x, post.y - 47, 144, .20 * flicker);
        layers.push({ y: post.y, draw() {
          oval(post.x, post.y, 16, 5, '#1520257b');
          sprite('waylamp', post.x, post.y, post.height);
          if (lit) {
            halo(post.x, y, 57 * flicker, .80);
            oval(post.x, y, 5, 9, '#ffecae');
          } else {
            const glint = y - 41 + Math.sin(t * 3) * 4;
            diamond(post.x, glint, 8, '#2b3644');
            diamond(post.x, glint, 5, '#ffe3a1');
          }
        } });
      }

      const complete = state.lit.size === posts.length;
      if (complete) halo(830, 289, 180, .43);
      layers.sort((a, b) => a.y - b.y).forEach(layer => layer.draw());
      if (hover) oval(hover.x, hover.y + 2, 20, 5, '#f8de9770');
      for (let i = 0; i < 7 + state.lit.size * 6; i++) {
        const source = posts[i % posts.length];
        const cycle = i * 1.73 + t * (.7 + i % 4 * .13);
        const x = source.x + Math.sin(cycle) * (31 + i % 6 * 16);
        const y = source.y - 60 - (Math.cos(cycle * .81) + 1) * (19 + i % 3 * 15);
        const alpha = (Math.sin(cycle * 2.2) + 1) * (complete ? .39 : .27);
        halo(x, y, 9, alpha * .61);
        oval(x, y, 1.65, 1.48, 'rgba(255, 239, 163, ' + alpha + ')');
      }
      feedback(state);
    }

    return { render, renderBattle, renderGrove, pointFromEvent, setHover: object => {
      hover = object;
      canvas.style.cursor = object ? 'pointer' : 'default';
    } };
  }

  return { create, loadAssets };
})();
