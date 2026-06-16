import {
  buildBrowserFallbackUrl,
  detectPlatform,
  getPrimaryOpenUrl,
  makeSmartLink,
  parseSmartLinkParams,
  summarizeDestination
} from '/src/smartlink.js';
import { makeQrSvg } from '/src/qr.js';

const builderView = document.querySelector('#builder-view');
const redirectView = document.querySelector('#redirect-view');
const form = document.querySelector('#smartlink-form');
const amazonUrlInput = document.querySelector('#amazon-url');
const titleInput = document.querySelector('#link-title');
const formError = document.querySelector('#form-error');
const emptyState = document.querySelector('#empty-state');
const resultState = document.querySelector('#result-state');
const output = document.querySelector('#smart-link-output');
const disclosureOutput = document.querySelector('#disclosure-output');
const qrCode = document.querySelector('#qr-code');
const qrLocalWarning = document.querySelector('#qr-local-warning');
const copyButton = document.querySelector('#copy-link');
const previewLink = document.querySelector('#preview-link');
const openLiveLink = document.querySelector('#open-live-link');
const destinationHost = document.querySelector('#destination-host');
const redirectTitle = document.querySelector('#redirect-title');
const redirectCopy = document.querySelector('#redirect-copy');
const redirectDestination = document.querySelector('#redirect-destination');
const shortenerWarning = document.querySelector('#shortener-warning');
const openAppLink = document.querySelector('#open-app-link');
const browserFallbackLink = document.querySelector('#browser-fallback-link');

const params = new URLSearchParams(window.location.search);
const hasSmartTarget = params.has('u') || params.has('url');

if (hasSmartTarget) {
  showRedirect();
} else {
  showBuilder();
}

function showBuilder() {
  builderView.hidden = false;
  redirectView.hidden = true;
  amazonUrlInput.focus({ preventScroll: true });
}

function showRedirect() {
  let smartLink;

  try {
    smartLink = parseSmartLinkParams(params);
  } catch (error) {
    builderView.hidden = false;
    redirectView.hidden = true;
    showError(error.message);
    return;
  }

  const { destination, title, preview } = smartLink;
  const summary = summarizeDestination(destination);
  const primaryOpenUrl = getPrimaryOpenUrl(destination, navigator.userAgent);
  const destinationLabel = `${summary.host}${summary.path}`;

  builderView.hidden = true;
  redirectView.hidden = false;
  document.title = `${title} | Amazon SmartLinks`;
  redirectTitle.textContent = preview ? 'Preview Amazon link' : 'Opening Amazon';
  redirectCopy.textContent = preview
    ? 'This preview does not auto-open the destination.'
    : 'Taking you to the Amazon app. If that fails, use the browser fallback.';
  redirectDestination.textContent = destinationLabel;
  shortenerWarning.hidden = !summary.shortener;
  openAppLink.href = primaryOpenUrl;
  browserFallbackLink.href = buildBrowserFallbackUrl(destination);

  openAppLink.addEventListener('click', () => {
    scheduleBrowserFallback(buildBrowserFallbackUrl(destination));
  });

  if (!preview) {
    attemptOpen(primaryOpenUrl, buildBrowserFallbackUrl(destination));
  }
}

form?.addEventListener('submit', (event) => {
  event.preventDefault();
  hideError();

  try {
    const baseUrl = new URL('/go/amazon', window.location.origin).href;
    const title = titleInput.value.trim();
    const smartLink = makeSmartLink({
      targetUrl: amazonUrlInput.value,
      baseUrl,
      title
    });
    const previewUrl = makeSmartLink({
      targetUrl: amazonUrlInput.value,
      baseUrl,
      title,
      preview: true
    });
    const destination = parseSmartLinkParams(new URL(smartLink).searchParams).destination;
    const summary = summarizeDestination(destination);

    output.value = smartLink;
    previewLink.href = previewUrl;
    openLiveLink.href = smartLink;
    destinationHost.textContent = `${summary.host}${summary.path}`;
    disclosureOutput.value = makeDisclosureText(title);
    renderQrCode(smartLink);
    qrLocalWarning.hidden = !isLocalOrigin(window.location.hostname);
    emptyState.hidden = true;
    resultState.hidden = false;
    copyButton.textContent = 'Copy';
  } catch (error) {
    showError(error.message);
  }
});

copyButton?.addEventListener('click', async () => {
  if (!output.value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(output.value);
    copyButton.textContent = 'Copied';
  } catch {
    output.select();
    document.execCommand('copy');
    copyButton.textContent = 'Copied';
  }
});

function attemptOpen(primaryOpenUrl, fallbackUrl) {
  const platform = detectPlatform(navigator.userAgent);

  window.location.href = primaryOpenUrl;

  if (platform === 'android') {
    scheduleBrowserFallback(fallbackUrl);
  }
}

function scheduleBrowserFallback(fallbackUrl) {
  window.setTimeout(() => {
    if (document.visibilityState === 'visible') {
      window.location.href = fallbackUrl;
    }
  }, 1800);
}

function showError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function hideError() {
  formError.textContent = '';
  formError.hidden = true;
}

function makeDisclosureText(title) {
  const label = title ? `${title}: ` : '';

  return `${label}As an Amazon Associate I earn from qualifying purchases.`;
}

function renderQrCode(smartLink) {
  try {
    qrCode.innerHTML = makeQrSvg(smartLink, { scale: 3, quiet: 4 });
  } catch (error) {
    qrCode.textContent = error.message;
  }
}

function isLocalOrigin(hostname) {
  return ['localhost', '127.0.0.1', '::1'].includes(hostname);
}
