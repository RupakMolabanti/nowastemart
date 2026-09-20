/** Spoken ops alerts: loops "Order" or "Query" until stop(). */
export type OpsAlertKind = "order" | "query";

let sharedCtx: AudioContext | null = null;
let unlocked = false;
const unlockListeners = new Set<() => void>();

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

export function isOpsAlertAudioUnlocked() {
  return unlocked;
}

export function onOpsAlertAudioUnlock(listener: () => void) {
  unlockListeners.add(listener);
  return () => {
    unlockListeners.delete(listener);
  };
}

function markUnlocked() {
  if (unlocked) return;
  unlocked = true;
  unlockListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

/** Call from any user gesture so later alerts can speak/play without being blocked. */
export function unlockOpsAlertAudio() {
  if (typeof window === "undefined") return;
  try {
    const ctx = getCtx();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().then(() => markUnlocked()).catch(() => undefined);
    } else if (ctx) {
      markUnlocked();
    }
    // Warm speech synthesis on the same gesture (Chrome often requires this).
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const warm = new SpeechSynthesisUtterance("");
      warm.volume = 0;
      window.speechSynthesis.speak(warm);
      window.speechSynthesis.cancel();
      markUnlocked();
    }
  } catch {
    /* ignore */
  }
}

function speakWord(word: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.rate = 0.95;
    utter.pitch = 1;
    utter.volume = 1;
    utter.lang = "en-AU";
    window.speechSynthesis.speak(utter);
  } catch {
    /* ignore */
  }
}

function softPing() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const fire = () => {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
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

function phraseFor(kind: OpsAlertKind) {
  return kind === "order" ? "Order" : "Query";
}

/**
 * Loop spoken alert ("Order" / "Query") with a soft ping until stop() is called.
 */
export function startOpsAlertLoop(kind: OpsAlertKind): () => void {
  let stopped = false;
  const word = phraseFor(kind);

  const tick = () => {
    if (stopped) return;
    unlockOpsAlertAudio();
    softPing();
    speakWord(word);
  };

  tick();
  const intervalId = window.setInterval(tick, 2400);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
  };
}

/** @deprecated Prefer startOpsAlertLoop("order") */
export function startNewOrderAlertLoop(): () => void {
  return startOpsAlertLoop("order");
}

/** @deprecated Prefer unlockOpsAlertAudio */
export function unlockOrderAlertAudio() {
  unlockOpsAlertAudio();
}

/** @deprecated */
export function playNewOrderAlertSound() {
  softPing();
  speakWord("Order");
}