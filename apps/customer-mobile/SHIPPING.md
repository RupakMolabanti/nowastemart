## Web PWA (iOS Safari / Android Chrome)

Shareable installable web app at **https://www.nowastemart.com/app/**

### For iOS testers

1. Open the link in **Safari** (not Chrome on iOS for best Install experience).
2. Tap **Share** → **Add to Home Screen** → Add.
3. Launch **Inficart** from the home screen icon.

### Rebuild locally

```bash
cd apps/customer-mobile
set EXPO_PUBLIC_API_BASE_URL=https://api.nowastemart.com
set EXPO_WEB_BASE_URL=/app
npm run build:pwa
npm run publish:pwa
```

Then push `apps/www` (or let CI build on push to `apps/customer-mobile/**`).

### Google Sign-In (PWA)

1. Create an OAuth **Web** client in Google Cloud Console.
2. Authorized JavaScript origins: `https://www.nowastemart.com`, `https://gentle-pond-07e796200.7.azurestaticapps.net` (and localhost if needed).
3. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for the customer app build.
4. Add the same client ID to API `Auth:Google:ClientIds` (array) in App Service settings / appsettings.
5. Rebuild the PWA so the Continue with Google button appears.

# Shipping Inficart customer app (internal testing)

Prep for **TestFlight** (iOS) and **Play Internal testing** (Android) via Expo EAS.

## Prerequisites (you create these)

1. **Expo account** — https://expo.dev/signup
2. **Apple Developer Program** ($99/yr) — https://developer.apple.com/programs/
3. **Google Play Console** ($25 one-time) — https://play.google.com/console/signup

Legal URLs (after www deploys):

- Privacy: https://www.nowastemart.com/privacy.html
- Terms: https://www.nowastemart.com/terms.html
- Account deletion (web): https://www.nowastemart.com/delete-account.html

Use the `www.` host in Play Console / App Store Connect. Short paths `/privacy`, `/terms`, and `/delete-account` redirect to the `.html` pages.

App IDs (already set in `app.config.js`):

- iOS bundle ID: `com.nowastemart.customer`
- Android package: `com.nowastemart.customer`
- Deep link scheme: `nowastemart` (Stripe return URLs)

## One-time EAS setup (after accounts exist)

From this folder:

```bash
cd apps/customer-mobile
npx eas-cli login
npx eas-cli init
```

`eas init` writes `extra.eas.projectId` into the Expo project. Commit that change.

Confirm production API is baked into builds (already in `eas.json`):

- `EXPO_PUBLIC_API_BASE_URL=https://api.nowastemart.com`

Local Expo Go also uses production API via `.env` / `.env.example` (`https://api.nowastemart.com`). Neon is retired.

## Build for internal testing

```bash
# Both platforms (recommended)
npm run eas:build:preview

# Or one at a time
npm run eas:build:preview:ios
npm run eas:build:preview:android
```

Profiles:

| Profile       | Use                                    |
|---------------|----------------------------------------|
| `preview`     | TestFlight + Play Internal (store AAB) |
| `production`  | Public store release later             |
| `development` | Dev client + production API            |

## iOS to TestFlight

1. In App Store Connect (https://appstoreconnect.apple.com), create app **Inficart** with bundle ID `com.nowastemart.customer`.
2. Set Privacy Policy URL: `https://www.nowastemart.com/privacy.html`.
3. For Play Data Safety, set account deletion URL: `https://www.nowastemart.com/delete-account.html`.
4. Submit the EAS iOS build:

```bash
npx eas-cli submit --profile preview --platform ios
```

5. In TestFlight, add internal testers (App Store Connect users) and share the invite.
6. First submit may need export compliance answers (usually no encryption beyond HTTPS).

## Android to Play Internal testing

1. In Play Console (https://play.google.com/console), create app **Inficart** with package `com.nowastemart.customer`.
2. Complete required store listing basics (short description, icon, privacy policy URL `https://www.nowastemart.com/privacy.html`, and Data Safety account-deletion URL `https://www.nowastemart.com/delete-account.html`).
3. Open **Testing → Internal testing**, create a release, upload the AAB from EAS (or):

```bash
npx eas-cli submit --profile preview --platform android
```

4. Add tester emails / Google Group and share the opt-in link.

## Before inviting testers — API checklist

- [ ] `https://api.nowastemart.com` is healthy
- [ ] Stripe `SecretKey` + `WebhookSecret` set in Azure
- [ ] Stripe webhook receives events; mobile return scheme is `nowastemart`
- [ ] Privacy + Terms + Delete-account pages load on www.nowastemart.com
- [ ] In-app Account / Help show Privacy and Terms links
- [ ] Register requires Privacy + Terms acceptance

## Version bumps

- Marketing version: `version` in `app.config.js` (e.g. `1.0.0` to `1.0.1`)
- iOS: increment `ios.buildNumber` (string) every upload
- Android: increment `android.versionCode` (integer) every upload

Or rely on EAS `appVersionSource: "remote"` once the project is linked and remote versions are configured.

## After public launch (later)

Set in `apps/www/config.js`:

```js
appStoreUrl: "https://apps.apple.com/...",
playStoreUrl: "https://play.google.com/store/apps/...",
```

Leave empty until listings are live (site shows Coming soon).

## Out of scope for first internal build

- Public App Store / Play review screenshots polish
- GitHub Actions EAS CI
- Production push credentials (required for real device notifications):
  1. Firebase project → add Android app `com.nowastemart.customer` → download `google-services.json` into `apps/customer-mobile/`
  2. `eas credentials -p android` → upload FCM V1 service-account key from Firebase
  3. `eas credentials -p ios` → confirm APNs key is attached
  4. Rebuild store/APK (OTA is not enough — native FCM must be in the binary)