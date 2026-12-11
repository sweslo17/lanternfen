import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({});
for (const file of ['world.js', 'battle.js']) {
  const url = new URL('../src/' + file, import.meta.url);
  vm.runInContext(readFileSync(url, 'utf8'), context, { filename: file });
}
const { create } = vm.runInContext('LanternBattle', context);
const tick = 1 / 60;

function advance(battle, seconds) {
  for (let frame = 0; frame < Math.ceil(seconds / tick); frame++) battle.update(tick, 0, 0, false);
}

function until(battle, expected, seconds = 14) {
  for (let frame = 0; frame < Math.ceil(seconds / tick); frame++) {
    if (expected(battle.state)) return;
    battle.update(tick, 0, 0, false);
  }
  assert.fail('Battle state did not reach the expected condition: ' + JSON.stringify(battle.state));
}

test('the beast crosses the pursuit threshold and a roll evades its lunge', () => {
  const battle = create();
  const { player, beast } = battle.state;
  const spawnX = beast.x;

  advance(battle, 1.1);
  assert.ok(beast.x < spawnX);
  until(battle, state => state.beast.action === 'windup');

  const startX = player.x;
  battle.dodge(0, 0);
  advance(battle, .19);
  assert.ok(player.x < startX);
  assert.equal(player.action, 'dodge');

  until(battle, state => state.beast.action === 'recover');
  assert.equal(player.hp, 4);
});

test('swinging outside range misses and each swing hits at most once', () => {
  const battle = create();
  battle.attack();
  advance(battle, .52);
  assert.equal(battle.state.beast.hp, 3);

  for (let remaining = 2; remaining >= 0; remaining--) {
    until(battle, state => battle.ready() && state.beast.action === 'windup');
    battle.attack();
    battle.attack();
    advance(battle, .25);
    assert.equal(battle.state.beast.hp, remaining);
  }

  assert.equal(battle.state.result, 'victory');
  assert.equal(battle.state.beast.action, 'fall');
  assert.ok(battle.state.finishedAt > battle.state.time);
  assert.equal(battle.ready(), false);
});

test('unopposed lunges defeat the traveler and a new encounter restores both lives', () => {
  const battle = create();
  until(battle, state => state.player.action === 'hurt');
  assert.equal(battle.state.player.hp, 3);

  until(battle, state => state.result === 'defeat');
  assert.equal(battle.state.player.hp, 0);
  assert.equal(battle.state.player.action, 'fall');
  assert.equal(battle.canDodge(), false);

  const next = create();
  assert.equal(next.state.player.hp, 4);
  assert.equal(next.state.beast.hp, 3);
});
