// Ember Strikers — every sound is synthesized with WebAudio: kicks,
// whistles, the goal cheer and the crowd bed. No audio files, no network.
// The context is created lazily on the first sound (a user gesture), and
// everything no-ops when it cannot be created or while muted.
export function createSound() {
  let ctx = null;
  let master = null;
  let crowdSrc = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function noiseBuffer(seconds) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  function noise(dur, gain, filterFreq) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
    src.stop(ctx.currentTime + dur);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.05;
      return muted;
    },
    kick() {
      if (!ensure() || muted) return;
      tone(130, 0.12, 'sine', 0.5, 45);
      noise(0.06, 0.25, 900);
    },
    bounce() {
      if (!ensure() || muted) return;
      tone(220, 0.05, 'triangle', 0.12, 160);
    },
    click() {
      if (!ensure() || muted) return;
      tone(660, 0.05, 'square', 0.08);
    },
    whistle(long) {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      const blow = (start, dur) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const trem = ctx.createOscillator();
        const tremGain = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = 2150;
        trem.frequency.value = 28;
        tremGain.gain.value = 0.4;
        trem.connect(tremGain);
        tremGain.connect(g.gain);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
        g.gain.setValueAtTime(0.22, start + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        o.connect(g);
        g.connect(master);
        o.start(start);
        o.stop(start + dur + 0.05);
        trem.start(start);
        trem.stop(start + dur + 0.05);
      };
      if (long) {
        blow(now, 0.5);
        blow(now + 0.65, 0.5);
        blow(now + 1.3, 0.9);
      } else {
        blow(now, 0.45);
      }
    },
    goalCheer() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      // Swelling crowd noise, then a rising little arpeggio.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.4);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.5, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(now);
      src.stop(now + 1.4);
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.18, 'triangle', 0.14), i * 90);
      });
    },
    startCrowd() {
      if (!ensure() || muted) return;
      if (crowdSrc) return;
      crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = noiseBuffer(2);
      crowdSrc.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.05;
      crowdSrc.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      crowdSrc.start();
    },
    stopCrowd() {
      if (!crowdSrc) return;
      try {
        crowdSrc.stop();
      } catch {
        // Already stopped.
      }
      crowdSrc = null;
      crowdGain = null;
    },
  };
}
