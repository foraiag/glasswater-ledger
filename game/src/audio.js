// The lake's sounds, synthesised live — no audio files at all.
//
// Browsers refuse to start an AudioContext before a user gesture, so
// nothing exists until unlock() is called from a key or pointer
// handler.  Two primitives cover everything: a pitched tone with an
// exponential decay, and a burst of seeded noise through a sweeping
// band-pass filter.  The noise buffer comes from its own random
// stream, so sound can never perturb the fishing.
import { hashSeed, mulberry32 } from "./rng.js";

export function createAudio(seed = "glasswater") {
  const noiseRandom = mulberry32(hashSeed(`${seed}:audio`));
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  const audio = { muted: false };

  audio.unlock = function unlock() {
    if (ctx === null) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      ctx = new AudioContextClass();
      master = ctx.createGain();
      master.gain.value = audio.muted ? 0 : 0.3;
      master.connect(ctx.destination);
      // One second of white noise, reused by every splash and creak.
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = noiseRandom() * 2 - 1;
      }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };

  audio.setMuted = function setMuted(muted) {
    audio.muted = muted;
    if (master !== null) {
      master.gain.setTargetAtTime(muted ? 0 : 0.3, ctx.currentTime, 0.025);
    }
  };

  // A single oscillator gliding from one pitch to another under a
  // quick attack / long decay envelope.  `delay` staggers arpeggios.
  function tone(frequency, duration, volume = 0.2, type = "sine",
    endFrequency = frequency, delay = 0) {
    if (ctx === null || audio.muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFrequency), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, volume), start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  // Filtered noise: cast whoosh, splash, line snap, rod creak.
  function noise(duration, frequency, volume, endFrequency = frequency) {
    if (ctx === null || audio.muted) return;
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  // The named cues the simulation queues in world.sounds.
  const cues = {
    cast() { noise(0.35, 450, 0.33, 2400); },
    splash() {
      noise(0.35, 1500, 0.45, 180);
      tone(140, 0.16, 0.17, "sine", 60);
    },
    plip() { tone(650, 0.11, 0.14, "sine", 260); },
    bite() {
      tone(740, 0.14, 0.25, "triangle", 1020);
      tone(1020, 0.18, 0.24, "triangle", 780, 0.12);
      noise(0.14, 2100, 0.22, 600);
    },
    hook() {
      tone(330, 0.18, 0.22, "triangle", 880);
      noise(0.12, 800, 0.2, 1800);
    },
    reel() { tone(185, 0.035, 0.075, "square", 105); },
    creak() {
      tone(95, 0.23, 0.14, "sawtooth", 155);
      noise(0.18, 380, 0.08, 160);
    },
    snap() {
      noise(0.1, 2500, 0.35, 450);
      tone(160, 0.24, 0.2, "triangle", 45);
    },
    land() {
      tone(85, 0.28, 0.5, "sine", 35);
      noise(0.18, 260, 0.4, 90);
      [392, 494, 587, 784].forEach((frequency, index) => {
        tone(frequency, 0.6, 0.16, "sine", frequency, 0.12 + index * 0.09);
      });
    },
    coin() {
      tone(1047, 0.16, 0.18, "sine", 1300);
      tone(1568, 0.3, 0.13, "sine", 1568, 0.09);
    },
  };

  for (const [name, cue] of Object.entries(cues)) audio[name] = cue;

  // Unknown names are ignored rather than throwing mid-frame.
  audio.play = function play(name) {
    if (Object.hasOwn(cues, name)) cues[name]();
  };

  return audio;
}
