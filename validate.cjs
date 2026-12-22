#!/usr/bin/env node
// Validates ux-audit findings.json (report-schema.json) and coverage-ledger.json (RECONNAISSANCE.md state table).
// Usage: node validate.cjs [findings.json] [--ledger coverage-ledger.json] [--prior previous/findings.json] [--complete]
//        node validate.cjs --scan-text <output-dir>   (no run file may hold a login URL or a token-like query)
// Evidence refs are resolved against the folder holding findings.json (the run's output directory).
// ponytail: hand-written checks for this one schema, not a generic JSON Schema engine.
const fs = require('fs');
const path = require('path');

const FP = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$/;
const AGENT = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SEG = '[A-Za-z0-9._-]+';
const SCREEN_DOMAINS = ['ux', 'a11y', 'craft', 'content', 'motion', 'perf', 'responsive'];
const JOURNEY_UNIT = new RegExp(`^journey:${SEG}:${SEG}:${SEG}:${SEG}$`);
const SCREEN_UNIT = new RegExp(`^screen:${SEG}:(${SCREEN_DOMAINS.join('|')})$`);
const WCAG = /^[1-4]\.[0-9]+\.[0-9]+$/;
const DOMAINS = ['ux', 'a11y', 'craft', 'content', 'motion', 'perf', 'responsive', 'parity'];
const EVIDENCE = ['step_log', 'screenshot', 'snapshot', 'scan', 'console', 'network', 'source', 'audit'];
const SEV = ['informational', 'low', 'medium', 'high', 'critical'];
const STATUS = ['planned', 'in_progress', 'covered', 'candidate', 'blocked', 'deferred', 'out_of_scope', 'not_applicable'];
const PRIOR = ['new', 'still-open', 'fixed'];
// Only companion files hold citable classes; their procedural sections are not classes.
const CLASS_FILES = ['HEURISTICS.md', 'ACCESSIBILITY.md', 'VISUAL-DESIGN.md', 'CONTENT-AND-COPY.md', 'INTERACTION-AND-MOTION.md', 'RESILIENCE-AND-PERFORMANCE.md', 'RESPONSIVE-AND-MOBILE.md'];
const NOT_CLASSES = ['Core discipline', 'Classes', 'Universal moves', 'Validation rules', 'When to use this file'];

const str = v => typeof v === 'string' && v.trim().length > 0;
// Secrets never reach a run file: no URL with a login before the host, no token-like query or fragment parameter.
const SECRET_TEXT = [[/[a-z][a-z0-9+.-]*:\/\/[^\/\s"'@]+@/i, 'a URL with a login before the host'],
  [/[?&#;][\w.-]*?(token|code|key|secret|sig(nature)?|auth|session|otp|password|pw|jwt|ticket|nonce)[\w.-]*=/i, 'a token-like query parameter']];
const unescape = t => t.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/').replace(/%40/gi, '@');
const secretIn = t => (SECRET_TEXT.find(([re]) => re.test(t) || re.test(unescape(t))) || [])[1];
function scanText(dir) {
  const errs = [], walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(x => {
    const p = path.join(d, x.name);
    if (x.isDirectory()) { if (!['auth', 'pw'].includes(x.name)) walk(p); } // auth/ is deleted, pw/ is the CLI's raw copies
    else if (/\.(md|json|jsonl|txt|log)$/.test(x.name)) { const m = secretIn(fs.readFileSync(p, 'utf8')); if (m) errs.push(`${path.relative(dir, p)} contains ${m}; remove it`); }
  });
  walk(dir); return errs;
}
const arr = (v, min = 0) => Array.isArray(v) && v.length >= min;
const agents = v => arr(v, 1) && v.every(a => typeof a === 'string' && AGENT.test(a));

const classCache = {};
function heuristicExists(ref, skillDir) {
  const i = ref.indexOf('#');
  const file = ref.slice(0, i), name = ref.slice(i + 1);
  if (i < 0 || !CLASS_FILES.includes(file) || !name || NOT_CLASSES.includes(name)) return false;
  if (!(file in classCache)) {
    const p = path.join(skillDir, file);
    classCache[file] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  }
  return classCache[file].split('\n').some(l => l.startsWith(`- **${name}**`));
}

// ref "agents/x/steps.jsonl#3" -> must stay inside baseDir and exist.
function refProblem(ref, baseDir) {
  const file = ref.split('#')[0];
  if (!file) return 'needs a file path';
  if (path.isAbsolute(file) || file.split(/[\\/]/).includes('..')) return 'must be relative to the output folder, without ..';
  if (file.includes('\0')) return 'has a NUL byte';
  const norm = path.posix.normalize(file.replace(/\\/g, '/')).toLowerCase();
  if (/^auth\//.test(norm)) return 'must not point at a session file under auth/';
  if (norm.split('/').includes('pw')) return 'points into a pw/ folder, which cleanup deletes: save evidence with --filename=<agent-dir>/...';
  if (/^(findings|coverage-ledger|run-metadata)\.json$/.test(norm)) return 'is a run file the parent writes, not evidence';
  if (baseDir) {
    const full = path.join(baseDir, file);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return 'is not an existing file';
    const rel = path.relative(fs.realpathSync(baseDir), fs.realpathSync(full)).replace(/\\/g, '/').toLowerCase();
    if (rel.startsWith('..') || path.isAbsolute(rel)) return 'resolves (through a link) outside the output folder';
    if (/^auth\//.test(rel) || rel.split('/').includes('pw')) return 'resolves (through a link) into auth/ or a pw/ folder';
    if (fs.statSync(full).size === 0) return 'is an empty file';
  }
  return null;
}

// prior: the previous run's findings array (from --prior), or null when there is no previous run.
function validateFindings(records, { skillDir = __dirname, baseDir = null, prior = null, complete = false } = {}) {
  const priorConfirmed = new Set(Array.isArray(prior) ? prior.filter(p => p && p.verdict === 'confirmed').map(p => p.fingerprint) : []);
  const errs = [];
  if (!Array.isArray(records)) return ['findings.json must be a JSON array'];
  const seen = new Set();
  records.forEach((r, i) => {
    const at = `[${i}] ${(r && r.fingerprint) || '?'}`;
    const e = m => errs.push(`${at}: ${m}`);
    if (!r || typeof r !== 'object' || Array.isArray(r)) return e('record must be an object');
    if (!str(r.fingerprint) || !FP.test(r.fingerprint)) e('bad fingerprint');
    else if (seen.has(r.fingerprint)) e('duplicate fingerprint'); else seen.add(r.fingerprint);
    if (!str(r.title)) e('title required');
    if (!str(r.verified_by) || !/^verify-\d+$/.test(r.verified_by)) e('verified_by must be a verifier id (verify-<n>)');
    if ('found_by' in r && Array.isArray(r.found_by) && r.found_by.includes(r.verified_by)) e('verified_by must not be one of found_by (independent verification)');
    if ('prior' in r && !PRIOR.includes(r.prior)) e(`prior must be one of ${PRIOR}`);
    if (r.prior === 'still-open' && r.verdict === 'rejected') e('prior "still-open" cannot be rejected: use "fixed"');
    if (r.verdict === 'rejected' && 'prior' in r && r.prior !== 'fixed') e('a rejected record can only carry prior "fixed"');
    if (r.prior === 'fixed' && r.verdict !== 'rejected') e('prior "fixed" needs verdict rejected (it no longer reproduces)');
    if (r.prior === 'still-open' && !priorConfirmed.has(r.fingerprint)) e(prior ? 'prior "still-open" but the previous run (--prior) has no confirmed finding with this fingerprint' : 'prior "still-open" needs --prior <previous findings.json>');
    if (r.prior === 'still-open' && r.verdict !== 'confirmed') e('prior "still-open" must be confirmed (or rejected with "fixed")');
    if (r.prior === 'fixed' && !priorConfirmed.has(r.fingerprint)) e(prior ? 'prior "fixed" but the previous run (--prior) has no confirmed finding with this fingerprint' : 'prior "fixed" needs --prior <previous findings.json>');
    if (prior && priorConfirmed.has(r.fingerprint) && !((r.verdict === 'confirmed' && r.prior === 'still-open') || (r.verdict === 'rejected' && r.prior === 'fixed'))) e('the previous run confirmed this fingerprint: it must end confirmed with prior "still-open" or rejected with prior "fixed"');
    const was = Array.isArray(prior) && prior.find(p => p && p.verdict === 'confirmed' && p.fingerprint === r.fingerprint);
    if (r.prior === 'still-open' && was && (r.journey && r.journey.job) !== (was.journey && was.journey.job)) e('a still-open regression check keeps the previous run\'s journey job');
    if (r.prior === 'still-open' && was && SEV.includes(was.severity) && SEV.indexOf(r.severity) > SEV.indexOf(was.severity)) e(`a still-open regression check can't raise severity above the previous run's ${was.severity}: report a worse effect as a new finding`);
    if (prior && r.verdict === 'confirmed' && !('prior' in r)) e('with --prior every confirmed record needs prior (new | still-open)');
    if (baseDir && str(r.verified_by) && /^verify-\d+$/.test(r.verified_by) && !(fs.statSync(path.join(baseDir, 'agents', r.verified_by, 'steps.jsonl'), { throwIfNoEntry: false })?.size > 0)) e(`verifier ${r.verified_by} has no non-empty agents/${r.verified_by}/steps.jsonl (its blind run)`);
    const evidenceOk = () => {
      if (!arr(r.evidence, 1) || !r.evidence.every(x => x && EVIDENCE.includes(x.kind) && str(x.ref) && str(x.description))) return e(`evidence needs 1+ {kind in ${EVIDENCE}, ref, description}`);
      r.evidence.forEach(x => { const p = refProblem(x.ref, baseDir); if (p) e(`evidence ref ${x.ref}: ${p}`); });
    };

    if (r.screen && typeof r.screen.url === 'string' && /\?|:\/\/[^\/]*@|#(?!\/)/.test(r.screen.url)) e('screen.url must have no login, query or fragment (a "#/" route is fine)');
    if (r.verdict === 'confirmed') {
      for (const k of ['expected', 'observed', 'effect', 'root_cause', 'priority_rationale']) if (!str(r[k])) e(`${k} required`);
      if (!DOMAINS.includes(r.domain)) e(`domain must be one of ${DOMAINS}`);
      if (!str(r.heuristic) || !heuristicExists(r.heuristic, skillDir)) e(`heuristic "${r.heuristic}" is not a **class** in a companion file`);
      if (r.wcag !== undefined && (!arr(r.wcag) || !r.wcag.every(w => typeof w === 'string' && WCAG.test(w)))) e('wcag must be an array like ["2.4.7"]');
      if (!r.screen || !str(r.screen.id) || !str(r.screen.url) || !str(r.screen.state)) e('screen.id, screen.url and screen.state required');
      if (r.journey !== null && (!r.journey || !str(r.journey.job) || !Number.isInteger(r.journey.step) || r.journey.step < 1 || !arr(r.journey.lenses, 1) || !r.journey.lenses.every(str))) e('journey must be null or {job, step>=1, lenses: [lens names]}');
      evidenceOk();
      const own = x => x && typeof x.ref === 'string' && x.ref.startsWith(`agents/${r.verified_by}/`) && x.ref.split('#')[0].length > `agents/${r.verified_by}/`.length;
      const nonEmpty = x => !baseDir || refProblem(x.ref, baseDir) ? !baseDir : fs.statSync(path.join(baseDir, x.ref.split('#')[0]), { throwIfNoEntry: false })?.size > 0;
      if (arr(r.evidence) && str(r.verified_by) && !r.evidence.some(x => own(x) && nonEmpty(x))) e(`confirmed needs evidence from a non-empty file the verifier wrote (under agents/${r.verified_by}/)`);
      if (r.domain === 'a11y' && !arr(r.wcag, 1)) e('a11y findings must cite wcag criteria');
      if (!arr(r.reproduction, 1) || !r.reproduction.every(str)) e('reproduction needs 1+ steps');
      if ('conditions' in r && typeof r.conditions !== 'string') e('conditions must be a string');
      if (!r.fix || !str(r.fix.change) || !(r.fix.location === null || str(r.fix.location))) e('fix needs change and location (string or null)');
      if (!agents(r.found_by)) e('found_by needs 1+ agent ids');
      else if (baseDir && !['still-open', 'fixed'].includes(r.prior)) r.found_by.filter(a => !fs.existsSync(path.join(baseDir, 'agents', a))).forEach(a => e(`found_by ${a} has no agents/${a}/ folder`));
      if (!SEV.includes(r.severity)) e(`severity must be one of ${SEV}`);
      else if (r.journey === null) {
        const cap = r.domain === 'a11y' && arr(r.wcag, 1) ? 'medium' : 'low';
        if (SEV.indexOf(r.severity) > SEV.indexOf(cap)) e(`no journey link: severity capped at ${cap}`);
      }
    } else if (r.verdict === 'needs_validation') {
      for (const k of ['hypothesis', 'blocker']) if (!str(r[k])) e(`${k} required`);
      if (!DOMAINS.includes(r.domain)) e(`domain must be one of ${DOMAINS}`);
      evidenceOk();
      if (!agents(r.found_by)) e('found_by needs 1+ agent ids');
      if (!arr(r.validation_plan, 1) || !r.validation_plan.every(p => p && ['method', 'participants', 'task', 'success_signal'].every(k => str(p[k])))) e('validation_plan needs 1+ {method, participants, task, success_signal}');
      if ('severity' in r) e('needs_validation must not have severity');
    } else if (r.verdict === 'rejected') {
      if (!str(r.reason)) e('reason required');
      if ('severity' in r) e('rejected must not have severity');
    } else e('verdict must be confirmed | needs_validation | rejected');
  });
  if (complete && prior) priorConfirmed.forEach(f => seen.has(f) || errs.push(`${f}: confirmed in the previous run but has no record (re-check it: still-open or rejected with "fixed")`));
  return errs;
}

const RULES = {
  planned: { owned: false, evidence: false, fingerprints: false, unresolved: false },
  in_progress: { owned: true, evidence: false, fingerprints: false, unresolved: false },
  covered: { owned: true, evidence: true, fingerprints: false, unresolved: false },
  candidate: { owned: true, evidence: true, fingerprints: true },
  blocked: { owned: true, fingerprints: false, unresolved: true },
  deferred: { owned: false, evidence: false, fingerprints: false, unresolved: true },
  out_of_scope: { owned: false, evidence: false, fingerprints: false, unresolved: true },
  not_applicable: { owned: false, evidence: false, fingerprints: false, unresolved: true },
};

function validateLedger(units, { findings = null, complete = false, baseDir = null } = {}) {
  const errs = [];
  if (!Array.isArray(units)) return ['coverage-ledger.json must be a JSON array'];
  if (complete && units.length === 0) return ['run claimed complete but the ledger is empty'];
  const ids = new Set();
  const known = Array.isArray(findings) ? new Set(findings.map(f => f && f.fingerprint)) : null;
  const ran = units.filter(u => u && ['covered', 'candidate'].includes(u.status) && typeof u.coverage_id === 'string' && u.coverage_id.startsWith('journey:'));
  if (complete && ran.length === 0) errs.push('run claimed complete but no journey unit was covered or produced candidates');
  if (Array.isArray(findings)) findings.forEach((f, i) => {
    if (!f || f.verdict !== 'confirmed' || f.prior === 'still-open' || !f.journey || !Array.isArray(f.journey.lenses)) return; // regression checks re-verify a prior run's journey
    const hit = ran.some(u => f.journey.lenses.some(l => u.coverage_id.startsWith(`journey:${f.journey.job}:${l}:`)));
    if (!hit) errs.push(`findings [${i}] ${f.fingerprint}: journey ${f.journey.job} / ${f.journey.lenses} matches no journey unit that ran`);
  });
  if (complete && Array.isArray(findings)) {
    // a unit the critic reopened keeps its earlier candidates in attempts[].fingerprints
    const fps = x => (x && Array.isArray(x.fingerprints)) ? x.fingerprints : [];
    const inLedger = new Set(units.flatMap(u => u ? [...fps(u), ...(Array.isArray(u.attempts) ? u.attempts.flatMap(fps) : [])] : []));
    findings.forEach((f, i) => f && ['confirmed', 'needs_validation'].includes(f.verdict) && f.prior !== 'still-open' && !inLedger.has(f.fingerprint) && errs.push(`findings [${i}] ${f.fingerprint}: not linked from any ledger unit`));
  }
  units.forEach((u, i) => {
    const e = m => errs.push(`[${i}] ${(u && u.coverage_id) || '?'}: ${m}`);
    if (!u || typeof u.coverage_id !== 'string' || !(JOURNEY_UNIT.test(u.coverage_id) || SCREEN_UNIT.test(u.coverage_id))) return e(`bad coverage_id (journey:<job>:<lens>:<role>:<env> | screen:<screen>:<${SCREEN_DOMAINS.join('|')}>)`);
    if (ids.has(u.coverage_id)) e('duplicate coverage_id'); ids.add(u.coverage_id);
    if (u.kind !== u.coverage_id.split(':')[0]) e('kind must match the coverage_id prefix');
    const rule = Object.prototype.hasOwnProperty.call(RULES, u.status) ? RULES[u.status] : null;
    if (!rule) return e(`status must be one of ${STATUS}`);
    for (const k of ['evidence', 'fingerprints', 'unresolved']) if (!Array.isArray(u[k])) return e(`${k} must be an array`);
    if (!u.unresolved.every(x => typeof x === 'string' && x.trim())) e('unresolved entries must be non-empty strings');
    if (typeof u.agent_id === 'string' && /^verify-/.test(u.agent_id)) e('a verifier must not own a journey or screen unit');
    if (rule.owned ? !(typeof u.agent_id === 'string' && AGENT.test(u.agent_id)) : u.agent_id !== null) e(rule.owned ? 'needs a valid agent_id' : 'agent_id must be null');
    if (!u.fingerprints.every(f => typeof f === 'string' && FP.test(f))) e('fingerprints must be fingerprint strings');
    for (const k of ['evidence', 'fingerprints', 'unresolved']) if (k in rule && (u[k].length > 0) !== rule[k]) e(`${u.status}: ${k} must be ${rule[k] ? 'non-empty' : 'empty'}`);
    u.evidence.forEach(p => {
      if (typeof p !== 'string' || !p.startsWith(`agents/${u.agent_id}/`)) return e(`evidence ${p} must be under agents/${u.agent_id}/ (the unit's own agent)`);
      const prob = refProblem(p, baseDir); if (prob) e(`evidence ${p}: ${prob}`);
    });
    if (complete && ['planned', 'in_progress'].includes(u.status)) e(`run claimed complete but unit is still ${u.status}`);
    if (complete && known) u.fingerprints.filter(f => !known.has(f)).forEach(f => e(`fingerprint ${f} has no record in findings.json`));
  });
  return errs;
}

function main(argv) {
  const out = [];
  let findingsPath = null, ledgerPath = null, priorPath = null, complete = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ledger') ledgerPath = argv[++i];
    else if (a === '--complete') complete = true;
    else if (a === '--prior') priorPath = argv[++i];
    else if (a === '--scan-text') { const d = argv[++i]; if (!d || !fs.existsSync(d)) return { code: 2, out: ['--scan-text needs the output folder'] }; const errs = scanText(d); return errs.length ? { code: 1, out: [...errs, `FAIL: ${errs.length} file(s) hold secrets`] } : { code: 0, out: ['OK'] }; }
    else if (a.startsWith('-')) return { code: 2, out: [`unknown option ${a}`] };
    else if (!findingsPath) findingsPath = a;
    else return { code: 2, out: [`unexpected argument ${a}`] };
  }
  if ((!findingsPath && !ledgerPath) || (argv.includes('--ledger') && !ledgerPath) || (argv.includes('--prior') && !priorPath)) return { code: 2, out: ['usage: node validate.cjs [findings.json] [--ledger coverage-ledger.json] [--prior previous/findings.json] [--complete]'] };
  if (complete && (!findingsPath || !ledgerPath)) return { code: 2, out: ['--complete needs findings.json and --ledger'] };
  const load = p => { const t = fs.readFileSync(p, 'utf8'), m = secretIn(t); if (m) throw new Error(`${path.basename(p)} contains ${m}; remove it`); return JSON.parse(t); };
  let findings = null, ledger = null, prior = null;
  try { if (findingsPath) findings = load(findingsPath); if (ledgerPath) ledger = load(ledgerPath); if (priorPath) prior = load(priorPath); }
  catch (err) { return { code: 1, out: [err.message] }; }
  if (priorPath && (!Array.isArray(prior) || !prior.every(p => p && typeof p.fingerprint === 'string' && ['confirmed', 'rejected', 'needs_validation'].includes(p.verdict)))) return { code: 1, out: ['--prior must be a previous findings.json (an array of records, each with a fingerprint and a verdict)'] };
  if (priorPath && findingsPath && path.resolve(priorPath) === path.resolve(findingsPath)) return { code: 1, out: ['--prior must be the previous run\'s findings.json, not this one'] };
  const baseDir = path.dirname(path.resolve(findingsPath || ledgerPath));
  const errs = [
    ...(findingsPath ? validateFindings(findings, { baseDir, prior, complete }).map(m => `findings ${m}`) : []),
    ...(ledgerPath ? validateLedger(ledger, { findings, complete, baseDir }).map(m => `ledger ${m}`) : []),
  ];
  if (errs.length) return { code: 1, out: [...errs.slice(0, 100), `FAIL: ${errs.length} error(s)`] };
  return { code: 0, out: ['OK'] };
}

module.exports = { validateFindings, validateLedger, main };

if (require.main === module) {
  const { code, out } = main(process.argv.slice(2));
  (code ? console.error : console.log)(out.join('\n'));
  process.exit(code);
}
