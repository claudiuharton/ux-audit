// Automated accessibility scan, run per screen with:
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/a11y-scan.js > scan-<screen-id>.json
// Every hit is a CANDIDATE. Confirm it with keyboard or snapshot checks before reporting (ACCESSIBILITY.md).
// ponytail: heuristic subset of WCAG 2.2 AA; no shadow DOM or iframe contents. Background images and gradients
// behind text are reported as contrast "unknown"; a background drawn by a positioned sibling is NOT detected and
// can hide a contrast failure. SVG text with a gradient fill shows as "unknown". Use axe-core if the project already
// ships it.
async page => {
  return await page.evaluate(() => {
    const PER_RULE = 25;
    const tok = s => /^\d+$/.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[0-9a-f]{16,}$/i.test(s) || (s.length >= 16 && /\d/.test(s)) || (s.length >= 12 && (s.match(/\d/g) || []).length >= 3 && /[a-z]/i.test(s)) || (s.length >= 8 && /[A-Z]{5,}/.test(s)); // same rule as build-screens.cjs
    const out = [], counts = {};
    const add = (rule, wcag, el, detail) => {
      counts[rule] = (counts[rule] || 0) + 1;
      if (counts[rule] <= PER_RULE) out.push({ rule, wcag, el: el ? desc(el) : null, detail });
    };
    const desc = el => {
      let s = el.tagName.toLowerCase();
      const safe = x => (tok(x) ? ':id' : x).slice(0, 40); // ids, classes and file names can hold tokens
      if (el.id) s += '#' + safe(el.id);
      const cls = [...el.classList].slice(0, 2).map(safe).join('.');
      if (cls) s += '.' + cls;
      const val = el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type) ? el.value : ''; // never copy what's typed in a field
      // text only for controls, headings and labels: other page text can show keys or tokens
      const SECRETISH = /(?<![a-z0-9])(api-?key|keys?|token|secret|password|credentials?|pat|bearer|webhook|jwt|auth|signature|otp|recovery|private)s?(?![a-z0-9])/i;
      const words = s => String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2'); // accessToken -> access-Token
      const secretish = a => ['id', 'class', 'name', 'data-testid'].some(k => SECRETISH.test(words(a.getAttribute(k))));
      let hide = !!el.closest('code,pre,samp,kbd,[contenteditable]:not([contenteditable=false])') ||
        !!el.querySelector('code,pre,samp,kbd') || [...el.querySelectorAll('[id],[class],[name],[data-testid]')].some(secretish);
      for (let a = el; a && !hide; a = a.parentElement) hide = secretish(a);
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
        const t = by.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim();
        if (t) return t; // missing ids fall through to the next source
      }
      if (el.getAttribute('aria-label')?.trim()) return el.getAttribute('aria-label').trim();
      if (el.labels && el.labels.length) { const t = [...el.labels].map(l => l.textContent).join(' ').trim(); if (t) return t; }
      if (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type)) return (el.value || { submit: 'Submit', reset: 'Reset' }[el.type] || '').trim();
      if (['BUTTON', 'A', 'SUMMARY'].includes(el.tagName.toUpperCase()) || el.getAttribute('role')) { const t = innerName(el); if (t) return t; }
      if (el.tagName.toLowerCase() === 'svg') { const t = el.querySelector(':scope > title')?.textContent?.trim(); if (t) return t; }
      return (el.getAttribute('title') || '').trim();
    };

    // Document level
    if (!document.documentElement.lang) add('html-lang-missing', '3.1.1', null, '<html> has no lang');
    if (!document.title.trim()) add('page-title-missing', '2.4.2', null, 'empty <title>');
    if (!document.querySelector('main,[role=main]')) add('main-landmark-missing', 'best-practice', null, 'no <main> landmark');

    // Images and frames
    const decorative = el => el.closest('[aria-hidden=true]') || ['presentation', 'none'].includes(el.getAttribute('role'));
    document.querySelectorAll('img:not([alt])').forEach(el => visible(el) && !decorative(el) && !name(el) && add('img-alt-missing', '1.1.1', el, el.src.startsWith('data:') ? '(data URI)' : (n => tok(n) ? ':id' : n)(el.src.split(/[?#;]/)[0].split('/').pop()).slice(0, 60)));
    document.querySelectorAll('input[type=image]').forEach(el => visible(el) && !(el.alt || '').trim() && !name(el) && add('img-alt-missing', '1.1.1', el, 'input type=image without alt'));
    document.querySelectorAll('[role=img]').forEach(el => visible(el) && !decorative(el) && !name(el) && add('img-role-no-name', '1.1.1', el));
    document.querySelectorAll('iframe').forEach(el => visible(el) && !name(el) && add('iframe-title-missing', '4.1.2', el));

    // Form controls
    document.querySelectorAll('input,select,textarea').forEach(el => {
      // opacity:0 is allowed here: a custom checkbox or toggle often hides the real input that way
      const r = el.getBoundingClientRect();
      if (el.type === 'hidden' || !(r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true }))) return;
      if (['submit', 'button', 'reset', 'image'].includes(el.type)) return;
      const ah = el.closest('[aria-hidden=true]');
      if ((ah || el.tabIndex < 0) && (tiny(el) || (ah && el.tabIndex < 0))) return; // a hidden mirror of a custom control (Radix, shadcn)
      if (!name(el)) add(el.placeholder ? 'label-placeholder-only' : 'label-missing', '1.3.1/4.1.2', el, el.placeholder ? 'the placeholder is the only label' : 'no accessible name');
    });

    // Buttons and links
    document.querySelectorAll('button,a[href],[role=button],[role=link],[role=combobox],[role=textbox],[contenteditable=true],[contenteditable=""],input[type=submit],input[type=button]').forEach(el => {
      if (visible(el) && !name(el) && !(el.getAttribute('role') === 'combobox' && [...el.querySelectorAll('input')].some(name))) add('control-name-missing', '4.1.2/2.4.4', el, 'interactive element with no accessible name');
    });

    // Fake controls: look clickable but aren't keyboard-operable (catches framework-bound handlers via cursor:pointer)
    const INTERACTIVE = 'a[href],button,input,select,textarea,summary,label,[tabindex]:not([tabindex^="-"]),' + // a tabindex=-1 wrapper (e.g. <main tabindex=-1>) must not hide fake controls inside it
      ['button', 'link', 'tab', 'menuitem', 'option', 'checkbox', 'radio', 'switch', 'combobox', 'treeitem', 'gridcell', 'row', 'slider', 'menuitemcheckbox', 'menuitemradio', 'spinbutton', 'listbox'].map(r => `[role=${r}]`).join(',');
    for (const el of document.querySelectorAll('body *')) {
      if (!visible(el) || el.closest(INTERACTIVE) || el.querySelector('a[href],button,input,select,textarea')) continue; // a clickable card or row with a real control inside is reachable
      const pointer = getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement || el).cursor !== 'pointer';
      if (pointer || el.hasAttribute('onclick')) add('fake-control', '2.1.1/4.1.2', el, (pointer ? 'cursor:pointer' : 'onclick') + ' on an element with no role or tabindex: check that it works by keyboard');
    }
    document.querySelectorAll('[tabindex]:not([tabindex^="-"]):not([role])').forEach(el => !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && visible(el) &&
      (el.hasAttribute('onclick') || getComputedStyle(el).cursor === 'pointer') && add('control-no-role', '4.1.2', el, 'focusable and clickable but no role: screen readers do not announce it as a control'));
    document.querySelectorAll('[tabindex]').forEach(el => el.tabIndex > 0 && add('tabindex-positive', '2.4.3', el, `tabindex=${el.tabIndex}`));
    const modal = [...document.querySelectorAll('[aria-modal=true],dialog[open]')].filter(d => d.tagName !== 'DIALOG' || d.matches(':modal')).find(visible); // modal libraries hide the rest and trap focus in script
    document.querySelectorAll('[aria-hidden=true]').forEach(h => {
      if (h.closest('[inert]') || (modal && !h.contains(modal))) return;
      h.querySelectorAll('a[href],button,input,select,textarea,[tabindex]').forEach(el => !el.disabled && el.tabIndex >= 0 && visible(el) && add('focusable-in-aria-hidden', '4.1.2', el, 'focusable inside aria-hidden'));
    });
    document.querySelectorAll('[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem]').forEach(el => {
      const native = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(el.tagName);
      if (!native && visible(el) && !el.hasAttribute('tabindex') && !el.closest('[inert],[aria-activedescendant],[aria-disabled=true]') && !el.querySelector('a[href],button,input,select,textarea,[tabindex]:not([tabindex^="-"])')) add('role-not-focusable', '2.1.1', el, `role=${el.getAttribute('role')} but not focusable (no tabindex)`);
    });

    // Duplicate ids
    const seen = {};
    document.querySelectorAll('[id]').forEach(el => el.closest('defs, symbol, linearGradient, radialGradient, pattern, clipPath, mask, filter, marker') || (seen[el.id] = (seen[el.id] || 0) + 1));
    Object.entries(seen).filter(([, n]) => n > 1).forEach(([id, n]) => add('duplicate-id', 'best-practice', null, `#${tok(id) ? ':id' : id.slice(0, 40)} x${n}`));

    // Headings
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible);
    if (!hs.some(h => h.tagName === 'H1')) add('h1-missing', 'best-practice', null, 'no visible h1');
    hs.reduce((prev, h) => { const l = +h.tagName[1]; if (prev && l > prev + 1) add('heading-skip', 'best-practice (1.3.1)', h, `h${prev} -> h${l}`); return l; }, 0);

    // Target size (2.5.8 AA: 24x24 CSS px). Inline links, visually-hidden inputs and unstyled native
    // form controls (browser default size) are skipped: they're noisy and usually meet the spacing exception.
    document.querySelectorAll('button,[role=button],input:not([type=hidden]),select,a[href]').forEach(el => {
      if (!visible(el) || tiny(el)) return;
      if (el.tagName.toUpperCase() === 'A' && (el instanceof SVGElement || (getComputedStyle(el).display === 'inline' && el.innerText.trim()))) return; // a link in a sentence, or in an SVG chart
      if (el.labels && el.labels.length) return; // its label is part of the target
      if (['INPUT', 'SELECT'].includes(el.tagName) && !el.getAttribute('class') && !el.getAttribute('style')) return;
      const r = el.getBoundingClientRect();
      const short = Math.min(r.width, r.height), long = Math.max(r.width, r.height);
      if (short >= 24 || (long >= 24 && short >= 20)) return;
      add('target-too-small', '2.5.8', el, `${Math.round(r.width)}x${Math.round(r.height)}px; passes if a 24px circle around it overlaps no other target (spacing exception)`);
    });

    // Contrast (1.4.3) for elements with their own visible text, plus input text
    // Any CSS color (oklch, color(), color-mix…) resolved to sRGB through a 1x1 canvas.
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgba = s => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillStyle = s; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 }; // ImageData is not premultiplied
    };
    const lum = ({ r, g, b }) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const over = (t, b) => { // Porter-Duff "over" with straight alpha
      const a = t.a + b.a * (1 - t.a), m = k => a ? (t[k] * t.a + b[k] * b.a * (1 - t.a)) / a : 0;
      return { r: m('r'), g: m('g'), b: m('b'), a };
    };
    // The pixel under a glyph and the pixel beside it, compositing every ancestor's background and opacity (group
    // opacity fades the background too, not just the text). null when a background image or gradient is in the way.
    const pixels = (el, fg) => {
      let glyph = null, beside = null;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.backgroundImage !== 'none' && !(beside && beside.a >= 0.999)) return null; // an image under an opaque backdrop doesn't show
        const c = rgba(cs.backgroundColor), o = +cs.opacity;
        glyph = over(glyph || fg, c); beside = beside ? over(beside, c) : c;
        glyph = { ...glyph, a: glyph.a * o }; beside = { ...beside, a: beside.a * o };
      }
      return [over(glyph, canvas), over(beside, canvas)];
    };
    const disabled = el => el.closest('[disabled],[aria-disabled=true]');
    // With no page background the canvas shows: white, or Chrome's dark canvas when the page is in dark color-scheme
    // (CSS or <meta name=color-scheme>). Light default text on the root is the reliable sign of the dark canvas.
    const canvas = lum(rgba(getComputedStyle(document.documentElement).color)) > 0.5 ? { r: 18, g: 18, b: 18, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
    let checked = 0;
    for (const el of document.querySelectorAll('body *')) {
      if (checked >= 400) break;
      const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || (['INPUT', 'TEXTAREA'].includes(el.tagName) && !['checkbox', 'radio', 'range', 'color', 'file', 'image'].includes(el.type) && (el.value || el.placeholder)) || (el.tagName === 'SELECT' && el.selectedOptions.length);
      if (!visible(el) || tiny(el) || !ownText || disabled(el)) continue;
      checked++;
      const ph = ['INPUT', 'TEXTAREA'].includes(el.tagName) && !el.value;
      const cs = getComputedStyle(el, ph ? '::placeholder' : null);
      const fgCss = el instanceof SVGElement ? cs.fill : cs.color; // SVG <text> is painted by fill
      const px = pixels(el, rgba(fgCss));
      if (!px) { add('contrast-unknown', '1.4.3', el, 'background image or gradient behind text: check visually'); continue; }
      const [fg, bg] = px;
      const [L1, L2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = (L1 + 0.05) / (L2 + 0.05);
      const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
      const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
      if (ratio < 1.1) add('contrast-unknown', '1.4.3', el, `computed ${ratio.toFixed(2)}:1: background probably comes from another layer; check visually`);
      else if (ratio < need) add('contrast-low', '1.4.3', el, `${ratio.toFixed(2)}:1 < ${need}:1 (painted rgb(${fg.r | 0},${fg.g | 0},${fg.b | 0}) on rgb(${bg.r | 0},${bg.g | 0},${bg.b | 0}), after opacity; css ${fgCss})`);
    }

    const truncated = Object.fromEntries(Object.entries(counts).filter(([, n]) => n > PER_RULE));
    const clean = p => p.split('/').map(x => { let d = x; try { d = decodeURIComponent(x); } catch {} return x && tok(d) ? ':id' : x; }).join('/');
    return { url: location.origin + clean(location.pathname) + (location.hash.startsWith('#/') ? '#' + clean(location.hash.slice(1).split('?')[0]) : ''), checked_text_elements: checked, contrast_capped: checked >= 400, counts, truncated, issues: out };
  });
}
