// Räumt die alte Version vom Gerät: Zwischenspeicher, alter Service Worker, gespeicherte Seiten.
(async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
  } catch (e) {}
  try {
    if (self.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch (e) {}
  try { indexedDB.deleteDatabase('dss'); } catch (e) {}
})();
