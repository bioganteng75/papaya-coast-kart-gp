// items.js — the Papaya Coast item table and what each item does when fired.
// Item boxes float in rows across the road; driving through one rolls a random
// item weighted by race position (trailing karts draw stronger items).
(function () {
  'use strict';
  var P = window.Papaya = window.Papaya || {};

  var ITEMS = {
    papaya:  { name: 'Papaya Boost',   short: 'BOOST',  color: '#ff8c3b', glyph: '▲' },
    coconut: { name: 'Coconut Shield', short: 'SHIELD', color: '#8a5a33', glyph: '●' },
    chili:   { name: 'Chili Slick',    short: 'SLICK',  color: '#e63b2e', glyph: '◆' },
    star:    { name: 'Starfruit Rush', short: 'STAR',   color: '#ffd23e', glyph: '★' }
  };

  // Position-weighted roll: leaders mostly get defense, tail-enders get speed.
  function rollItem(position, fieldSize) {
    var back = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1); // 0 leader .. 1 last
    var weights = [
      ['papaya', 34 + back * 26],
      ['coconut', 34 - back * 16],
      ['chili', 26 - back * 8],
      ['star', 6 + back * 30]
    ];
    var total = 0, i;
    for (i = 0; i < weights.length; i++) total += weights[i][1];
    var r = Math.random() * total;
    for (i = 0; i < weights.length; i++) {
      r -= weights[i][1];
      if (r <= 0) return weights[i][0];
    }
    return 'papaya';
  }

  // Fire a kart's held item. `world` is the race state owned by game.js:
  // { slicks: [], burst(kart, kind), announce(text) }.
  function useItem(kart, world) {
    if (!kart.item || kart.spinTimer > 0) return false;
    var kind = kart.item;
    kart.item = null;
    if (kind === 'papaya') {
      kart.boostTimer = Math.max(kart.boostTimer, 1.5);
      world.burst(kart, 'flame');
      if (kart.isPlayer) P.Audio.boost();
    } else if (kind === 'coconut') {
      kart.shieldTimer = 9;
      world.burst(kart, 'sparkle');
      if (kart.isPlayer) P.Audio.shield();
    } else if (kind === 'chili') {
      var behind = 34;
      world.slicks.push({
        x: kart.x - Math.cos(kart.angle) * behind,
        y: kart.y - Math.sin(kart.angle) * behind,
        life: 22, owner: kart, armTimer: 0.8, wobble: Math.random() * 6
      });
      if (kart.isPlayer) P.Audio.drop();
    } else if (kind === 'star') {
      kart.boostTimer = Math.max(kart.boostTimer, 2.4);
      kart.magnetTimer = 4.5; // nearby item boxes drift in and get collected
      kart.shieldTimer = Math.max(kart.shieldTimer, 2.4);
      world.burst(kart, 'star');
      if (kart.isPlayer) P.Audio.boost();
    }
    return true;
  }

  // A kart rolled over a chili slick. Shield eats it; otherwise: spin out.
  function hitSlick(kart, world) {
    if (kart.shieldTimer > 0) {
      kart.shieldTimer = 0;
      world.burst(kart, 'sparkle');
      if (kart.isPlayer) world.announce('SHIELD SAVED YOU!');
      return 'shielded';
    }
    kart.spinTimer = 1.15;
    kart.spinDir = Math.random() < 0.5 ? -1 : 1;
    kart.boostTimer = 0;
    world.burst(kart, 'stars');
    if (kart.isPlayer) { P.Audio.spin(); world.announce('CHILI SLICK!'); }
    return 'spun';
  }

  P.Items = { table: ITEMS, rollItem: rollItem, useItem: useItem, hitSlick: hitSlick };
})();
