// Registers the offline service worker (public/sw.js) in production builds only,
// so `npm run dev` is never intercepted by a cached shell.
// URLs resolve against the document, so the build works from any subpath.

async function register(): Promise<void> {
  const swUrl = new URL('sw.js', document.baseURI).href;
  const registration = await navigator.serviceWorker.register(swUrl);
  await navigator.serviceWorker.ready;

  // Hand the worker everything this page already fetched from its scope,
  // including chunks loaded before the worker was in control.
  const urls = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(registration.scope));
  registration.active?.postMessage({ type: 'cache-urls', urls });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    register().catch((error: unknown) => {
      console.warn('Service worker registration failed', error);
    });
  });
}
