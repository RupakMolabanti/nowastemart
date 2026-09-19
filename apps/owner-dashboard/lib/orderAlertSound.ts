/** Short two-tone chime for new store orders (no asset file). */
let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AC();
  }
  return sharedCtx;
}

/** Call on a user gesture so later alerts can play without being blocked. */
export function unlockOrderAlertAudio() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

function tone(ctx: AudioContext, freq: number, start: number, duration: number, peak = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playNewOrderAlertSound() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const start = () => {
      const t = ctx.currentTime;
      tone(ctx, 880, t, 0.18, 0.28);
      tone(ctx, 1174.7, t + 0.2, 0.28, 0.24);
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(start).catch(() => undefined);
    } else {
      start();
    }
  } catch {
    /* ignore autoplay / audio errors */
  }
}
