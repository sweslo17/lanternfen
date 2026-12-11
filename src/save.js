/* The save format contains progress only. Encounters and input remain transient. */
const LanternSave = (() => {
  const key = 'lanternfen:journey:v1';
  const seedIds = LanternWorld.seeds.map(seed => seed.id);
  const lampIds = LanternGrove.posts.map(post => post.id);

  function knownIds(values, allowed) {
    return Array.isArray(values) ? allowed.filter(id => values.includes(id)) : [];
  }

  function create(storage) {
    function load() {
      try {
        const saved = JSON.parse(storage().getItem(key));
        if (saved?.version !== 1 || !saved.field || typeof saved.field !== 'object') return {};
        const { field } = saved;
        const accepted = [1, 2, 3].includes(field.phase);
        const seeds = accepted ? knownIds(field.seeds, seedIds) : [];
        const ready = seeds.length === seedIds.length;
        const phase = !accepted ? 0 : ready ? (field.phase === 3 ? 3 : 2) : 1;
        const brambleShards = Number.isSafeInteger(field.brambleShards) && field.brambleShards > 0 ? field.brambleShards : 0;
        const guideLantern = field.guideLantern === true;
        return {
          field: { phase, seeds, brambleShards, guideLantern },
          grove: guideLantern ? knownIds(saved.grove, lampIds) : [],
          scene: guideLantern && saved.scene === 'grove' ? 'grove' : 'field'
        };
      } catch {
        return {};
      }
    }

    function write(field, grove, scene) {
      try {
        storage().setItem(key, JSON.stringify({
          version: 1,
          field: { phase: field.phase, seeds: [...field.collected], brambleShards: field.brambleShards,
            guideLantern: field.guideLantern },
          grove: [...grove.lit],
          scene: scene === 'grove' ? 'grove' : 'field'
        }));
        return true;
      } catch {
        return false;
      }
    }

    function clear() {
      try {
        storage().removeItem(key);
        return true;
      } catch {
        return false;
      }
    }

    return { load, write, clear };
  }

  return { create };
})();
