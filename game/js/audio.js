// audio.js — every sound is synthesized with WebAudio: engine hum that tracks
// the player's speed, pickup chimes, boost whoosh, spin whistle, finish jingle.
// No audio files, no network. M toggles mute; audio starts on first input.
(function () {
  'use strict';
  var P = window.Papaya = window.Papaya || {};

  var ctx = null, master = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Two detuned saws through a lowpass make a puttering kart engine.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    var sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 35;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.18, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq || 900;
    var g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start();
  }

  P.Audio = {
    unlock: function () { ensure(); },
    get muted() { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // speed01: 0..1 of top speed; racing: engine audible at all.
    engine: function (speed01, racing) {
      if (!ctx || !engineOsc) return;
      var target = racing && !muted ? 0.05 + speed01 * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      var f = 65 + speed01 * 165;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      engineOsc._sub.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.06);
    },
    pickup: function () { tone(880, 0.12, 'sine', 0.2); tone(1318, 0.18, 'sine', 0.2, null, 0.07); },
    boost: function () { noiseBurst(0.45, 0.28, 1400); tone(320, 0.4, 'sawtooth', 0.1, 880); },
    shield: function () { tone(523, 0.25, 'triangle', 0.22, 784); },
    drop: function () { tone(420, 0.16, 'sine', 0.16, 180); },
    spin: function () { tone(900, 0.55, 'sine', 0.2, 240); },
    bump: function () { noiseBurst(0.12, 0.22, 300); },
    countBeep: function (go) { tone(go ? 1046 : 587, go ? 0.5 : 0.18, 'square', 0.16); },
    lap: function () { tone(784, 0.14, 'triangle', 0.2); tone(1046, 0.22, 'triangle', 0.2, null, 0.1); },
    finish: function () {
      [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) {
        tone(f, 0.32, 'triangle', 0.22, null, i * 0.14);
      });
    }
  };
})();
