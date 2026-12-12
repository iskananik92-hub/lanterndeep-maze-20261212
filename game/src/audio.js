// Synthesized WebAudio sounds — no audio files, everything is oscillators
// and filtered noise, created lazily on the first user gesture.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const Factory = window.AudioContext || window.webkitAudioContext;
      if (!Factory) return null;
      ctx = new Factory();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, duration, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), start + duration);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp).connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noiseBurst(duration, { gain = 0.08, freq = 900, delay = 0 } = {}) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * duration), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const amp = ac.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(ac.destination);
    source.start(start);
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    play(event) {
      switch (event) {
        case 'step': noiseBurst(0.07, { gain: 0.025, freq: 500 + Math.random() * 300 }); break;
        case 'bump': tone(90, 0.12, { type: 'triangle', gain: 0.10, slideTo: 55 }); break;
        case 'key':
          tone(880, 0.18, { gain: 0.10 });
          tone(1318, 0.28, { gain: 0.10, delay: 0.09 });
          tone(1760, 0.4, { gain: 0.07, delay: 0.18 });
          break;
        case 'brazier':
          noiseBurst(0.35, { gain: 0.06, freq: 1400 });
          tone(523, 0.3, { type: 'triangle', gain: 0.08, delay: 0.05 });
          break;
        case 'compass': tone(1174, 0.35, { gain: 0.07, slideTo: 1568 }); break;
        case 'chalk': noiseBurst(0.09, { gain: 0.05, freq: 2400 }); break;
        case 'locked':
          tone(196, 0.16, { type: 'square', gain: 0.05 });
          tone(185, 0.22, { type: 'square', gain: 0.05, delay: 0.14 });
          break;
        case 'shade-sting':
          tone(740, 0.5, { type: 'sawtooth', gain: 0.08, slideTo: 110 });
          noiseBurst(0.4, { gain: 0.07, freq: 700 });
          break;
        case 'oil-out': tone(440, 0.8, { gain: 0.09, slideTo: 73 }); break;
        case 'win':
          [523, 659, 784, 1046, 1318].forEach((freq, i) =>
            tone(freq, 0.45, { type: 'triangle', gain: 0.11, delay: i * 0.13 }));
          break;
        default: break;
      }
    },
  };
}
