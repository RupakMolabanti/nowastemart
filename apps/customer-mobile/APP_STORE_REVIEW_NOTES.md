# App Review Notes (InfiCart 1.0 build 11)

Paste into App Store Connect, App Review Information, Notes.

Sign-in is optional for browsing. Reviewers can open the app and browse home, deals, categories, stores, and product details without creating an account.

Sign in with Apple is on the Sign in and Create account screens (iPhone/iPad). Google Sign-In is also available.

Demo account (for cart, checkout, orders, and account):
- Username: rupakmolabanti18@gmail.com
- Password: enter the shopper password for this account in App Store Connect (do not store it in git).

Apple Pay: After signing in, add an item, open checkout, place the order, then choose card payment. Apple Pay appears on the native Stripe payment sheet when the device supports it (iPhone with Wallet / cards set up). On iPad Air without a usable Apple Pay setup it may not show — use a card to continue without completing payment. You do not need to finish a payment for review.

## Resolution Center reply (summary)

We addressed the three issues from the previous review of 1.0 (10):

1. Guideline 4.8 — Sign in with Apple is available on the Sign in and Create account screens alongside Google.
2. Guideline 5.1.1(v) — Guests can browse products without registering; sign-in is only required for cart, checkout, orders, account, enquire, and notify-me.
3. Guideline 2.1 — Apple Pay is offered on the card payment sheet after checkout when Wallet supports it. On devices without Apple Pay configured, reviewers can use a card and need not complete payment.

Please review build 1.0.0 (11).