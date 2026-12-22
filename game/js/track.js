// track.js — Papaya Coast circuit geometry: centerline, surfaces, scenery anchors.
// The circuit is a closed Catmull-Rom loop through hand-placed coastal corners.
// Everything else (physics, AI, minimap, rendering) samples this one centerline,
// so the road the player sees is exactly the road the karts are measured against.
(function () {
  'use strict';
  var P = window.Papaya = window.Papaya || {};

  // Control corners, world units. Start/finish sits on the southern straight.
  var CORNERS = [
    [-980, 470], [-620, 600], [-120, 545], [420, 625], [880, 470],
    [1040, 90], [760, -240], [990, -600], [580, -850], [90, -715],
    [-380, -875], [-850, -690], [-1060, -270], [-790, 60], [-1040, 320]
  ];
  var ROAD_HALF = 92;          // half the asphalt width
  var SAMPLES_PER_SPAN = 44;   // centerline resolution

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    function axis(a, b, c, d) {
      return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    }
    return { x: axis(p0[0], p1[0], p2[0], p3[0]), y: axis(p0[1], p1[1], p2[1], p3[1]) };
  }

  // Build the sampled centerline with tangent + normal at every sample.
  var samples = [];
  for (var i = 0; i < CORNERS.length; i++) {
    var p0 = CORNERS[(i + CORNERS.length - 1) % CORNERS.length];
    var p1 = CORNERS[i];
    var p2 = CORNERS[(i + 1) % CORNERS.length];
    var p3 = CORNERS[(i + 2) % CORNERS.length];
    for (var s = 0; s < SAMPLES_PER_SPAN; s++) samples.push(catmull(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
  }
  var N = samples.length;
  var lapLength = 0;
  for (var j = 0; j < N; j++) {
    var a = samples[j], b = samples[(j + 1) % N], c = samples[(j + N - 1) % N];
    var dx = b.x - c.x, dy = b.y - c.y, len = Math.hypot(dx, dy) || 1;
    a.tx = dx / len; a.ty = dy / len;      // tangent (direction of travel)
    a.nx = -a.ty; a.ny = a.tx;             // left normal
    a.angle = Math.atan2(a.ty, a.tx);
    lapLength += Math.hypot(b.x - a.x, b.y - a.y);
  }

  function wrapIndex(idx) { return ((idx % N) + N) % N; }
  function sampleAt(idx) { return samples[wrapIndex(Math.round(idx))]; }

  // Point at a fractional centerline index, pushed sideways by `lateral`.
  function pointAt(idx, lateral) {
    var i0 = Math.floor(idx), frac = idx - i0;
    var a = sampleAt(i0), b = sampleAt(i0 + 1);
    var x = a.x + (b.x - a.x) * frac, y = a.y + (b.y - a.y) * frac;
    var nx = a.nx + (b.nx - a.nx) * frac, ny = a.ny + (b.ny - a.ny) * frac;
    return { x: x + nx * (lateral || 0), y: y + ny * (lateral || 0), angle: a.angle, nx: nx, ny: ny, tx: a.tx, ty: a.ty };
  }

  // Nearest centerline sample near a hint index. Searching a window around the
  // hint keeps progress honest: a kart cannot teleport its lap count by
  // touching a far-away part of the loop, it can only drive there.
  function nearestNear(x, y, hint, windowSize) {
    var best = wrapIndex(hint), bestD = Infinity;
    var w = windowSize || 90;
    for (var k = -w; k <= w; k++) {
      var idx = wrapIndex(hint + k), p = samples[idx];
      var d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = idx; }
    }
    var p2 = samples[best];
    return {
      index: best,
      dist: Math.sqrt(bestD),
      lateral: (x - p2.x) * p2.nx + (y - p2.y) * p2.ny
    };
  }

  // Full nearest lookup, used only when placing karts and scenery.
  function nearestAnywhere(x, y) {
    var best = 0, bestD = Infinity;
    for (var i = 0; i < N; i++) {
      var p = samples[i], d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // The sandy shortcut: a chord cutting the north-east hairpin. It is shorter
  // but the sand drags hard, so it only pays off under a boost.
  var shortcut = { ax: 905, ay: -95, bx: 700, by: -545, halfWidth: 62 };
  function distToShortcut(x, y) {
    var vx = shortcut.bx - shortcut.ax, vy = shortcut.by - shortcut.ay;
    var t = ((x - shortcut.ax) * vx + (y - shortcut.ay) * vy) / (vx * vx + vy * vy);
    t = Math.max(0, Math.min(1, t));
    var px = shortcut.ax + vx * t, py = shortcut.ay + vy * t;
    return Math.hypot(x - px, y - py);
  }

  // Surface under a point: 'road' | 'shortcut' | 'sand' | 'grass'.
  function surfaceAt(x, y, nearDist) {
    if (nearDist <= ROAD_HALF) return 'road';
    if (distToShortcut(x, y) <= shortcut.halfWidth) return 'shortcut';
    // The island rim is beach sand; the infield is grass. Both drag.
    var rim = Math.hypot(x / 1420, y / 1080);
    return rim > 0.82 ? 'sand' : 'grass';
  }

  // Deterministic pseudo-random so scenery is identical every load.
  function seeded(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  // Scenery anchors scattered over the island, kept clear of the asphalt.
  function buildScenery() {
    var rand = seeded(20261222);
    var items = [];
    var kinds = ['palm', 'palm', 'palm', 'tree', 'tree', 'rock', 'umbrella', 'flag', 'tires', 'bush'];
    for (var tries = 0; tries < 2600 && items.length < 340; tries++) {
      var ang = rand() * Math.PI * 2;
      var rad = Math.sqrt(rand());
      var x = Math.cos(ang) * rad * 1330;
      var y = Math.sin(ang) * rad * 990;
      if (nearestAnywhere(x, y).dist < ROAD_HALF + 58) continue;
      if (distToShortcut(x, y) < shortcut.halfWidth + 40) continue;
      var kind = kinds[Math.floor(rand() * kinds.length)];
      // Umbrellas belong on the beach rim, flags near the road.
      var rim = Math.hypot(x / 1420, y / 1080);
      if (kind === 'umbrella' && rim < 0.72) kind = 'palm';
      items.push({ kind: kind, x: x, y: y, scale: 0.75 + rand() * 0.7, lean: (rand() - 0.5) * 0.5, hue: rand() });
    }
    // Grandstand + bunting poles flanking the start straight.
    var start = pointAt(START_INDEX, 0);
    items.push({ kind: 'grandstand', x: start.x - 40, y: start.y + 235, scale: 1, lean: 0, hue: 0.2 });
    items.push({ kind: 'grandstand', x: start.x + 430, y: start.y + 245, scale: 0.85, lean: 0, hue: 0.7 });
    for (var f = -3; f <= 3; f++) {
      var fp = pointAt(START_INDEX + f * 16, ROAD_HALF + 26);
      items.push({ kind: 'flagpole', x: fp.x, y: fp.y, scale: 1, lean: 0, hue: (f + 3) / 6 });
      var fp2 = pointAt(START_INDEX + f * 16, -ROAD_HALF - 26);
      items.push({ kind: 'flagpole', x: fp2.x, y: fp2.y, scale: 1, lean: 0, hue: (f + 4) / 7 });
    }
    items.sort(function (a, b) { return a.y - b.y; });
    return items;
  }

  // Start line: on the southern straight, just before corner index 2.
  var START_INDEX = nearestAnywhere(-300, 585).index;

  // Item-box rows: six stations around the lap, three boxes across the road.
  var itemStations = [];
  for (var st = 0; st < 6; st++) {
    var base = START_INDEX + Math.floor(N * (0.10 + st * 0.165));
    [-52, 0, 52].forEach(function (lat) {
      var p = pointAt(base, lat);
      itemStations.push({ x: p.x, y: p.y, index: wrapIndex(base), lateral: lat, taken: 0, spin: Math.random() * 6 });
    });
  }

  P.Track = {
    samples: samples,
    count: N,
    roadHalf: ROAD_HALF,
    lapLength: lapLength,
    startIndex: START_INDEX,
    shortcut: shortcut,
    itemStations: itemStations,
    scenery: null, // filled lazily by render (needs START_INDEX first)
    buildScenery: buildScenery,
    wrapIndex: wrapIndex,
    sampleAt: sampleAt,
    pointAt: pointAt,
    nearestNear: nearestNear,
    nearestAnywhere: nearestAnywhere,
    distToShortcut: distToShortcut,
    surfaceAt: surfaceAt,
    seeded: seeded
  };
})();
