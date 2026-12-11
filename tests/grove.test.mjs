import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({});
for (const file of ['world.js', 'grove.js', 'save.js']) {
  vm.runInContext(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'), context, { filename: file });
}
const { world, grove, saves } = vm.runInContext('({ world: LanternWorld, grove: LanternGrove, saves: LanternSave })', context);

function memoryStorage() {
  let value = null;
  return {
    getItem: () => value,
    setItem: (key, data) => { value = data; },
    removeItem: () => { value = null; }
  };
}

function walkTo(scene, target) {
  assert.equal(scene.moveTo(target), true);
  for (let i = 0; i < 750 && !scene.canReach(target); i++) scene.update(1 / 60, 0, 0, false);
  assert.equal(scene.canReach(target), true);
}

test('repair consumes a single shard and a second repair leaves inventory intact', () => {
  const journey = world.create();
  assert.equal(journey.repairGuideLantern(), false);
  journey.addBrambleShard();
  journey.addBrambleShard();
  assert.equal(journey.repairGuideLantern(), true);
  assert.equal(journey.state.guideLantern, true);
  assert.equal(journey.state.brambleShards, 1);
  assert.equal(journey.repairGuideLantern(), false);
  assert.equal(journey.state.brambleShards, 1);
});

test('the grove paths reach each post and completion needs three distinct lights', () => {
  const trail = grove.create();
  const [west, middle, east] = grove.posts;
  assert.equal(trail.use(west).type, 'far');
  walkTo(trail, west);
  assert.equal(trail.use(west).type, 'lamp-lit');
  assert.equal(trail.use(west).type, 'already-lit');
  walkTo(trail, east);
  assert.equal(trail.use(east).type, 'lamp-lit');
  walkTo(trail, middle);
  assert.equal(trail.use(middle).type, 'grove-restored');
  assert.equal(trail.state.lit.size, 3);
});

test('browser saves restore seeds, materials, gear, and lit posts, then clear cleanly', () => {
  const memory = memoryStorage();
  const save = saves.create(() => memory);
  const field = world.create({ phase: 1, seeds: ['mill-seed'], brambleShards: 3, guideLantern: true });
  const trail = grove.create(['fern-lamp']);
  assert.equal(save.write(field.state, trail.state, 'grove'), true);

  const restored = save.load();
  const next = world.create(restored.field);
  const resumed = grove.create(restored.grove);
  assert.equal(restored.scene, 'grove');
  assert.equal(next.state.phase, 1);
  assert.equal(next.state.collected.has('mill-seed'), true);
  assert.equal(next.state.brambleShards, 3);
  assert.equal(next.state.guideLantern, true);
  assert.equal(resumed.state.lit.has('fern-lamp'), true);
  assert.equal(save.clear(), true);
  assert.equal(save.load().field, undefined);
});

test('invalid or unavailable storage falls back to a playable new journey', () => {
  const memory = memoryStorage();
  const save = saves.create(() => memory);
  memory.setItem('', '{oops');
  assert.equal(save.load().field, undefined);
  memory.setItem('', JSON.stringify({ version: 1, field: { phase: 3,
    seeds: ['mill-seed', 'mill-seed', 'unknown'], brambleShards: -3 }, grove: ['root-lamp'], scene: 'grove' }));
  const restored = save.load();
  assert.equal(restored.field.phase, 1);
  assert.equal(restored.field.seeds.length, 1);
  assert.equal(restored.field.brambleShards, 0);
  assert.equal(restored.grove.length, 0);
  assert.equal(restored.scene, 'field');
  const unavailable = saves.create(() => { throw Error('storage disabled'); });
  assert.equal(unavailable.load().field, undefined);
  assert.equal(unavailable.clear(), false);
});
