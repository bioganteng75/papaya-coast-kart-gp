// karts.js — kart roster, arcade physics (grip, drift, boost, off-road drag)
// and the rival AI that follows the racing line with gentle rubber-banding.
(function () {
  'use strict';
  var P = window.Papaya = window.Papaya || {};
  var Track = P.Track;

  // Original roster: names, paint, helmet. Player is the papaya kart.
  var ROSTER = [
    { name: 'YOU',     paint: '#ff7a1a', trim: '#fff3e0', helmet: '#ffd23e', isPlayer: true },
    { name: 'MANGO',   paint: '#ffb703', trim: '#7a4a00', helmet: '#e63b2e' },
    { name: 'KIWI',    paint: '#57b93c', trim: '#eaffea', helmet: '#14532d' },
    { name: 'BERRY',   paint: '#7b2fbf', trim: '#f3e8ff', helmet: '#ff5d8f' },
    { name: 'COCO',    paint: '#8a5a33', trim: '#fff7ea', helmet: '#f4e3c1' },
    { name: 'LIME',    paint: '#a6d91c', trim: '#234d00', helmet: '#ffffff' },
    { name: 'PEACH',   paint: '#ff9e9e', trim: '#7a1f1f', helmet: '#ffe3ec' },
    { name: 'PLUM',    paint: '#3b4cc0', trim: '#dbeafe', helmet: '#ffd23e' }
  ];

  var TOP_SPEED = 430;        // world units / second on asphalt
  var BOOST_SPEED = 610;
  var REVERSE_SPEED = 130;

  function makeKart(spec, gridSlot) {
    // Grid: two columns behind the start line, player starts 4th.
    var row = Math.floor(gridSlot / 2), col = gridSlot % 2;
    var idx = Track.startIndex - 14 - row * 13;
    var lateral = col === 0 ? -42 : 42;
    var p = Track.pointAt(idx, lateral);
    return {
      name: spec.name, paint: spec.paint, trim: spec.trim, helmet: spec.helmet,
      isPlayer: !!spec.isPlayer,
      x: p.x, y: p.y, angle: p.angle,
      vx: 0, vy: 0, speed: 0,
      nearIndex: Track.wrapIndex(idx), lateral: lateral, surface: 'road',
      progress: idx - Track.startIndex, // samples past the start line (negative on grid)
      lap: 1, position: gridSlot + 1, finished: false, finishTime: 0,
      item: null, boostTimer: 0, shieldTimer: 0, magnetTimer: 0,
      spinTimer: 0, spinDir: 1, driftCharge: 0, drifting: false, driftDir: 0,
      aiSkill: 0.90 + Math.random() * 0.09,
      aiOffset: (Math.random() - 0.5) * 90,
      aiOffsetTimer: Math.random() * 4,
      aiItemTimer: 2 + Math.random() * 5,
      wheelSpin: 0, exhaustTimer: 0, lapStart: 0, bestLap: 0, lastLapAt: 0
    };
  }

  function makeField() {
    // Grid order: rivals shuffled around the player in slot 3 (4th).
    var order = [1, 2, 3, 0, 4, 5, 6, 7];
    return order.map(function (rosterIdx, slot) { return makeKart(ROSTER[rosterIdx], slot); });
  }

  function angleDelta(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // One physics step. input: {throttle -1..1, steer -1..1 (left is -1), drift bool}
  // Steering is screen-true: steer -1 turns the nose left on screen.
  function driveKart(kart, input, dt, world) {
    var fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    var forwardSpeed = kart.vx * fx + kart.vy * fy;
    kart.speed = forwardSpeed;

    if (kart.spinTimer > 0) {
      kart.spinTimer -= dt;
      kart.angle += kart.spinDir * 9.5 * dt;
      kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
      integrate(kart, dt);
      return;
    }

    var onRoad = kart.surface === 'road';
    var boosting = kart.boostTimer > 0;
    var top = boosting ? BOOST_SPEED : TOP_SPEED * (kart.isPlayer ? 1 : kart.aiSkill * world.rubberBand(kart));
    if (!onRoad && !boosting) top = kart.surface === 'shortcut' ? 235 : 150;

    // Steering authority grows with speed, then eases at the very top end.
    var speed01 = Math.min(1, Math.abs(forwardSpeed) / TOP_SPEED);
    var turnRate = 2.55 * Math.min(1, speed01 * 2.4) * (1 - speed01 * 0.22);
    var wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 190;
    if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(input.steer); kart.driftCharge = 0; }
    if (kart.drifting) {
      if (!input.drift || forwardSpeed < 130) {
        // Release: a charged drift pays out as a mini-boost.
        if (kart.driftCharge > 0.55) {
          kart.boostTimer = Math.max(kart.boostTimer, 0.55 + kart.driftCharge * 0.5);
          world.burst(kart, 'flame');
          if (kart.isPlayer) P.Audio.boost();
        }
        kart.drifting = false; kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
        kart.angle += kart.driftDir * turnRate * 1.32 * dt;
        if (Math.random() < 0.75) world.puff(kart, 'smoke');
        if (kart.driftCharge > 0.55 && Math.random() < 0.6) world.puff(kart, 'spark');
      }
    }
    if (!kart.drifting) kart.angle += input.steer * turnRate * dt * (forwardSpeed < -5 ? -1 : 1);

    // Recompute facing after steering, then apply throttle along the nose.
    fx = Math.cos(kart.angle); fy = Math.sin(kart.angle);
    var accel = boosting ? 560 : 330;
    if (input.throttle > 0) {
      if (forwardSpeed < top) { kart.vx += fx * accel * input.throttle * dt; kart.vy += fy * accel * input.throttle * dt; }
    } else if (input.throttle < 0) {
      var brake = forwardSpeed > 30 ? 620 : 260;
      if (forwardSpeed > -REVERSE_SPEED) { kart.vx += fx * brake * input.throttle * dt; kart.vy += fy * brake * input.throttle * dt; }
    }
    if (boosting && forwardSpeed < BOOST_SPEED) {
      kart.vx += fx * 480 * dt; kart.vy += fy * 480 * dt;
      if (Math.random() < 0.85) world.puff(kart, 'flame');
    }

    // Grip: kill sideways velocity. Drifting loosens it; sand loosens it more.
    var rx = -fy, ry = fx;
    var lateralVel = kart.vx * rx + kart.vy * ry;
    var grip = kart.drifting ? 2.1 : (onRoad ? 9.5 : 4.2);
    var kill = lateralVel * Math.min(1, grip * dt);
    kart.vx -= rx * kill; kart.vy -= ry * kill;

    // Rolling drag, much heavier off the asphalt.
    var drag = onRoad || boosting ? 0.35 : (kart.surface === 'shortcut' ? 1.15 : 1.9);
    var keep = Math.pow(Math.E, -drag * dt);
    kart.vx *= keep; kart.vy *= keep;
    if (!onRoad && Math.abs(forwardSpeed) > 60 && Math.random() < 0.5) world.puff(kart, 'dust');

    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
    kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
    kart.magnetTimer = Math.max(0, kart.magnetTimer - dt);
    kart.wheelSpin += forwardSpeed * dt * 0.09;
    integrate(kart, dt);
  }

  function integrate(kart, dt) {
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    // Soft island bound: never let a kart sail into the sea.
    var rim = Math.hypot(kart.x / 1480, kart.y / 1140);
    if (rim > 1) {
      kart.x /= rim; kart.y /= rim;
      kart.vx *= 0.4; kart.vy *= 0.4;
    }
    // Update centerline tracking + continuous progress (lap validation).
    var near = Track.nearestNear(kart.x, kart.y, kart.nearIndex, 90);
    var delta = near.index - kart.nearIndex;
    if (delta > Track.count / 2) delta -= Track.count;
    if (delta < -Track.count / 2) delta += Track.count;
    kart.progress += delta;
    kart.nearIndex = near.index;
    kart.lateral = near.lateral;
    kart.surface = Track.surfaceAt(kart.x, kart.y, near.dist);
    kart.lap = Math.max(1, Math.floor(kart.progress / Track.count) + 1);
  }

  // Rival brain: chase a lookahead point on the racing line, ease off for
  // sharp bends, dodge slicks a little, fire items on a loose timer.
  function aiInput(kart, dt, world) {
    kart.aiOffsetTimer -= dt;
    if (kart.aiOffsetTimer <= 0) {
      kart.aiOffsetTimer = 2.5 + Math.random() * 3.5;
      kart.aiOffset = (Math.random() - 0.5) * 96;
    }
    var lookahead = 26 + Math.abs(kart.speed) * 0.085;
    var target = Track.pointAt(kart.nearIndex + lookahead, kart.aiOffset);
    // Slick avoidance: swerve the target away from a slick just ahead.
    for (var i = 0; i < world.slicks.length; i++) {
      var s = world.slicks[i];
      var d = Math.hypot(s.x - kart.x, s.y - kart.y);
      if (d < 150) {
        var away = Math.atan2(kart.y - s.y, kart.x - s.x);
        target = { x: target.x + Math.cos(away) * 60, y: target.y + Math.sin(away) * 60 };
      }
    }
    var want = Math.atan2(target.y - kart.y, target.x - kart.x);
    var diff = angleDelta(want, kart.angle);
    var steer = Math.max(-1, Math.min(1, diff * 2.4));
    var throttle = Math.abs(diff) > 1.15 ? 0.25 : (Math.abs(diff) > 0.62 ? 0.72 : 1);
    if (kart.surface !== 'road' && kart.boostTimer <= 0) throttle = 1; // power out of the sand
    var drift = Math.abs(diff) > 0.78 && kart.speed > 270 && kart.surface === 'road';

    kart.aiItemTimer -= dt;
    if (kart.item && kart.aiItemTimer <= 0) {
      kart.aiItemTimer = 3 + Math.random() * 6;
      // Slicks only make sense with someone behind; boosts on straights.
      if (kart.item !== 'chili' || kart.position < 8) P.Items.useItem(kart, world);
      else kart.aiItemTimer = 1.2;
    }
    return { throttle: throttle, steer: steer, drift: drift };
  }

  // Soft kart-to-kart contact: push apart, trade a little speed, no tunneling.
  function collideKarts(karts, world) {
    for (var i = 0; i < karts.length; i++) {
      for (var j = i + 1; j < karts.length; j++) {
        var a = karts[i], b = karts[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.hypot(dx, dy);
        var min = 44;
        if (d > 0.01 && d < min) {
          var push = (min - d) / 2, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          var rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            var impulse = -rel * 0.55;
            a.vx -= ux * impulse; a.vy -= uy * impulse;
            b.vx += ux * impulse; b.vy += uy * impulse;
            if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 90) P.Audio.bump();
          }
        }
      }
    }
  }

  P.Karts = {
    roster: ROSTER, topSpeed: TOP_SPEED, boostSpeed: BOOST_SPEED,
    makeField: makeField, driveKart: driveKart, aiInput: aiInput,
    collideKarts: collideKarts, angleDelta: angleDelta
  };
})();
