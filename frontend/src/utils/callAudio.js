let audioCtx = null;
let ringInterval = null;

function playToneBurst(freq1, freq2, durationMs) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq1, now);
    osc2.frequency.setValueAtTime(freq2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationMs / 1000);
    osc2.stop(now + durationMs / 1000);
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

export function startRingtone(type = 'incoming') {
  stopRingtone();
  const playPattern = () => {
    if (type === 'incoming') {
      playToneBurst(523.25, 659.25, 320);
      setTimeout(() => {
        if (ringInterval) playToneBurst(587.33, 783.99, 320);
      }, 380);
    } else {
      playToneBurst(440, 480, 550);
    }
  };

  playPattern();
  ringInterval = setInterval(playPattern, type === 'incoming' ? 2200 : 2600);
}

export function stopRingtone() {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
}
