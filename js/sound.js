// Lightweight Web Audio API sound effects (no external audio files required)

window.SoundFX = (function () {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay) {
    const audio = ensureCtx();
    if (!audio) return;
    const now = audio.currentTime + (delay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume || 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    getAudioContext() {
      return ensureCtx();
    },
    setMuted(val) {
      muted = !!val;
    },
    isMuted() {
      return muted;
    },
    click() {
      playTone(520, 0.05, "triangle", 0.06, 0);
    },
    correct(streak) {
      const boost = Math.min(streak || 0, 8) * 28;
      playTone(523 + boost, 0.11, "triangle", 0.13, 0);
      playTone(659 + boost, 0.14, "triangle", 0.13, 0.06);
    },
    wrong() {
      playTone(240, 0.16, "sawtooth", 0.07, 0);
      playTone(185, 0.22, "sawtooth", 0.07, 0.11);
    },
    unlock() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => playTone(n, 0.22, "triangle", 0.14, i * 0.09));
    },
    missionComplete() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, i) => playTone(n, 0.2, "sine", 0.12, i * 0.08));
    }
  };
})();
