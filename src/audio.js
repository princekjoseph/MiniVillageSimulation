// High-volume, rich Web Audio API synthesizer for every MiniKerala vehicle (zero external files)

export function createAudioController() {
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let engineOsc = null;
  let engineHarmOsc = null;
  let engineSubOsc = null;
  let thumpLfo = null;
  let thumpDepth = null;
  let engineGain = null;
  let engineFilter = null;
  let driftOsc = null;
  let driftGain = null;
  let unlocked = false;
  let muted = false;

  const VEHICLE_PROFILES = {
    auto: { idle: 48, span: 105, cutoff: 340, cutSpan: 720, vol: 0.44, lfo: 14, lfoDepth: 0.14, harmRatio: 1.5, type: 'sawtooth' },
    bullet: { idle: 29, span: 68, cutoff: 260, cutSpan: 580, vol: 0.56, lfo: 9.5, lfoDepth: 0.24, harmRatio: 2.0, type: 'sawtooth' },
    scooter: { idle: 68, span: 130, cutoff: 440, cutSpan: 860, vol: 0.38, lfo: 18, lfoDepth: 0.06, harmRatio: 1.49, type: 'sawtooth' },
    sportbike: { idle: 58, span: 165, cutoff: 480, cutSpan: 1100, vol: 0.48, lfo: 22, lfoDepth: 0.08, harmRatio: 1.5, type: 'sawtooth' },
    car: { idle: 40, span: 92, cutoff: 310, cutSpan: 680, vol: 0.42, lfo: 12, lfoDepth: 0.06, harmRatio: 1.5, type: 'sawtooth' },
    jeep: { idle: 34, span: 78, cutoff: 280, cutSpan: 620, vol: 0.5, lfo: 11, lfoDepth: 0.16, harmRatio: 1.33, type: 'sawtooth' },
    pickup: { idle: 36, span: 74, cutoff: 290, cutSpan: 600, vol: 0.48, lfo: 12.5, lfoDepth: 0.15, harmRatio: 1.4, type: 'sawtooth' },
    bus: { idle: 26, span: 56, cutoff: 240, cutSpan: 520, vol: 0.58, lfo: 8.5, lfoDepth: 0.2, harmRatio: 1.5, type: 'sawtooth' },
    privatebus: { idle: 28, span: 62, cutoff: 260, cutSpan: 560, vol: 0.56, lfo: 9.5, lfoDepth: 0.18, harmRatio: 1.5, type: 'sawtooth' },
  };

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();

      // Compressor keeps high-volume sound punchy and prevents distortion/clipping
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;
      compressor.connect(ctx.destination);

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.88;
      masterGain.connect(compressor);

      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 340;
      engineFilter.Q.value = 2.6;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 48;

      engineHarmOsc = ctx.createOscillator();
      engineHarmOsc.type = 'square';
      engineHarmOsc.frequency.value = 72;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.35;

      engineSubOsc = ctx.createOscillator();
      engineSubOsc.type = 'triangle';
      engineSubOsc.frequency.value = 24;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.85;

      // Rhythmic exhaust chug/thump LFO (iconic Bullet dug-dug & Auto putt-putt)
      thumpLfo = ctx.createOscillator();
      thumpLfo.type = 'sine';
      thumpLfo.frequency.value = 12;
      thumpDepth = ctx.createGain();
      thumpDepth.gain.value = 0.12;
      thumpLfo.connect(thumpDepth);
      thumpDepth.connect(engineGain.gain);

      engineOsc.connect(engineFilter);
      engineHarmOsc.connect(harmGain);
      harmGain.connect(engineFilter);
      engineSubOsc.connect(subGain);
      subGain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineOsc.start();
      engineHarmOsc.start();
      engineSubOsc.start();
      thumpLfo.start();

      // Tire drift screech oscillator
      const driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1450;
      driftFilter.Q.value = 4.5;
      driftGain = ctx.createGain();
      driftGain.gain.value = 0.0001;
      driftOsc = ctx.createOscillator();
      driftOsc.type = 'sawtooth';
      driftOsc.frequency.value = 740;
      driftOsc.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(masterGain);
      driftOsc.start();

      unlocked = true;
    } catch (_err) {
      unlocked = false;
    }
  }

  function updateEngine(absSpeed, vehicleKind, isDrifting = false) {
    if (!unlocked || !ctx || muted) return;
    const now = ctx.currentTime;
    if (!vehicleKind) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.07);
      thumpDepth.gain.setTargetAtTime(0.0, now, 0.05);
      if (driftGain) driftGain.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }

    const prof = VEHICLE_PROFILES[vehicleKind] || VEHICLE_PROFILES.auto;
    const norm = Math.min(1, absSpeed / 28);
    const baseFreq = prof.idle + norm * prof.span;

    engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    engineHarmOsc.frequency.setTargetAtTime(baseFreq * prof.harmRatio, now, 0.05);
    engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    engineFilter.frequency.setTargetAtTime(prof.cutoff + norm * prof.cutSpan, now, 0.06);

    const targetVol = prof.vol * (0.48 + norm * 0.72);
    engineGain.gain.setTargetAtTime(targetVol, now, 0.06);
    thumpLfo.frequency.setTargetAtTime(prof.lfo + norm * 22, now, 0.06);
    thumpDepth.gain.setTargetAtTime(prof.lfoDepth * (0.65 + norm * 0.5), now, 0.06);
    if (driftGain && driftOsc) {
      driftOsc.frequency.setTargetAtTime(680 + norm * 240, now, 0.04);
      driftGain.gain.setTargetAtTime(isDrifting ? 0.16 : 0.0001, now, 0.05);
    }
  }

  // Loud punchy engine startup rev when hopping into any vehicle
  function playStartEngine(vehicleKind = 'auto') {
    unlock();
    if (!unlocked || !ctx || muted) return;
    const prof = VEHICLE_PROFILES[vehicleKind] || VEHICLE_PROFILES.auto;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(prof.cutoff * 1.4, now);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(prof.idle * 0.65, now);
    osc.frequency.exponentialRampToValueAtTime(prof.idle * 2.1, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(prof.idle * 1.05, now + 0.42);

    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc.connect(flt);
    flt.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  function playFootstep() {
    if (!unlocked || !ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Loud distinct horn for every Kerala vehicle class
  function playHorn(vehicleKind = 'auto') {
    unlock();
    if (!unlocked || !ctx || muted) return;
    const now = ctx.currentTime;

    const isBus = vehicleKind === 'bus' || vehicleKind === 'privatebus';
    const isTwoWheeler = vehicleKind === 'bullet' || vehicleKind === 'scooter' || vehicleKind === 'sportbike';
    const isFourWheeler = vehicleKind === 'car' || vehicleKind === 'jeep' || vehicleKind === 'pickup';

    const hornGain = ctx.createGain();
    const dur = isBus ? 0.65 : 0.42;
    hornGain.gain.setValueAtTime(0.001, now);
    hornGain.gain.linearRampToValueAtTime(isBus ? 0.68 : 0.56, now + 0.02);
    hornGain.gain.setValueAtTime(isBus ? 0.64 : 0.5, now + dur - 0.12);
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isBus ? 460 : isTwoWheeler ? 1020 : isFourWheeler ? 620 : 800;
    bp.Q.value = 1.3;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';

    if (isBus) {
      // Iconic booming Kerala bus air-horn chord
      osc1.frequency.setValueAtTime(220, now);
      osc2.frequency.setValueAtTime(277, now);
    } else if (isTwoWheeler) {
      osc1.frequency.setValueAtTime(550, now);
      osc2.frequency.setValueAtTime(690, now);
    } else if (isFourWheeler) {
      osc1.frequency.setValueAtTime(348, now);
      osc2.frequency.setValueAtTime(438, now);
    } else {
      // Classic reedy Kerala auto-rickshaw horn
      osc1.frequency.setValueAtTime(430, now);
      osc2.frequency.setValueAtTime(542, now);
    }

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(hornGain);
    hornGain.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, ctx.currentTime, 0.05);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    updateEngine,
    playStartEngine,
    playFootstep,
    playHorn,
    toggleMute,
    isMuted,
  };
}
