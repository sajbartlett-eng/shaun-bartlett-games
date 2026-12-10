// Registers the service worker (production only) and offers "Update now" when a new version is waiting.

function banner(reg: ServiceWorkerRegistration) {
  if (document.getElementById('update-banner')) return;
  const el = document.createElement('div');
  el.id = 'update-banner';
  el.innerHTML = '<span>A new version is ready.</span><button type="button" class="primary">Update now</button>';
  el.querySelector('button')!.addEventListener('click', () => {
    el.querySelector('button')!.textContent = 'Updating';
    reg.waiting?.postMessage('SKIP_WAITING');
  });
  document.body.appendChild(el);
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  const url = new URL('sw.js', document.baseURI);
  navigator.serviceWorker.register(url, { scope: new URL('./', url).href, updateViaCache: 'none' }).then((reg) => {
    const watch = () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) banner(reg); });
    };
    if (reg.waiting && navigator.serviceWorker.controller) banner(reg);
    reg.addEventListener('updatefound', watch);
    const check = () => { void reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.setInterval(check, 60 * 60 * 1000);
    check();
  }).catch(() => { /* offline support is a bonus, the app still runs without it */ });
}
