// Run: node validate.test.cjs
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { validateFindings, validateLedger, main } = require('./validate.cjs');

// A fake run folder so evidence refs resolve.
const run = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-audit-test-'));
for (const f of ['agents/lens-first-timer-member-w1/steps.jsonl', 'agents/verify-1/steps.jsonl', 'agents/verify-2/steps.jsonl']) {
  fs.mkdirSync(path.dirname(path.join(run, f)), { recursive: true });
  fs.writeFileSync(path.join(run, f), '{}\n');
}
const opts = { baseDir: run };

const ok = {
  verdict: 'confirmed', fingerprint: 'S-invoices-new:client-field:saves-when-empty', title: 'Invoice saves with no client',
  domain: 'ux', heuristic: 'HEURISTICS.md#Error prevention', screen: { id: 'S-invoices-new', url: '/invoices/new', state: 'form, client empty' },
  journey: { job: 'J-create-invoice', step: 3, lenses: ['first-timer'] },
  expected: 'error on empty Client', observed: '"Saved" shown', effect: 'invoice with no client created', root_cause: 'no required constraint',
  evidence: [
    { kind: 'step_log', ref: 'agents/lens-first-timer-member-w1/steps.jsonl#3', description: 'saved with empty client' },
    { kind: 'step_log', ref: 'agents/verify-1/steps.jsonl#2', description: 'reproduced' },
  ],
  reproduction: ['open /invoices/new', 'fill Amt 100', 'click Go'], severity: 'high', priority_rationale: 'wrong data on core job',
  fix: { change: 'mark Client required, inline error', location: null }, found_by: ['lens-first-timer-member-w1'], verified_by: 'verify-1', prior: 'new',
};
const nv = { verdict: 'needs_validation', fingerprint: 'S-home:hero:term-unclear', title: 't', domain: 'content', hypothesis: 'h', blocker: 'b',
  evidence: [{ kind: 'step_log', ref: 'agents/verify-1/steps.jsonl#1', description: 'd' }], found_by: ['lens-expert-member-w1'], verified_by: 'verify-1',
  validation_plan: [{ method: 'comprehension test', participants: '5 members', task: 't', success_signal: 's' }] };
const clone = (o, patch) => Object.assign(JSON.parse(JSON.stringify(o)), patch);
const one = (recs, o = opts) => validateFindings(recs, o).join('\n');

// findings
assert.strictEqual(one([ok, nv]), '');
assert.match(one([clone(ok, { verified_by: 'lens-first-timer-member-w1' })]), /independent/);
assert.match(one([clone(nv, { verified_by: 'lens-expert-member-w1' })]), /independent/, 'independence applies to needs_validation too');
assert.match(one([clone(ok, { evidence: [ok.evidence[0]] })]), /file the verifier wrote/);
assert.match(one([clone(ok, { evidence: [{ kind: 'screenshot', ref: '/etc/passwd', description: 'x' }, ok.evidence[1]] })]), /relative/);
assert.match(one([clone(ok, { evidence: [{ kind: 'screenshot', ref: 'agents/verify-1/missing.png', description: 'x' }] })]), /not an existing file/);
assert.match(one([clone(ok, { journey: null })]), /capped at low/);
assert.strictEqual(one([clone(ok, { journey: null, domain: 'a11y', heuristic: 'ACCESSIBILITY.md#Keyboard operable', wcag: ['2.1.1'], severity: 'medium' })]), '');
for (const h of ['HEURISTICS.md#Made up', 'SKILL.md#critical', 'JOURNEYS.md#Lenses', 'HEURISTICS.md#Core discipline'])
  assert.match(one([clone(ok, { heuristic: h })]), /not a \*\*class\*\*/, h);
assert.match(one([clone(ok, { journey: { job: 'J', step: 1, lenses: [1] } })]), /journey must be/);
assert.match(one([clone(nv, { found_by: [null] })]), /found_by/);
assert.match(one([ok, ok]), /duplicate fingerprint/);
assert.match(one([clone(nv, { severity: 'low' })]), /must not have severity/);
assert.match(one([clone(ok, { prior: 'maybe' })]), /prior must be/);
assert.match(one([{ verdict: 'rejected', fingerprint: 'y', title: 't', reason: 'fixed', prior: 'fixed', verified_by: 'verify-2' }]), /needs --prior/);
assert.match(validateFindings({ not: 'array' }).join(), /must be a JSON array/);

// round-2 findings rules
assert.match(one([clone(ok, { evidence: [ok.evidence[0], { kind: 'step_log', ref: 'agents/verify-1/', description: 'dir' }] })]), /not an existing file|wrote/, 'a directory is not evidence');
assert.match(one([clone(ok, { evidence: [ok.evidence[0], ok.evidence[1], { kind: 'step_log', ref: '#3', description: 'x' }] })]), /needs a file path/);
for (const h of ['ACCESSIBILITY.md#critical', 'VISUAL-DESIGN.md#own design system first', 'RESILIENCE-AND-PERFORMANCE.md#outcome'])
  assert.match(one([clone(ok, { heuristic: h })]), /not a \*\*class\*\*/, h);
assert.match(one([clone(ok, { domain: 'a11y', heuristic: 'ACCESSIBILITY.md#Keyboard operable' })]), /must cite wcag/);

// ledger
const unit = { coverage_id: 'journey:J-create-invoice:first-timer:member:local', kind: 'journey', status: 'planned', agent_id: null, evidence: [], fingerprints: [], unresolved: [] };
assert.deepStrictEqual(validateLedger([unit]), []);
assert.match(validateLedger([clone(unit, { coverage_id: 'journey:J-create-invoice:first-timer:local' })]).join(), /bad coverage_id/, 'journey ids need a role');
assert.match(validateLedger([clone(unit, { coverage_id: 'screen:S-home:taste', kind: 'screen' })]).join(), /bad coverage_id/);
assert.match(validateLedger([unit], { complete: true }).join(), /still planned/);
assert.match(validateLedger([], { complete: true }).join(), /empty/);
assert.match(validateLedger([clone(unit, { status: 'covered', agent_id: 'lens-first-timer-member-w1' })]).join(), /evidence must be non-empty/);
assert.deepStrictEqual(validateLedger([clone(unit, { status: 'blocked', agent_id: 'lens-first-timer-member-w1', unresolved: ['app down'] })]), [], 'blocked may have no evidence');
const cand = clone(unit, { status: 'candidate', agent_id: 'lens-first-timer-member-w1', evidence: ['agents/lens-first-timer-member-w1/steps.jsonl'], fingerprints: [ok.fingerprint] });
assert.deepStrictEqual(validateLedger([cand], { findings: [ok], complete: true, baseDir: run }), []);
assert.match(validateLedger([cand], { findings: [], complete: true }).join(), /no record/);
assert.match(validateLedger([cand], { findings: { not: 'array' }, complete: true }).join(), /^$|no record/, 'non-array findings must not crash');
assert.match(validateLedger([clone(cand, { evidence: ['/etc/passwd'] })]).join(), /under agents/);
assert.match(validateLedger([clone(cand, { evidence: ['agents/someone-else/steps.jsonl'] })]).join(), /unit's own agent/);
assert.match(validateLedger([clone(cand, { fingerprints: [1, null] })]).join(), /fingerprint strings/);
assert.match(validateLedger([clone(unit, { agent_id: 123 })]).join(), /must be null/);
assert.match(validateLedger([clone(unit, { status: 'toString' })]).join(), /status must be one of/);
assert.match(validateLedger([clone(unit, { status: 'out_of_scope', unresolved: ['x'] })], { findings: [], complete: true }).join(), /no journey unit was covered/);
assert.match(validateLedger([cand], { findings: [ok, clone(nv, {})], complete: true, baseDir: run }).join(), /not linked from any ledger unit/);
assert.match(validateLedger([cand], { findings: [clone(ok, { journey: { job: 'nope', step: 999, lenses: ['made-up-lens'] }, severity: 'critical' })] }).join(), /matches no journey unit/, 'invented journey cannot bypass caps');
assert.match(validateLedger([clone(unit, { status: 'deferred' })]).join(), /unresolved must be non-empty/);

// CLI
fs.writeFileSync(path.join(run, 'findings.json'), JSON.stringify([ok]));
fs.writeFileSync(path.join(run, 'ledger.json'), JSON.stringify([cand]));
assert.strictEqual(main([path.join(run, 'findings.json')]).code, 0, 'findings-only invocation works');
assert.strictEqual(main([path.join(run, 'findings.json'), '--ledger', path.join(run, 'ledger.json'), '--complete']).code, 0);
assert.strictEqual(main(['--ledger', path.join(run, 'ledger.json')]).code, 0);
assert.strictEqual(main([path.join(run, 'findings.json'), '--complet']).code, 2, 'unknown flags are rejected');
assert.strictEqual(main(['--ledger', path.join(run, 'ledger.json'), '--complete']).code, 2, '--complete needs findings');
fs.writeFileSync(path.join(run, 'obj.json'), '{"a":1}');
assert.strictEqual(main([path.join(run, 'obj.json'), '--ledger', path.join(run, 'ledger.json')]).code, 1, 'object findings fail cleanly');

// round-3 rules
assert.deepStrictEqual(validateFindings(require('./report-schema.json').examples, {}), [], 'schema examples must validate');
assert.match(one([clone(ok, { verified_by: 'audit-ux-1', evidence: [ok.evidence[0], { kind: 'step_log', ref: 'agents/lens-first-timer-member-w1/steps.jsonl#3', description: 'x' }] })]), /verifier id/, 'only verify-<n> verifies');
fs.writeFileSync(path.join(run, 'agents/verify-1/empty.png'), '');
assert.match(one([clone(ok, { evidence: [ok.evidence[0], { kind: 'screenshot', ref: 'agents/verify-1/empty.png', description: 'x' }] })]), /non-empty file/);
assert.match(one([clone(ok, { journey: null, domain: 'a11y', heuristic: 'ACCESSIBILITY.md#Keyboard operable', wcag: ['2.1.1'], severity: 'high' })]), /capped|severity/, 'a11y with no journey is capped at medium');
assert.match(validateLedger([clone(unit, { status: 'in_progress', agent_id: 'lens-first-timer-member-w1' }), cand], { findings: [ok], complete: true, baseDir: run }).join(), /in_progress|planned|still/, 'in_progress is not complete');
const regression = clone(ok, { prior: 'still-open', journey: { job: 'J-old-job', step: 2, lenses: ['expert'] } });
assert.deepStrictEqual(validateLedger([cand], { findings: [ok, regression], complete: true, baseDir: run }), [], 'regression checks need no ledger unit');

// --prior (round 5)
assert.match(one([clone(ok, { prior: 'still-open' })]), /needs --prior/);
assert.match(validateFindings([clone(ok, { prior: 'still-open' })], { ...opts, prior: [clone(ok, { fingerprint: 'S-x:y:z' })] }).join(), /no confirmed finding/);
assert.deepStrictEqual(validateFindings([clone(ok, { prior: 'still-open' })], { ...opts, prior: [ok] }), []);

// build-screens
const { screenIdFromUrl, build } = require('./build-screens.cjs');
assert.strictEqual(screenIdFromUrl('http://localhost:3000/invoices/42/edit?x=1#top'), 'S-invoices-id-edit');
assert.strictEqual(screenIdFromUrl('/'), 'S-home');
assert.strictEqual(screenIdFromUrl('/users/@me'), 'S-users--me');
assert.strictEqual(screenIdFromUrl('/#/settings/profile'), 'S-settings-profile');
assert.strictEqual(screenIdFromUrl('/p/3f2a9c1e-1111-2222-3333-444455556666'), 'S-p-id');
const lens = path.join(run, 'agents/lens-first-timer-member-w1');
fs.writeFileSync(path.join(lens, 'steps.jsonl'), [
  { job: 'J-a', step: 1, screen: 'S-home', url: '/', confusion: 1, intent: 'start' },
  { job: 'J-a', step: 2, screen: 'S-invoices-new', url: '/invoices/new?invite=PLACEHOLDER-q', state: 'form, client empty', confusion: 4, element: 'Client field', screenshot: 'agents/lens-first-timer-member-w1/J-a-s2.png' },
  { job: 'J-a', outcome: 'gave-up', steps: 2 },
  { job: 'J-b', step: 1, screen: 'S-wrong', url: '/invoices/7', confusion: 2 },
].map(o => JSON.stringify(o)).join('\n') + '\nnot json\n');
fs.writeFileSync(path.join(lens, 'scan-S-invoices-new.json'), JSON.stringify({ url: 'http://localhost/invoices/new', counts: { 'label-missing': 2 } }));
const res = build(run);
{ // round 10: states and screenshots reach the pack, query strings don't
  const md = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
  assert.ok(md.includes('agents/lens-first-timer-member-w1/J-a-s2.png'), 'screenshot listed');
  assert.ok(md.includes('form, client empty'), 'state listed');
  assert.ok(!md.includes('PLACEHOLDER-q'), 'query string stripped');
}
assert.deepStrictEqual(res.screens[0], 'S-invoices-new', 'failed screen sorts first');
assert.ok(res.mismatches.some(m => m.includes('S-wrong') && m.includes('S-invoices-id')));
const md = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
assert.match(md, /Failed\/abandoned here: lens-first-timer-member-w1 J-a: gave-up/);
assert.match(md, /label-missing 2/);

// build-screens, round 3
assert.strictEqual(screenIdFromUrl('/app/#/settings'), 'S-app-settings');
assert.strictEqual(screenIdFromUrl('/oauth2callback'), 'S-oauth2callback');
assert.strictEqual(screenIdFromUrl('/projects/acme/board', ['/projects/:id/board']), 'S-projects-id-board');
fs.writeFileSync(path.join(run, 'routes.json'), JSON.stringify(['/projects/:id']));
fs.writeFileSync(path.join(run, 'agents/lens-stray-file'), 'not a dir');
const par = path.join(run, 'agents/lens-parity-member-w1'); fs.mkdirSync(par);
fs.writeFileSync(path.join(par, 'steps.jsonl'), [
  { job: 'J-a', step: 1, url: '/projects/acme', outcome: 'different', confusion: 1, observed: 'A shows 3 rows\n## S-forged', b: { observed: 'B shows 0 rows' } },
  { job: 'J-a', step: 2, url: '/projects/globex', outcome: 'same', confusion: 1 },
  { job: 'J-a', step: 3, screen: 'S-modal-confirm', confusion: 5, element: 'Confirm dialog' },
  { job: 'J-a', outcome: 'done', steps: 3 },
].map(o => JSON.stringify(o)).join('\n'));
const res3 = build(run);
assert.ok(res3.screens.includes('S-projects-id') && !res3.screens.includes('S-projects-acme'), 'routes.json merges slugs');
assert.ok(res3.screens.includes('S-modal-confirm'), 'step without url falls back to the logged screen');
const md3 = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
assert.ok(!/^## S-forged/m.test(md3), 'logged text cannot forge a heading');
assert.match(md3, /A shows 3 rows ## S-forged/);
assert.match(md3, /\(1 calm not shown\)/, 'parity step lines are kept, calm ones counted');

// build-screens, round 4
assert.strictEqual(screenIdFromUrl('/projects/new', ['/projects/:id', '/projects/new']), 'S-projects-new', 'literal route beats pattern');
fs.writeFileSync(path.join(par, 'steps.jsonl'), fs.readFileSync(path.join(par, 'steps.jsonl'), 'utf8') + '\n' + [
  { job: 'J-b', step: 1, url: 'chrome-error://chromewebdata/', confusion: 4 },
  { job: 'J-b', step: 2, url: 'http://', confusion: 4 },
].map(o => JSON.stringify(o)).join('\n'));
const res4 = build(run);
assert.ok(!res4.screens.includes('S-home') || res3.screens.includes('S-home'), 'chrome-error is not S-home');
assert.ok(res4.mismatches.some(m => m.includes('not an app screen')) && res4.mismatches.some(m => m.includes('bad url')));
fs.writeFileSync(path.join(run, 'routes.json'), '{"a":1}');
assert.throws(() => build(run), /array of strings/);
fs.rmSync(path.join(run, 'routes.json'));

// round 11: tokens in paths and fragments never reach screen IDs or screens.md
assert.strictEqual(screenIdFromUrl('/reset/PLACEHOLDER-pathtoken'), 'S-reset-id');
assert.strictEqual(screenIdFromUrl('/invoices/:id/edit'), 'S-invoices-id-edit', 'logged :id matches a real id');
assert.strictEqual(screenIdFromUrl('/reset/PLACEHOLDER-tok'), 'S-reset-id', 'short mixed-case tokens are ids');
assert.strictEqual(screenIdFromUrl('/docs/GettingStarted'), 'S-docs-GettingStarted', 'PascalCase words stay');
for (const r of ['accountSettings', 'two_factor_authentication', 'API-reference', 'getting-started.html']) assert.strictEqual(screenIdFromUrl('/' + r), 'S-' + r.replace(/[^A-Za-z0-9._-]/g, '-'), r + ' is a route, not an id');
assert.strictEqual(screenIdFromUrl('/account-settings-notifications'), 'S-account-settings-notifications', 'plain slugs stay');
fs.writeFileSync(path.join(par, 'steps.jsonl'), fs.readFileSync(path.join(par, 'steps.jsonl'), 'utf8') + '\n' + [
  { job: 'J-t', step: 1, url: 'http://localhost/reset/PLACEHOLDER-pathtoken', confusion: 4, outcome: 'different', b: { url: '/invite/PLACEHOLDERabcdefghijk', observed: 'x' } },
  { job: 'J-t', step: 2, url: 'http://PLACEHOLDER-user:PLACEHOLDER-pw' + '@localhost/cb#access_tok' + 'en=PLACEHOLDER-fragtoken', confusion: 4, errors: ['GET http://localhost/api?api_k' + 'ey=PLACEHOLDER-err 500'] },
  { job: 'J-t', step: 3, url: 'http://localhost/app#/projects/PLACEHOLDER0123456789?x=PLACEHOLDER-hq', confusion: 4 },
].map(o => JSON.stringify(o)).join('\n'));
build(run);
const mdTok = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
assert.ok(!/PLACEHOLDER/.test(mdTok), 'no path, fragment or hash-route token in screens.md: ' + (mdTok.match(/.{30}PLACEHOLDER.{20}/) || [''])[0]);
assert.match(mdTok, /\/reset\/:id/);

// round 6
assert.match(main([path.join(run, 'findings.json'), '--complete']).out.join(), /needs findings.json and --ledger/);
assert.match(validateFindings([clone(ok, { prior: 'fixed' })], opts).join(), /needs verdict rejected/);
assert.match(one([clone(ok, { conditions: 3 })]), /conditions must be a string/);
assert.deepStrictEqual(validateFindings([clone(ok, { conditions: 'viewport 320x800' })], opts), []);

// round 7
assert.match(validateFindings([{ ...clone(ok, { prior: 'new' }), verdict: 'rejected' }], opts).join(), /rejected record can only carry prior "fixed"/);

// build-screens, round 5
assert.strictEqual(screenIdFromUrl('/%C3%BCbersicht'), screenIdFromUrl('/übersicht'), 'encoded and raw paths agree');
fs.writeFileSync(path.join(par, 'steps.jsonl'), fs.readFileSync(path.join(par, 'steps.jsonl'), 'utf8') + '\nnull\n7\n' +
  JSON.stringify({ job: 'J-c', step: 1, url: '/reports', outcome: 'different', confusion: 1, observed: 'A total 10', b: { url: '/reports', observed: 'B total 12' } }));
fs.writeFileSync(path.join(par, 'scan-err.json'), JSON.stringify({ url: 'chrome-error://chromewebdata/', counts: { 'h1-missing': 9 } }));
const res5 = build(run);
const md5 = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
assert.match(md5, /B: \/reports → B total 12/, 'parity side B is shown');
assert.ok(!/h1-missing 9/.test(md5), 'scan of an error page is skipped');
assert.ok(res5.screens.includes('S-reports'));

// build-screens, round 6: off-host steps and scans skipped, early failures listed, bad counts ignored
fs.writeFileSync(path.join(run, 'run-metadata.json'), JSON.stringify({ targets: [{ url: 'http://localhost:3000/', env: 'local', allowed_hosts: ['localhost'] }] }));
fs.writeFileSync(path.join(par, 'steps.jsonl'), fs.readFileSync(path.join(par, 'steps.jsonl'), 'utf8') + '\n' + [
  { job: 'J-d', step: 1, url: 'https://twitter.com/', confusion: 4 },
  { job: 'J-d', step: 2, url: '//evil.example/x', confusion: 4 },
  { job: 'J-e', outcome: 'failed', steps: 0 },
].map(o => JSON.stringify(o)).join('\n'));
fs.writeFileSync(path.join(par, 'scan-nan.json'), JSON.stringify({ url: 'http://localhost/reports', counts: { 'h1-missing': 'x' } }));
const res6 = build(run);
const md6 = fs.readFileSync(path.join(run, 'screens.md'), 'utf8');
assert.ok(!md6.includes('twitter.com') && !res6.screens.includes('S-x'), 'off-host steps are not screens');
assert.ok(res6.mismatches.filter(m => m.includes('off-host')).length === 2);
assert.match(md6, /Failed before reaching any screen: lens-parity-member-w1 J-e: failed/);
assert.ok(!md6.includes('NaN'));
fs.writeFileSync(path.join(par, 'steps.jsonl'), fs.readFileSync(path.join(par, 'steps.jsonl'), 'utf8') + '\n' +
  JSON.stringify({ job: 'J-f', step: 1, url: 'https://localhost/__ux_guard_warm__', confusion: 4 }));
assert.ok(!build(run).screens.some(s => s.includes('warm')), 'the guard start page is not a screen');

// round 8: prior rules
{
  const fixedRec = { verdict: 'rejected', fingerprint: ok.fingerprint, title: 't', reason: 'gone', prior: 'fixed', verified_by: 'verify-2' };
  assert.deepStrictEqual(validateFindings([fixedRec], { ...opts, prior: [ok] }), []);
  assert.match(validateFindings([{ ...fixedRec, fingerprint: 'S-a:b:c' }], { ...opts, prior: [ok] }).join(), /no confirmed finding/);
  assert.match(validateFindings([clone(ok, { prior: 'new' })], { ...opts, prior: [ok] }).join(), /must end confirmed/);
  // round 9: a prior-confirmed fingerprint can't quietly become needs_validation or an unlabelled rejection
  assert.match(validateFindings([{ ...fixedRec, prior: undefined }], { ...opts, prior: [ok] }).join(), /must end confirmed/);
  assert.match(validateFindings([clone(ok, { prior: 'still-open', journey: { job: 'J-other', step: 1, lenses: ['expert'] } })], { ...opts, prior: [ok] }).join(), /keeps the previous run/);
  assert.match(validateFindings([clone(ok, { evidence: [{ kind: 'snapshot', ref: 'agents/verify-1/pw/page-1.yml', description: 'x' }] })], opts).join(), /pw\/ folder/);
  assert.match(validateFindings([clone(ok, { evidence: [{ kind: 'source', ref: 'auth/member.json', description: 'x' }] })], opts).join(), /session file/);
  assert.match(validateFindings([clone(ok, { screen: { url: '/x', state: 's' } })], opts).join(), /screen.id/);
  const noPrior = clone(ok, {}); delete noPrior.prior;
  assert.match(validateFindings([noPrior], { ...opts, prior: [clone(ok, { fingerprint: 'S-q:r:s' })] }).join(), /needs prior/);
  assert.match(validateFindings([{ ...clone(ok, { prior: 'still-open' }), verdict: 'needs_validation' }], { ...opts, prior: [ok] }).join(), /must be confirmed/);
  assert.match(validateFindings([clone(ok, { fingerprint: 'S-q:r:t', prior: 'new' })], { ...opts, prior: [ok], complete: true }).join(), /has no record/);
  assert.deepStrictEqual(validateFindings([clone(ok, { prior: 'still-open' })], { ...opts, prior: [ok], complete: true }), []);
}
// round 10: invented verifiers and disguised paths
assert.match(validateFindings([{ verdict: 'rejected', fingerprint: 'S-a:b:c', title: 't', reason: 'r', verified_by: 'verify-99' }], opts).join(), /no non-empty agents\/verify-99/);
assert.match(validateFindings([clone(ok, { evidence: [{ kind: 'source', ref: './AUTH/member.json', description: 'x' }] })], opts).join(), /session file/);
assert.match(validateFindings([clone(ok, { evidence: [{ kind: 'snapshot', ref: 'agents/verify-1/PW/p.yml', description: 'x' }] })], opts).join(), /pw\/ folder/);
// round 11: invented finders, verifier-owned units, bad --prior files, empty unresolved
assert.match(validateFindings([clone(ok, { found_by: ['lens-ghost-w9'] })], opts).join(), /lens-ghost-w9 has no agents/);
assert.match(validateLedger([{ coverage_id: 'journey:J-a:first-timer:member:local', kind: 'journey', status: 'covered', agent_id: 'verify-1', evidence: ['agents/verify-1/steps.jsonl'], fingerprints: [], unresolved: [] }], opts).join(), /verifier must not own/);
// round 12: evidence through links, empty files and run files
fs.mkdirSync(path.join(run, 'auth'), { recursive: true }); fs.writeFileSync(path.join(run, 'auth', 's.json'), '{}');
fs.symlinkSync(path.join(run, 'auth', 's.json'), path.join(run, 'agents', 'verify-1', 'link.json'));
fs.writeFileSync(path.join(run, 'agents', 'verify-1', 'empty.txt'), '');
fs.writeFileSync(path.join(run, 'findings.json'), '[]');
const ev = ref => validateFindings([clone(ok, { evidence: [{ kind: 'source', ref, description: 'x' }] })], opts).join();
assert.match(ev('agents/verify-1/link.json'), /through a link/);
assert.match(ev('agents/verify-1/empty.txt'), /empty file/);
assert.match(ev('findings.json'), /run file/);
fs.rmSync(run, { recursive: true, force: true });
{ // a URL with a login in a run file fails validation
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'uxv-login-')); const f = path.join(d, 'findings.json');
  fs.writeFileSync(f, JSON.stringify([{ url: 'https://PLACEHOLDER-user:PLACEHOLDER-pw' + '@localhost/x' }]));
  const r = main([f]); assert.strictEqual(r.code, 1); assert.match(r.out.join(' '), /URL with a login/);
  fs.writeFileSync(f, '[]'); assert.doesNotMatch(main([f]).out.join(' '), /URL with a login/);
  fs.rmSync(d, { recursive: true, force: true });
}
{ // logged text loses queries, logins and path tokens
  const { one } = require('./build-screens.cjs');
  assert.strictEqual(one('GET /api/reset?tok' + 'en=PLACEHOLDER-relq 500'), 'GET /api/reset 500');
  assert.strictEqual(one('https://h.test/api/v1/keys/PLACEHOLDER9errpath1234 failed'), 'https://h.test/api/v1/keys/:id failed');
  assert.strictEqual(one('http://PLACEHOLDER-u:PLACEHOLDER-p' + '@localhost/cb#tok'), 'http://localhost/cb');
  assert.strictEqual(one('see /settings/profile ok'), 'see /settings/profile ok');
}
{ // token-like queries anywhere fail; --scan-text checks the report files too
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'uxv-scan-')), f = path.join(d, 'findings.json');
  fs.writeFileSync(f, JSON.stringify([{ reproduction: ['Open /reset' + '?tok' + 'en=PLACEHOLDER'] }]));
  assert.match(main([f]).out.join(' '), /token-like query/);
  fs.writeFileSync(f, '[]'); fs.writeFileSync(path.join(d, 'REPORT.md'), 'see /invite' + '?co' + 'de=PLACEHOLDER');
  assert.strictEqual(main(['--scan-text', d]).code, 1);
  fs.writeFileSync(path.join(d, 'REPORT.md'), 'see /users/@me and /invoices/:id');
  assert.strictEqual(main(['--scan-text', d]).code, 0);
  fs.rmSync(d, { recursive: true, force: true });
}
{ // prefixed token names and escaped login URLs are caught too (round 14)
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'uxv-scan2-'));
  for (const s of ['/a?reset_password_' + 'token=P', '/a?invitation_' + 'token=P', '/s3?X-Amz-' + 'Signature=P', '/a?j' + 'wt=P', 'https:\\/\\/admin:P' + '@h.test/', 'https://admin:P' + '%40h.test/']) {
    fs.writeFileSync(path.join(d, 'notes.md'), s); assert.strictEqual(main(['--scan-text', d]).code, 1, s);
  }
  fs.writeFileSync(path.join(d, 'notes.md'), 'GET /invoices/:id?page=2 ok'); assert.strictEqual(main(['--scan-text', d]).code, 0);
  fs.rmSync(d, { recursive: true, force: true });
}
{ // a critic-reopened unit keeps its candidates linked through attempts[].fingerprints (round 15)
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'uxv-reopen-'));
  for (const a of ['lens-first-timer-member-w1', 'lens-first-timer-member-w2', 'verify-1']) { fs.mkdirSync(path.join(d, 'agents', a), { recursive: true }); fs.writeFileSync(path.join(d, 'agents', a, 'steps.jsonl'), '{"job":"J-a","step":1}\n'); }
  fs.writeFileSync(path.join(d, 'agents/verify-1/x.png'), 'png!');
  const fp = 'S-a:btn:dead';
  fs.writeFileSync(path.join(d, 'findings.json'), JSON.stringify([{ verdict: 'confirmed', fingerprint: fp, title: 't', domain: 'ux', heuristic: 'HEURISTICS.md#Task completion', screen: { id: 'S-a', url: '/a', state: 's' }, journey: { job: 'J-a', step: 2, lenses: ['first-timer'] }, expected: 'e', observed: 'o', effect: 'f', root_cause: 'r', evidence: [{ kind: 'step_log', ref: 'agents/lens-first-timer-member-w1/steps.jsonl#J-a/2', description: 'd' }, { kind: 'screenshot', ref: 'agents/verify-1/x.png', description: 'd' }], reproduction: ['x'], severity: 'high', priority_rationale: 'p', fix: { change: 'c', location: null }, found_by: ['lens-first-timer-member-w1'], verified_by: 'verify-1' }]));
  const unit = att => [{ coverage_id: 'journey:J-a:first-timer:member:local', kind: 'journey', status: 'covered', agent_id: 'lens-first-timer-member-w2', evidence: ['agents/lens-first-timer-member-w2/steps.jsonl'], fingerprints: [], unresolved: [], attempts: [att] }];
  fs.writeFileSync(path.join(d, 'ledger.json'), JSON.stringify(unit({ status: 'candidate', agent_id: 'lens-first-timer-member-w1', fingerprints: [fp], reason: 'log too short' })));
  const run = () => main([path.join(d, 'findings.json'), '--ledger', path.join(d, 'ledger.json'), '--complete']);
  assert.strictEqual(run().code, 0, run().out.join('\n'));
  fs.writeFileSync(path.join(d, 'ledger.json'), JSON.stringify(unit({ status: 'candidate', agent_id: 'lens-first-timer-member-w1', reason: 'log too short' })));
  assert.match(run().out.join(' '), /not linked from any ledger unit/);
  fs.rmSync(d, { recursive: true, force: true });
}
{ // a11y-scan.js never copies a label that may hold a secret, whatever punctuation surrounds the word
  const SECRETISH = eval(fs.readFileSync(path.join(__dirname, 'checks/a11y-scan.js'), 'utf8').match(/const SECRETISH = (.+);/)[1]);
  for (const s of ['Password: hunter2', '[Token] tango9', 'API key (live)', 'access_token']) assert.ok(SECRETISH.test(s), s);
  for (const s of ['Keyboard: shortcuts', 'Patient: Ana', 'Author: Ana']) assert.ok(!SECRETISH.test(s), s);
}
(async () => { // guard.js: which form posts to the app get through (a stub stands in for Chrome)
  const guard = eval(fs.readFileSync(path.join(__dirname, 'checks/guard.js'), 'utf8').replace('ALLOWED = []', "ALLOWED = ['localhost:3000']"));
  const passes = async (origin, referrerPolicy, iframe) => {
    const on = {}, sent = [], app = () => 'http://localhost:3000/form';
    const cdp = { on: (name, f) => { on[name] = f; }, send: async method => { sent.push(method); } };
    const ctx = { browser: () => ({ newBrowserCDPSession: async () => cdp }), pages: () => [tab], on() {}, addInitScript() {}, route() {}, routeWebSocket() {} };
    const top = { url: app, parentFrame: () => null };
    const tab = { url: app, context: () => ctx, on() {}, frames: () => iframe ? [top, { url: () => iframe, parentFrame: () => top }] : [top] };
    await guard(tab);
    on['Target.targetCreated']({ targetInfo: { type: 'page', targetId: 'T' } });
    on['Fetch.requestPaused']({ requestId: 'r', frameId: 'T', resourceType: 'Document', request: { method: 'POST', url: 'http://localhost:3000/save', headers: { Origin: origin }, referrerPolicy } });
    return sent.at(-1) === 'Fetch.continueRequest';
  };
  assert.ok(await passes('http://localhost:3000'), "the app's own form");
  assert.ok(await passes('null', 'no-referrer'), "the app's own form under Referrer-Policy: no-referrer");
  assert.ok(await passes('null', 'no-referrer', 'http://localhost:3000/help'), "the same with the app's own iframe open");
  assert.ok(await passes('null', 'no-referrer', 'blob:http://localhost:3000/1'), "the same with the app's own preview open");
  for (const u of ['https://evil.test/', 'blob:https://evil.test/1', 'data:text/html,x']) assert.ok(!await passes('null', 'no-referrer', u), `${u} could be the sender`);
  assert.ok(!await passes('null', 'strict-origin-when-cross-origin'), 'a sandboxed iframe');
  assert.ok(!await passes('https://evil.test'), "another site's form");
  console.log('validate.test.cjs: all passed');
})().catch(e => { console.error(e); process.exit(1); });
