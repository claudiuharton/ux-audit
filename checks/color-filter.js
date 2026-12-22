// Toggles a deuteranopia (red-green) simulation on the page, for WCAG 1.4.1 checks. Run it again to turn it off:
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/color-filter.js
// Matrix: Machado, Oliveira & Fernandes (2009), full severity. Idea from mobile-agent-testers.
async page => {
  return await page.evaluate(() => {
    const id = 'ux-audit-deuteranopia';
    const on = document.getElementById(id);
    if (on) { on.remove(); document.documentElement.style.filter = ''; return 'filter off'; }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = id; svg.setAttribute('style', 'position:absolute;width:0;height:0');
    svg.innerHTML = '<filter id="ux-cvd"><feColorMatrix type="matrix" values="0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0"/></filter>';
    document.body.appendChild(svg);
    document.documentElement.style.filter = 'url(#ux-cvd)';
    return 'filter on (deuteranopia, Machado 2009)';
  });
}
