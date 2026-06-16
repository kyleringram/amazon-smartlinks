# Using SmartLinks With Beacons

Beacons helps as the public link-in-bio page. It should not replace the SmartLinks host.

The production flow is:

```text
Instagram -> Beacons page -> SmartLinks URL -> Amazon app or browser fallback
```

## What The Smart Link Is

The generated `/go/amazon?...` URL is not just a unique URL or a normal short link.

It is a hosted redirect endpoint that:

- preserves the original Amazon affiliate URL and tracking tag,
- detects Android, iPhone, and desktop traffic,
- opens Android through an Amazon Shopping app `intent://` link,
- automatically attempts Amazon's iPhone Universal Link and keeps manual app-open and browser fallback buttons,
- falls back to the Amazon browser URL if the app path fails,
- tries to expand `a.co` and `amzn.to` links to canonical Amazon URLs before opening the app.

The unique-looking `u=...` value is just the encoded Amazon destination. It lets one hosted endpoint handle many product links safely.

## What Beacons Does

Use Beacons to publish the smart link as a button or link on your existing page.

Example button:

```text
Title: Open my Amazon find
URL: https://your-smartlinks-domain.example/go/amazon?u=...
```

Use a title that makes the Amazon destination clear, such as:

```text
Amazon: Kitchen Organizer
Amazon: Outfit Links
Shop This On Amazon
```

Do not paste the raw Amazon affiliate URL into Beacons if the goal is app-first behavior. Paste the generated SmartLinks URL.

## What Still Needs Separate Hosting

The SmartLinks app still needs its own public HTTPS host because Beacons link buttons only send visitors to URLs. The Android intent, iPhone Universal Link attempt, short-link expansion, and fallback behavior are implemented by this app's server.

Recommended host:

- Render using `render.yaml`.

Other workable hosts:

- Any Node host that runs `npm start`.
- Any container host that runs the included `Dockerfile`.
- Any Procfile host that supports `web: npm start`.

## Setup Steps

1. Deploy SmartLinks to a public HTTPS domain.
2. Run:

   ```bash
   npm run verify:deploy -- https://your-smartlinks-domain.example "https://www.amazon.com/dp/B08N5WRWNW?tag=yourtag-20"
   ```

3. Open the deployed SmartLinks builder.
4. Paste your Amazon product URL.
5. Copy the generated `/go/amazon?...` URL.
6. Add a Beacons link button that points to that SmartLinks URL.
7. Add the Amazon disclosure near the link or in the Beacons button text/description.
8. Test from Instagram on real iPhone and Android devices.

## Amazon Associates Notes

Add both of these to your Amazon Associates approved sites/apps:

- your Instagram profile,
- your deployed SmartLinks domain.

Keep the Amazon destination clear. The SmartLinks path includes `/amazon`, and your Beacons button text should also make clear that the user is going to Amazon.
