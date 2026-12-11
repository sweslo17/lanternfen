/* The grove uses the field's movement and owns its three lamps. */
const LanternGrove = (() => {
  const start = { x: 731, y: 845 };
  const posts = [
    { id: 'root-lamp', name: '枯木路燈', x: 463, y: 550, height: 119, label: '點亮路燈' },
    { id: 'ring-lamp', name: '石環路燈', x: 831, y: 357, height: 119, label: '點亮路燈' },
    { id: 'fern-lamp', name: '蕨坡路燈', x: 1120, y: 543, height: 119, label: '點亮路燈' }
  ];
  const clearing = [
    [667, 999], [610, 900], [536, 816], [379, 746], [291, 653], [222, 554],
    [145, 475], [154, 414], [252, 356], [405, 309], [514, 309], [671, 351],
    [730, 340], [771, 307], [930, 307], [986, 344], [1100, 334],
    [1211, 358], [1337, 416], [1456, 472], [1394, 530], [1299, 621],
    [1207, 707], [1101, 786], [951, 857], [850, 919], [831, 998]
  ];

  function create(litIds) {
    const explorer = LanternWorld.createExplorer(start, clearing);
    const { state } = explorer;
    state.lit = new Set(litIds);
    const nearest = () => explorer.nearest(posts);

    function use(post = nearest()) {
      if (!post || !posts.includes(post) || !explorer.canReach(post)) return { type: 'far' };
      explorer.stop();
      if (state.lit.has(post.id)) return { type: 'already-lit' };
      state.lit.add(post.id);
      state.spark = { x: post.x, y: post.y - 86, at: state.time };
      return { type: state.lit.size === posts.length ? 'grove-restored' : 'lamp-lit', name: post.name };
    }

    return { ...explorer, nearest, pick: point => explorer.pick(point, posts), use };
  }

  return { create, posts };
})();
