/** Spoken ops alerts: loops "Order" or "Inquiry" until stop(). Loud by design for shop-floor attention. */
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
      const warm = new SpeechSynthesisUtterance(" ");
      warm.volume = 1;
      window.speechSynthesis.speak(warm);
      window.speechSynthesis.cancel();
      markUnlocked();
    }
  } catch {
    /* ignore */
  }
}

function pickLoudVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const prefer = [/google us english/i, /microsoft.*english/i, /en-au/i, /en-gb/i, /en-us/i, /^en/i];
  for (const re of prefer) {
    const hit = voices.find((v) => re.test(`${v.name} ${v.lang}`));
    if (hit) return hit;
  }
  return voices[0] ?? null;
}

function speakWord(word: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const voice = pickLoudVoice();
    // Speak twice with a short gap so it cuts through shop noise.
    const say = (text: string, delayMs: number) => {
      window.setTimeout(() => {
        if (!window.speechSynthesis) return;
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 0.85;
        utter.pitch = 1.05;
        utter.volume = 1;
        utter.lang = voice?.lang || "en-AU";
        if (voice) utter.voice = voice;
        window.speechSynthesis.speak(utter);
      }, delayMs);
    };
    say(word, 0);
    say(word, 700);
  } catch {
    /* ignore */
  }
}

/** Loud multi-tone attention beep (square + triangle), near max safe gain. */
function loudPing() {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const fire = () => {
      const t0 = ctx.currentTime;
      const freqs = [880, 1175, 880]; // A5 – D6 – A5
      freqs.forEach((hz, i) => {
        const start = t0 + i * 0.22;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = hz;
        // Peak near 0.85 — much louder than the old soft sine at 0.35
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.85, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.2);
      });
      // Extra low thud under first beep for desk speakers
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = "triangle";
      thud.frequency.value = 220;
      thudGain.gain.setValueAtTime(0.0001, t0);
      thudGain.gain.exponentialRampToValueAtTime(0.7, t0 + 0.02);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      thud.connect(thudGain);
      thudGain.connect(ctx.destination);
      thud.start(t0);
      thud.stop(t0 + 0.28);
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
  return kind === "order" ? "New order" : "New inquiry";
}

/**
 * Loop spoken alert ("New order" / "New inquiry") with a loud ping until stop() is called.
 */
export function startOpsAlertLoop(kind: OpsAlertKind): () => void {
  let stopped = false;
  const word = phraseFor(kind);

  // Chrome loads voices asynchronously — refresh once available.
  try {
    window.speechSynthesis?.addEventListener?.("voiceschanged", () => undefined, { once: true });
  } catch {
    /* ignore */
  }

  const tick = () => {
    if (stopped) return;
    unlockOpsAlertAudio();
    loudPing();
    speakWord(word);
  };

  tick();
  // Faster loop so it stays noticeable on a busy shop floor
  const intervalId = window.setInterval(tick, 2000);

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
  loudPing();
  speakWord("New order");
}