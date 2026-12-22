// game.js — race state machine and main loop for Papaya Coast Kart GP:
// title -> countdown -> 3-lap race vs 7 rivals -> results -> restart.
// Owns input (keyboard + mouse), camera, particles, item-box pickups,
// lap timing, live positions, and the deterministic ?shot= staging used
// to photograph the game for its entry screenshots.
(function () {
  'use strict';
  var P = window.Papaya;
  var Track = P.Track, Karts = P.Karts, Items = P.Items, Render = P.Render, Audio = P.Audio;
  var TOTAL_LAPS = 3;

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  document.body.classList.add('ready');

  var state = {
    mode: 'title', // title | countdown | race | finished
    paused: false, muted: false, shot: null,
    time: 0, raceTime: 0, countdown: 0, finishDelay: 0,
    karts: [], player: null, slicks: [], particles: [], results: [],
    camera: { x: 0, y: 0, zoom: 0.85 },
    announce: { text: '', t: 0 }
  };

  // World interface handed to physics/items so they can spawn effects
  // without knowing about the renderer.
  var world = {
    slicks: state.slicks,
    announce: function (msg) { announce(msg); },
    burst: function (kart, kind) { burst(kart, kind); },
    puff: function (kart, kind) { puff(kart, kind); },
    rubberBand: function (kart) {
      // Mild catch-up: rivals far behind get a little pace, runaways ease off.
      var gap = (state.player.progress - kart.progress) / Track.count; // laps
      return Math.max(0.93, Math.min(1.07, 1 + gap * 0.16));
    }
  };

  function announce(msg) { state.announce = { text: msg, t: 2.1 }; }

  function addParticle(x, y, vx, vy, life, kind, color, size) {
    if (state.particles.length > 420) state.particles.shift();
    state.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, kind: kind, color: color, size: size });
  }
  function puff(kart, kind) {
    var back = 30;
    var x = kart.x - Math.cos(kart.angle) * back + (Math.random() - 0.5) * 14;
    var y = kart.y - Math.sin(kart.angle) * back + (Math.random() - 0.5) * 14;
    if (kind === 'flame') {
      addParticle(x, y, -Math.cos(kart.angle) * 160, -Math.sin(kart.angle) * 160,
        0.32, 'flame', Math.random() < 0.5 ? '#ff8c3b' : '#ffd23e', 15);
    } else if (kind === 'spark') {
      addParticle(x, y, (Math.random() - 0.5) * 130, (Math.random() - 0.5) * 130,
        0.4, 'spark', '#ffd23e', 20);
    } else if (kind === 'dust') {
      addParticle(kart.x, kart.y + 8, (Math.random() - 0.5) * 70, (Math.random() - 0.5) * 70,
        0.7, 'dust', 'rgba(232,201,138,0.8)', 13);
    } else {
      addParticle(x, y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60,
        0.65, 'smoke', 'rgba(240,244,248,0.85)', 12);
    }
  }
  function burst(kart, kind) {
    var i, a;
    if (kind === 'flame') { for (i = 0; i < 16; i++) puff(kart, 'flame'); }
    else if (kind === 'stars' || kind === 'star') {
      for (i = 0; i < 14; i++) {
        a = (i / 14) * Math.PI * 2;
        addParticle(kart.x, kart.y - 8, Math.cos(a) * 150, Math.sin(a) * 150 - 40,
          0.75, 'star', i % 2 ? '#ffd23e' : '#ff8c3b', 24);
      }
    } else {
      for (i = 0; i < 14; i++) {
        a = Math.random() * Math.PI * 2;
        addParticle(kart.x + Math.cos(a) * 30, kart.y + Math.sin(a) * 30,
          Math.cos(a) * 90, Math.sin(a) * 90, 0.6, 'spark', '#aef0ff', 19);
      }
    }
  }

  // ------------------------------------------------------------------ setup
  function resetRace() {
    state.karts = Karts.makeField();
    state.player = state.karts.filter(function (k) { return k.isPlayer; })[0];
    state.slicks.length = 0;
    state.particles.length = 0;
    state.raceTime = 0;
    state.finishDelay = 0;
    state.results = [];
    state.announce = { text: '', t: 0 };
    Track.itemStations.forEach(function (box) {
      box.taken = 0; box.homeX = box.x; box.homeY = box.y;
    });
    updatePositions();
    snapCameraToGrid();
  }

  function snapCameraToGrid() {
    var p = Track.pointAt(Track.startIndex - 34, 0);
    state.camera.x = p.x; state.camera.y = p.y;
    state.camera.zoom = 0.8;
  }

  function startCountdown() {
    resetRace();
    state.mode = 'countdown';
    state.countdown = 3.4;
    state.lastCount = 4;
    state.paused = false;
  }

  function updatePositions() {
    var sorted = state.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach(function (kart, i) { kart.position = i + 1; });
    return sorted;
  }

  // ------------------------------------------------------------------ input
  var keys = {};
  var pointer = { down: false, x: 0, y: 0 };
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    if (e.repeat) return;
    keys[k] = true;
    Audio.unlock();
    if (k === 'm') { state.muted = Audio.toggleMute(); }
    if (state.mode === 'title' && (k === 'enter' || k === ' ')) startCountdown();
    else if (state.mode === 'race' && (k === 'p' || k === 'escape')) state.paused = !state.paused;
    else if (state.mode === 'race' && k === ' ' && !state.paused) Items.useItem(state.player, world);
    else if ((state.mode === 'finished' || state.mode === 'race') && k === 'r') startCountdown();
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * Render.W,
      y: (e.clientY - rect.top) / rect.height * Render.H
    };
  }
  function inside(pt, rect) {
    return rect && pt.x >= rect.x && pt.x <= rect.x + rect.w && pt.y >= rect.y && pt.y <= rect.y + rect.h;
  }
  canvas.addEventListener('pointerdown', function (e) {
    Audio.unlock();
    var pt = canvasPoint(e);
    pointer.down = true; pointer.x = pt.x; pointer.y = pt.y;
    var btn = Render.buttons();
    if (state.mode === 'title') startCountdown();
    else if (state.mode === 'finished' && inside(pt, btn.restart)) startCountdown();
    else if (state.mode === 'race' && !state.paused) Items.useItem(state.player, world);
  });
  canvas.addEventListener('pointermove', function (e) {
    var pt = canvasPoint(e); pointer.x = pt.x; pointer.y = pt.y;
  });
  window.addEventListener('pointerup', function () { pointer.down = false; });

  function playerInput() {
    var throttle = 0, steer = 0;
    if (keys['w'] || keys['arrowup']) throttle += 1;
    if (keys['s'] || keys['arrowdown']) throttle -= 1;
    if (keys['a'] || keys['arrowleft']) steer -= 1;  // left key turns left on screen
    if (keys['d'] || keys['arrowright']) steer += 1;
    if (pointer.down && state.mode === 'race') {
      throttle = Math.max(throttle, 1);
      var dx = (pointer.x - Render.W / 2) / (Render.W / 2);
      if (Math.abs(dx) > 0.08) steer = Math.max(-1, Math.min(1, dx * 1.6));
    }
    return { throttle: throttle, steer: steer, drift: !!(keys['shift']) };
  }

  // ----------------------------------------------------------------- update
  function checkPickups(kart) {
    Track.itemStations.forEach(function (box) {
      if (box.taken > 0) return;
      var d = Math.hypot(box.x - kart.x, box.y - kart.y);
      if (kart.magnetTimer > 0 && d < 190 && d > 1) {
        box.x += (kart.x - box.x) * 0.12;
        box.y += (kart.y - box.y) * 0.12;
      }
      if (d < 46 && !kart.item && kart.spinTimer <= 0) {
        box.taken = 6;
        kart.item = Items.rollItem(kart.position, state.karts.length);
        if (kart.isPlayer) {
          Audio.pickup();
          announce(Items.table[kart.item].name.toUpperCase() + '!');
          burst(kart, 'sparkle');
        }
        kart.aiItemTimer = 1.5 + Math.random() * 4;
      }
    });
  }

  function checkSlicks(kart, dt) {
    for (var i = state.slicks.length - 1; i >= 0; i--) {
      var slick = state.slicks[i];
      if (slick.armTimer > 0) continue;
      if (slick.owner === kart && slick.age < 2.5) continue;
      if (Math.hypot(slick.x - kart.x, slick.y - kart.y) < 36 && kart.spinTimer <= 0) {
        state.slicks.splice(i, 1);
        Items.hitSlick(kart, world);
      }
    }
    void dt;
  }

  function trackLapTiming(kart) {
    var lapNow = Math.floor(kart.progress / Track.count); // 0 during lap 1
    if (kart._lapMark === undefined) { kart._lapMark = lapNow; kart.lapStart = 0; }
    if (lapNow > kart._lapMark) {
      kart._lapMark = lapNow;
      if (lapNow >= 1 && lapNow <= TOTAL_LAPS) {
        var lapTime = state.raceTime - kart.lapStart;
        if (kart.isPlayer && lapNow >= 1) {
          if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
          if (lapNow < TOTAL_LAPS) {
            announce(lapNow === TOTAL_LAPS - 1 ? 'FINAL LAP!' : 'LAP ' + (lapNow + 1) + '!');
            Audio.lap();
          }
        }
      }
      kart.lapStart = state.raceTime;
    }
    if (!kart.finished && kart.progress >= Track.count * TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) {
        announce('FINISH!');
        Audio.finish();
        burst(kart, 'star');
        state.finishDelay = 1.6;
      }
    }
  }

  function buildResults() {
    var sorted = updatePositions();
    var winnerTime = sorted[0].finished ? sorted[0].finishTime : state.raceTime;
    state.results = sorted.map(function (kart) {
      var label;
      if (kart.finished) label = Render.fmtTime(kart.finishTime);
      else {
        var remaining = Track.count * TOTAL_LAPS - kart.progress;
        var est = remaining / Track.count * 38; // ~38s a lap at race pace
        label = '+' + Math.max(0.1, state.raceTime + est - winnerTime).toFixed(1) + 's';
      }
      return { kart: kart, label: label };
    });
  }

  function stepRace(dt) {
    state.raceTime += dt;
    var input = playerInput();
    state.karts.forEach(function (kart) {
      var kartInput = kart.isPlayer ? input : Karts.aiInput(kart, dt, world);
      kart.steerVisual = kartInput.steer;
      Karts.driveKart(kart, kartInput, dt, world);
      checkPickups(kart);
      checkSlicks(kart, dt);
      trackLapTiming(kart);
      kart.exhaustTimer -= dt;
      if (Math.abs(kart.speed) > 120 && kart.exhaustTimer <= 0) {
        kart.exhaustTimer = 0.09 + Math.random() * 0.06;
        puff(kart, 'smoke');
      }
    });
    Karts.collideKarts(state.karts, world);
    updatePositions();

    Track.itemStations.forEach(function (box) {
      if (box.taken > 0) {
        box.taken -= dt;
        if (box.taken <= 0) { box.x = box.homeX; box.y = box.homeY; }
      }
    });
    for (var i = state.slicks.length - 1; i >= 0; i--) {
      var slick = state.slicks[i];
      slick.life -= dt; slick.armTimer -= dt; slick.age = (slick.age || 0) + dt;
      if (slick.life <= 0) state.slicks.splice(i, 1);
    }
    if (state.finishDelay > 0) {
      state.finishDelay -= dt;
      if (state.finishDelay <= 0) { buildResults(); state.mode = 'finished'; }
    }
    Audio.engine(Math.min(1, Math.abs(state.player.speed) / Karts.boostSpeed), true);
  }

  function stepParticles(dt) {
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var p = state.particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.25, dt); p.vy *= Math.pow(0.25, dt);
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function updateCamera(dt) {
    var targetX, targetY, targetZoom;
    if (state.mode === 'title' || state.mode === 'countdown') {
      var p = Track.pointAt(Track.startIndex - 30, 0);
      targetX = p.x + Math.sin(state.time * 0.16) * 60;
      targetY = p.y - 30;
      targetZoom = 0.8;
    } else {
      var pl = state.player;
      targetX = pl.x + pl.vx * 0.34;
      targetY = pl.y + pl.vy * 0.34;
      targetZoom = 0.94 - Math.min(1, Math.abs(pl.speed) / Karts.boostSpeed) * 0.13;
    }
    var ease = state.shot ? 1 : Math.min(1, dt * 4.2);
    state.camera.x += (targetX - state.camera.x) * ease;
    state.camera.y += (targetY - state.camera.y) * ease;
    state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.5);
  }

  function update(dt) {
    if (state.shot) return; // staged screenshot scenes stay frozen
    state.time += dt;
    if (state.announce.t > 0) state.announce.t -= dt;
    if (state.mode === 'countdown') {
      state.countdown -= dt;
      var n = Math.ceil(state.countdown);
      if (n !== state.lastCount && n >= 0) { state.lastCount = n; Audio.countBeep(n === 0); }
      if (state.countdown <= -0.55) { state.mode = 'race'; announce('GO!'); }
      state.karts.forEach(function (k) { k.steerVisual = 0; });
    } else if (state.mode === 'race' && !state.paused) {
      // Two physics substeps keep kart contact stable at low frame rates.
      stepRace(dt / 2);
      stepRace(dt / 2);
    } else {
      Audio.engine(0, false);
    }
    stepParticles(dt);
    updateCamera(dt);
  }

  // ------------------------------------------------------- screenshot staging
  // ?shot=race|grid|item|finish poses a real race moment with the game's own
  // state and renderer, so entry screenshots are honest renders.
  function placeKart(kart, progress, lateral, speed) {
    var idx = Track.startIndex + progress;
    var p = Track.pointAt(idx, lateral);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * (speed || 0);
    kart.vy = Math.sin(p.angle) * (speed || 0);
    kart.speed = speed || 0;
    kart.nearIndex = Track.wrapIndex(idx);
    kart.progress = progress;
    kart.lateral = lateral;
    kart.surface = 'road';
    kart.lap = Math.max(1, Math.floor(progress / Track.count) + 1);
    kart.steerVisual = 0;
  }
  function stationProgress(stationIdx) {
    // Progress value of an item station, relative to the start line.
    var box = Track.itemStations[stationIdx * 3 + 1];
    var rel = box.index - Track.startIndex;
    if (rel < 0) rel += Track.count;
    return rel;
  }
  function stageShot(kind) {
    resetRace();
    state.shot = kind;
    state.time = 12.6;
    var rivals = state.karts.filter(function (k) { return !k.isPlayer; });
    var i;
    if (kind === 'grid') {
      state.mode = 'countdown';
      state.countdown = 2.2;
      state.raceTime = 0;
      state.player.item = null;
      snapCameraToGrid();
      state.camera.zoom = 0.78;
    } else if (kind === 'race') {
      state.mode = 'race';
      var base = Track.count + stationProgress(1) - 34; // lap 2, boxes ahead
      placeKart(state.player, base, -18, 468);
      state.player.item = 'papaya';
      state.player.boostTimer = 1.1;
      state.player.bestLap = 23.4;
      state.raceTime = 47.3;
      var offsets = [26, 13, -11, -24, -42, -63, -88];
      var laterals = [38, -46, 44, -8, 52, -52, 16];
      rivals.forEach(function (kart, r) {
        placeKart(kart, base + offsets[r], laterals[r], 430 - r * 14);
        kart.steerVisual = (r % 3 - 1) * 0.5;
      });
      rivals[2].item = 'coconut'; rivals[2].shieldTimer = 6;
      state.slicks.push({ x: 0, y: 0, life: 20, owner: rivals[0], armTimer: 0, age: 3, wobble: 1.2 });
      var sp = Track.pointAt(Track.startIndex + base + 44, 30);
      state.slicks[0].x = sp.x; state.slicks[0].y = sp.y;
      for (i = 0; i < 22; i++) { puff(state.player, 'flame'); puff(rivals[1], 'smoke'); }
      announce('LAP 2!');
      state.announce.t = 1.4;
      updatePositions();
      state.camera.x = state.player.x + state.player.vx * 0.3;
      state.camera.y = state.player.y + state.player.vy * 0.3;
      state.camera.zoom = 0.88;
    } else if (kind === 'item') {
      state.mode = 'race';
      var base2 = stationProgress(3) - 16;
      placeKart(state.player, base2, 6, 452);
      state.player.item = 'star';
      state.player.magnetTimer = 4;
      state.player.shieldTimer = 2;
      state.player.boostTimer = 1.8;
      state.player.bestLap = 23.9;
      state.raceTime = 28.6;
      var off2 = [30, 16, -14, -30, -52, -78, -104];
      var lat2 = [-40, 42, -48, 30, -14, 50, -34];
      rivals.forEach(function (kart, r) {
        placeKart(kart, base2 + off2[r], lat2[r], 415 - r * 12);
      });
      rivals[1].spinTimer = 0.9; rivals[1].angle += 1.9; rivals[1].speed = 60;
      state.slicks.push({ x: rivals[1].x - 26, y: rivals[1].y + 18, life: 18, owner: state.player, armTimer: 0, age: 4, wobble: 0.6 });
      burst(state.player, 'star');
      for (i = 0; i < 18; i++) puff(state.player, 'flame');
      announce('STARFRUIT RUSH!');
      state.announce.t = 1.5;
      updatePositions();
      state.camera.x = state.player.x + state.player.vx * 0.28;
      state.camera.y = state.player.y + state.player.vy * 0.28;
      state.camera.zoom = 0.9;
    } else if (kind === 'finish') {
      state.mode = 'finished';
      var base3 = Track.count * TOTAL_LAPS + 26;
      placeKart(state.player, base3, -10, 380);
      state.player.finished = true;
      state.player.finishTime = 71.4;
      state.player.bestLap = 23.1;
      state.raceTime = 71.4;
      var off3 = [-34, -58, -86, -120, -158, -205, -262];
      var lat3 = [40, -44, 18, -52, 48, -20, 30];
      var times = [72.8, 74.1, 75.6, 77.3, 79.0, 81.2, 84.5];
      rivals.forEach(function (kart, r) {
        placeKart(kart, base3 + off3[r], lat3[r], 400 - r * 16);
        kart.finished = true;
        kart.finishTime = times[r];
      });
      buildResults();
      var p = Track.pointAt(Track.startIndex + 6, 0);
      state.camera.x = p.x; state.camera.y = p.y - 20;
      state.camera.zoom = 0.82;
    }
    Render.draw(ctx, state);
  }

  // ------------------------------------------------------------------- loop
  resetRace();
  var shotParam = new URLSearchParams(window.location.search).get('shot');
  if (shotParam && ['race', 'grid', 'item', 'finish'].indexOf(shotParam) >= 0) {
    stageShot(shotParam);
  } else {
    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      Render.draw(ctx, state);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // Small handle for headless playtests (not used by the game itself).
  window.__papaya = { state: state, startCountdown: startCountdown, update: update, world: world };
})();
