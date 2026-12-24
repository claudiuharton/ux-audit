// Prints what Chrome gives to screen readers: role "name" [states], one line each. The CLI's snapshot is not that: it also
// lists visible things that are hidden from screen readers, and leaves out images with no alt text. Typed values are never printed.
// Text that appears inside [live=...] is read out on its own; text that appears anywhere else is silent unless focus moves to it.
//   playwright-cli --raw -s=<session> run-code --filename=<skill-dir>/checks/ax-tree.js | node -p 'JSON.parse(require("fs").readFileSync(0))'
// shortcut: leaves out what is inside iframes, read those with snapshot until a job depends on one.
async page => {
  const c = await page.context().newCDPSession(page), { nodes } = await c.send('Accessibility.getFullAXTree');
  // Chrome passes aria-current and aria-sort on to screen readers, but leaves them out of the tree it gives here
  await c.send('DOM.enable'); const { nodes: dom } = await c.send('DOM.getFlattenedDocument', { depth: -1, pierce: true }); await c.detach();
  const said = new Map(dom.map(d => [d.backendNodeId, (d.attributes || []).flatMap((k, i, a) => i % 2 || !/^aria-(current|sort)$/.test(k) || /^(|false|none)$/.test(a[i + 1]) ? [] : ` [${k.slice(5)}=${a[i + 1].slice(0, 40)}]`).join('')]));
  const by = new Map(nodes.map(n => [n.nodeId, n])), out = [], STATES = ['focused', 'disabled', 'expanded', 'checked', 'pressed', 'selected', 'invalid', 'required', 'readonly', 'hasPopup', 'modal', 'level', 'live'], says = p => ![false, 'false', 'off'].includes(p.value.value);
  const walk = (n, depth, parentName) => {
    const role = n.role?.value || '', name = (n.name?.value || '').replace(/\s+/g, ' ').trim(), typed = /^(textbox|searchbox|spinbutton)$/i.test(role) || (n.properties || []).some(p => p.name === 'editable');
    const show = !n.ignored && (!['InlineTextBox', 'none', 'generic', 'LineBreak'].includes(role) || said.get(n.backendDOMNodeId) || (n.properties || []).some(p => p.name === 'live' && says(p))) && !(role === 'StaticText' && (!name || parentName.includes(name)));
    if (show) out.push('  '.repeat(depth) + (role === 'StaticText' ? 'text' : role) + ` "${name.slice(0, 120)}"` + (n.properties || []).filter(p => STATES.includes(p.name) && (says(p) || ['expanded', 'pressed', 'checked'].includes(p.name))).map(p => ` [${p.name}${p.value.value === true || p.value.value === 'true' ? '' : '=' + p.value.value}]`).join('') + (said.get(n.backendDOMNodeId) || '')
      + (/^(slider|progressbar|meter)$/i.test(role) && n.value ? ` [value=${n.value.value}]` : typed && (n.value?.value ?? '') !== '' ? ' [filled in; a screen reader reads the value, this list hides it]' : '') + (n.description?.value ? ` (described as "${n.description.value.replace(/\s+/g, ' ').slice(0, 120)}")` : ''));
    if (!typed) for (const id of n.childIds || []) if (by.get(id)) walk(by.get(id), depth + (show ? 1 : 0), show ? name : parentName);
  };
  if (nodes[0]) walk(nodes[0], 0, ''); return out.join('\n');
}
