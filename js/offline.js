// Registers the service worker, so the games keep working when the internet drops.
// updateViaCache: 'none' makes the browser revalidate /sw.js on every check,
// and update() runs on each page load, on tab focus and every 30 minutes, so
// returning users get each new release without waiting for the daily check.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
      let last = 0;
      const check = (force) => {
        const now = Date.now();
        if (!force && now - last < 10 * 60 * 1000) return;
        last = now;
        reg.update().catch(() => {});
      };
      check(true);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check(false);
      });
      window.addEventListener('online', () => check(false));
      setInterval(() => check(false), 30 * 60 * 1000);
    }).catch(() => {});
  });
}
