/** Louder looping two-tone chime until stop() is called. */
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

export function unlockOrderAlertAudio() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

function tone(ctx: AudioContext, freq: number, start: number, duration: number, peak: number) {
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

function playOnce() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const fire = () => {
      const t = ctx.currentTime;
      // Peak gains near 1.0 so the alert cuts through busy shop noise.
      tone(ctx, 880, t, 0.28, 0.92);
      tone(ctx, 1174.7, t + 0.26, 0.36, 0.88);
      tone(ctx, 988, t + 0.62, 0.22, 0.8);
      tone(ctx, 1318.5, t + 0.84, 0.28, 0.85);
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(fire).catch(() => undefined);
    } else {
      fire();
    }
  } catch {
    /* ignore */
  }
}

/** Start repeating alert. Returns stop function. */
export function startNewOrderAlertLoop(): () => void {
  let stopped = false;
  playOnce();
  const intervalId = window.setInterval(() => {
    if (!stopped) playOnce();
  }, 1200);
  return () => {
    stopped = true;
    window.clearInterval(intervalId);
  };
}

/** One-shot (legacy). Prefer startNewOrderAlertLoop for persistent alerts. */
export function playNewOrderAlertSound() {
  playOnce();
}