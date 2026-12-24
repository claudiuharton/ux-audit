// Walks the page with the Tab key only and records what a keyboard user meets. Run it on each screen, in each open dialog, and
// right after closing one ("start" says where the focus is):
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/tab-walk.js > <agent-dir>/walk-<screen-id>.json
// Every problem is a CANDIDATE. "no visible change" = the pixels around the control are the same with and without focus (text
// fields and iframes are left out: a cursor counts as visible focus).
// shortcut: stops after 150 controls; an animation next to a control can hide an invisible focus.
async page => {
  const h = await page.evaluateHandle(() => {
    const T = { els: [], names: [] }, rect = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const join = (a, b) => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) });
    T.in = (box, el) => { for (; el; el = el.assignedSlot || el.parentElement || el.getRootNode().host) if (el === box) return true; return false; }; // as drawn: a label put into a component's button is inside that button
    T.roots = () => { const roots = [document]; for (const r of roots) for (const e of r.querySelectorAll('*')) if (e.shadowRoot) roots.push(e.shadowRoot); return roots; };
    T.all = sel => T.roots().flatMap(r => [...r.querySelectorAll(sel)]);
    T.jump = new CSSStyleSheet(); T.jump.replaceSync('*,::before,::after{scroll-behavior:auto!important;transition-duration:1ms!important;transition-delay:0s!important}'); for (const r of T.roots()) r.adoptedStyleSheets = [...r.adoptedStyleSheets, T.jump]; // smooth scrolling would still be under way when a control is measured
    const text = el => { // the label only, never a typed value; words that look like tokens are dropped
      const w = (el.getAttribute('aria-label') || (el.matches('input,select,textarea,[contenteditable]') ? [...(el.labels || [])].map(l => l.innerText).join(' ') || el.getAttribute('placeholder') || el.name : el.innerText) || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return w.split(' ').some(x => x.length >= 16 && /\d/.test(x)) ? '' : w; };
    T.desc = el => el.tagName.toLowerCase() + (el.getAttribute('role') ? `[${el.getAttribute('role')}]` : '') + (el.id && !/\d{3}|.{30}/.test(el.id) ? '#' + el.id : '') + (text(el) ? ` "${text(el)}"` : '');
    T.active = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a && a !== document.body && a !== document.documentElement ? a : null; };
    T.seen = el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
    T.held = (a, d = T.modal) => !!a && (T.in(d, a) || a === d.parentElement); // some libraries focus the wrapper just around the dialog
    const shown = T.all('dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog]').filter(d => T.seen(d) && (d.tagName !== 'DIALOG' || d.matches(':modal'))); T.modal = shown.findLast(d => T.held(T.active(), d)) || shown.findLast(d => d.matches(':modal,[aria-modal=true]')) || shown.pop(); // the one with the focus, not a cookie banner
    T.trap = T.modal && (T.modal.matches(':modal,[aria-modal=true]') || T.held(T.active())) ? T.modal : null; // a cookie banner is a dialog too, but Tab may leave it
    T.face = el => { const h = el.getRootNode().host, b = rect(el), r = h && rect(h); return r && r.l > b.l - 48 && r.r < b.r + 48 && r.t > b.t - 24 && r.b < b.b + 24 ? join(b, r) : b; }; // the button in a component may be only its text
    T.box = el => { // where a focus indicator would show: the control, its label if it is itself invisible, and close wrappers
      let b = T.face(el); const p0 = el.labels?.[0] || el.parentElement; if (!T.seen(el) && p0) b = join(b, rect(p0));
      for (let p = el.parentElement, i = 0; p && i < 3; p = p.parentElement, i++) { const r = rect(p); if (r.l < b.l - 48 || r.r > b.r + 48 || r.t < b.t - 24 || r.b > b.b + 24) break; b = join(b, r); }
      const x = Math.max(0, Math.floor(b.l - 5)), y = Math.max(0, Math.floor(b.t - 5)); return { x, y, width: Math.min(innerWidth, Math.ceil(b.r + 5)) - x, height: Math.min(innerHeight, Math.ceil(b.b + 5)) - y }; };
    T.ring = el => { // what may show the focus further out: the control's ::before and ::after, and the cards around it (visible styles only)
      const on = (w, c) => parseFloat(w) && !/, 0\)$/.test(c) ? w + c : '', look = (e, p) => { const s = getComputedStyle(e, p); return [s.outlineStyle === 'none' ? '' : on(s.outlineWidth, s.outlineColor), on(s.borderTopWidth, s.borderTopColor), on('1', s.backgroundColor), s.boxShadow.replace(/rgba\([^)]*, 0\)[^,]*/g, '')].join(); };
      const all = [look(el, '::before'), look(el, '::after')]; for (let p = el; (p = p.parentElement || p.getRootNode().host) && p !== document.body;) all.push(look(p)); return all.join(); };
    T.cover = el => { // is any part of the focused control on top? (25 sample points)
      const r = el.getBoundingClientRect(), hits = [], at = (d, x, y) => { const e = d.elementFromPoint(x, y); return e?.shadowRoot && e.shadowRoot !== d && e.shadowRoot.elementFromPoint(x, y) ? at(e.shadowRoot, x, y) : e; };
      for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const x = r.left + r.width * i / 6, y = r.top + r.height * j / 6; if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) hits.push(at(document, x, y)); }
      if (!hits.length) return T.seen(el) || T.box(el).width <= 0 || T.box(el).height <= 0 ? 'outside the window' : '';
      const own = [el.parentElement, el.parentElement?.parentElement].filter(w => w && T.seen(w) && w.offsetHeight < el.offsetHeight + 100 && (!T.seen(el) || w.offsetWidth < el.offsetWidth + 100)); // a select or a star rating draws its value over its own input; a whole form is higher, and its save bar does cover
      if (!T.seen(el) && !own.length && !el.labels?.length) return ''; // an invisible stop beside a dialog, which hands the focus back
      return hits.some(e => e && (T.in(el, e) || T.in(e, el) || own.some(w => T.in(w, e)) || [...(el.labels || [])].some(l => l.contains(e)))) ? '' : 'covered by ' + T.desc(hits.find(Boolean) || document.body).slice(0, 60); };
    T.hold = el => { const at = []; for (let p = el; p; p = p.parentElement || p.getRootNode().host) at.push([p, p.scrollLeft, p.scrollTop]); return () => at.forEach(([p, x, y]) => { if (p.scrollLeft !== x || p.scrollTop !== y) p.scrollTo(x, y); }); }; // scrolls back to where things are now
    T.diff = async (a, b, box, near) => { // leaves out the area around the control that has the focus now: its ring isn't this one's
      const [p, q] = await Promise.all([a, b].map(async s => { const m = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))])), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); if (near) { const k = m.width / box.width; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(near.l - 5 - box.x, near.t - 5 - box.y, near.r - near.l + 10, near.b - near.t + 10); } return c.getImageData(0, 0, m.width, m.height).data; }));
      let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 16) n++; return n; }; // a light grey tint is about 27
    return T;
  });
  const settle = () => h.evaluate(T => new Promise(r => { let n = 0; const slides = d => d?.getAnimations().some(a => a instanceof CSSTransition), f = () => n++ < 2 || (n < 50 && (slides(document) || slides(T.active()?.getRootNode()))) ? requestAnimationFrame(f) : r(); setTimeout(r, 5000); f(); })); // counts drawn frames, not time: a busy machine slides a skip link in late
  const shoot = clip => clip && clip.width > 0 && clip.height > 0 ? page.screenshot({ clip, animations: 'disabled' }).catch(() => null) : null;
  const out = await h.evaluate(T => { const a = T.active(); return { url: location.pathname, start: a ? T.desc(a) : 'nothing focused', dialog: T.modal ? T.desc(T.modal).slice(0, 60) + (T.held(a) ? '' : ' (focus is NOT inside it)') : 'none open', stops: [], problems: [], never_reached: [], end: '' }; });
  const bad = (sc, what, why) => out.problems.push(`${sc} ${what}: ${why}`);
  let prev = null, same = 0, left = 0, escaped = false;
  while (!out.end) {
    if (out.stops.length >= 150) { out.end = 'stopped at 150 controls'; break; }
    await page.keyboard.press('Tab'); await settle();
    const s = await h.evaluate((T, prev) => { const a = T.active(); T.then = T.now; T.now = T.hold(a); if (!a) return {};
      const d = T.desc(a), i = T.els.findIndex((e, k) => e === a && T.names[k] === d), r = a.getBoundingClientRect(); if (i < 0) { T.els.push(a); T.names.push(d); } // a long list may show new rows in the same elements
      return { i: i < 0 ? T.els.length - 1 : i, isNew: i < 0, same: a === T.els[prev], alone: !!T.trap && T.in(T.trap, a) && !T.all('a[href],button,input,select,textarea,summary,iframe,[tabindex]').some(e => e !== a && T.in(T.trap, e) && e.tabIndex >= 0 && !e.disabled && T.seen(e)), stay: a.matches('iframe') ? 150 : a.matches('video,audio,input[type=date],input[type=time],input[type=datetime-local],input[type=month],input[type=week]') ? 12 : 1, field: a.matches('iframe,input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=reset],[type=range],[type=color],[type=file]),textarea,[contenteditable]'), desc: d, ring: T.ring(a), at: Math.round(r.left) + ',' + Math.round(r.top + scrollY), cover: T.cover(a), out: !!T.trap && !T.in(T.trap, a) && T.seen(a), modal: !!T.trap?.matches(':modal,[aria-modal=true]'), box: T.box(a) }; }, prev ? prev.i : null);
    if (prev?.shot && !prev.field && !s.same) { // the control we just left, now without focus, in the place where it had it
      const [box, near, ring] = await h.evaluate((T, i) => { const p = T.els[i], a = T.active(); if (!p.isConnected) return []; T.then(); const q = T.face(p), n = a && T.face(a);
        const r = n && (n.l > q.l + 2 || n.r < q.r - 2 || n.t > q.t + 2 || n.b < q.b - 2) ? n : null; // not when it surrounds this one: its area then holds this one's ring
        return [T.box(p), r, T.ring(p)]; }, prev.i);
      const now = box && box.width === prev.box.width && box.height === prev.box.height ? await shoot(box) : null, px = now && (now.equals(prev.shot) ? 0 : await h.evaluate((T, x) => T.diff(...x), [now.toString('base64'), prev.shot.toString('base64'), box, near]));
      if (px !== null && px < 30 && ring === prev.ring) bad('2.4.7', prev.desc, 'no visible change on focus');
      await h.evaluate(T => T.now()); }
    if (s.i === undefined) { prev = null; if (left++) out.end = 'left the page after the last control'; continue; }
    if (s.same) { if (s.alone) { out.end = `back at ${s.desc}`; break; } if (++same > s.stay) { out.end = 'STUCK'; if (s.field) for (let i = 0; i < same; i++) await page.keyboard.press('ControlOrMeta+z'); /* an editor took the Tabs as text */ bad('2.1.2', s.desc, 'Tab does not leave it; try Escape and any instructions on the page'); } continue; }
    same = 0;
    if (!s.isNew) { out.end = `back at ${s.desc}`; break; }
    out.stops.push(`${s.desc} @${s.at}`);
    if (s.out && !escaped) { escaped = true; bad('2.4.3', s.desc, `Tab left the open dialog${s.modal ? '' : ': fine if the page behind it still works'}`); }
    if (s.cover) bad(s.cover[0] === 'c' ? '2.4.11' : '2.4.7', s.desc, s.cover);
    s.shot = await shoot(s.box); prev = s;
  }
  for (let i = 0, n = 0; i <= out.stops.length && n < 400 && out.end !== 'STUCK'; n++) { // and back: a sticky header hides what Shift+Tab scrolls up to
    await page.keyboard.press('Shift+Tab'); await settle();
    const s = await h.evaluate(T => { const a = T.active(), moved = a !== T.last; T.last = a; return { moved, ...(a && { desc: T.desc(a), cover: T.cover(a) }) }; });
    if (s.moved) i++; // a date field or an iframe takes several presses
    if (s.cover?.[0] === 'c' && !out.problems.some(p => p.startsWith(`2.4.11 ${s.desc}: `))) bad('2.4.11', s.desc, `${s.cover}, going back with Shift+Tab`);
  }
  // looks clickable, but Tab never got there (arrow-key widgets, disabled controls and wrappers of a reached control are fine)
  if (!/^st/i.test(out.end)) out.never_reached = await h.evaluate((T, escaped) => { const G = '[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=radiogroup],[role=toolbar],[role=grid],[role=tree]';
    const top = !escaped && T.trap, up = (el, sel) => { for (; el; el = el.assignedSlot || el.parentElement || el.getRootNode().host) if (el.matches(sel)) return el; }; // closest() stops at the edge of a component
    const skipped = el => { while ((el = el.getRootNode().host)) if (/^-/.test(el.getAttribute('tabindex'))) return true; }; // Tab passes over a component with tabindex=-1 and all that is in it
    return T.all('body *,:host *').filter(el => (!top || T.in(top, el)) && T.seen(el) && !up(el, '[disabled],[aria-disabled=true],[inert],label,option') && !T.els.some(g => T.in(el, g) || (T.in(g, el) && (g.isContentEditable || !/auto|scroll/.test(getComputedStyle(g).overflow)))) && // Chrome lets Tab stop on a scroll area that holds no control: that reaches nothing inside it
      (el.matches('a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=option],[onclick],[draggable=true]') || (getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement || el.getRootNode().host).cursor !== 'pointer')) &&
      !(el.type === 'radio' && T.els.some(g => g.type === 'radio' && g.name === el.name)) && !(up(el, G) && T.els.some(x => T.in(up(el, G), x) || x.getAttribute('aria-controls') === up(el, G).id))).slice(0, 25).map(el => T.desc(el) + (el.tabIndex >= 0 && !el.matches('a:not([href],[tabindex])') && !skipped(el) ? ' (focusable)' : '')); }, escaped);
  if (out.end.startsWith('back') && !left && out.dialog === 'none open' && out.never_reached.some(x => x.endsWith('(focusable)'))) bad('2.1.2', out.end, 'Tab goes round and never reaches the controls marked (focusable); try Escape and any instructions on the page');
  await h.evaluate(T => { for (const r of T.roots()) r.adoptedStyleSheets = r.adoptedStyleSheets.filter(s => s !== T.jump); });
  return out;
}
