// Toggles a deuteranopia (red-green) simulation on the page, for WCAG 1.4.1 checks. Run it again to turn it off:
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/color-filter.js
// Matrix: Machado, Oliveira & Fernandes (2009), full severity. Idea from mobile-agent-testers.
async page => {
  return await page.evaluate(() => {
    const id = 'ux-audit-deuteranopia';
    const on = document.getElementById(id);
    if (on) { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== on.sheet); on.remove(); document.documentElement.style.filter = ''; return 'filter off'; }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = id; svg.style.cssText = 'position:absolute;width:0;height:0'; // a strict style policy blocks the attribute
    const add = (parent, tag, attrs) => { const el = parent.appendChild(document.createElementNS(svg.namespaceURI, tag)); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; }; // no innerHTML: Trusted Types blocks it
    add(add(svg, 'filter', { id: 'ux-cvd' }), 'feColorMatrix', { type: 'matrix', values: '0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0' });
    document.body.appendChild(svg);
    // dialogs and popovers in the top layer don't get the root element's filter
    svg.sheet = new CSSStyleSheet(); svg.sheet.replaceSync(':modal,:popover-open{filter:url(#ux-cvd)!important}'); // not a <style>: some apps forbid inline ones
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, svg.sheet];
    document.documentElement.style.filter = 'url(#ux-cvd)';
    return 'filter on (deuteranopia, Machado 2009)';
  });
}
