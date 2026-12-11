/* Paints the encounter from its current positions and timed poses. */
const LanternBattlePainting = (() => {
  const { timing } = LanternBattle;
  const frameWidth = 208;
  const frameHeight = 176;
  const sole = 165;

  function create(ctx, art, { oval, hero, motes }) {
    function frame(name, index, x, y, flip, scale, lean = 0, stretch = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lean);
      ctx.scale(flip ? -scale : scale, scale * stretch);
      ctx.drawImage(art[name], index % 4 * frameWidth, Math.floor(index / 4) * frameHeight,
        frameWidth, frameHeight, -frameWidth / 2, -sole, frameWidth, frameHeight);
      ctx.restore();
    }

    function traveler(actor, t) {
      const { x, y, age, action, facing, moving, pace } = actor;
      if (action === 'idle' && (moving || pace >= .35)) {
        hero(actor, t);
        return;
      }
      const fallen = action === 'fall' && age >= .24;
      oval(x, y + 2, fallen ? 42 : 24, fallen ? 9 : 7, '#372b1e63');
      let index = 0;
      let lean = 0;
      let lift = 0;
      if (action === 'attack') {
        index = age < timing.slash ? 1 : age < timing.follow ? 2 : 3;
        lift = index === 2 ? 3 : 0;
      } else if (action === 'dodge') {
        index = age < .08 || age > .27 ? 4 : 5;
        lift = Math.sin(age / timing.dodgeEnd * Math.PI) * 4;
        lean = Math.sin(age / timing.dodgeEnd * Math.PI * 2) * facing * .23;
      } else if (action === 'hurt' || action === 'fall') {
        index = fallen ? 7 : 6;
        lean = fallen ? 0 : facing * Math.min(age, .23) * .74;
        if (fallen) lift = Math.max(0, .35 - age) * 26;
      }
      const breath = action === 'idle' ? 1 + Math.sin(t * 2.8) * .012 : 1;
      frame('traveler-combat', index, x, y - lift, facing < 0, .635, lean, breath);
    }

    function brambleback(actor, t) {
      const { x, y, age, action, facing, stride } = actor;
      let index = 0;
      let tilt = 0;
      let lift = 0;
      if (action === 'chase') {
        const step = Math.floor(stride * 4) % 4;
        index = [1, 0, 2, 0][step];
        lift = Math.abs(Math.sin(stride * Math.PI * 2)) * 3;
      } else if (action === 'windup') {
        index = 4;
        tilt = Math.sin(age * 13) * .029;
      } else if (action === 'lunge') {
        index = 3;
        lift = Math.sin(Math.PI * age / timing.lungeEnd) * 18;
      } else if (action === 'hurt') {
        index = 5;
        tilt = facing * age * .43;
      } else if (action === 'fall') {
        index = age < .24 ? 6 : 7;
        tilt = index === 6 ? -facing * age * .66 : 0;
      } else if (action === 'recover') {
        index = age < .20 ? 4 : 0;
      }
      oval(x, y + 2, 35 - lift * .29, 9 - lift * .19, '#372b1e63');
      const breath = index === 0 ? 1 + Math.sin(t * 4) * .017 : 1;
      frame('brambleback', index, x, y - lift, facing > 0, .72, tilt, breath);
    }

    function telegraph({ x, y, action, aim, age }) {
      if (action !== 'windup') return;
      const build = Math.min(1, age / timing.windup);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(aim.y, aim.x));
      ctx.beginPath();
      ctx.moveTo(15, -24);
      ctx.quadraticCurveTo(83, -25, 139, -35);
      ctx.lineTo(153, 0);
      ctx.lineTo(139, 35);
      ctx.quadraticCurveTo(83, 25, 15, 24);
      ctx.closePath();
      ctx.fillStyle = 'rgba(143, 60, 41, ' + (.20 + build * .23) + ')';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(253, 219, 137, ' + (.56 + build * .38) + ')';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(34 + build * 59, -12);
      ctx.lineTo(48 + build * 59, 0);
      ctx.lineTo(34 + build * 59, 12);
      ctx.stroke();
      ctx.restore();
    }

    function sweep(actor) {
      const { x, y, action, aim, age } = actor;
      if (action !== 'attack' || age < timing.slash || age > timing.follow + .045) return;
      const sweepAge = (age - timing.slash) / (timing.follow + .045 - timing.slash);
      const opacity = (1 - sweepAge) ** .78;
      ctx.save();
      ctx.translate(x, y - 21);
      ctx.rotate(Math.atan2(aim.y, aim.x));
      ctx.scale(1, .77);
      ctx.lineCap = 'round';
      const end = -.59 + sweepAge * 1.30;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 88 + i * 6, end - (1.25 - i * .24), end);
        ctx.lineWidth = [13, 7, 2.5][i] * (1 - sweepAge * .62);
        ctx.strokeStyle = ['#edbc65', '#fbe1a1', '#fff7d1'][i];
        ctx.globalAlpha = opacity * [.22, .80, .94][i];
        ctx.stroke();
      }
      ctx.restore();
    }

    function rollDust(actor) {
      if (actor.action !== 'dodge') return;
      const age = actor.age / timing.dodgeEnd;
      for (let i = 1; i <= 7; i++) {
        const tail = i * 8 * Math.min(1, actor.age * 8);
        const x = actor.x - actor.aim.x * tail + actor.aim.y * Math.sin(i * 7.1) * 16;
        const y = actor.y - actor.aim.y * tail + actor.aim.x * Math.sin(i * 7.1) * 16;
        oval(x, y, 2 + 7 * i / 7, 1.5 + i * .39, 'rgba(244, 220, 156, ' + (1 - age) * .54 + ')');
      }
    }

    function impact(state, reduced) {
      if (!state.impact) return;
      const { x, y, at, kind } = state.impact;
      const age = (state.time - at) / .52;
      if (age >= 1) return;
      const shade = { player: '#fec189', beast: '#fff1bd', evade: '#d4e9b4' }[kind];
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = shade;
      ctx.lineWidth = 2;
      if (!reduced) {
        for (let i = 0; i < 10; i++) {
          const angle = i * Math.PI / 5 + .16;
          const radius = 16 + age * (37 + i % 4 * 9);
          const sx = x + Math.cos(angle) * radius;
          const sy = y - 35 + Math.sin(angle) * radius * .71;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(angle) * (12 - age * 6), sy + Math.sin(angle) * (11 - age * 5));
          ctx.stroke();
        }
      }
      if (kind === 'evade') {
        ctx.beginPath();
        ctx.ellipse(x, y, 22 + age * 31, 9 + age * 16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function targetMarker(target) {
      if (!target) return;
      ctx.strokeStyle = '#f9e2a7c9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(target.x, target.y, 11, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    function render(state, reduced) {
      const t = reduced ? 0 : state.time;
      ctx.drawImage(art['bramble-hollow'], 0, 0);
      targetMarker(state.target);
      telegraph(state.beast);
      if (!reduced) rollDust(state.player);
      if (state.player.y < state.beast.y) {
        traveler(state.player, t);
        brambleback(state.beast, t);
      } else {
        brambleback(state.beast, t);
        traveler(state.player, t);
      }
      sweep(state.player);
      impact(state, reduced);
      if (!reduced) motes(t);
    }

    return { render };
  }

  return { create };
})();
