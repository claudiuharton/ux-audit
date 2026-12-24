// Off-host guard template. The parent copies it to <output-dir>/guard.js (the primary environment's hosts) and,
// with a second URL, to <output-dir>/guard-parity.js (both environments' hosts), filling in:
//   ALLOWED: hosts without scheme. For a local target give the port too ('localhost:3000', '127.0.0.1:5173',
//            '[::1]:8080', and 'myapp.test:80' or ':443' on a default port), so navigations and writes to other
//            services on the machine are blocked; a bare name ('staging.app.com') allows every port. List both
//            localhost and 127.0.0.1 if the app uses both. Add any API host the user approved as a test backend;
//   BLOCKED: analytics, ads and error-tracking domains from Phase 1 (subdomains match too; 'host:port' and 'host:port/path'
//            also work);
//   WRITES:  build-prompts.cjs sets it from the run's "writes". false also blocks every PUT, PATCH and DELETE to the app.
// Every session runs `open` with NO URL, then this file, then `goto`, and runs it again after any later `open`:
//   playwright-cli -s=<session> run-code --filename=<that file>
// One browser-wide network check sees every request from every tab, popup, iframe (sandboxed ones included) and
// worker, also while a tab is closing. It blocks:
// - top-level navigations to a host outside ALLOWED, including any redirect hop;
// - writes (anything but GET, HEAD, OPTIONS) to a host outside ALLOWED, including writes that an allowed host
//   redirects elsewhere (307/308, and 301/302 for methods other than POST);
// - every request (redirect hops included) to a BLOCKED domain, and WebSockets from pages to other hosts;
// - writes from another site's iframe, even to the app host, whatever tab or frame it sends them from (by the
//   iframe's address and their Origin header).
// Third-party assets and iframes from other hosts still load (GET only). If a tab still lands on another host (a
// speculative prefetch the page asked for), a watchdog sends it to the blank local page at once.
// The browser fetches every page itself, so throttling, offline mode, cookies and one-shot pages work normally.
// It ends by moving the blank tab to an empty local page (/__ux_guard_warm__, never sent to the server).
// shortcut: known limits, until Chrome shows these to the check below:
// - Chrome sends some requests itself, out of its sight: speculation-rules prefetch (a GET, which can reach a BLOCKED
//   host before the watchdog acts), browser reports (Reporting-Endpoints, Report-To and NEL headers, also to a BLOCKED
//   host), WebRTC (STUN/TURN), WebSockets opened from workers or sandboxed srcdoc iframes, and WebSocketStream and
//   WebTransport in workers, and what is left of its sign-in API (FedCM). A hostile page script can also reopen its own
//   blocked WebSocket;
// - a GET can write too: put sign-up forms that use JSONP (list-manage.com/subscribe/post-json) in BLOCKED;
// - service and shared workers, the computer's Share menu, new passkeys, the camera, microphone, screen capture and Bluetooth are switched off;
// - an app that saves with POST or over a WebSocket can still save when WRITES is false: either may as well be a search;
// - a mailto: address that a script puts into an iframe or an empty popup, or a form with target=_blank, still opens the
//   mail program;
// - another site's sandboxed iframe can still write while the app loads its own page in that iframe's place, and a frame
//   inside it as the page closes;
// - large uploads take longer (20 MB: about 3x), so upload times aren't measured;
// - an app that sends Referrer-Policy: no-referrer can't submit its own classic forms while another site's iframe, a
//   data: frame or a blank popup is open, or after Back on a page with an iframe: their posts look the same, so all are
//   blocked;
// - it needs a fresh browser. On a saved profile or an attached browser, which hold the user's own logins, it stops with
//   an error.
async page => {
  const ALLOWED = [], BLOCKED = []; // an empty ALLOWED stops the guard
  const WRITES = false;
  const norm = s => String(s).trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  ALLOWED.splice(0, ALLOWED.length, ...ALLOWED.map(norm)); BLOCKED.splice(0, BLOCKED.length, ...BLOCKED.map(b => norm(b).replace(/^\*?\./, '') + (String(b).trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').match(/\/[^?#]*[^/?#]/) || [''])[0]));
  if (!ALLOWED.length) throw new Error('ux-audit guard: ALLOWED is empty; the parent must fill in the app hosts');
  const ctx = page.context();
  const host = u => { try { return new URL(u).hostname.replace(/\.$/, '').toLowerCase(); } catch { return ''; } };
  const allow = u => { try { const x = new URL(u), h = x.hostname.replace(/\.$/, '').toLowerCase(); return ALLOWED.includes(h) || ALLOWED.includes(h + ':' + (x.port || (/^(https|wss):$/.test(x.protocol) ? 443 : 80))); } catch { return false; } };
  const blocked = u => { try { const x = new URL(u), h = x.hostname.replace(/\.$/, '').toLowerCase(); return BLOCKED.some(e => { const [b, ...p] = e.split('/'), path = '/' + p.join('/'); return (h === b || h.endsWith('.' + b) || h + ':' + (x.port || (/^(https|wss):$/.test(x.protocol) ? 443 : 80)) === b) && (!p.length || x.pathname === path || x.pathname.startsWith(path + '/')); }); } catch { return false; } };
  const SAFE = ['GET', 'HEAD', 'OPTIONS'];
  const WARM = '/__ux_guard_warm__';
  const browser = ctx.browser();
  if (!browser) throw new Error('ux-audit guard: no browser object (persistent profile?), so requests are unchecked');
  const b = await browser.newBrowserCDPSession();
  const { targetInfo } = await (await ctx.newCDPSession(page)).send('Target.getTargetInfo');
  if (!(await b.send('Target.getBrowserContexts')).browserContextIds.includes(targetInfo.browserContextId)) throw new Error('ux-audit guard: this is a saved profile or an attached browser, not a fresh one: check .playwright/cli.config.json and PLAYWRIGHT_MCP_* variables');
  // The address a frame acts for. about:blank and srcdoc frames act for the nearest ancestor with an address, and a
  // blob: frame for the site inside its address. A data: frame acts for no site: a hostile frame can redirect to one.
  const owner = f => { while (!/^(https?|blob|data):/.test(f.url()) && f.parentFrame()) f = f.parentFrame(); return f.url().replace(/^blob:/, ''); };
  const tabs = new Set(), frames = new Map(); // a tab's main frame id is its target id
  const offHost = u => /^(https?|blob|data):/.test(u) && !allow(u.replace(/^blob:/, ''));
  // Chrome names a sandboxed or cross-site iframe before that frame can send anything, also when Back restores its page,
  // and says when it closes. On a busy computer its address comes later: until then `next`, the document it last asked
  // for, counts too. A blank frame still acts for the other site it showed before, which may have emptied it. Workers act
  // for their frame.
  const put = (id, f) => { const was = frames.get(id) || {}; frames.set(id, { ...f, url: /^about:blank/.test(f.url) && offHost(was.url) ? was.url : f.url, next: !f.url || f.url === was.url ? was.next : '' }); };
  const know = ({ targetInfo: t }) => { if (t.type === 'page') tabs.add(t.targetId); put(t.targetId, { url: t.type === 'worker' ? '' : t.url, parent: t.parentFrameId, open: t.type === 'iframe' && t.attached }); };
  b.on('Target.targetCreated', know); b.on('Target.targetInfoChanged', know);
  // Another site's: the frame itself or one around it, which can send a form into it. Undefined when Chrome named neither,
  // or in a blank popup, which anybody can have filled.
  const foreign = id => { for (let f; (f = frames.get(id)); id = f.parent) { if (offHost(f.url) || offHost(f.next)) return true; if (tabs.has(id)) return allow(f.url) ? false : undefined; } };
  // A form that fills the tab can come from any frame in it: like a frame without a name, it passes only while no other
  // site's iframe is open.
  const foreignFrame = id => foreign(id) || ((tabs.has(id) || foreign(id) === undefined) && ([...frames].some(([k, f]) => f.open && foreign(k)) || ctx.pages().some(p => p.__kept || p.frames().some(f => !allow(owner(f))))));
  b.on('Fetch.requestPaused', e => {
    const fail = () => b.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    const go = () => b.send('Fetch.continueRequest', { requestId: e.requestId }).catch(() => {});
    const m = e.request.hasPostData && SAFE.includes(e.request.method) ? 'BODY' : e.request.method, mainNav = e.resourceType === 'Document' && tabs.has(e.frameId);
    if (e.responseStatusCode === undefined && !e.responseErrorReason) { // request stage
      if (allow(e.request.url) && new URL(e.request.url).pathname === WARM) return b.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html' }], body: btoa('<title>blank</title>') }).catch(() => {});
      if (blocked(e.request.url) || ((mainNav || !SAFE.includes(m)) && !allow(e.request.url)) || (!WRITES && ![...SAFE, 'POST', 'BODY'].includes(m))) return fail();
      // Another site's iframe may not write, even to the app host with the user's cookies: its Origin is foreign or "null".
      // The app's own sandboxed iframes, and its forms under Referrer-Policy: no-referrer, say "null" too.
      const origin = Object.entries(e.request.headers || {}).find(([k]) => k.toLowerCase() === 'origin');
      if (!SAFE.includes(m) && origin && (origin[1] === 'null' ? foreignFrame(e.frameId) || (mainNav && e.request.referrerPolicy !== 'no-referrer') : !allow(origin[1]))) return fail();
      if (e.resourceType === 'Document' && !mainNav) frames.set(e.frameId, { ...frames.get(e.frameId), next: e.request.url });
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
  await ctx.addInitScript(allowed => {
    const C = globalThis.ServiceWorkerContainer; if (C) C.prototype.register = () => Promise.reject(new DOMException('service workers are off during the ux-audit', 'SecurityError'));
    try { delete Navigator.prototype.serviceWorker; } catch {}
    try { delete globalThis.SharedWorker; } catch {}
    // WebSocketStream and WebTransport open connections no network check sees: remove them (WebSocket stays, routed).
    try { delete globalThis.WebSocketStream; } catch {}
    try { delete globalThis.WebTransport; } catch {}
    try { const at = new URL(self.origin === 'null' ? location.href : self.origin), W = globalThis.WebSocket; // another site's iframe
      if (/^https?:$/.test(at.protocol) && ![at.hostname, at.hostname + ':' + (at.port || (at.protocol === 'https:' ? 443 : 80))].some(h => allowed.includes(h))) globalThis.WebSocket = class extends W { constructor() { super('ws://ux-audit-guard.invalid'); } }; } catch {}
    // mailto: opens the user's own mail program even from a headless Chrome, and tel: a dialog nobody sees: stop links, scripts and popups
    const other = u => /^(?!https?:|blob:|data:|about:|javascript:)[a-z][a-z0-9+.-]*:/i.test(u) && !console.info(`ux-audit guard: this opens another program (${String(u).split(':')[0]}:)`);
    for (const t of ['click', 'auxclick']) addEventListener(t, e => { const a = e.composedPath().find(n => /^(a|area)$/.test(n.localName) && n.href); if (a && other(a.href.baseVal ?? a.href)) e.preventDefault(); }, true);
    const click = HTMLElement.prototype.click; HTMLElement.prototype.click = function () { if (this.localName === 'a' && other(this.href)) this.addEventListener('click', e => e.preventDefault(), { once: true }); click.call(this); }; // a script's link that is not in the page
    try { navigation.addEventListener('navigate', e => { if (e.cancelable && other(e.destination.url)) e.preventDefault(); }); const open = globalThis.open; globalThis.open = (u, ...x) => other(u) ? null : open(u, ...x); } catch {}
    try { delete globalThis.IdentityCredential; } catch {} // FedCM: Chrome itself sends its requests, POST included
    // Share opens the Mac's own menu, with this browser's window, on the user's desktop, and a new passkey asks for access to theirs: apps now fall back, or see a cancelled passkey
    try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; CredentialsContainer.prototype.create = () => Promise.reject(new DOMException('passkeys are off during the ux-audit', 'NotAllowedError')); } catch {}
    // so do the microphone (speech recognition too), the camera, screen capture and Bluetooth: macOS asks the user whether Chrome may use them
    try { for (const k of ['getUserMedia', 'getDisplayMedia']) MediaDevices.prototype[k] = () => Promise.reject(new DOMException('camera, microphone and screen are off during the ux-audit', 'NotAllowedError')); } catch {}
    for (const [o, k] of [[Navigator.prototype, 'webkitGetUserMedia'], [Navigator.prototype, 'bluetooth'], [globalThis, 'webkitSpeechRecognition'], [globalThis, 'SpeechRecognition']]) try { delete o[k]; } catch {}
    // when Back restores another site's iframe inside an iframe, Playwright takes it for the whole page: drop it as the page goes into memory
    // (from the page down: document.open(), with which editors fill their own frame, wipes that frame's listeners; only a closed web component
    // inside an iframe still hides one, and there Back can break the session until the page is reloaded, as the prompts say to do first)
    const drop = (d, inner) => { for (const f of d.querySelectorAll('*')) { if (f.shadowRoot) drop(f.shadowRoot, inner); if (!/^(i?frame|object|embed)$/.test(f.localName)) continue; if (f.contentDocument) drop(f.contentDocument, true); else if (inner || f.contentWindow?.length) f.remove(); } };
    addEventListener('pagehide', e => { if (e.persisted) drop(document, self !== top); });
    try { performance.setResourceTimingBufferSize(10000); } catch {} // the default 250 fills up, and slow requests go unseen
    if (globalThis.SharedWorker) globalThis.SharedWorker = function () { throw new DOMException('shared workers are off during the ux-audit', 'SecurityError'); };
  }, ALLOWED);
  await ctx.routeWebSocket(u => !allow(u.href) || blocked(u.href), ws => ws.close());
  // Watchdog: a tab that lands on another host anyway (served from a speculative prefetch) goes to the blank page.
  const warm = `https://${ALLOWED[0]}${WARM}`;
  const watch = p => { if (p.__uxGuard) return; p.__uxGuard = true; p.on('framenavigated', f => { if (!f.parentFrame() && /^https?:/.test(f.url()) && !allow(f.url())) p.goto(warm).catch(() => {}); });
    // Playwright stops listing the iframes of a page Back or Forward brings back from memory: count them as another site's, also those in shadow roots.
    ctx.newCDPSession(p).then(s => { s.on('Page.frameNavigated', e => { if (e.frame.parentId) return put(e.frame.id, { url: e.frame.url, parent: e.frame.parentId }); p.__kept = e.type === 'BackForwardCacheRestore'; if (p.__kept) s.send('DOM.getDocument', { depth: -1, pierce: true }).then(d => { p.__kept &&= /"nodeName":"(iframe|frame|object|embed)"/i.test(JSON.stringify(d)); return s.send('DOM.disable'); }).catch(() => {}); }); return s.send('Page.enable'); }).catch(() => {}); };
  ctx.pages().forEach(watch); ctx.on('page', watch);
  // The session's own tab leaves about:blank now, so the lens prompt can see the guard ran.
  if (page.url() === 'about:blank') await page.goto(warm).catch(() => {});
}
