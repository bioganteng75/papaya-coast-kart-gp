// render.js — all canvas drawing: sunset sea, island, asphalt with kerbs,
// scenery, karts with shadows and name tags, particles, and the big HUD
// (lap, position, timer, minimap, item slot, speedometer) plus title,
// countdown and results screens. Pure drawing: it never mutates race state.
(function () {
  'use strict';
  var P = window.Papaya = window.Papaya || {};
  var Track = P.Track;
  var W = 1280, H = 720;
  var buttons = {}; // clickable rects for the current screen, read by game.js

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function pill(ctx, x, y, w, h, fill) {
    rr(ctx, x, y, w, h, 16);
    ctx.fillStyle = fill || 'rgba(16,32,52,0.78)';
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
  }
  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS","Segoe UI",sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#ffffff';
    ctx.fillText(str, x, y);
  }
  function outlinedText(ctx, str, x, y, size, color, align) {
    ctx.font = '900 ' + size + 'px "Trebuchet MS","Segoe UI",sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, size / 7);
    ctx.strokeStyle = 'rgba(20,30,50,0.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  // ------------------------------------------------------------- world layer
  function drawSea(ctx, cam, time) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f7b267'); g.addColorStop(0.35, '#5fb4c9');
    g.addColorStop(1, '#1d6f8e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Low sun with a glitter path, fixed to the horizon corner.
    var sun = ctx.createRadialGradient(1130, 78, 8, 1130, 78, 190);
    sun.addColorStop(0, 'rgba(255,236,170,0.95)');
    sun.addColorStop(0.25, 'rgba(255,190,90,0.55)');
    sun.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = sun; ctx.fillRect(880, 0, 400, 320);
    ctx.beginPath(); ctx.arc(1130, 78, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8'; ctx.fill();
    // Wave dashes drifting with a parallax offset from the camera.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    var ox = (-cam.x * 0.35) % 150, oy = (-cam.y * 0.35) % 90;
    for (var y = -90; y < H + 90; y += 90) {
      for (var x = -150; x < W + 150; x += 150) {
        var wx = x + ox + ((y / 90) % 2) * 60, wy = y + oy + Math.sin(time * 1.4 + x * 0.02) * 3;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + 42, wy); ctx.stroke();
      }
    }
  }

  function islandPath(ctx, rx, ry) {
    ctx.beginPath();
    for (var i = 0; i <= 72; i++) {
      var a = (i / 72) * Math.PI * 2;
      var wobble = 1 + Math.sin(a * 5 + 1.3) * 0.018 + Math.cos(a * 3) * 0.014;
      var x = Math.cos(a) * rx * wobble, y = Math.sin(a) * ry * wobble;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawIsland(ctx) {
    islandPath(ctx, 1500, 1160);
    ctx.fillStyle = '#f2d492'; ctx.fill();               // beach sand
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke(); // surf foam
    islandPath(ctx, 1405, 1065);
    var g = ctx.createRadialGradient(-300, -300, 200, 0, 0, 1500);
    g.addColorStop(0, '#8fd45e'); g.addColorStop(0.6, '#5da843'); g.addColorStop(1, '#3f7d33');
    ctx.fillStyle = g; ctx.fill();
    // Infield lagoon.
    ctx.beginPath(); ctx.ellipse(-120, -60, 300, 185, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#57b8c9'; ctx.fill();
    ctx.lineWidth = 14; ctx.strokeStyle = '#e9d193'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-190, -105, 150, 70, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
    // Mown stripes on the infield grass.
    ctx.save();
    islandPath(ctx, 1405, 1065); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (var x = -1500; x < 1500; x += 220) ctx.fillRect(x, -1160, 110, 2320);
    ctx.restore();
  }

  function trackPath(ctx) {
    ctx.beginPath();
    var s = Track.samples;
    ctx.moveTo(s[0].x, s[0].y);
    for (var i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
  }

  function drawShortcut(ctx) {
    var sc = Track.shortcut;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
    ctx.lineWidth = sc.halfWidth * 2 + 22; ctx.strokeStyle = '#d9b877'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
    ctx.lineWidth = sc.halfWidth * 2; ctx.strokeStyle = '#ecd29a'; ctx.stroke();
    // Rutted center + warning chevrons so the cut reads as risky sand.
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
    ctx.lineWidth = 7; ctx.setLineDash([26, 30]);
    ctx.strokeStyle = 'rgba(146,104,52,0.65)'; ctx.stroke();
    ctx.setLineDash([]);
    for (var i = 1; i <= 4; i++) {
      var t = i / 5;
      var x = sc.ax + (sc.bx - sc.ax) * t, y = sc.ay + (sc.by - sc.ay) * t;
      outlinedText(ctx, '»', x, y, 44, '#fff3d6', 'center');
    }
  }

  function drawRoad(ctx) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // Kerbs: white bed, red dashes over it.
    trackPath(ctx);
    ctx.lineWidth = Track.roadHalf * 2 + 34; ctx.strokeStyle = '#f4f1e8'; ctx.stroke();
    trackPath(ctx);
    ctx.lineWidth = Track.roadHalf * 2 + 34; ctx.setLineDash([58, 58]);
    ctx.strokeStyle = '#d93a2b'; ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt with a lighter racing polish in the middle.
    trackPath(ctx);
    ctx.lineWidth = Track.roadHalf * 2; ctx.strokeStyle = '#3c434f'; ctx.stroke();
    trackPath(ctx);
    ctx.lineWidth = Track.roadHalf * 2 - 46; ctx.strokeStyle = '#454e5c'; ctx.stroke();
    trackPath(ctx);
    ctx.lineWidth = 6; ctx.setLineDash([40, 46]);
    ctx.strokeStyle = 'rgba(255,244,214,0.5)'; ctx.stroke();
    ctx.setLineDash([]);
    drawStartLine(ctx);
  }

  function drawStartLine(ctx) {
    var p = Track.pointAt(Track.startIndex, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    var rows = 2, cols = 10, cw = (Track.roadHalf * 2) / cols, ch = 17;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#ffffff';
        ctx.fillRect(-ch + r * ch, -Track.roadHalf + c * cw, ch, cw);
      }
    }
    // Grid slots behind the line.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
    for (var slot = 0; slot < 8; slot++) {
      var row = Math.floor(slot / 2), col = slot % 2;
      var gx = -95 - row * 92, gy = col === 0 ? -42 : 42;
      ctx.strokeRect(gx - 34, gy - 26, 68, 52);
    }
    ctx.restore();
    // Finish gantry: two poles and a banner across the road.
    var left = Track.pointAt(Track.startIndex, Track.roadHalf + 34);
    var right = Track.pointAt(Track.startIndex, -Track.roadHalf - 34);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.angle + Math.PI / 2);
    ctx.fillStyle = '#274b73';
    ctx.fillRect(-Track.roadHalf - 44, -58, 16, 92);
    ctx.fillRect(Track.roadHalf + 28, -58, 16, 92);
    rr(ctx, -Track.roadHalf - 40, -96, Track.roadHalf * 2 + 80, 46, 10);
    var g = ctx.createLinearGradient(-Track.roadHalf, 0, Track.roadHalf, 0);
    g.addColorStop(0, '#ff7a1a'); g.addColorStop(0.5, '#ffb703'); g.addColorStop(1, '#ff7a1a');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#7a3c00'; ctx.stroke();
    text(ctx, '★ PAPAYA COAST GP ★', 0, -72, 23, '#3a1e00', 'center', 900);
    ctx.restore();
    void left; void right;
  }

  // --------------------------------------------------------------- scenery
  function drawPalm(ctx, s) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(s.scale, s.scale);
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s.lean * 46, -44, s.lean * 78, -86); ctx.stroke();
    var tx = s.lean * 78, ty = -86;
    for (var i = 0; i < 7; i++) {
      var a = (i / 7) * Math.PI * 2 + s.hue * 2;
      ctx.strokeStyle = i % 2 ? '#2e8b3a' : '#3fae4a';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * 44, ty + Math.sin(a) * 30 - 22,
        tx + Math.cos(a) * 78, ty + Math.sin(a) * 52 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath(); ctx.arc(tx - 8, ty + 8, 8, 0, Math.PI * 2); ctx.arc(tx + 9, ty + 10, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawTree(ctx, s) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(s.scale, s.scale);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(10, 8, 46, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(-6, -34, 12, 38);
    var greens = ['#2f7d33', '#3f9e42', '#57b93c'];
    for (var i = 0; i < 5; i++) {
      var a = i * 1.26 + s.hue * 3;
      ctx.fillStyle = greens[i % 3];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 26, -58 + Math.sin(a) * 18, 34 - i * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff8c3b';
    for (var j = 0; j < 6; j++) {
      var b = j * 1.05 + s.hue * 5;
      ctx.beginPath(); ctx.arc(Math.cos(b) * 34, -58 + Math.sin(b) * 24, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function drawSceneryItem(ctx, s, time) {
    if (s.kind === 'palm') return drawPalm(ctx, s);
    if (s.kind === 'tree') return drawTree(ctx, s);
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(s.scale, s.scale);
    if (s.kind === 'rock') {
      ctx.fillStyle = '#8d97a5';
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, s.hue, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aeb9c6';
      ctx.beginPath(); ctx.ellipse(-9, -8, 19, 12, s.hue, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'bush') {
      ctx.fillStyle = '#3f9e42';
      ctx.beginPath(); ctx.arc(-16, 0, 20, 0, Math.PI * 2); ctx.arc(14, -4, 24, 0, Math.PI * 2); ctx.arc(0, 8, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5d8f';
      for (var i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-20 + i * 11, -8 + (i % 2) * 12, 4, 0, Math.PI * 2); ctx.fill(); }
    } else if (s.kind === 'umbrella') {
      ctx.strokeStyle = '#fff7ea'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(6, -26); ctx.stroke();
      for (var u = 0; u < 6; u++) {
        ctx.fillStyle = u % 2 ? '#ffffff' : (s.hue > 0.5 ? '#ff5d8f' : '#ffb703');
        ctx.beginPath(); ctx.moveTo(6, -30);
        ctx.arc(6, -30, 46, Math.PI + u * Math.PI / 6, Math.PI + (u + 1) * Math.PI / 6);
        ctx.closePath(); ctx.fill();
      }
    } else if (s.kind === 'tires') {
      for (var t = 0; t < 3; t++) {
        ctx.fillStyle = t === 1 ? '#d93a2b' : '#22262e';
        ctx.beginPath(); ctx.ellipse(0, -t * 15, 25, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#454e5c';
        ctx.beginPath(); ctx.ellipse(0, -t * 15, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (s.kind === 'flag' || s.kind === 'flagpole') {
      var hgt = s.kind === 'flagpole' ? 118 : 74;
      ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hgt); ctx.stroke();
      var wave = Math.sin(time * 5 + s.x * 0.05) * 5;
      var colors = ['#ff7a1a', '#ffd23e', '#57b93c', '#3bb4c9', '#ff5d8f', '#7b2fbf'];
      ctx.fillStyle = colors[Math.floor(s.hue * 6) % 6];
      ctx.beginPath();
      ctx.moveTo(0, -hgt); ctx.lineTo(46, -hgt + 11 + wave); ctx.lineTo(0, -hgt + 26);
      ctx.closePath(); ctx.fill();
    } else if (s.kind === 'grandstand') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-168, 26, 352, 26);
      for (var row = 0; row < 4; row++) {
        ctx.fillStyle = ['#d93a2b', '#ff7a1a', '#ffb703', '#3bb4c9'][row];
        ctx.fillRect(-170 + row * 7, -row * 24, 340 - row * 14, 24);
        for (var seat = 0; seat < 26; seat++) {
          ctx.fillStyle = ['#fff3e0', '#274b73', '#ffd23e', '#ff5d8f'][(seat + row) % 4];
          ctx.beginPath();
          ctx.arc(-152 + seat * 12.4 + row * 6, -row * 24 + 12 + Math.sin(time * 6 + seat) * 1.6, 4.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#274b73'; ctx.fillRect(-182, -122, 364, 14);
      text(ctx, 'PAPAYA COAST', 0, -136, 25, '#ffffff', 'center', 900);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ karts
  function drawKart(ctx, kart, time) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Ground shadow.
    ctx.fillStyle = 'rgba(10,20,35,0.32)';
    ctx.beginPath(); ctx.ellipse(5, 10, 34, 20, kart.angle, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(kart.angle);
    var steerVis = kart.steerVisual || 0;
    // Wheels.
    ctx.fillStyle = '#161a20';
    [[20, -24, steerVis], [20, 24, steerVis], [-20, -25, 0], [-20, 25, 0]].forEach(function (w) {
      ctx.save(); ctx.translate(w[0], w[1]); ctx.rotate(w[2] * 0.45);
      rr(ctx, -11, -7, 22, 14, 5); ctx.fill();
      ctx.fillStyle = '#c7d0da'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#161a20';
      ctx.restore();
    });
    // Body: nose cone, side pods, seat back, rear wing.
    ctx.fillStyle = kart.paint;
    rr(ctx, -30, -21, 62, 42, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(26, -15); ctx.lineTo(46, 0); ctx.lineTo(26, 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = kart.trim;
    rr(ctx, -6, -21, 30, 9, 4); ctx.fill();
    rr(ctx, -6, 12, 30, 9, 4); ctx.fill();
    ctx.fillStyle = kart.paint;
    rr(ctx, -40, -27, 12, 54, 5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    rr(ctx, -40, -27, 12, 10, 5); ctx.fill();
    rr(ctx, -40, 17, 12, 10, 5); ctx.fill();
    // Cockpit + driver.
    ctx.fillStyle = '#22262e';
    rr(ctx, -24, -14, 34, 28, 10); ctx.fill();
    ctx.fillStyle = kart.trim;
    ctx.beginPath(); ctx.ellipse(-6, 0, 13, 11, 0, 0, Math.PI * 2); ctx.fill(); // race suit
    ctx.fillStyle = kart.helmet;
    ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(20,30,50,0.9)';
    rr(ctx, 1, -8, 8, 16, 4); ctx.fill(); // visor
    ctx.fillStyle = kart.paint;
    ctx.fillRect(-15, -3, 9, 6); // helmet stripe
    // Number roundel on the nose.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(30, 0, 8.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(kart.position), 30, 0.5, 12, '#22262e', 'center', 900);
    ctx.restore();

    // Shield bubble / magnet ring / spin stars, in world space.
    if (kart.shieldTimer > 0) {
      ctx.save(); ctx.translate(kart.x, kart.y);
      ctx.beginPath(); ctx.arc(0, 0, 46 + Math.sin(time * 7) * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120,220,255,0.20)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(170,240,255,0.9)'; ctx.stroke();
      ctx.restore();
    }
    if (kart.magnetTimer > 0) {
      ctx.save(); ctx.translate(kart.x, kart.y);
      ctx.beginPath(); ctx.arc(0, 0, 86 + Math.sin(time * 9) * 8, 0, Math.PI * 2);
      ctx.lineWidth = 5; ctx.setLineDash([16, 14]);
      ctx.strokeStyle = 'rgba(255,210,62,0.85)'; ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    if (kart.spinTimer > 0) {
      for (var i = 0; i < 3; i++) {
        var a = time * 9 + i * 2.1;
        outlinedText(ctx, '★', kart.x + Math.cos(a) * 30, kart.y - 34 + Math.sin(a) * 8, 26, '#ffd23e', 'center');
      }
    }
    // Name tag (player gets a bouncing arrow instead).
    if (kart.isPlayer) {
      var bob = Math.sin(time * 6) * 5;
      ctx.save(); ctx.translate(kart.x, kart.y - 58 + bob);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.moveTo(-13, -14); ctx.lineTo(13, -14); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#7a4a00'; ctx.stroke();
      ctx.restore();
    } else {
      ctx.save(); ctx.translate(kart.x, kart.y - 46);
      var w = ctx.measureText(kart.name).width;
      rr(ctx, -34, -13, 68, 24, 12);
      ctx.fillStyle = 'rgba(16,32,52,0.72)'; ctx.fill();
      ctx.fillStyle = kart.paint; ctx.beginPath(); ctx.arc(-22, 0, 6, 0, Math.PI * 2); ctx.fill();
      text(ctx, kart.name, 6, 0.5, 15, '#ffffff', 'center', 900);
      void w;
      ctx.restore();
    }
  }

  function drawItemBox(ctx, box, time) {
    if (box.taken > 0) return;
    var bob = Math.sin(time * 3.4 + box.spin) * 6;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(10,20,35,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,210,62,0.55)'); glow.addColorStop(1, 'rgba(255,210,62,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2.2 + box.spin) * 0.16);
    var g = ctx.createLinearGradient(-24, -24, 24, 24);
    g.addColorStop(0, '#ffd23e'); g.addColorStop(0.55, '#ff8c3b'); g.addColorStop(1, '#ff5d8f');
    rr(ctx, -25, -25, 50, 50, 12); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    outlinedText(ctx, '?', 0, 2, 40, '#ffffff', 'center');
    ctx.restore();
  }

  function drawSlick(ctx, slick, time) {
    ctx.save(); ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(150,20,10,0.55)';
    ctx.beginPath(); ctx.ellipse(0, 3, 30, 19, slick.wobble, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 15, slick.wobble, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-7, -5, 9, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    outlinedText(ctx, '◆', 0, -14 + Math.sin(time * 5 + slick.wobble) * 2, 20, '#ffd23e', 'center');
    ctx.restore();
  }

  function drawParticles(ctx, particles) {
    particles.forEach(function (p) {
      var a = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      if (p.kind === 'flame') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, 0, p.size * a + 2, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'spark' || p.kind === 'star') {
        outlinedText(ctx, '★', 0, 0, p.size, p.color, 'center');
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, 0, p.size * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });
  }

  // -------------------------------------------------------------------- HUD
  function drawMinimap(ctx, state) {
    var x = W - 252, y = 18, w = 234, h = 168;
    pill(ctx, x, y, w, h, 'rgba(13,42,66,0.82)');
    text(ctx, 'PAPAYA COAST', x + w / 2, y + 20, 16, '#ffe9a8', 'center', 900);
    var sx = w / 3050, sy = (h - 38) / 2380;
    var cx = x + w / 2, cy = y + 36 + (h - 38) / 2;
    function map(px, py) { return [cx + px * sx, cy + py * sy]; }
    ctx.beginPath();
    Track.samples.forEach(function (s, i) {
      var m = map(s.x, s.y);
      if (i === 0) ctx.moveTo(m[0], m[1]); else ctx.lineTo(m[0], m[1]);
    });
    ctx.closePath();
    ctx.lineWidth = 13; ctx.strokeStyle = '#f4f1e8'; ctx.stroke();
    ctx.lineWidth = 9; ctx.strokeStyle = '#454e5c'; ctx.stroke();
    var fin = map(Track.sampleAt(Track.startIndex).x, Track.sampleAt(Track.startIndex).y);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(fin[0] - 7, fin[1] - 3, 14, 6);
    ctx.fillStyle = '#14181f'; ctx.fillRect(fin[0] - 7, fin[1] - 3, 7, 3); ctx.fillRect(fin[0], fin[1], 7, 3);
    state.karts.forEach(function (k) {
      var m = map(k.x, k.y);
      ctx.beginPath(); ctx.arc(m[0], m[1], k.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = k.paint; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = k.isPlayer ? '#ffd23e' : '#ffffff'; ctx.stroke();
    });
  }

  function drawHud(ctx, state) {
    var player = state.player;
    // Lap + position, huge and glanceable.
    pill(ctx, 18, 18, 252, 128);
    text(ctx, 'LAP', 40, 52, 30, '#ffe9a8', 'left', 900);
    text(ctx, Math.min(player.lap, 3) + '/3', 118, 54, 52, '#ffffff', 'left', 900);
    text(ctx, 'POS', 40, 112, 30, '#ffe9a8', 'left', 900);
    text(ctx, player.position + '/8', 118, 114, 52, player.position === 1 ? '#ffd23e' : '#ffffff', 'left', 900);
    // Race clock + best lap, top center.
    pill(ctx, W / 2 - 150, 18, 300, 76);
    text(ctx, fmtTime(state.raceTime), W / 2, 46, 40, '#ffffff', 'center', 900);
    text(ctx, 'BEST LAP  ' + (player.bestLap ? fmtTime(player.bestLap) : '--:--.-'), W / 2, 78, 19, '#bfe3ff', 'center', 800);
    drawMinimap(ctx, state);

    // Speedometer, bottom left.
    var kmh = Math.round(Math.abs(player.speed) * 0.42);
    pill(ctx, 18, H - 118, 208, 100);
    text(ctx, String(kmh), 92, H - 74, 58, '#ffffff', 'center', 900);
    text(ctx, 'km/h', 92, H - 36, 20, '#ffe9a8', 'center', 800);
    ctx.beginPath();
    ctx.arc(176, H - 68, 30, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, kmh / 260));
    ctx.lineWidth = 9; ctx.strokeStyle = player.boostTimer > 0 ? '#ff8c3b' : '#57b93c'; ctx.stroke();

    // Item slot, bottom right.
    var ix = W - 238, iy = H - 138;
    pill(ctx, ix, iy, 220, 120, player.item ? 'rgba(90,44,8,0.88)' : 'rgba(16,32,52,0.78)');
    text(ctx, 'ITEM', ix + 110, iy + 22, 19, '#ffe9a8', 'center', 900);
    if (player.item) {
      var item = P.Items.table[player.item];
      outlinedText(ctx, item.glyph, ix + 52, iy + 70, 54, item.color, 'center');
      text(ctx, item.short, ix + 138, iy + 62, 30, '#ffffff', 'center', 900);
      text(ctx, 'SPACE / CLICK', ix + 138, iy + 92, 16, '#bfe3ff', 'center', 800);
    } else {
      text(ctx, '— empty —', ix + 110, iy + 66, 26, 'rgba(255,255,255,0.65)', 'center', 800);
      text(ctx, 'grab a ? box!', ix + 110, iy + 96, 17, '#bfe3ff', 'center', 800);
    }

    // Drift charge bar.
    if (player.drifting || player.driftCharge > 0) {
      var bw = 320, bx = W / 2 - bw / 2, by = H - 64;
      pill(ctx, bx - 8, by - 26, bw + 16, 52);
      text(ctx, 'DRIFT', bx + 8, by, 19, '#ffe9a8', 'left', 900);
      rr(ctx, bx + 84, by - 10, bw - 96, 20, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
      rr(ctx, bx + 84, by - 10, (bw - 96) * Math.min(1, player.driftCharge / 0.55), 20, 10);
      ctx.fillStyle = player.driftCharge > 0.55 ? '#ffd23e' : '#3bb4c9'; ctx.fill();
    }
    if (state.muted) text(ctx, 'MUTED (M)', W - 24, H - 160, 18, '#ffffff', 'right', 800);
    if (state.announce && state.announce.t > 0) {
      var scale = 1 + Math.max(0, state.announce.t - 1.6) * 0.5;
      ctx.save(); ctx.translate(W / 2, 196); ctx.scale(scale, scale);
      outlinedText(ctx, state.announce.text, 0, 0, 58, '#ffd23e', 'center');
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- screens
  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(10,24,44,0.34)'; ctx.fillRect(0, 0, W, H);
    var x = 64, y = 74, w = 620, h = 520;
    rr(ctx, x, y, w, h, 28);
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(23,50,79,0.94)'); g.addColorStop(1, 'rgba(90,44,8,0.94)');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffb703'; ctx.stroke();
    outlinedText(ctx, 'PAPAYA COAST', x + w / 2, y + 78, 74, '#ffb703', 'center');
    outlinedText(ctx, 'KART GP', x + w / 2, y + 150, 74, '#ffffff', 'center');
    text(ctx, '8 karts · 3 laps · one sunset circuit', x + w / 2, y + 204, 25, '#ffe9a8', 'center', 800);
    var lines = [
      ['W A S D / ←↑↓→', 'drive'],
      ['SHIFT', 'drift — release for a boost'],
      ['SPACE / CLICK', 'use item'],
      ['? BOXES', 'papaya boost · coconut shield'],
      ['', 'chili slick · starfruit rush'],
      ['P pause · M mute · R restart', '']
    ];
    lines.forEach(function (line, i) {
      var ly = y + 258 + i * 38;
      text(ctx, line[0], x + 56, ly, 24, '#ffd23e', 'left', 900);
      text(ctx, line[1], x + 330, ly, 24, '#ffffff', 'left', 700);
    });
    buttons.start = { x: x + w / 2 - 170, y: y + h - 86, w: 340, h: 62 };
    rr(ctx, buttons.start.x, buttons.start.y, buttons.start.w, buttons.start.h, 18);
    ctx.fillStyle = '#57b93c'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    text(ctx, '▶  START RACE', x + w / 2, buttons.start.y + 32, 32, '#ffffff', 'center', 900);
    void state;
  }

  function drawCountdown(ctx, state) {
    var n = Math.ceil(state.countdown);
    // Start lights.
    pill(ctx, W / 2 - 130, 118, 260, 76);
    for (var i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(W / 2 - 72 + i * 72, 156, 27, 0, Math.PI * 2);
      ctx.fillStyle = state.countdown <= 0 ? '#57b93c' : (3 - n >= i ? '#e63b2e' : '#3c434f');
      ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    // Big number sits above the grid so all eight karts stay visible.
    if (state.countdown > 0) outlinedText(ctx, String(n), W / 2, 262, 104, '#ffffff', 'center');
    else outlinedText(ctx, 'GO!', W / 2, 262, 104, '#57b93c', 'center');
  }

  function drawResults(ctx, state) {
    ctx.fillStyle = 'rgba(10,24,44,0.45)'; ctx.fillRect(0, 0, W, H);
    var w = 640, h = 560, x = W / 2 - w / 2, y = 66;
    rr(ctx, x, y, w, h, 28);
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(23,50,79,0.96)'); g.addColorStop(1, 'rgba(60,32,10,0.96)');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffb703'; ctx.stroke();
    var place = state.player.position;
    outlinedText(ctx, place === 1 ? '★ YOU WIN! ★' : 'FINISH — P' + place, W / 2, y + 62, 56,
      place === 1 ? '#ffd23e' : '#ffffff', 'center');
    text(ctx, 'Papaya Coast Kart GP · 3 laps · your best lap ' +
      (state.player.bestLap ? fmtTime(state.player.bestLap) : '--'), W / 2, y + 108, 21, '#ffe9a8', 'center', 800);
    state.results.forEach(function (r, i) {
      var ry = y + 152 + i * 42;
      if (r.kart.isPlayer) {
        rr(ctx, x + 34, ry - 19, w - 68, 38, 12);
        ctx.fillStyle = 'rgba(255,183,3,0.30)'; ctx.fill();
      }
      text(ctx, String(i + 1), x + 66, ry, 28, i === 0 ? '#ffd23e' : '#ffffff', 'center', 900);
      ctx.fillStyle = r.kart.paint;
      ctx.beginPath(); ctx.arc(x + 112, ry, 13, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      text(ctx, r.kart.name, x + 140, ry, 27, '#ffffff', 'left', 900);
      text(ctx, r.label, x + w - 56, ry, 26, '#bfe3ff', 'right', 800);
    });
    buttons.restart = { x: W / 2 - 170, y: y + h - 74, w: 340, h: 56 };
    rr(ctx, buttons.restart.x, buttons.restart.y, buttons.restart.w, buttons.restart.h, 16);
    ctx.fillStyle = '#57b93c'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    text(ctx, '↻  RACE AGAIN (R)', W / 2, buttons.restart.y + 29, 28, '#ffffff', 'center', 900);
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(10,24,44,0.55)'; ctx.fillRect(0, 0, W, H);
    outlinedText(ctx, 'PAUSED', W / 2, H / 2 - 30, 84, '#ffffff', 'center');
    text(ctx, 'P / Esc to resume · R to restart', W / 2, H / 2 + 44, 28, '#ffe9a8', 'center', 800);
  }

  // ------------------------------------------------------------------- main
  function draw(ctx, state) {
    buttons = {};
    drawSea(ctx, state.camera, state.time);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.translate(-state.camera.x, -state.camera.y);
    drawIsland(ctx);
    drawShortcut(ctx);
    drawRoad(ctx);
    var view = {
      x0: state.camera.x - W / state.camera.zoom / 2 - 220,
      x1: state.camera.x + W / state.camera.zoom / 2 + 220,
      y0: state.camera.y - H / state.camera.zoom / 2 - 260,
      y1: state.camera.y + H / state.camera.zoom / 2 + 160
    };
    if (!Track.scenery) Track.scenery = Track.buildScenery();
    Track.scenery.forEach(function (s) {
      if (s.x > view.x0 && s.x < view.x1 && s.y > view.y0 && s.y < view.y1) drawSceneryItem(ctx, s, state.time);
    });
    state.slicks.forEach(function (s) { drawSlick(ctx, s, state.time); });
    Track.itemStations.forEach(function (b) { drawItemBox(ctx, b, state.time); });
    // Karts sorted by y so overlaps read correctly.
    state.karts.slice().sort(function (a, b) { return a.y - b.y; })
      .forEach(function (k) { drawKart(ctx, k, state.time); });
    drawParticles(ctx, state.particles);
    ctx.restore();

    // Warm sunset vignette over the whole frame.
    var v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(255,150,60,0)');
    v.addColorStop(1, 'rgba(70,25,60,0.28)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);

    if (state.mode === 'title') { drawHud(ctx, state); drawTitle(ctx, state); }
    else if (state.mode === 'countdown') { drawHud(ctx, state); drawCountdown(ctx, state); }
    else if (state.mode === 'finished') { drawResults(ctx, state); }
    else {
      drawHud(ctx, state);
      if (state.paused) drawPause(ctx);
    }
  }

  P.Render = { draw: draw, buttons: function () { return buttons; }, fmtTime: fmtTime, W: W, H: H };
})();
