// Off-host guard template. The parent copies it to <output-dir>/guard.js (the primary environment's hosts) and,
// with a second URL, to <output-dir>/guard-parity.js (both environments' hosts), filling in:
//   ALLOWED: hosts without scheme. For a local target give the port too ('localhost:3000', '127.0.0.1:5173',
//            '[::1]:8080'), so navigations and writes to other services on the machine are blocked; a bare name
//            ('staging.app.com', or a local host on its default port) allows every port. List both localhost and
//            127.0.0.1 if the app uses both. Add any API host the user approved as a test backend;
//   BLOCKED: analytics, ads and error-tracking domains from Phase 1 (subdomains match too; 'host:port' also works).
// Every session runs `open` with NO URL, then this file, then `goto`, and runs it again after any later `open`:
//   playwright-cli -s=<session> run-code --filename=<that file>
// One browser-wide network check sees every request from every tab, popup, iframe (sandboxed ones included) and
// worker, also while a tab is closing. It blocks:
// - top-level navigations to a host outside ALLOWED, including any redirect hop;
// - writes (anything but GET, HEAD, OPTIONS) to a host outside ALLOWED, including writes that an allowed host
//   redirects elsewhere (307/308, and 301/302 for methods other than POST);
// - every request (redirect hops included) to a BLOCKED domain, and WebSockets from pages to other hosts;
// - writes from another site's iframe, even to the app host: fetch, XHR and beacons from inside it, and form posts it
//   sends to a new tab or the top window (by their Origin header).
// Third-party assets and iframes from other hosts still load (GET only). If a tab still lands on another host (a
// speculative prefetch the page asked for), a watchdog sends it to the blank local page at once.
// The browser fetches every page itself, so throttling, offline mode, cookies and one-shot pages work normally.
// It ends by moving the blank tab to an empty local page (/__ux_guard_warm__, never sent to the server).
// ponytail: known limits:
// - Playwright routing turns off the HTTP cache, so every full page load is a cold load (see the lens prompt);
// - Chrome sends some requests itself, out of this check's sight: speculation-rules prefetch (a GET, which can reach
//   a BLOCKED host before the watchdog acts), WebRTC (STUN/TURN), and WebSockets opened from workers or from
//   sandboxed srcdoc iframes; service and shared workers are switched off;
// - routed request bodies are slower (a 20 MB upload takes about 4x as long), so upload times aren't measured;
// - a popup a script opens blank and writes itself (window.open('') then document.write, e.g. a print view) may not
//   load its stylesheets and images; never report that as an app finding;
// - an app that sends Referrer-Policy: no-referrer can't submit its own classic forms while another site's iframe, a
//   data: frame or a blank popup is open: their posts look the same, so all are blocked;
// - it needs a normal (not --persistent / --profile) browser, and stops with an error otherwise.
async page => {
  const ALLOWED = [], BLOCKED = []; // the parent fills both lists; an empty ALLOWED stops the guard
  const norm = s => String(s).trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  ALLOWED.splice(0, ALLOWED.length, ...ALLOWED.map(norm)); BLOCKED.splice(0, BLOCKED.length, ...BLOCKED.map(norm));
  if (!ALLOWED.length) throw new Error('ux-audit guard: ALLOWED is empty; the parent must fill in the app hosts');
  const ctx = page.context();
  const host = u => { try { return new URL(u).hostname.replace(/\.$/, '').toLowerCase(); } catch { return ''; } };
  const allow = u => { try { const x = new URL(u), h = x.hostname.replace(/\.$/, '').toLowerCase(); return ALLOWED.includes(h) || ALLOWED.includes(x.port ? h + ':' + x.port : h); } catch { return false; } };
  const blocked = u => { try { const x = new URL(u), h = x.hostname.replace(/\.$/, '').toLowerCase(); return BLOCKED.some(b => h === b || h.endsWith('.' + b) || (x.port && h + ':' + x.port === b)); } catch { return false; } };
  const SAFE = ['GET', 'HEAD', 'OPTIONS'];
  const WARM = '/__ux_guard_warm__';
  const browser = ctx.browser();
  if (!browser) throw new Error('ux-audit guard: no browser object (persistent profile?), so requests are unchecked');
  const b = await browser.newBrowserCDPSession();
  // The address a frame acts for. about:blank and srcdoc frames act for the nearest ancestor with an address, and a
  // blob: frame for the site inside its address. A data: frame acts for no site: a hostile frame can redirect to one.
  const owner = f => { while (!/^(https?|blob|data):/.test(f.url()) && f.parentFrame()) f = f.parentFrame(); return f.url().replace(/^blob:/, ''); };
  const foreignFrame = () => ctx.pages().some(p => p.frames().some(f => !allow(owner(f))));
  const tabs = new Set(); // a tab's main frame id is its target id
  b.on('Target.targetCreated', ({ targetInfo: t }) => { if (t.type === 'page') tabs.add(t.targetId); });
  b.on('Fetch.requestPaused', e => {
    const fail = () => b.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    const go = () => b.send('Fetch.continueRequest', { requestId: e.requestId }).catch(() => {});
    const m = e.request.hasPostData && SAFE.includes(e.request.method) ? 'BODY' : e.request.method, mainNav = e.resourceType === 'Document' && tabs.has(e.frameId);
    if (e.responseStatusCode === undefined && !e.responseErrorReason) { // request stage
      if (blocked(e.request.url) || ((mainNav || !SAFE.includes(m)) && !allow(e.request.url))) return fail();
      // A form another site's iframe posts to a new tab or the top window: no parent frame, but its Origin is foreign
      // or "null". Under Referrer-Policy: no-referrer the app's own posts say "null" too, so those pass only while every
      // open tab and frame is the app's.
      const origin = Object.entries(e.request.headers || {}).find(([k]) => k.toLowerCase() === 'origin');
      if (!SAFE.includes(m) && origin && (origin[1] === 'null' ? mainNav && (e.request.referrerPolicy !== 'no-referrer' || foreignFrame()) : !allow(origin[1]))) return fail();
      return go();
    }
    const s = e.responseStatusCode, loc = (e.responseHeaders || []).find(h => h.name.toLowerCase() === 'location');
    if (!loc || s < 300 || s >= 400) return go();
    let to = ''; try { to = new URL(loc.value, e.request.url).href; } catch {} // malformed: never allowed
    const keepsBody = !SAFE.includes(m) && ([307, 308].includes(s) || ([301, 302].includes(s) && m !== 'POST'));
    return blocked(to) || (!allow(to) && (mainNav || keepsBody)) ? fail() : go();
  });
  await b.send('Target.setDiscoverTargets', { discover: true }); // reports the tabs already open, then new ones
  await b.send('Fetch.enable', { patterns: [{ requestStage: 'Request' }, { requestStage: 'Response' }] });
  // Service and shared workers are removed, so apps run as if the browser had no support for them (Workbox and
  // MSW included); register() also rejects if removal fails.
  await ctx.addInitScript(() => {
    const C = globalThis.ServiceWorkerContainer; if (C) C.prototype.register = () => Promise.reject(new DOMException('service workers are off during the ux-audit', 'SecurityError'));
    try { delete Navigator.prototype.serviceWorker; } catch {}
    try { delete globalThis.SharedWorker; } catch {}
    // WebSocketStream and WebTransport open connections no network check sees: remove them (WebSocket stays, routed).
    try { delete globalThis.WebSocketStream; } catch {}
    try { delete globalThis.WebTransport; } catch {}
    if (globalThis.SharedWorker) globalThis.SharedWorker = function () { throw new DOMException('shared workers are off during the ux-audit', 'SecurityError'); };
  });
  await ctx.routeWebSocket(u => !allow(u.href) || blocked(u.href), ws => ws.close());
  // Watchdog: a tab that lands on another host anyway (served from a speculative prefetch) goes to the blank page.
  const warm = `https://${ALLOWED[0]}${WARM}`;
  const watch = p => { if (p.__uxGuard) return; p.__uxGuard = true; p.on('framenavigated', f => { if (!f.parentFrame() && /^https?:/.test(f.url()) && !allow(f.url())) p.goto(warm).catch(() => {}); }); };
  ctx.pages().forEach(watch); ctx.on('page', watch);
  const handle = async route => {
    const q = route.request();
    if (allow(q.url()) && new URL(q.url()).pathname === WARM) return route.fulfill({ contentType: 'text/html', body: '<title>blank</title>' });
    let frame = null; try { frame = q.frame(); } catch {} // a brand-new popup has no frame yet
    // Another site's iframe may not write at all, even to the app host (cross-site writes with the user's cookies).
    if (!SAFE.includes(q.method()) && frame && frame.parentFrame() && !allow(owner(frame))) return route.abort('blockedbyclient');
    return route.continue();
  };
  await ctx.route(() => true, route => handle(route).catch(() => route.abort('blockedbyclient').catch(() => {})));
  // The session's own tab leaves about:blank now, so the lens prompt can see the guard ran.
  if (page.url() === 'about:blank') await page.goto(warm).catch(() => {});
}
