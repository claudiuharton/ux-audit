// Accessibility scan (axe-core 4.14.1 for the WCAG 2.2 A and AA rules, plus the checks below that axe-core lacks), run per screen and state with:
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/a11y-scan.js > scan-<screen-id>.json
// Every hit is a CANDIDATE: confirm it on the page before reporting (ACCESSIBILITY.md). Rules marked "(review)" are ones axe-core
// could not decide. Needs checks/axe.min.js, loaded right after the guard and before goto:
//   playwright-cli -s=<session> run-code "async page => page.context().addInitScript({ path: '<skill-dir>/checks/axe.min.js' })"
async page => {
  const hidden = await page.evaluate(async () => { // show what fades in on scroll, then go back; not over an open menu, which scrolling may close
    const open = sel => [...document.querySelectorAll(sel)].some(el => el.checkVisibility()), roots = [document]; for (const r of roots) for (const el of r.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    if (open('[role=menu]:focus-within,[role=listbox]:focus-within,[aria-haspopup][aria-expanded=true]:not([role=menuitem],[aria-haspopup=dialog]),[role=combobox][aria-expanded=true],:popover-open')) return 0;
    const y0 = scrollY, go = (y, ms) => { scrollTo({ top: y, behavior: 'instant' }); return new Promise(r => setTimeout(r, ms)); };
    if (document.documentElement.scrollHeight > innerHeight && !open('dialog[open],[aria-modal=true],[role=dialog]:focus-within,[role=alertdialog]:focus-within')) {
      for (let y = 0, n = 0; y < document.documentElement.scrollHeight && n++ < 20; y += innerHeight) await go(y, 100);
      await go(y0, 800);
    }
    const areas = roots.flatMap(r => [...r.querySelectorAll('*')]).filter(el => el !== document.documentElement && el.clientHeight > innerHeight / 2 && /auto|scroll/.test(getComputedStyle(el).overflowY));
    globalThis.__uxAreas = [document.documentElement, ...areas].map(el => [el, el.scrollTop]); return Math.max(0, ...areas.map(el => el.scrollHeight - el.clientHeight));
  });
  // An app shell scrolls inside itself, and axe-core skips the contrast of what is out of view there: make the window tall enough.
  // shortcut: not for scroll areas under half the window, nor beyond 8000 px; scroll those by hand and scan again.
  const size = hidden ? page.viewportSize() : null;
  if (size) { await page.setViewportSize({ width: size.width, height: Math.min(size.height + Math.ceil(hidden * 1.5), 8000) }); await page.waitForTimeout(800); }
  try { return await page.evaluate(async () => {
    if (!globalThis.axe) throw new Error('axe-core is not loaded: run the addInitScript line at the top of checks/a11y-scan.js, then reload');
    const PER_RULE = 25;
    const tok = s => /^\d+$/.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[0-9a-f]{16,}$/i.test(s) || (s.length >= 16 && /\d/.test(s)) || (s.length >= 12 && (s.match(/\d/g) || []).length >= 3 && /[a-z]/i.test(s)) || (s.length >= 8 && /[A-Z]{5,}/.test(s)); // same rule as build-screens.cjs
    const out = [], counts = {};
    const add = (rule, wcag, el, detail) => {
      counts[rule] = (counts[rule] || 0) + 1;
      const r = el && el.getBoundingClientRect(); // at: x,y,width,height on the page, since many elements share a description
      if (counts[rule] <= PER_RULE) out.push({ rule, wcag, el: el ? desc(el) : null, at: r ? [r.x + scrollX, r.y + scrollY, r.width, r.height].map(Math.round).join(',') : null, detail });
    };
    const desc = el => {
      let s = el.tagName.toLowerCase();
      const safe = x => (tok(x) ? ':id' : x).slice(0, 40); // ids, classes and file names can hold tokens
      const id = el.getAttribute('id'); // not el.id: a form field named "id" replaces it
      if (id) s += '#' + safe(id);
      const cls = [...el.classList].slice(0, 2).map(safe).join('.');
      if (cls) s += '.' + cls;
      const val = el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type) ? el.value : ''; // never copy what's typed in a field
      // text only for controls, headings and labels: other page text can show keys or tokens
      const SECRETISH = /(?<![a-z0-9])(api-?key|keys?|token|secret|password|credentials?|pat|bearer|webhook|jwt|auth|signature|otp|recovery|private)s?(?![a-z0-9])/i;
      const words = s => String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2'); // accessToken -> access-Token
      const secretish = a => ['id', 'class', 'name', 'data-testid'].some(k => SECRETISH.test(words(a.getAttribute(k))));
      let hide = !!el.closest('code,pre,samp,kbd,[contenteditable]:not([contenteditable=false])') ||
        !!el.querySelector('code,pre,samp,kbd') || [...el.querySelectorAll('[id],[class],[name],[data-testid]')].some(secretish);
      for (let a = el; a && !hide; a = a.parentElement || a.getRootNode().host) hide = secretish(a);
      const named = el.matches('a,button,label,summary,legend,h1,h2,h3,h4,h5,h6,[role=button],[role=link],[role=tab],[role=menuitem],[role=heading]') && !hide;
      const raw = named ? el.innerText : ''; // may show keys or typed text
      const t = (raw || val || (hide ? '' : el.getAttribute('aria-label') || el.getAttribute('placeholder')) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const risky = t.split(' ').some(tok) || /[?=@]|:\/\//.test(t) || SECRETISH.test(words(t)) || /(^|[-_\s])(whsec|sk|pk|rk|ghp|xox[bp])_/i.test(t);
      return t && !risky ? `${s} "${t}"` : s; // text that looks like a token, URL or secret is left out
    };
    const visible = el => { // checkVisibility also catches an opacity:0 ancestor (e.g. a closed animated menu)
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const tiny = el => { const r = el.getBoundingClientRect(); return r.width <= 1 || r.height <= 1; }; // visually-hidden pattern
    const visibleText = el => { // innerText minus aria-hidden parts (e.g. an icon glyph), which have no name
      if (!el.querySelector('[aria-hidden=true]')) return (el.innerText ?? el.textContent ?? '').trim(); // SVG elements have no innerText
      const c = el.cloneNode(true); c.querySelectorAll('[aria-hidden=true]').forEach(n => n.remove()); return (c.textContent || '').trim();
    };
    const innerName = el =>
      visibleText(el) ||
      [...el.querySelectorAll('img[alt]')].map(i => i.alt).join(' ').trim() ||
      [...el.querySelectorAll('[aria-label]')].map(n => n.getAttribute('aria-label')).join(' ').trim() ||
      [...el.querySelectorAll('svg title')].map(n => n.textContent).join(' ').trim();
    const name = el => {
      const by = el.getAttribute('aria-labelledby');
      if (by) {
        const t = by.split(/\s+/).map(id => el.getRootNode().getElementById(id)?.textContent || '').join(' ').trim();
        if (t) return t; // missing ids fall through to the next source
      }
      if (el.getAttribute('aria-label')?.trim()) return el.getAttribute('aria-label').trim();
      if (el.labels && el.labels.length) { const t = [...el.labels].map(l => l.textContent).join(' ').trim(); if (t) return t; }
      if (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type)) return (el.value || { submit: 'Submit', reset: 'Reset' }[el.type] || '').trim();
      if (['BUTTON', 'A', 'SUMMARY'].includes(el.tagName.toUpperCase()) || el.getAttribute('role')) { const t = innerName(el); if (t) return t; }
      if (el.tagName.toLowerCase() === 'svg') { const t = el.querySelector(':scope > title')?.textContent?.trim(); if (t) return t; }
      return (el.getAttribute('title') || '').trim();
    };

    // WCAG 2.2 A and AA rules of axe-core. Only its fixed rule text is kept: its messages can quote the page.
    // axe-core takes joined Arabic letters for an icon font, and then skips the contrast of all text in that font
    const cc = axe._audit.rules.find(r => r.id === 'color-contrast'), was = cc.matches;
    cc.matches = (n, ...x) => { if (/\p{Script=Arabic}/u.test(n.textContent)) axe._cache.get('fonts', () => ({}))[getComputedStyle(n).fontFamily] = { occurrences: 3, numLigatures: 0 }; return was(n, ...x); };
    const tall = new CSSStyleSheet(); tall.replaceSync('body{min-height:100vh!important}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, tall]; // over a short page that locks scrolling, axe-core takes a dialog's text for cut off
    const r = await axe.run(document, { elementRef: true, resultTypes: ['violations', 'incomplete'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).finally(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== tall); });
    for (const [list, tag] of [[r.violations, ''], [r.incomplete, ' (review)']]) for (const v of list) for (const n of v.nodes) {
      const c = n.any.find(x => x.data && x.data.contrastRatio)?.data;
      const inner = n.target.length > 1 && n.target.reduce((d, s) => [s].flat().reduce((r, q) => (r?.shadowRoot || r?.contentDocument || r)?.querySelector(q), d), document);
      add(v.id + tag, v.tags.filter(t => /^wcag\d{3,}$/.test(t)).map(t => t.replace(/^wcag(\d)(\d)(\d+)$/, '$1.$2.$3')).join('/'), n.element || document.querySelector([n.target[0]].flat()[0]), v.help + (inner ? ` (inside it: ${desc(inner)})` : '') + (c ? ` (${c.contrastRatio}:1, needs ${c.expectedContrastRatio}; ${c.fgColor} on ${c.bgColor})` : ''));
    }

    // What axe-core does not check. Like axe-core, these look inside web components (open shadow roots).
    const roots = [document]; for (const r of roots) for (const el of r.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const all = sel => roots.flatMap(r => [...r.querySelectorAll(sel.replace(/^body /, r === document ? 'body ' : ''))]);
    const up = (el, sel) => { for (; el; el = el.assignedSlot || el.parentElement || el.getRootNode().host) if (el.matches(sel)) return true; return false; }; // as drawn: a label put into a component's button is inside that button
    const holds = (el, sel) => !!el.querySelector(sel) || [el, ...el.querySelectorAll('*')].some(x => x.shadowRoot && holds(x.shadowRoot, sel));
    axe.setup();
    const { Color, getBackgroundColor, flattenColors, getContrast } = axe.commons.color;
    for (const el of all('input[placeholder],textarea[placeholder]')) {
      const cs = getComputedStyle(el, '::placeholder'), size = parseFloat(cs.fontSize), needs = size >= 24 || (size >= 18.66 && cs.fontWeight >= 700) ? 3 : 4.5;
      if (el.value || el.disabled || !visible(el) || +cs.opacity === 0) continue; // opacity 0: hidden while the label covers it
      const bg = getBackgroundColor(el), fg = new Color(); fg.parseString(cs.color); fg.alpha *= +cs.opacity; if (!fg.alpha) continue; // a floating label hides it
      const ratio = bg && getContrast(bg, flattenColors(fg, bg));
      if (bg && ratio < needs) add('placeholder-contrast', '1.4.3', el, `${Math.floor(ratio * 100) / 100}:1, needs ${needs}:1`);
    }
    axe.teardown();
    const frames = all('iframe'); for (const f of frames) if (!visible(f) || tiny(f)) continue; else if (f.contentDocument) frames.push(...f.contentDocument.querySelectorAll('iframe')); else add('frame-not-scanned (review)', '-', f, 'a page from elsewhere, which the scan cannot look into: go through it by hand');
    if (!all('main,[role=main]').length) add('main-landmark-missing', 'best-practice', null, 'no <main> landmark');
    all('input,select,textarea').forEach(el => {
      // opacity:0 is allowed here: a custom checkbox or toggle often hides the real input that way
      const r = el.getBoundingClientRect();
      if (el.type === 'hidden' || !(r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true }))) return;
      if (['submit', 'button', 'reset', 'image'].includes(el.type)) return;
      if (!name(el) && el.placeholder && !(el.closest('[aria-hidden=true]') || el.tabIndex < 0)) add('label-placeholder-only', '3.3.2', el, 'the placeholder is the only label');
    });

    // Fake controls: look clickable but aren't keyboard-operable (catches framework-bound handlers via cursor:pointer)
    const INTERACTIVE = 'a[href],button,input,select,textarea,summary,label,[tabindex]:not([tabindex^="-"]),' + // a tabindex=-1 wrapper (e.g. <main tabindex=-1>) must not hide fake controls inside it
      ['button', 'link', 'tab', 'menuitem', 'option', 'checkbox', 'radio', 'switch', 'combobox', 'treeitem', 'gridcell', 'row', 'slider', 'menuitemcheckbox', 'menuitemradio', 'spinbutton', 'listbox'].map(r => `[role=${r}]`).join(',');
    for (const el of all('body *')) {
      if (!visible(el) || up(el, INTERACTIVE) || holds(el, el.tagName === 'TR' ? 'a[href]' : 'a[href],button,input,select,textarea')) continue; // a clickable card with a real control inside is reachable, but a row's checkbox or Delete button doesn't open the row
      const pointer = getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement || el.getRootNode().host || el).cursor !== 'pointer';
      if (pointer || el.hasAttribute('onclick')) add('fake-control', '2.1.1/4.1.2', el, (pointer ? 'cursor:pointer' : 'onclick') + ' on an element with no role or tabindex: check that it works by keyboard');
    }
    all('[tabindex]:not([tabindex^="-"]):not([role])').forEach(el => !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && visible(el) &&
      (el.hasAttribute('onclick') || getComputedStyle(el).cursor === 'pointer') && add('control-no-role', '4.1.2', el, 'focusable and clickable but no role: screen readers do not announce it as a control'));
    all('[tabindex]').forEach(el => el.tabIndex > 0 && add('tabindex-positive', '2.4.3', el, `tabindex=${el.tabIndex}`));
    all('[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem]').forEach(el => {
      const native = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(el.tagName);
      if (!native && visible(el) && !el.hasAttribute('tabindex') && !el.closest('[inert],[aria-activedescendant],[aria-disabled=true]') && !el.querySelector('a[href],button,input,select,textarea,[tabindex]:not([tabindex^="-"])')) add('role-not-focusable', '2.1.1', el, `role=${el.getAttribute('role')} but not focusable (no tabindex)`);
    });

    // Duplicate ids
    const seen = {};
    document.querySelectorAll('[id]').forEach(el => el.closest('defs, symbol, linearGradient, radialGradient, pattern, clipPath, mask, filter, marker') || (seen[el.getAttribute('id')] = (seen[el.getAttribute('id')] || 0) + 1));
    Object.entries(seen).filter(([, n]) => n > 1).forEach(([id, n]) => add('duplicate-id', 'best-practice', null, `#${tok(id) ? ':id' : id.slice(0, 40)} x${n}`));

    // Headings
    const kids = el => el.shadowRoot ? [...el.shadowRoot.children] : el.localName === 'slot' && el.assignedElements().length ? el.assignedElements() : [...el.children], flat = el => [el, ...kids(el).flatMap(flat)]; // in reading order, web components included
    const hs = flat(document.body).filter(el => el.matches('h1,h2,h3,h4,h5,h6') && visible(el));
    if (!hs.some(h => h.tagName === 'H1')) add('h1-missing', 'best-practice', null, 'no visible h1');
    hs.reduce((prev, h) => { const l = +h.tagName[1]; if (prev && l > prev + 1) add('heading-skip', 'best-practice (1.3.1)', h, `h${prev} -> h${l}`); return l; }, 0);

    const truncated = Object.fromEntries(Object.entries(counts).filter(([, n]) => n > PER_RULE));
    const clean = p => p.split('/').map(x => { let d = x; try { d = decodeURIComponent(x); } catch {} return x && tok(d) ? ':id' : x; }).join('/');
    return { url: location.origin + clean(location.pathname) + (location.hash.startsWith('#/') ? '#' + clean(location.hash.slice(1).split('?')[0]) : ''), counts, truncated, issues: out };
  }); } finally { if (size) { await page.setViewportSize(size); await page.evaluate(() => { for (const [el, top] of globalThis.__uxAreas || []) el.scrollTo({ top, behavior: 'instant' }); delete globalThis.__uxAreas; }); } }
}
