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
  let pickups = 0;
  for (let frame = 0; frame < Math.ceil(seconds / tick); frame++) {
    if (battle.update(tick, 0, 0, false)) pickups++;
  }
  return pickups;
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

function defeatBeast(battle) {
  for (let remaining = 2; remaining >= 0; remaining--) {
    until(battle, state => battle.ready() && state.beast.action === 'windup');
    battle.attack();
    battle.attack();
    advance(battle, .25);
    assert.equal(battle.state.beast.hp, remaining);
  }
}

test('swinging outside range misses and each swing hits at most once', () => {
  const battle = create();
  battle.attack();
  advance(battle, .52);
  assert.equal(battle.state.beast.hp, 3);

  defeatBeast(battle);

  assert.equal(battle.state.result, 'victory');
  assert.equal(battle.state.beast.action, 'fall');
  assert.ok(battle.state.finishedAt > battle.state.time);
  assert.equal(battle.ready(), false);
});

test('winning drops one shard and walking to it awards it exactly once', () => {
  const battle = create();
  assert.equal(battle.state.loot, null);
  defeatBeast(battle);
  const loot = battle.state.loot;
  assert.ok(loot);

  assert.equal(advance(battle, 1.1), 0, 'the shard stays on the ground while the player is out of reach');
  assert.equal(loot.collectedAt, null);
  battle.driveTo(loot);
  assert.equal(advance(battle, 1.5), 1, 'the traveler can still walk and pick up the shard after victory');
  assert.ok(loot.collectedAt >= loot.landsAt, 'the shard was on the ground first');
  assert.equal(advance(battle, 1.5), 0, 'remaining near the shard cannot pick it up again');

  const retry = create();
  assert.equal(retry.state.loot, null);
  defeatBeast(retry);
  retry.driveTo(retry.state.loot);
  assert.equal(advance(retry, 1.6), 1, 'another victory drops another shard');
});

test('a heavy slash has a longer windup and takes two points on contact', () => {
  const battle = create();
  until(battle, state => state.beast.action === 'windup');
  battle.attack('heavy');
  advance(battle, .22);
  assert.equal(battle.state.beast.hp, 3);
  advance(battle, .25);
  assert.equal(battle.state.beast.hp, 1);
});

test('the guide lantern unlocks a ranged pulse with a recovery interval', () => {
  const locked = create();
  assert.equal(locked.canAttack('light'), false);

  const battle = create({ guideLantern: true });
  until(battle, state => state.beast.x < 780);
  assert.ok(Math.hypot(battle.state.beast.x - 526, battle.state.beast.y - 674) > 113);
  battle.attack('light');
  advance(battle, .72);
  assert.equal(battle.state.beast.hp, 2);
  assert.equal(battle.canAttack('light'), false);
  advance(battle, 1);
  assert.equal(battle.canAttack('light'), true);
});

test('unopposed lunges defeat the traveler and a new encounter restores both lives', () => {
  const battle = create();
  until(battle, state => state.player.action === 'hurt');
  assert.equal(battle.state.player.hp, 3);

  until(battle, state => state.result === 'defeat');
  assert.equal(battle.state.player.hp, 0);
  assert.equal(battle.state.player.action, 'fall');
  assert.equal(battle.canDodge(), false);
  assert.equal(battle.state.loot, null);

  const next = create();
  assert.equal(next.state.player.hp, 4);
  assert.equal(next.state.beast.hp, 3);
});
