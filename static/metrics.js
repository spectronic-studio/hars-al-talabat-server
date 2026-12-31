/* قياس أداء خفيف ومجهول (LCP/CLS/INP/TTFB) بلا أي بيانات شخصية */
(() => {
  if (!('PerformanceObserver' in window)) return;
  const sent = new Set();
  function send(metric, value) {
    if (sent.has(metric) || !Number.isFinite(value) || value < 0) return;
    sent.add(metric);
    const body = JSON.stringify({ metric, value, path: location.pathname });
    try { navigator.sendBeacon('/api/metrics/cwv', new Blob([body], { type: 'application/json' })); }
    catch (_) { fetch('/api/metrics/cwv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); }
  }
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav && nav.responseStart > 0) send('TTFB', nav.responseStart);
  } catch (_) {}
  try {
    new PerformanceObserver(l => { for (const e of l.getEntries()) send('LCP', e.startTime); })
      .observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => {
      let cls = 0;
      for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value;
      if (cls > 0) send('CLS', cls);
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) send('INP', e.duration); })
      .observe({ type: 'event', buffered: true, durationThreshold: 16 });
  } catch (_) {}
})();
