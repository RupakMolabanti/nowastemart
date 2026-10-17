import { loadStripe } from "@stripe/stripe-js";

let startedFor: string | null = null;

/** Start Stripe.js before the pay screen so the card form is not waiting on the script. */
export function preloadStripe(publishableKey: string) {
  const key = publishableKey.trim();
  if (!key || startedFor === key) return;
  startedFor = key;
  void loadStripe(key);
}
