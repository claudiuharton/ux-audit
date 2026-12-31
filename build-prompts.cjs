#!/usr/bin/env node
// Writes each agent's instructions from the templates in prompts/, so no parent has to retype or shorten them.
// Usage: node build-prompts.cjs <output-dir> <agent> [<agent> ...]
//   lens-<lens>-<role>-w<n>[:J-a,J-b]     agents/<id>/prompt.md (all of the role's jobs, or only those)
//   audit-<domain>-<n>                    agents/<id>/prompt.md (its share of the screens in screens.md, worst first)
//   verify-<n>=<lens agent id>[:J-a,J-b]  agents/verify-<n>/prompt.md: step 1, the blind run (all jobs, or only those)
//   check:verify-<n>=<lens agent id>      verify-inputs/verify-<n>.md: step 2, after its blind run, with verify-<n>.json: the records
//                                         in candidates.json whose "verifier" it is and that it has no record of in findings.json yet
//                                         (it marks the parent's own open questions about them in findings.json: the answer takes their place)
//   severity-1, critic-<n>                agents/<id>/prompt.md (severity-1 also gets severity-input.json)
//   editor-<n>                            agents/<id>/prompt.md and input.json: its share of the unchecked fixes in findings.json, about 20
// Reads run-metadata.json and jobs.json, and marks the units of a lens or audit agent in_progress in coverage-ledger.json. In a template {{name}} is a value, {{#a b}}...{{/}} stays when one of the tags is
// on, and {{^a b}}...{{/}} when none is. Prints the one line to send each agent, and notes in versions.json what the run is made with.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { readLines, packs } = require('./build-screens.cjs');
const { SEV } = require('./validate.cjs');

const guide = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'); // Git on Windows may have changed the line ends
const prompt = name => guide(`prompts/${name}.txt`).trimEnd();
const block = (file, heading) => { // the first fenced block under a heading
  const t = guide(file), i = t.search(new RegExp(`^#+ ${heading}.*$`, 'm')), m = i < 0 ? null : t.slice(i).match(/```(?:text|json)\n([\s\S]*?)\n```/);
  if (!m) throw new Error(`${file} has no template under "${heading}"`);
  return m[1];
};
const row = (file, key) => { // a guide's table row, by the name in its first cell
  const l = guide(file).split('\n').find(x => x.startsWith(`| \`${key}\` |`));
  if (!l) throw new Error(`${file} has no table row for "${key}"`);
  return l.split(' | ').map(c => c.replace(/^\| | \|$/g, '').trim());
};
function fill(template, values, tags) {
  const t = template.replace(/\{\{([#^])([\w\- ]+)\}\}([\s\S]*?)\{\{\/\}\}/g, (_, sign, names, text) => names.split(' ').some(n => tags.has(n)) === (sign === '#') ? text : ''), left = t.replace(/\{\{[\w\- ]+\}\}/g, '');
  if (left.includes('{{')) throw new Error(`unfilled ${left.slice(left.indexOf('{{')).split('\n')[0].slice(0, 80)}`); // in the template: a job may quote the app's own {{name}}
  return t.replace(/\{\{([\w\- ]+)\}\}/g, (all, k) => { if (values[k] === undefined) throw new Error(`no value for ${all}`); return values[k]; }).replace(/\n{3,}/g, '\n\n');
}

function buildPrompts(outDir, wanted) {
  outDir = path.resolve(outDir);
  for (const p of [outDir, __dirname]) if (/\s/.test(p)) throw new Error(`"${p}" has a space in it, which breaks the agents' commands: use another folder`);
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8')); } catch (err) { throw new Error(`${f}: ${err.message}`); } };
  const has = f => fs.existsSync(path.join(outDir, f));
  const changed = f => has(f) ? fs.statSync(path.join(outDir, f)).mtimeMs : 0; // only a merge writes notes.json
  const meta = read('run-metadata.json'), [a, b] = meta.targets || [];
  for (const [k, ok] of Object.entries({ run_tag: /^[0-9a-f]{6}$/.test(meta.run_tag), start_dir: path.isAbsolute(meta.start_dir || ''), 'targets[0].url': a && a.url, 'targets[].env (lowercase letters, digits, - and _)': (meta.targets || []).every(t => /^[a-z0-9_-]+$/.test(t.env || '')), login: typeof meta.login === 'boolean', build: meta.build,
    'writes (none, local or approved)': ['none', 'local', 'approved'].includes(meta.writes), 'approved_writes (the kinds the user approved; leave it out if none)': meta.approved_writes ? /^\W*(?!(?:no|not|none|nothing|null|false)\b)\w/i.test(meta.approved_writes) : meta.writes !== 'approved', do_not_open: Array.isArray(meta.do_not_open) })) if (!ok) throw new Error(`run-metadata.json: ${k} is missing or wrong`);
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.(localhost|test))$/.test(new URL(a.url).hostname), parity = meta.writes !== 'none' && meta.approved_writes ? 'approved' : 'none'; // a comparison saves only where both may
  if (meta.writes === 'local' && !local) throw new Error('run-metadata.json: writes "local" needs a local first URL: put the local one first, or use none or approved');
  if (b && meta.writes === 'approved' && local) throw new Error('run-metadata.json: with two URLs, writes is for the first one: use local or none for it, and name what the user approved on the second in approved_writes');
  const plain = t => { const u = new URL(t.url); if (u.username || u.password || u.search || u.hash || /[;&'()|$]/.test(u.pathname)) throw new Error('a target URL has a login, query, fragment or ;parameter: drop it'); return u.href; };

  if (wanted.some(x => /^(lens|audit|verify)-/.test(x))) for (const [f, on] of [['guard.js', meta.writes !== 'none'], ...(b ? [['guard-parity.js', parity === 'approved']] : [])]) {
    const g = has(f) ? fs.readFileSync(path.join(outDir, f), 'utf8') : '', line = /^ *const WRITES = (true|false);/m;
    if (!line.test(g)) throw new Error(`${f} is missing or incomplete: copy checks/guard.js there and fill in ALLOWED and BLOCKED`);
    fs.writeFileSync(path.join(outDir, f), g.replace(line, `  const WRITES = ${on};`));
  }

  const lensParts = lensId => {
    const m = lensId.match(/^lens-(first-timer|expert|mobile|a11y|agent|breaker|parity)-([a-z0-9_-]+)-w\d+(?:r\d+)?$/);
    if (!m) throw new Error(`${lensId} is not lens-<lens>-<role>-w<n>, with a role in lowercase letters, digits, - and _`);
    const [, lens, role] = m, [, text, flags, limits] = row('JOURNEYS.md', lens), [, tries, times] = limits.match(/(\d+) tries, (\d+)×/);
    return { lens, role, text, flags: (flags.match(/`(--[^`]+)`/) || ['', ''])[1], tries, times: +times, pages: lens === 'parity' }; // pages: who compares also looks at what no job passes
  };
  const jobsFor = (id, L, only, reverse) => {
    const all = read('jobs.json'), odd = all.find(j => typeof j.role !== 'string' || /[\s,]/.test(j.role)); if (odd) throw new Error(`jobs.json ${odd.id}: role must be one role: list a job that two roles do once for each, with its own id`);
    if (only && L.lens === 'parity') { L.pages = only.includes('pages') || (L.pages && /-w1$/.test(id)); only = only.filter(x => x !== 'pages'); } // no job in jobs.json: the first agent always gets it, a second try or a checker when it is sent for it
    let jobs = all.filter(j => j.role === L.role && (only ? only.includes(j.id) : j.core || meta.profile === 'deep'));
    if (only ? jobs.length !== only.length : !jobs.length) throw new Error(`jobs.json has no such job for role ${L.role}: ${only || 'core jobs'}`);
    const seen = new Set(), done = [], visit = j => { if (seen.has(j)) return; seen.add(j); (j.needs || []).forEach(n => { const x = all.find(y => y.id === n && y.role === L.role); if (!x) throw new Error(`jobs.json ${j.id}: needs ${n}, which is no job of role ${L.role}`); visit(x); }); done.push(j); };
    (reverse ? [...jobs].reverse() : jobs).forEach(visit); jobs = done; // a verifier goes the other way round, but a job always comes after the ones it needs, which come along even when nobody asked for them
    for (const j of jobs) for (const k of ['id', 'name', 'situation', 'end_state', 'path', 'why', ...(writes(L) === 'local' ? [] : ['stop'])]) if (!j[k] || (k === 'path' && !Array.isArray(j.path))) throw new Error(`jobs.json ${j.id}: ${k} is missing`);
    const mine = j => writes(L) !== 'none' && j.records; for (const j of jobs) if (mine(j) && !j.records[id]) throw new Error(`jobs.json ${j.id}: records has none for ${id}`);
    const knowsPath = ['expert', 'parity'].includes(L.lens);
    return { ids: jobs.map(j => j.id), lines: jobs.map(j => `- ${j.id}: ${j.situation}${mine(j) ? ` Yours to change: ${j.records[id]}.` : ''}\n  ${writes(L) === 'local' ? '' : `Stop point: ${j.stop}. `}Step limit: ${Math.max(10, L.times * j.path.length)}.${knowsPath ? ` Shortest path: ${j.path.join(' > ')}.` : ''}`).join('\n') };
  };
  const jobKinds = ids => read('jobs.json').filter(j => !ids || ids.includes(j.id)).map(j => `- ${j.id} (${j.core ? 'core' : 'secondary'}): done when ${j.end_state}`).join('\n') + (b && (!ids || ids.includes('pages')) ? '\n- pages (secondary): the other pages of the menu, compared on both addresses' : '');
  const writes = L => L && L.lens === 'parity' ? parity : meta.writes;
  const base = id => ({
    'agent-id': id, 'agent-dir': path.join(outDir, 'agents', id), 'rel-dir': `agents/${id}`, 'output-dir': outDir, 'skill-dir': __dirname, 'start-dir': meta.start_dir, 'run-tag': meta.run_tag,
    url: plain(a), 'url b': b ? plain(b) : '', 'name a': b && a.env === b.env ? 'the first address' : a.env, 'name b': b && a.env === b.env ? 'the second address' : b?.env || '', 'auth file': path.join(outDir, 'auth', `${id}.json`), 'approved writes': meta.approved_writes || '', 'user limits': meta.limits || '', 'do-not-open routes': meta.do_not_open.join(', ') || '(none)',
    'severity anchors': guide('SKILL.md').match(/Severity anchors:\n([\s\S]*?) `validate\.cjs` enforces/)[1].trim(), build: meta.build, 'candidate gate': block('JOURNEYS.md', 'Candidate gate').replace('{{build}}', () => meta.build), config: path.join(__dirname, 'checks', 'browser.json'),
  });
  const loggedIn = role => meta.login && role !== 'anon'; // signup and password-reset jobs start logged out
  const needAuth = names => names.forEach(n => { if (!has(`auth/${n}.json`)) throw new Error(`auth/${n}.json is missing`); });
  const unitsOf = (L, jobs) => [...jobs.ids, ...(L.pages ? ['pages'] : [])].map(j => `journey:${j}:${L.lens}:${L.role}:${L.lens === 'parity' ? 'both' : a.env}`);
  const lensPrompt = (id, L, jobs) => {
    if (loggedIn(L.role)) needAuth(L.lens === 'parity' ? [`${id}-a`, `${id}-b`] : L.lens === 'breaker' ? [id, `${id}-back`] : [id]);
    if (L.lens === 'parity' && !b) throw new Error('parity needs a second target in run-metadata.json');
    const v = { ...base(id), lens: L.text, 'open flags': L.flags, tries: L.tries, 'guard file': L.lens === 'parity' ? 'guard-parity.js' : 'guard.js', jobs: jobs.lines, 'coverage ids': unitsOf(L, jobs).join(', '), 'result shape': block('JOURNEYS.md', 'Structured lens result') };
    const locale = L.lens === 'mobile' && has('locale.json');
    if (locale) { v.config = path.join(outDir, 'locale.json'); v.locale = read('locale.json').browser.contextOptions.locale; }
    if (L.lens === 'parity') v['auth file'] = path.join(outDir, 'auth', `${id}-a.json`);
    return fill(prompt('lens'), v, new Set([L.lens, ...(L.pages ? ['pages'] : []), `${writes(L)}-writes`, ...(meta.limits ? ['user-limits'] : []), ...(locale ? ['locale'] : []), ...(loggedIn(L.role) ? ['login'] : []), ...(loggedIn(L.role) && L.lens === 'breaker' ? ['back'] : [])]));
  };

  const start = (id, units) => { // what this agent works on is no longer only planned; a job that came along because another needs it gets its unit here
    if (!has('coverage-ledger.json')) return;
    const ledger = read('coverage-ledger.json');
    for (const c of units) {
      let u = ledger.find(x => x.coverage_id === c); if (!u) ledger.push(u = { coverage_id: c, kind: c.split(':')[0], status: 'planned', attempts: [] });
      const { coverage_id, kind, attempts, ...was } = u, stuck = [was.status, was.outcome, was.b_outcome].includes('blocked'), again = /\dr\d+$/.test(id) && was.agent_id !== id; // -w1r1: sent once more
      if (!['planned', 'deferred'].includes(was.status) && !(again && (stuck || was.status === 'in_progress'))) continue;
      if (stuck) (u.attempts ||= []).push(was);
      Object.assign(u, { status: 'in_progress', agent_id: id, evidence: [], fingerprints: [], unresolved: [], outcome: undefined, b_outcome: undefined });
    }
    fs.writeFileSync(path.join(outDir, 'coverage-ledger.json'), JSON.stringify(ledger, null, 1) + '\n');
  };

  return wanted.map(arg => {
    const [left, right] = arg.split('='), check = left.startsWith('check:'), [id, some] = left.replace(/^check:/, '').split(':'), dir = path.join(outDir, 'agents', id), whose = right || (check && has(`agents/${id}/repeats.txt`) && fs.readFileSync(path.join(dir, 'repeats.txt'), 'utf8'));
    let text, file = path.join(dir, 'prompt.md');
    if (/^lens-/.test(id)) { const L = lensParts(id), jobs = jobsFor(id, L, some && some.split(',')); text = lensPrompt(id, L, jobs); start(id, unitsOf(L, jobs)); }
    else if (/^verify-\d+$/.test(id) && whose) {
      const [lensId, named] = whose.split(':'), L = lensParts(lensId), kind = x => String(x).replace(/-w\d+(r\d+)?$/, ''); // its lens and role: also what a second wave or a second try did
      const had = (has('coverage-ledger.json') ? read('coverage-ledger.json') : []).filter(u => kind(u.agent_id) === kind(lensId)).map(u => u.coverage_id.split(':')[1]);
      const usual = read('jobs.json').filter(j => (j.core || meta.profile === 'deep') && had.includes(j.id)).map(j => j.id), jobs = jobsFor(id, L, named ? named.split(',') : usual.length ? [...usual, ...had.filter(j => j === 'pages')] : had.length ? had : undefined, true);
      if (!check) {
        const lens = lensPrompt(id, L, jobs), from = lens.indexOf(L.lens === 'parity' ? '\nTWO SESSIONS\n' : '\nSETUP\n'), to = lens.indexOf('\nCANDIDATES\n');
        if (from < 0 || to < from) throw new Error('prompts/lens.txt lost its SETUP or CANDIDATES line');
        text = fill(prompt('verify-1'), { ...base(id), lens: L.lens, 'lens text': L.text, jobs: jobs.lines, 'lens blocks': lens.slice(from, to).trim() }, new Set([L.lens, `${writes(L)}-writes`]));
        fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'repeats.txt'), right); // for step 2 and build-report.cjs
      } else {
        if (!has(`agents/${id}/steps.jsonl`)) throw new Error(`${id} has no steps.jsonl yet: its blind run comes first`);
        if (changed(`agents/${id}/result.json`) > changed('notes.json')) throw new Error(`${id} has answered: run merge-results.cjs first`);
        const cands = read('candidates.json'), found = has('findings.json') ? read('findings.json') : [], done = found.filter(f => f.verified_by === id).map(f => f.fingerprint);
        const mine = cands.filter(c => c.verifier === id && !done.includes(c.fingerprint)), own = mine.find(c => (c.found_by || []).includes(id));
        if (!mine.length) throw new Error(done.length ? `${id} has checked every record in candidates.json with "verifier": "${id}"` : `no record in candidates.json has "verifier": "${id}"`);
        if (own) throw new Error(`${id} found ${own.fingerprint} itself: give it to another verifier`);
        const two = b && L.lens !== 'parity' && mine.find(c => c.only_on); if (two) throw new Error(`${two.fingerprint} has only_on, so its verifier must see both addresses: give it to one that repeats a lens-parity agent`);
        const SHOWN = ['fingerprint', 'title', 'domain', 'only_on', 'heuristic', 'wcag', 'screen', 'element', 'journey', 'expected', 'observed', 'effect', 'needs_fresh_state', 'conditions', 'reproduction', 'evidence', 'found_by', 'prior']; // no severity and no fix: they would lead the verifier
        const rated = c => Math.max(0, ...(c.evidence || []).map(x => { const [, log, j, step] = String(x.ref).match(/^(agents\/lens-[^/]+\/steps\.jsonl)#(.+)\/(\d+)$/) || []; const l = (log && has(log) ? readLines(path.join(outDir, log)) : []).find(l => l && l.job === j && String(l.step) === step); return Math.max(Number(l?.confusion) || 0, Number(l?.b?.confusion) || 0); })); // "both rated it >= 4" makes a finding high
        fs.mkdirSync(path.join(outDir, 'verify-inputs'), { recursive: true });
        fs.writeFileSync(path.join(outDir, 'verify-inputs', `${id}.json`), JSON.stringify({ candidates: mine.map(c => { const why = (c.root_causes || [])[0] || {}; return { ...Object.fromEntries(SHOWN.filter(k => c[k] !== undefined).map(k => [k, c[k]])), heuristic: c.heuristic || why.heuristic, root_cause: why.cause, confusion: rated(c) || undefined }; }),
          known: [...cands.filter(c => !mine.includes(c)), ...(has('prior-findings.json') ? read('prior-findings.json').filter(p => p.out_of_scope && p.verdict !== 'rejected') : [])].map(c => `${c.fingerprint}: ${c.title}`) }, null, 1)); // so that it doesn't report them as new
        const domains = [...new Set(mine.map(c => c.domain))], files = domains.map(d => d === 'agent' ? 'AI-AGENTS.md' : d === 'parity' ? 'RESILIENCE-AND-PERFORMANCE.md' : row('SCREEN-AUDITS.md', d)[1].match(/[A-Z-]+\.md/)[0]);
        const fresh = `auth/fresh-${L.role}.json`, others = [...new Set(read('jobs.json').map(j => j.role))].filter(r => r !== L.role && loggedIn(r) && has(`auth/${id}-${r}.json`)); // to compare what two logins see
        text = fill(prompt('verify-2'), { ...base(id), companions: files.map(f => path.join(__dirname, f)).join(', '), 'job kinds': jobKinds([...jobs.ids, ...mine.map(c => c.journey?.job)]), 'fresh file': path.join(outDir, fresh), 'other logins': others.map(r => `${r}: ${path.join(outDir, 'auth', `${id}-${r}.json`)}`).join(', ') || 'none' }, new Set([L.lens, ...(done.length ? ['again'] : []), has(fresh) ? 'fresh' : 'no-fresh', ...(domains.includes('a11y') ? ['a11y'] : []), ...(loggedIn(L.role) || others.length ? ['roles'] : [])]));
        file = path.join(outDir, 'verify-inputs', `${id}.md`);
        const open = found.filter(f => !f.verified_by && mine.some(c => c.fingerprint === f.fingerprint)); for (const f of open) f.second_look = id;
        if (open.length) fs.writeFileSync(path.join(outDir, 'findings.json'), JSON.stringify(found, null, 1) + '\n');
        const told = f => { try { return read(`agents/${id}/${f}`); } catch { return {}; } }, last = told('result.json');
        if (Array.isArray(last.records)) { // its next answer holds only the new set: merge-results.cjs still reads the earlier records, the latest first. A broken answer stays, for the agent to overwrite
          fs.writeFileSync(path.join(dir, 'result-old.json'), JSON.stringify({ ...last, records: [...last.records, ...(told('result-old.json').records || [])] })); fs.rmSync(path.join(dir, 'result.json'));
        }
      }
    } else if (/^audit-[a-z0-9]+-\d+(?:r\d+)?$/.test(id)) {
      const [, domain, n] = id.match(/^audit-(.+)-(\d+)(?:r\d+)?$/), [, companion, rubric] = row('SCREEN-AUDITS.md', domain);
      const all = [...fs.readFileSync(path.join(outDir, 'screens.md'), 'utf8').matchAll(/^## (S-\S+)$/gm)].map(m => m[1]), size = Math.ceil(all.length / packs(all.length)), screens = all.slice(size * (n - 1), size * n);
      if (!screens.length) throw new Error(`screens.md has no screens left for ${id}`);
      const roles = [...new Set(read('jobs.json').map(j => j.role))].filter(loggedIn), authOf = r => path.join(outDir, 'auth', `${id}-${r}.json`);
      needAuth([...roles.map(r => `${id}-${r}`), ...(roles.length && domain === 'perf' ? [`${id}-back`] : [])]);
      const sent = has('agents') ? fs.readdirSync(path.join(outDir, 'agents')).filter(d => /^lens-/.test(d)) : [], phone = sent.length && sent.every(d => /^lens-mobile-/.test(d)); // a phones-only run
      const repo = meta.source && meta.source.repo, fresh = domain === 'ux' ? roles.map(r => path.join(outDir, 'auth', `fresh-${r}.json`)).filter(f => fs.existsSync(f)) : [];
      text = fill(prompt('auditor'), { ...base(id), 'open flags': phone || domain === 'responsive' ? row('JOURNEYS.md', 'mobile')[2].match(/`(--[^`]+)`/)[1] : '', 'auth file': roles.length ? authOf(roles[0]) : '', role: roles[0] || '', 'fresh files': fresh.join(' or '), 'other logins': roles.slice(1).map(r => `${r}: ${authOf(r)}`).join(', '), domain, companion: companion.match(/[A-Z-]+\.md/)[0], rubric, screens: screens.join(', '), repo: repo || '', 'result shape': block('SCREEN-AUDITS.md', 'Structured auditor result') },
        new Set([domain, ...(roles.length ? ['login'] : []), ...(roles.length > 1 ? ['roles'] : []), ...(roles.length && read('jobs.json').some(j => j.role === 'anon') ? ['anon'] : []), ...(fresh.length ? ['fresh'] : []), ...(roles.length && domain === 'perf' ? ['back'] : []), ...(repo ? ['source'] : []), ...(rubric === 'none' ? [] : ['rubric']), ...(meta.limits ? ['user-limits'] : []), ...(meta.writes === 'local' ? ['submits'] : [])]));
      start(id, screens.map(s => `screen:${s}:${domain}`));
    } else if (id === 'severity-1') {
      const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'), weight = (r, x) => 4 * (slug(path.parse(String(x.ref)).name) === slug(r.fingerprint)) + 2 * String(x.ref).startsWith(`agents/${r.verified_by}/`) + /\.(png|jpe?g|webp)$/i.test(x.ref); // the picture named after the problem, then the checker's others
      const confirmed = read('findings.json').filter(r => r.verdict === 'confirmed').map(({ severity, severity_votes, priority_rationale, doubt, ...r }) => ({ ...r, evidence: [...(r.evidence || [])].sort((a, b) => weight(r, b) - weight(r, a)).slice(0, 3) })); // nobody can view the hundreds of pictures of a full run
      fs.writeFileSync(path.join(outDir, 'severity-input.json'), JSON.stringify(confirmed, null, 1));
      text = fill(prompt('severity'), { ...base(id), 'job kinds': jobKinds() }, new Set());
    } else if (/^critic-\d+$/.test(id)) text = fill(prompt('critic'), base(id), new Set());
    else if (/^editor-\d+$/.test(id)) { // a screen's problems stay together, the screens with the worst ones first
      const every = read('findings.json'), found = every.filter(f => f.verdict !== 'rejected'), all = found.filter(f => f.fix && f.fix.change && !f.edited_by), past = Math.max(0, ...every.map(f => +String(f.edited_by).slice(7) || 0)), lead = f => found.find(x => x.fingerprint === f.part_of) || f, at = f => (lead(f).screen || {}).url || '', bad = f => SEV.indexOf(lead(f).severity);
      const worst = f => Math.max(...all.filter(x => at(x) === at(f)).map(bad)), order = all.map(f => [f, worst(f)]).sort(([a, x], [b, y]) => y - x || at(a).localeCompare(at(b)) || bad(b) - bad(a) || lead(a).fingerprint.localeCompare(lead(b).fingerprint) || !!a.part_of - !!b.part_of).map(([f]) => f);
      const size = Math.ceil(all.length / Math.ceil(all.length / 20)), shares = [], k = id.slice(7) - past;
      for (const f of order) if (!shares.length || (shares.at(-1).length >= size && !f.part_of)) shares.push([f]); else shares.at(-1).push(f); // what one change settles stays in one hand
      const n = shares.length, mine = shares[k - 1] || [], cands = read('candidates.json'), old = has('prior-findings.json') ? read('prior-findings.json') : [], repo = meta.source && meta.source.repo;
      if (!mine.length) throw new Error(n ? `${all.length} fixes are unchecked: that takes editor-${past + 1}${n > 1 ? ` to editor-${past + n}` : ''}, not ${id}` : 'every fix has been checked');
      const first = +id.slice(7) === 1 || (k === 1 && !every.some(f => f.edited_by === 'editor-1')); // it reads the report too
      const line = f => `${f.fingerprint} | ${f.severity || 'open question'}${f.part_of ? `, part of ${f.part_of}` : ''} | ${f.title} | ${String((f.fix || {}).change || '').slice(0, 200)} | ${(f.fix || {}).location || 'no file'}`;
      const late = (has('agents') ? fs.readdirSync(path.join(outDir, 'agents')) : []).find(a => /^editor-\d+$/.test(a) && changed(`agents/${a}/result.json`) > changed('notes.json'));
      if (late) throw new Error(`${late} has answered: run merge-results.cjs first, then validate.cjs says who is missing`);
      fs.mkdirSync(dir, { recursive: true }); if (has(`agents/${id}/result.json`)) fs.renameSync(path.join(dir, 'result.json'), path.join(dir, 'result-old.json')); // its answer came too late, and must not count as the new one
      fs.writeFileSync(path.join(dir, 'input.json'), JSON.stringify({
        yours: mine.map(({ severity_votes, hit_blind, found_by, verified_by, evidence, edited_by, ...f }) => ({ ...f, seen: (evidence || []).map(x => x.description), auditors: ((cands.find(c => c.fingerprint === f.fingerprint) || {}).root_causes || []).map(({ by, cause, fix, location, tried }) => ({ by, cause, fix, location, tried })) })),
        others: found.filter(f => !mine.includes(f)).map(line),
        ...(first ? { report: has('report.json') ? read('report.json') : null, earlier: old.filter(p => p.verdict !== 'rejected' && !every.some(f => f.fingerprint === p.fingerprint)).map(p => `${p.fingerprint} | ${p.verdict === 'confirmed' ? p.severity : 'open question'} | ${p.title}`) } : {}) }, null, 1));
      text = fill(prompt('editor'), { ...base(id), repo: repo || '' }, new Set([repo ? 'source' : 'no-source', ...(first ? ['report'] : [])]));
    }
    else throw new Error(`unknown agent "${arg}"`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text + '\n');
    return `${id}: Read ${file} and follow it exactly. It is your whole brief: reply only as it says.`;
  });
}

// Two audits can only be compared when their reports say what made them. A second line means that something was updated during the run.
function recordVersions(outDir, run = cmd => execSync(cmd, { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  const ask = cmd => { try { return run(cmd).trim() || 'unknown'; } catch { return 'unknown'; } };
  const skill = fs.existsSync(path.join(__dirname, '.git')) ? ask('git describe --always --dirty') : 'unknown'; // without its own .git, Git would name the version of whatever repo is around it
  const axe = (guide('checks/axe.min.js').match(/axe v([\d.]+)/) || [])[1] || 'unknown';
  const file = path.join(outDir, 'versions.json'), seen = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const now = `ux-audit ${skill}, playwright-cli ${ask('playwright-cli --version')}, Node ${process.versions.node}, axe-core ${axe}`;
  if (!seen.includes(now)) fs.writeFileSync(file, JSON.stringify([...seen, now], null, 1));
}

module.exports = { buildPrompts, fill, recordVersions };

if (require.main === module) {
  const [out, ...agents] = process.argv.slice(2);
  if (!out || !agents.length) { console.error('usage: node build-prompts.cjs <output-dir> <agent> [<agent> ...]'); process.exit(2); }
  try { const lines = buildPrompts(out, agents); recordVersions(out); console.log(lines.join('\n')); } catch (err) { console.error(`build-prompts: ${err.message}`); process.exit(1); }
}
