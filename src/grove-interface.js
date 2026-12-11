/* Shows the lantern repair, map, and grove objective state. */
const LanternGroveInterface = (() => {
  const byId = id => document.getElementById(id);

  function create() {
    const { posts } = LanternGrove;
    const repair = byId('repair-lantern');
    const enter = byId('enter-grove');
    const leave = byId('leave-grove');
    const journal = byId('grove-journal');
    const objectives = byId('grove-objectives');
    const map = byId('grove-map');
    const player = byId('grove-map-player');
    const rows = new Map();

    for (const post of posts) {
      const row = document.createElement('li');
      const icon = document.createElement('span');
      icon.className = 'step-icon';
      icon.innerHTML = '<svg class="icon"><use href="#i-check"/></svg>';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'grove-route';
      const label = document.createElement('span');
      label.textContent = post.name;
      button.append(icon, label);
      row.append(button);
      objectives.append(row);
      const pin = document.createElement('span');
      pin.className = 'grove-map-pin';
      pin.style.left = post.x / LanternWorld.width * 100 + '%';
      pin.style.top = post.y / LanternWorld.height * 100 + '%';
      map.append(pin);
      rows.set(post.id, { row, pin, button });
    }

    function update(field, grove) {
      const { guideLantern, brambleShards } = field;
      const complete = grove.lit.size === posts.length;
      repair.hidden = guideLantern;
      repair.disabled = brambleShards < 1;
      byId('repair-cost').textContent = (brambleShards > 0 ? 1 : 0) + ' / 1';
      enter.hidden = !guideLantern;
      byId('bag-guide-lantern').hidden = !guideLantern;
      byId('grove-entry-detail').textContent = complete ? '林中的路燈亮了。仍可回到夜林散步。'
        : guideLantern ? '帶著引路燈進入夜林，點亮三盞路燈。'
        : '拾取一枚棘苔碎片，就能修好前往夜林的引路燈。';
      byId('grove-count').textContent = grove.lit.size + ' / ' + posts.length;
      byId('grove-category').textContent = complete ? '任務完成' : '當前任務';
      byId('grove-detail').textContent = complete ? '三盞路燈都亮了。螢火回到了石環。'
        : '點場景裡的路燈，或選擇下方的位置，旅人會走近並點亮它。';
      for (const post of posts) {
        const { row, pin, button } = rows.get(post.id);
        const lit = grove.lit.has(post.id);
        row.classList.toggle('done', lit);
        pin.classList.toggle('lit', lit);
        button.setAttribute('aria-label', '前往' + post.name + (lit ? '，已點亮' : ''));
      }
    }

    function updateMap(position) {
      player.style.left = position.x / LanternWorld.width * 100 + '%';
      player.style.top = position.y / LanternWorld.height * 100 + '%';
    }

    function setScene(active) {
      leave.hidden = !active;
      journal.hidden = !active;
    }

    function bind(commands) {
      repair.addEventListener('click', commands.repair);
      enter.addEventListener('click', commands.enter);
      leave.addEventListener('click', commands.leave);
      for (const post of posts) rows.get(post.id).button.addEventListener('click', () => commands.visit(post));
    }

    return { update, updateMap, setScene, bind };
  }

  return { create };
})();
