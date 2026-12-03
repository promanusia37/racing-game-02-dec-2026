// Sound, synthesised with WebAudio — no audio files, no network. An engine
// hum that follows speed, tyre noise while drifting, countdown beeps and a
// short finish fanfare. Created lazily on the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      const noiseLen = ctx.sampleRate;
      const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 800;
      skidFilter.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, when, dur, vol, type) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    o.connect(g);
    g.connect(master);
    o.start(ctx.currentTime + when);
    o.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    /** Call on any key/mouse gesture so the context is allowed to start. */
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Continuous engine + skid, driven every frame from the player car. */
    update(speed01, throttle, drifting, racing) {
      if (!ctx || muted) return;
      const rpm = 55 + speed01 * 165 + (throttle ? 18 : 0);
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0.0, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.14 : 0, ctx.currentTime, 0.06);
    },
    countBeep(final) {
      if (!ensure()) return;
      beep(final ? 1318 : 880, 0, final ? 0.5 : 0.16, 0.25, 'square');
    },
    bump() {
      if (!ensure()) return;
      beep(140, 0, 0.09, 0.2, 'triangle');
    },
    fanfare() {
      if (!ensure()) return;
      const notes = [523, 659, 784, 1047, 784, 1047];
      notes.forEach((f, i) => beep(f, i * 0.14, 0.22, 0.22, 'triangle'));
    },
  };
}
