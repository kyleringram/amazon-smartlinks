# Production Deployment And Instagram Test Plan

Use this checklist after the SmartLinks app is pushed to a Git host and deployed to a public HTTPS URL.

## 1. Deploy The App

Recommended simple path:

1. Push this repository to GitHub.
2. In Render, create a new Blueprint from the repository.
3. Let Render use `render.yaml`.
4. Confirm the service URL opens the builder page over HTTPS.

Other hosts are fine if they can run:

```bash
npm start
```

Required production settings:

```text
HOST=0.0.0.0
NODE_ENV=production
```

## 2. Verify The HTTPS Service

Run this from your computer after deployment:

```bash
npm run verify:deploy -- https://your-smartlinks-domain.example "https://www.amazon.com/dp/B08N5WRWNW?tag=yourtag-20"
```

This proves:

- `/healthz` works.
- Android Instagram user agents receive an Amazon app `intent://` URL.
- iOS Instagram user agents receive an automatic Amazon Universal Link attempt page.
- Desktop browsers fall back to the original Amazon URL.
- Preview mode renders without redirecting.

Do not post localhost links on Instagram. Instagram users must receive the public HTTPS domain.

## 3. Configure Amazon Associates

Before posting, add both of these in Amazon Associates Central:

- Your Instagram profile.
- The deployed SmartLinks domain.

Use clear disclosure text near each affiliate link. The app generates:

```text
As an Amazon Associate I earn from qualifying purchases.
```

Keep the destination transparent. The generated path is `/go/amazon?...` so a copied link does not hide that the destination is Amazon.

## 4. Generate A Real Link

1. Open the deployed builder URL.
2. Paste a full canonical Amazon product URL with your tracking tag.
3. Add a short label.
4. Copy the generated `/go/amazon?...` smart link.
5. Copy the disclosure text.
6. Scan the generated QR code on iPhone and Android before posting.
7. If using Beacons, add the generated SmartLinks URL as the Beacons button URL. Do not replace the SmartLinks host with Beacons.

Canonical links are preferred:

```text
https://www.amazon.com/dp/B08N5WRWNW?tag=yourtag-20
```

`a.co` and `amzn.to` links are accepted. The server tries to expand them at click time, but canonical Amazon URLs are still more reliable.

For Beacons-specific setup, see `docs/BEACONS.md`.

## 5. Test From Instagram

Run the tests below with the Amazon Shopping app already installed and logged in.

### iPhone

1. Add the smart link to an Instagram Story, bio, or test post.
2. Tap the link inside Instagram.
3. Confirm SmartLinks automatically attempts to open Amazon.
4. Confirm the Amazon app opens to the product when iOS allows the Universal Link handoff.
5. Return to Instagram and tap the same link again if you need to test the fallback page.
6. If the app did not open automatically, tap `Open in Amazon`.
7. Tap `Continue in browser` and confirm the browser fallback opens the same product page.

### Android

1. Add the smart link to an Instagram Story, bio, or test post.
2. Tap the link inside Instagram.
3. Confirm Android attempts to open the Amazon app.
4. Confirm the Amazon app opens to the product.
5. Temporarily uninstall or disable Amazon Shopping, or test on a phone without the app.
6. Tap the same Instagram link again.
7. Confirm the browser fallback opens the same product page.

## 6. Record Results

Copy `docs/instagram-device-test.template.json` and fill in the result fields.

The goal is not just that the server responds correctly. The real launch gate is:

- Android opens the app when installed.
- Android falls back to browser when not installed.
- iPhone automatically attempts to open the app, then still offers `Open in Amazon` as a manual recovery action.
- iPhone browser fallback reaches the same product.
- Affiliate tracking parameters remain present in every destination URL.
