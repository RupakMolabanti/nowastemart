import { AppState } from "react-native";

type Listener = () => void;

const listeners = new Set<Listener>();
let generation = 0;
let subscribed = false;

function ensureAppStateHook() {
  if (subscribed) return;
  subscribed = true;
  AppState.addEventListener("change", (state) => {
    if (state !== "active") return;
    bumpImageRecovery();
  });
}

/** Bump so ProductImage retries instead of staying on a permanent failed placeholder. */
export function bumpImageRecovery() {
  generation += 1;
  listeners.forEach((l) => l());
}

export function getImageRecoveryGeneration() {
  return generation;
}

export function subscribeImageRecovery(listener: Listener) {
  ensureAppStateHook();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
