#!/usr/bin/env node
// Validates ux-audit findings.json (record-examples.json) and coverage-ledger.json (RECONNAISSANCE.md state table).
// Usage: node validate.cjs [findings.json] [--ledger coverage-ledger.json] [--prior previous/findings.json] [--complete]
//        node validate.cjs --scan-text <output-dir>   (no run file may hold a login URL or a token-like query)
//        node validate.cjs --earlier-runs <output-dir> [--any-address]   (writes prior-findings.json, the file for --prior)
// Evidence refs are resolved against the folder holding findings.json (the run's output directory).
// ponytail: hand-written checks for this one schema, not a generic JSON Schema engine.
const fs = require('fs');
const path = require('path');

const FP = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$/;
const AGENT = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SEG = '[A-Za-z0-9._-]+';
const SCREEN_DOMAINS = ['ux', 'a11y', 'craft', 'content', 'motion', 'perf', 'responsive'];
const EFFORT = ['S', 'M', 'L'], FIX_SHAPE = 'fix needs change and location (string or null), tried only as a sentence, and effort only as "S", "M" or "L"';
const JOURNEY_UNIT = new RegExp(`^journey:${SEG}:${SEG}:${SEG}:${SEG}$`);
const SCREEN_UNIT = new RegExp(`^screen:${SEG}:(${SCREEN_DOMAINS.join('|')})$`);
// The 55 level A and AA criteria of WCAG 2.2 (4.1.1 was removed; AAA ones such as 2.3.3 are advice, not failures).
const WCAG = new Map(`1.1.1 Non-text Content|1.2.1 Audio-only and Video-only (Prerecorded)|1.2.2 Captions (Prerecorded)|1.2.3 Audio Description or Media Alternative (Prerecorded)|1.2.4 Captions (Live)|1.2.5 Audio Description (Prerecorded)
  1.3.1 Info and Relationships|1.3.2 Meaningful Sequence|1.3.3 Sensory Characteristics|1.3.4 Orientation|1.3.5 Identify Input Purpose
  1.4.1 Use of Color|1.4.2 Audio Control|1.4.3 Contrast (Minimum)|1.4.4 Resize Text|1.4.5 Images of Text|1.4.10 Reflow|1.4.11 Non-text Contrast|1.4.12 Text Spacing|1.4.13 Content on Hover or Focus
  2.1.1 Keyboard|2.1.2 No Keyboard Trap|2.1.4 Character Key Shortcuts|2.2.1 Timing Adjustable|2.2.2 Pause, Stop, Hide|2.3.1 Three Flashes or Below Threshold
  2.4.1 Bypass Blocks|2.4.2 Page Titled|2.4.3 Focus Order|2.4.4 Link Purpose (In Context)|2.4.5 Multiple Ways|2.4.6 Headings and Labels|2.4.7 Focus Visible|2.4.11 Focus Not Obscured (Minimum)
  2.5.1 Pointer Gestures|2.5.2 Pointer Cancellation|2.5.3 Label in Name|2.5.4 Motion Actuation|2.5.7 Dragging Movements|2.5.8 Target Size (Minimum)
  3.1.1 Language of Page|3.1.2 Language of Parts|3.2.1 On Focus|3.2.2 On Input|3.2.3 Consistent Navigation|3.2.4 Consistent Identification|3.2.6 Consistent Help
  3.3.1 Error Identification|3.3.2 Labels or Instructions|3.3.3 Error Suggestion|3.3.4 Error Prevention (Legal, Financial, Data)|3.3.7 Redundant Entry|3.3.8 Accessible Authentication (Minimum)
  4.1.2 Name, Role, Value|4.1.3 Status Messages`.split(/\s*[|\n]\s*/).map(x => [x.split(' ')[0], x.slice(x.indexOf(' ') + 1)]));
const DOMAINS = ['ux', 'a11y', 'craft', 'content', 'motion', 'perf', 'responsive', 'parity', 'agent'];
const EVIDENCE = ['step_log', 'screenshot', 'snapshot', 'scan', 'console', 'network', 'source', 'audit'];
const SEV = ['informational', 'low', 'medium', 'high', 'critical'];
const STATUS = ['planned', 'in_progress', 'covered', 'candidate', 'blocked', 'deferred', 'out_of_scope', 'not_applicable'];
const PRIOR = ['new', 'still-open', 'fixed'];
const OUTCOME = ['done', 'done-with-friction', 'done-stopped-before-commit', 'failed', 'gave-up', 'blocked'];
// An effect tells the app's owner what goes wrong for people, so it can't be a score or a word only this audit uses.
const AUDIT_WORDS = /\bconfusion (\d|rating|score)|\b(verifier|hit_blind|needs_validation)\b|\bblind run\b|\b(first-timer|expert|mobile|a11y|agent|breaker|parity) (lens|agent)\b|^(failed|wrong result|gave up|confus\w+|excluded|slow\w*( without feedback)?)\s*(:|$)/i;
// Only companion files hold citable classes; their procedural sections are not classes.
const CLASS_FILES = ['HEURISTICS.md', 'ACCESSIBILITY.md', 'VISUAL-DESIGN.md', 'CONTENT-AND-COPY.md', 'INTERACTION-AND-MOTION.md', 'RESILIENCE-AND-PERFORMANCE.md', 'RESPONSIVE-AND-MOBILE.md', 'AI-AGENTS.md'];
const NOT_CLASSES = ['Core discipline', 'Classes', 'Universal moves', 'Validation rules', 'When to use this file'];

const str = v => typeof v === 'string' && v.trim().length > 0;
// Secrets never reach a run file: no URL with a login before the host, no token-like query or fragment parameter.
const SECRET_TEXT = [[/^\s*- (?:textbox|searchbox) "[^"]*\b(password|passcode|secret|token|api[ -]?key|private key)\b[^"]*"(?: \[[^\]]*\])*: *(?!"?:redacted)\S{6,}/i, 'a filled password or key field'],
  [/[a-z][a-z0-9+.-]*:\/\/(?!:redacted@)[^\/\s"'@]+@/i, 'a URL with a login before the host'],
  [/[?&#;](?!(?:key_?words?|hot_?keys?|authors?|designs?|sort_?key|(?:post(?:al)?|zip|country|currency|lang(?:uage)?|status|promo)_?code)=)[\w.-]*?(token|code|key|secret|sig(?==)|signature|auth|session|otp|password|pw|jwt|ticket|nonce)[\w.-]*=(?!:redacted)/i, 'a token-like query parameter'],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.|\b[sr]k_(live|test)_\w{8,}|\bsk-(?=[\w-]*\d)[\w-]{20,}|\bnpm_\w{36}|\bSG\.[\w-]{16,}\.[\w-]{16,}|\bhooks\.slack\.com\/services\/\w+\/\w+\/\w+|\bwhsec_\w{8,}|\bgh[pousr]_\w{20,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b|\b(Bearer|Token)\s+(?=\S*\d)[\w.~+\/|=-]{16,}|\b(github_pat_|glpat-|AIza|ya29\.|shpat_|hf_|lin_api_|sb_secret_|ntn_|re_(?=\w*\d))[\w-]{16,}|\/api\/webhooks\/\d+\/[\w-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY/, 'a key or token'],
  [/(api[ _-]?key|secret|token|password)\w*\W{1,6}(?=\w*\d)(?=\w*[a-z])\w{20,}/i, 'a value after "key", "secret", "token" or "password"'],
  [/\/[\w-]*(invit|join|(?<!p)reset|verif(?!y-\d)|confirm|activat|magic|share(?!d))[\w-]*\/([\w-]{1,12}\/)?(?=[\w-]*\d)[\w-]{16,}(?![\w-]|\.[a-z]|(?<!https?:\/\/[^\s"'<>]*)(?:\/[\w.()[\]-]+)*\/[\w.()[\]-]+\.(?:[cm]?[jt]sx?|vue|svelte|astro|scss|module\.css|sql|py|rb|go|cs|java|kt|swift|dart)\b)/i, 'a link with a token in its path']];
const unescape = t => t.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/').replace(/%40/gi, '@');
const secretIn = t => (SECRET_TEXT.find(([re]) => re.test(t) || re.test(unescape(t))) || [])[1];
function scanText(dir) {
  const errs = [], walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(x => {
    const p = path.join(d, x.name);
    if (x.isDirectory()) { if (!['auth', 'pw'].includes(x.name)) walk(p); } // auth/ is deleted, pw/ is the CLI's raw copies
    else if (/\.(md|ya?ml|jsonl?|txt|log|html?|csv)$/i.test(x.name)) { let field; fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { const m = secretIn(field ? l.replace(/^(\s*)- text:/, '$1- textbox "password":') : l); // a field with a placeholder has its value on a line of its own
      if (!/^\s*- \//.test(l)) field = /^\s*- (?:textbox|searchbox) "[^"]*\b(password|passcode|secret|token|api[ -]?key|private key)\b[^"]*"[^:]*:\s*$/i.test(l); if (m) errs.push(`${path.relative(dir, p)}:${i + 1} contains ${m}; write :redacted in its place`); }); }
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

// ref "agents/x/steps.jsonl#J-pay/3" -> must stay inside baseDir and exist, step included.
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
    const [, job, step] = /\/steps\.jsonl#(.+)\/(\d+)$/.exec(ref) || [];
    if (!job && /\/steps\.jsonl#./.test(ref)) return 'must end in #<job>/<step>, with one step number';
    if (job && !fs.readFileSync(full, 'utf8').split('\n').some(l => { try { const s = JSON.parse(l); return s.job === job && String(s.step) === step; } catch { return false; } })) return `has no step ${job}/${step}`;
  }
  return null;
}

// The middle of the three ratings, lowered to a cap where one applies; null until all three are there.
function severityOf(r) {
  const votes = ['parent', 'verifier', 'rater'].map(k => SEV.indexOf((r.severity_votes || {})[k])).sort((a, b) => a - b);
  if (votes[0] < 0) return null;
  const caps = [['critical', '']];
  if (r.domain === 'agent') caps.push(['medium', 'domain agent']);
  if (r.journey === null) caps.push([arr(r.wcag, 1) ? 'medium' : 'low', 'no journey link']);
  const [cap, why] = caps.sort((a, b) => SEV.indexOf(a[0]) - SEV.indexOf(b[0]))[0];
  return { severity: SEV[Math.min(votes[1], SEV.indexOf(cap))], why: why && `, capped at ${cap} (${why})` };
}

// The newest record of every fingerprint in the finished runs beside this one (run-<n>) with the same primary URL. Not just the
// last run's: a scoped or unfinished run leaves open findings out.
const LOCAL = /^(localhost|127(\.\d+){3}|\[::1\]|.+\.(localhost|test))(:\d+)?$/; // the same app takes another port from one day to the next
function earlierFindings(outDir, anyAddress = false, without = []) {
  const root = path.dirname(outDir), num = d => Number((/^run-(\d+)$/.exec(d) || [])[1]), by = new Map();
  const read = (d, f) => JSON.parse(fs.readFileSync(path.join(root, d, f), 'utf8')), url = m => new URL(m.targets[0].url).host;
  const mine = url(read(path.basename(outDir), 'run-metadata.json')), used = [], other = [];
  for (const d of fs.readdirSync(root).filter(d => num(d) >= 0 && d !== path.basename(outDir) && !without.includes(d)).sort((a, b) => num(a) - num(b))) {
    try {
      const m = read(d, 'run-metadata.json');
      if (!['complete', 'incomplete'].includes(m.run_status)) continue;
      if (!anyAddress && url(m) !== mine && !(LOCAL.test(url(m)) && LOCAL.test(mine))) { other.push(`${d} left out: it tested ${url(m)} (if that is this app too, add --any-address)`); continue; }
      read(d, 'findings.json').forEach(r => by.set(r.fingerprint, r)); used.push(url(m) === mine ? d : `${d} (on ${url(m)}: if that was another app, add --without ${d})`);
    } catch (err) { used.push(`${d} skipped (${err.message.slice(0, 80)})`); }
  }
  return { used: [...used, ...other], records: [...by.values()] };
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
    const alone = r.verdict === 'needs_validation' && r.blocker === ALONE && !('verified_by' in r); // no second look settled it
    if (!alone && (!str(r.verified_by) || !/^verify-\d+$/.test(r.verified_by))) e('verified_by must be a verifier id (verify-<n>)');
    if ('found_by' in r && Array.isArray(r.found_by) && r.found_by.includes(r.verified_by)) e('verified_by must not be one of found_by (independent verification)');
    if ('prior' in r && !PRIOR.includes(r.prior)) e(`prior must be one of ${PRIOR}`);
    if (r.prior === 'still-open' && r.verdict === 'rejected') e('prior "still-open" cannot be rejected: use "fixed"');
    if (r.verdict === 'rejected' && 'prior' in r && r.prior !== 'fixed') e('a rejected record can only carry prior "fixed"');
    if (r.prior === 'fixed' && r.verdict !== 'rejected') e('prior "fixed" needs verdict rejected (it no longer reproduces)');
    if (r.prior === 'still-open' && !priorConfirmed.has(r.fingerprint)) e(prior ? 'prior "still-open" but the previous run (--prior) has no confirmed finding with this fingerprint' : 'prior "still-open" needs --prior <previous findings.json>');
    if (r.prior === 'still-open' && r.verdict !== 'confirmed') e('prior "still-open" must be confirmed (or rejected with "fixed")');
    if (r.prior === 'fixed' && !priorConfirmed.has(r.fingerprint)) e(prior ? 'prior "fixed" but the previous run (--prior) has no confirmed finding with this fingerprint' : 'prior "fixed" needs --prior <previous findings.json>');
    if (prior && priorConfirmed.has(r.fingerprint) && !((r.verdict === 'confirmed' && r.prior === 'still-open') || (r.verdict === 'rejected' && r.prior === 'fixed'))) e('the previous run confirmed this fingerprint: it must end confirmed with prior "still-open" or rejected with prior "fixed"');
    if (prior && r.verdict === 'confirmed' && !('prior' in r)) e('with --prior every confirmed record needs prior (new | still-open)');
    if (baseDir && str(r.verified_by) && /^verify-\d+$/.test(r.verified_by) && !(fs.statSync(path.join(baseDir, 'agents', r.verified_by, 'steps.jsonl'), { throwIfNoEntry: false })?.size > 0)) e(`verifier ${r.verified_by} has no non-empty agents/${r.verified_by}/steps.jsonl (its blind run)`);
    const evidenceOk = () => {
      if (!arr(r.evidence, 1) || !r.evidence.every(x => x && EVIDENCE.includes(x.kind) && str(x.ref) && str(x.description))) return e(`evidence needs 1+ {kind in ${EVIDENCE}, ref, description}`);
      r.evidence.forEach(x => { const p = refProblem(x.ref, baseDir); if (p) e(`evidence ref ${x.ref}: ${p}`); });
    };

    const seenByChecker = () => {
      evidenceOk();
      const own = x => x && typeof x.ref === 'string' && x.ref.startsWith(`agents/${r.verified_by}/`) && x.ref.split('#')[0].length > `agents/${r.verified_by}/`.length;
      const nonEmpty = x => !baseDir || refProblem(x.ref, baseDir) ? !baseDir : fs.statSync(path.join(baseDir, x.ref.split('#')[0]), { throwIfNoEntry: false })?.size > 0;
      if (arr(r.evidence) && str(r.verified_by) && !r.evidence.some(x => own(x) && nonEmpty(x))) e(`${r.prior === 'fixed' ? 'fixed' : 'confirmed'} needs evidence from a non-empty file the verifier wrote (under agents/${r.verified_by}/)`);
    };
    const fixOk = f => f && str(f.change) && (f.location === null || str(f.location)) && (f.tried === undefined || str(f.tried)) && (f.effort === undefined || EFFORT.includes(f.effort));
    if ('part_of' in r) { // records one change would settle: the report shows them under one finding
      const lead = records.find(x => x && x.fingerprint === r.part_of);
      if (r.verdict === 'rejected' || !lead || lead === r || lead.verdict !== 'confirmed' || 'part_of' in lead) e('part_of must name another confirmed finding that isn\'t part of one itself');
      else if (SEV.indexOf(r.severity) > SEV.indexOf(lead.severity)) e(`part_of must name the most serious finding of its group, but ${lead.fingerprint} is only ${lead.severity}`);
    }
    if (r.screen && typeof r.screen.url === 'string' && /\?|:\/\/[^\/]*@|#(?!\/)/.test(r.screen.url)) e('screen.url must have no login, query or fragment (a "#/" route is fine)');
    if (r.verdict !== 'rejected' && r.domain === 'parity' && !['a', 'b'].includes(r.only_on)) e('a difference (domain parity) needs only_on "a" or "b": the address that has the problem; with "both", "a?" or "b?" the domain is its own (ux, a11y, …)');
    if (r.verdict === 'confirmed') {
      for (const k of ['element', 'expected', 'observed', 'effect', 'root_cause', 'priority_rationale']) if (!str(r[k])) e(`${k} required`);
      if (str(r.effect) && AUDIT_WORDS.test(r.effect.trim())) e(`effect must say in plain words what goes wrong for the user, not "${r.effect.trim().match(AUDIT_WORDS)[0]}"`);
      if (!DOMAINS.includes(r.domain)) e(`domain must be one of ${DOMAINS}`);
      if (!str(r.heuristic) || !heuristicExists(r.heuristic, skillDir)) e(`heuristic "${r.heuristic}" is not a **class** in a companion file`);
      if (r.wcag !== undefined && (!arr(r.wcag) || !r.wcag.every(w => WCAG.has(w)))) e('wcag must be an array of WCAG 2.2 A or AA criteria like ["2.4.7"]');
      if (!r.screen || !str(r.screen.id) || !str(r.screen.url) || !str(r.screen.state)) e('screen.id, screen.url and screen.state required');
      if (r.journey !== null && (!r.journey || !str(r.journey.job) || !Number.isInteger(r.journey.step) || r.journey.step < 1 || !arr(r.journey.lenses, 1) || !r.journey.lenses.every(str))) e('journey must be null or {job, step>=1, lenses: [lens names]}');
      seenByChecker();
      if (r.domain === 'a11y' && !arr(r.wcag, 1)) e('a11y findings must cite wcag criteria');
      if (typeof r.hit_blind !== 'boolean') e("hit_blind must be true or false: did the verifier's blind run already show it?");
      if (!arr(r.reproduction, 1) || !r.reproduction.every(str)) e('reproduction needs 1+ steps');
      if ('conditions' in r && typeof r.conditions !== 'string') e('conditions must be a string');
      if (!fixOk(r.fix)) e(FIX_SHAPE);
      if (!agents(r.found_by)) e('found_by needs 1+ agent ids');
      else if (baseDir && !['still-open', 'fixed'].includes(r.prior)) r.found_by.filter(a => !fs.existsSync(path.join(baseDir, 'agents', a))).forEach(a => e(`found_by ${a} has no agents/${a}/ folder`));
      const want = severityOf(r);
      if (!SEV.includes(r.severity)) e(`severity must be one of ${SEV}`);
      else if (!want) e(`severity_votes needs {parent, verifier, rater}, each one of ${SEV}`);
      else if (r.severity !== want.severity) e(`severity must be ${want.severity}: the middle of its three votes${want.why}`);
    } else if (r.verdict === 'needs_validation') {
      for (const k of ['hypothesis', 'blocker']) if (!str(r[k])) e(`${k} required`);
      if (!DOMAINS.includes(r.domain)) e(`domain must be one of ${DOMAINS}`);
      evidenceOk();
      if (!agents(r.found_by)) e('found_by needs 1+ agent ids');
      if (!arr(r.validation_plan, 1) || !r.validation_plan.every(p => p && ['method', 'participants', 'task', 'success_signal'].every(k => str(p[k])))) e('validation_plan needs 1+ {method, participants, task, success_signal}');
      if ('severity' in r) e('needs_validation must not have severity');
      if ('fix' in r && !fixOk(r.fix)) e(FIX_SHAPE);
    } else if (r.verdict === 'rejected') {
      if (!str(r.reason)) e('reason required');
      if ('severity' in r) e('rejected must not have severity');
      if (r.prior === 'fixed') seenByChecker();
    } else e('verdict must be confirmed | needs_validation | rejected');
  });
  if (complete && prior) prior.filter(p => p.verdict === 'confirmed' && !p.out_of_scope).map(p => p.fingerprint).forEach(f => seen.has(f) || errs.push(`${f}: confirmed in the previous run but has no record (re-check it: still-open, or rejected with "fixed"; outside a scoped run's scope: set out_of_scope in the --prior file)`));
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

const ALONE = 'seen by one agent only', isRecheck = (units, prior) => Array.isArray(prior) && prior.length > 0 && units.every(u => u && u.status === 'out_of_scope'); // the user only wanted the earlier findings checked again: no job had to run

function validateLedger(units, { findings = null, complete = false, baseDir = null, prior = null } = {}) {
  const errs = [];
  if (!Array.isArray(units)) return ['coverage-ledger.json must be a JSON array'];
  const recheck = isRecheck(units, prior);
  if (complete && units.length === 0 && !recheck) return ['run claimed complete but the ledger is empty'];
  const ids = new Set();
  const known = Array.isArray(findings) ? new Set(findings.map(f => f && f.fingerprint)) : null;
  const tries = u => [u, ...(Array.isArray(u.attempts) ? u.attempts : [])].filter(Boolean); // a reopened unit keeps its earlier runs in attempts[]
  const ran = units.filter(u => u && tries(u).some(x => ['covered', 'candidate'].includes(x.status)) && typeof u.coverage_id === 'string' && u.coverage_id.startsWith('journey:'));
  if (complete && ran.length === 0 && !recheck) errs.push('run claimed complete but no journey unit was covered or produced candidates');
  if (Array.isArray(findings)) findings.forEach((f, i) => {
    if (!f || f.verdict !== 'confirmed' || !f.journey || !Array.isArray(f.journey.lenses)) return;
    const was = f.prior === 'still-open' && Array.isArray(prior) && prior.find(p => p && p.verdict === 'confirmed' && p.fingerprint === f.fingerprint);
    if (f.prior === 'still-open' && (!was || (was.journey && was.journey.job === f.journey.job))) return; // its checker did that job again as that persona, whatever this run's profile covers
    const hit = ran.some(u => f.journey.lenses.some(l => u.coverage_id.startsWith(`journey:${f.journey.job}:${was ? '' : `${l}:`}`))); // an earlier one was checked by an agent that did the job as that persona
    if (!hit && !recheck) errs.push(`findings [${i}] ${f.fingerprint}: journey ${f.journey.job} / ${f.journey.lenses} matches no journey unit that ran`);
  });
  if (complete && !recheck && Array.isArray(findings)) {
    // a unit the critic reopened keeps its earlier candidates in attempts[].fingerprints
    const fps = x => (x && Array.isArray(x.fingerprints)) ? x.fingerprints : [];
    const inLedger = new Set(units.flatMap(u => u ? [...fps(u), ...(Array.isArray(u.attempts) ? u.attempts.flatMap(fps) : [])] : []));
    findings.forEach((f, i) => f && ['confirmed', 'needs_validation'].includes(f.verdict) && f.prior !== 'still-open' && !inLedger.has(f.fingerprint) && [f.found_by].flat().some(id => /^(lens|audit)-/.test(id)) && errs.push(`findings [${i}] ${f.fingerprint}: not linked from any ledger unit`));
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
    const both = [u.outcome, u.b_outcome], bad = both.find(o => ['failed', 'gave-up'].includes(o)); // a comparison ends each job on both addresses
    if (u.status === 'covered' && bad) e(`${bad} must have a candidate`);
    if (u.coverage_id.split(':')[2] === 'parity' && ['covered', 'candidate'].includes(u.status) && !OUTCOME.includes(u.b_outcome)) e('b_outcome must say how the job ended on the second address: see the agent\'s log');
    if (u.kind === 'journey' && ['covered', 'candidate'].includes(u.status) && !OUTCOME.includes(u.outcome)) e(`outcome must be one of ${OUTCOME}: the one you count after checking the end state`);
    if (!u.fingerprints.every(f => typeof f === 'string' && FP.test(f))) e('fingerprints must be fingerprint strings');
    for (const k of ['evidence', 'fingerprints', 'unresolved']) if (k in rule && (u[k].length > 0) !== rule[k]) e(`${u.status}: ${k} must be ${rule[k] ? 'non-empty' : 'empty'}`);
    u.evidence.forEach(p => {
      if (typeof p !== 'string' || !p.startsWith(`agents/${u.agent_id}/`)) return e(`evidence ${p} must be under agents/${u.agent_id}/ (the unit's own agent)`);
      const prob = refProblem(p, baseDir); if (prob) e(`evidence ${p}: ${prob}`);
    });
    if (complete && ['planned', 'in_progress'].includes(u.status)) e(`run claimed complete but unit is still ${u.status}`);
    if (baseDir && u.kind === 'journey' && u.status === 'covered') {
      const log = path.join(baseDir, 'agents', String(u.agent_id), 'steps.jsonl');
      const gaveUp = l => { try { const s = JSON.parse(l); return s.job === u.coverage_id.split(':')[1] && s.step === undefined && [s.outcome, s.b_outcome].some(o => ['failed', 'gave-up'].includes(o)); } catch { return false; } };
      if (fs.existsSync(log) && fs.readFileSync(log, 'utf8').split('\n').some(gaveUp)) e('its log says failed or gave-up, which must have a candidate: add it, or resend the unit');
    }
    if (complete && known) tries(u).flatMap(x => Array.isArray(x.fingerprints) ? x.fingerprints : []).filter(f => !known.has(f)).forEach(f => e(`fingerprint ${f} has no record in findings.json`));
  });
  return errs;
}

// Did an agent run into it while doing a job, or did an auditor find it by inspecting the screen?
const inUse = f => f.hit_blind || f.found_by.some(a => /^(lens|verify)-/.test(a));

function main(argv) {
  const out = [];
  let findingsPath = null, ledgerPath = null, priorPath = null, complete = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ledger') ledgerPath = argv[++i];
    else if (a === '--complete') complete = true;
    else if (a === '--prior') priorPath = argv[++i];
    else if (a === '--scan-text') { const d = argv[++i]; if (!d || !fs.existsSync(d)) return { code: 2, out: ['--scan-text needs the output folder'] }; const errs = scanText(d); return errs.length ? { code: 1, out: [...errs.slice(0, 100), `FAIL: ${errs.length} line(s) hold secrets`] } : { code: 0, out: ['OK'] }; }
    else if (a === '--earlier-runs') {
      const d = argv[++i] && path.resolve(argv[i]);
      if (!d || !fs.existsSync(path.join(d, 'run-metadata.json'))) return { code: 2, out: ['--earlier-runs needs the output folder, with its run-metadata.json'] };
      const without = argv.flatMap((x, j) => x === '--without' ? [path.basename(argv[j + 1] || '')] : []), typo = without.filter(x => !x || !fs.existsSync(path.join(path.dirname(d), x)));
      if (typo.length) return { code: 2, out: [`--without needs the name of a folder beside this one, not "${typo[0]}"`] };
      const { used, records } = earlierFindings(d, argv.includes('--any-address'), without);
      if (records.length) fs.writeFileSync(path.join(d, 'prior-findings.json'), JSON.stringify(records, null, 1)); else fs.rmSync(path.join(d, 'prior-findings.json'), { force: true });
      return { code: 0, out: [records.length ? `prior-findings.json: ${records.filter(r => r.verdict === 'confirmed').length} open findings from ${used.join(', ')}` : `no earlier findings${used.length ? ` (${used.join(', ')})` : ''}`] };
    }
    else if (['--any-address', '--without'].includes(a) && argv.includes('--earlier-runs')) i += +(a === '--without'); // they may come first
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
    ...(ledgerPath ? validateLedger(ledger, { findings, complete, baseDir, prior }).map(m => `ledger ${m}`) : []),
  ];
  if (errs.length) return { code: 1, out: [...errs.slice(0, 100), `FAIL: ${errs.length} error(s)`] };
  const c = (findings || []).filter(f => f.verdict === 'confirmed'), n = p => c.filter(p).length;
  const at = {}; c.filter(f => f.fix.location && !f.part_of).forEach(f => new Set(f.fix.location.split(/,\s*/).filter(l => /[a-z]/i.test(l))).forEach(l => (at[l] ??= []).push(f.fingerprint)));
  const shared = Object.entries(at).filter(([, v]) => v.length > 1 && !v.every(x => c.find(f => f.fingerprint === x).edited_by)).map(([l, v]) => `same place (${l}): ${v.join(', ')}. If one change fixes them, set part_of on all but the most serious`);
  const open = (findings || []).filter(f => f.verdict !== 'rejected' && f.fix && !f.edited_by), unread = open.length, sent = path.join(baseDir, 'agents');
  const busy = (fs.existsSync(sent) ? fs.readdirSync(sent) : []).filter(d => { // it has got some of them and not answered yet
    const [input, result] = ['input.json', 'result.json'].map(f => path.join(sent, d, f));
    return /^editor-\d+$/.test(d) && fs.existsSync(input) && !fs.existsSync(result) && JSON.parse(fs.readFileSync(input, 'utf8')).yours.some(y => open.some(f => f.fingerprint === y.fingerprint));
  });
  const alone = ledgerPath && isRecheck(ledger, prior) ? [] : (findings || []).filter(f => f.verdict === 'needs_validation' && f.blocker === ALONE && !f.verified_by).map(f => f.fingerprint);
  const editors = Math.ceil(unread / 20), past = Math.max(0, ...(findings || []).map(f => +String(f.edited_by).slice(7) || 0));
  return { code: 0, out: ['OK', ...shared, ...(findings ? [`${c.length} confirmed (${[...SEV].reverse().map(s => `${n(f => f.severity === s)} ${s}`).join(', ')}); ${n(inUse)} seen while doing a job, ${n(f => !inUse(f))} by inspection only; the verifier hit ${n(f => f.hit_blind)} before it saw them; ${findings.filter(f => f.verdict === 'needs_validation').length} need real users`] : []),
    ...(alone.length ? [`only one agent saw ${alone.join(', ')}. Unless that was during a second look, or nobody else can check it, give each a second look now (VALIDATION-AND-REPORTING.md, Phase 4)`] : []),
    ...(unread ? [`${unread} fix${unread > 1 ? 'es' : ''} no editor has checked yet: ${busy.length ? `wait for ${busy.join(', ')}. Only if one is lost, ` : 'once report.json is written, '}send editor-${past + 1}${editors > 1 ? ` to editor-${past + editors}` : ''} (VALIDATION-AND-REPORTING.md, Phase 6)`] : [])] };
}

module.exports = { validateFindings, validateLedger, main, WCAG, SEV, EFFORT, OUTCOME, inUse, severityOf };

if (require.main === module) {
  const { code, out } = main(process.argv.slice(2));
  (code ? console.error : console.log)(out.join('\n'));
  process.exit(code);
}
