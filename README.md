# Amazon SmartLinks

A small no-dependency Node app for creating Amazon affiliate smart links for Instagram.

The generated link points to this app's `/go/amazon` endpoint. When a shopper opens it:

- Android receives an `intent://` URL targeted at the Amazon Shopping app with the original Amazon URL as `browser_fallback_url`.
- iOS receives a page that automatically attempts the Amazon HTTPS Universal Link, with manual app-open and browser fallback buttons if iOS or Instagram blocks the handoff.
- Desktop and unsupported browsers receive the original Amazon HTTPS URL.

The original Amazon URL is preserved, including affiliate tags and other query parameters.

This is not just a unique URL generator. Each generated URL points to this hosted SmartLinks app, which decides what to do for Android, iPhone, desktop, and fallback traffic at click time.

## Run Locally

```bash
npm test
npm start
```

Then open:

```text
http://127.0.0.1:4173
```

## Posting Flow

1. Paste the full Amazon product or affiliate URL.
2. Add a short label.
3. Copy the generated smart link.
4. Copy the generated disclosure text or use your own clear Amazon Associates disclosure.
5. Scan the generated QR code with an iPhone and Android phone to test the link before posting.
6. Deploy this app to a public HTTPS host and post that generated `/go/amazon?...` URL on Instagram.

If you already use Beacons, keep your Beacons page as the link-in-bio hub and add the generated SmartLinks URL as a Beacons button. See `docs/BEACONS.md`.

Use canonical Amazon product links when possible, for example:

```text
https://www.amazon.com/dp/B08N5WRWNW?tag=yourtag-20
```

Short links such as `a.co` and `amzn.to` are accepted. At click time, the server tries to expand them to their canonical Amazon marketplace URL before opening the app. Canonical Amazon URLs are still the most reliable option because Amazon publishes app-link associations for Amazon marketplace domains.

Add both your Instagram profile and the deployed SmartLinks domain to your Amazon Associates account's approved sites/apps list before posting.

Keep the destination clear wherever you share the link. Amazon's current policies allow Special Links on social networks, but prohibit using redirecting links, shortened links, or buttons in a way that makes it unclear that the link goes to an Amazon Site.

## Deployment Notes

This app uses only built-in Node modules. Any Node host that supports `node server.js` and a `PORT` environment variable should work. A `Dockerfile` is included for container hosts.

The public smart link must be served over HTTPS before posting it on Instagram. Local `http://127.0.0.1:4173` links are only for testing.

Use the full production checklist in `docs/DEPLOYMENT.md` before posting a link publicly.
Use `docs/BEACONS.md` if your Instagram bio already points to a Beacons page.

Simple deployment options:

- Render: push this repo to GitHub, create a new Blueprint from the repo, and use the included `render.yaml`.
- Any Procfile host: use the included `Procfile` with `web: npm start`.
- Any container host: build and run the included `Dockerfile`.

If your host requires an explicit bind address, set:

```text
HOST=0.0.0.0
```

## Verify A Deployment

After deployment, run:

```bash
npm run verify:deploy -- https://your-smartlinks-domain.example "https://www.amazon.com/dp/B08N5WRWNW?tag=yourtag-20"
```

The verifier checks:

- `/healthz` is reachable.
- Android Instagram traffic receives an Amazon Shopping app `intent://` URL with browser fallback.
- iOS Instagram traffic receives an automatic Amazon Universal Link attempt page.
- Desktop traffic falls back to the original Amazon URL.
- Preview mode renders without redirecting.

The builder also renders a QR code for each generated smart link. Use it for quick real-device checks after deployment.

## Platform Limits

No third-party website can guarantee that Instagram will always open another app. Instagram, iOS, Android, and the user's browser decide whether an external app launch is allowed.

This app uses the strongest web-compatible path available:

- Android: Chrome-supported intent URLs with encoded browser fallback.
- iOS: an automatic Amazon HTTPS Universal Link attempt, with manual app-open and browser fallback buttons.
- Preview mode: add `preview=1` to a generated link to inspect the target without redirecting.

## Reference Sources

- Amazon Android app association: `https://www.amazon.com/.well-known/assetlinks.json`
- Amazon iOS app association: `https://www.amazon.com/.well-known/apple-app-site-association`
- Chrome Android intent fallback behavior: `https://developer.chrome.com/docs/android/intents`
- Amazon Associates Program Policies: `https://affiliate-program.amazon.com/help/operating/policies`
