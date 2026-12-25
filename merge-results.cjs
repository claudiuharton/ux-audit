#!/usr/bin/env node
// Copies what the agents reported in agents/<id>/result.json into the run's shared files, so that no parent has to retype it.
// Usage: node merge-results.cjs <output-dir>   (after every phase; it only adds, so what the parent changed stays)
//   candidates.json       every reported problem once, with the auditors' root_causes, and the earlier run's open findings.
//                         The parent adds "severity" (its own rating), "verifier" and "also": the fingerprints of records that are the
//                         same problem, which move into this one (in findings.json too)
//   coverage-ledger.json  the result of every unit that was still planned or in progress
//   findings.json         the verifiers' records, with the auditors' fix and the severity from the three ratings
//   notes.json            the agents' polish notes, what they left unresolved, and what each persona said in its own words
const fs = require('fs');
const path = require('path');
const { severityOf } = require('./validate.cjs');

const uniq = xs => [...new Set(xs)], EARLIER = 'the earlier run', LOOK = 'look at both, and if the rejection may be wrong, name the spare verifier as its "verifier" in candidates.json and have it check';

function merge(outDir) {
  const at = f => path.join(outDir, f), has = f => fs.existsSync(at(f)), say = [];
  const read = f => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8')); } catch (err) { throw new Error(`${f}: ${err.message}`); } };
  const save = (f, v) => fs.writeFileSync(at(f), JSON.stringify(v, null, 1) + '\n');
  const ids = has('agents') ? fs.readdirSync(at('agents')).filter(d => has(`agents/${d}/result.json`)).sort() : [];
  const LISTS = { units: ['evidence', 'fingerprints', 'unresolved'], candidates: ['evidence'], own_candidates: ['evidence', 'found_by', 'also'], new_candidates: ['evidence'], root_causes: [], records: ['evidence', 'found_by'] };
  const compares = id => has(`agents/${id}/repeats.txt`) && /^lens-parity-/.test(fs.readFileSync(at(`agents/${id}/repeats.txt`), 'utf8'));
  const check = (id, r) => { // one agent's slip must not stop the merge for all
    const kind = id === 'severity-1' ? 'array' : 'object'; if (!r || typeof r !== 'object' || Array.isArray(r) !== (kind === 'array')) throw new Error(`it must be one JSON ${kind}`);
    if (kind === 'array' && r.some(x => !x || !x.fingerprint)) throw new Error('every rating needs a fingerprint');
    for (const [k, lists] of Object.entries(LISTS)) for (const x of r[k] === undefined ? [] : Array.isArray(r[k]) ? r[k] : [null]) {
      if (!x || typeof x !== 'object') throw new Error(`${k} must be a list of objects`);
      const l = lists.find(y => x[y] !== undefined && !Array.isArray(x[y])); if (l) throw new Error(`${l} of ${x.fingerprint || x.coverage_id} must be a list`);
      if (/candidates$/.test(k) && (!x.fingerprint || (x.journey && !Array.isArray(x.journey.lenses)))) throw new Error(`candidate "${x.fingerprint || x.title}" needs a fingerprint, and journey.lenses as a list`);
      const any = ['a', 'b', 'both', 'a?', 'b?'], on = /^(new_)?candidates$/.test(k) && x.domain === 'parity' ? ['a', 'b'] : k === 'records' && x.verdict !== 'rejected' && compares(id) ? any : [undefined, null, ...any]; // who compares two addresses must say which one has it
      if (!on.includes(x.only_on)) throw new Error(`only_on of ${x.fingerprint} must be ${on.filter(Boolean).map(o => `"${o}"`).join(' or ')}: the address that has the problem`);
      if (typeof x.screen?.url === 'string') x.screen.url = x.screen.url.replace(/\?[^#]*/g, '').replace(/#(?!\/).*$/, ''); // a query can hold a token, and the validator refuses it
    }
    return r;
  };
  const again = id => ids.some(x => x > id && x.replace(/r\d+$/, '') === id.replace(/r\d+$/, '')); // sent once more, as -w1r1
  const results = ids.flatMap(id => { try { return [[id, check(id, read(`agents/${id}/result.json`))]]; } catch (err) { if (!again(id)) say.push(`malformed, ask ${id} again: ${err.message}`); return []; } });
  const quiet = (has('agents') ? fs.readdirSync(at('agents')) : []).filter(d => /^(lens|audit|verify|severity)-/.test(d) && !ids.includes(d) && !again(d)); if (quiet.length) say.push(`no result yet from ${quiet.join(', ')}`);
  const of = re => results.filter(([id]) => re.test(id));

  const cands = has('candidates.json') ? read('candidates.json') : [], before = cands.length, found = has('findings.json') ? read('findings.json') : [];
  check('candidates.json', { own_candidates: cands }); // what the parent added by hand
  const find = fp => cands.find(c => c.fingerprint === fp || (c.also || []).includes(fp));
  if (has('prior-findings.json')) for (const p of read('prior-findings.json')) {
    if (p.verdict !== 'confirmed' || p.out_of_scope || find(p.fingerprint)) continue;
    const { verdict, severity, severity_votes, priority_rationale, verified_by, hit_blind, part_of, fix, root_cause, ...rest } = p; // the verifier must not see how the earlier run rated or fixed it
    cands.push({ ...rest, evidence: [], found_by: p.found_by.map(a => a.replace(/(-earlier)?$/, '-earlier')), prior: 'still-open', // this run's agents reuse the same IDs
      root_causes: fix ? [{ by: EARLIER, cause: root_cause, heuristic: p.heuristic, fix: fix.change, location: fix.location }] : [] });
  }
  const cores = new Set((has('jobs.json') ? read('jobs.json') : []).filter(j => j.core).map(j => j.id));
  const add = (x, c, by, once) => { // the agents in "by" met x too, as they told in c
    x.found_by ||= []; x.evidence ||= []; // a rejected record has none
    const known = by.every(id => x.found_by.includes(id));
    x.found_by = uniq([...x.found_by, ...by]);
    x.evidence.push(...(c.evidence || []).filter(e => !x.evidence.some(y => y.ref === e.ref)));
    if (known && !once) return; // merged before: what the parent changed since stays
    if (x.journey && !cores.has(x.journey.job) && cores.has(c.journey?.job)) x.journey = { ...c.journey, lenses: x.journey.lenses }; // how severe it is depends on the job
    if (!known && x.journey && c.journey) x.journey.lenses = uniq([...(x.journey.lenses || []), ...(c.journey.lenses || [])]); else x.journey ||= c.journey || null;
    if (x.domain === 'agent') x.domain = c.domain; // a person met it too
    if (c.needs_fresh_state) x.needs_fresh_state = true;
    if (x.conditions && (c.conditions || 'default') === 'default') x.conditions = 'default'; // it happens without them too
    if (c.wcag) x.wcag = uniq([x.wcag || [], c.wcag].flat());
    if (c.only_on) x.only_on ??= c.only_on;
  };
  const name = f => (find(f.fingerprint) || f).fingerprint; // its candidate may have been renamed or merged since the check
  const level = f => ['rejected', 'needs_validation', 'confirmed'].indexOf(f.verdict), rank = f => 2 * level(f) + (f.fingerprint === name(f)), best = rs => [...rs].sort((a, b) => rank(b) - rank(a))[0]; // of two that turned out to be one problem, the check that saw it counts, then the one that left it open; of two alike, the one the parent kept
  for (const x of [...cands]) for (let c; cands.includes(x) && (c = cands.find(y => y !== x && (x.also || []).includes(y.fingerprint)));) { // the parent says it is the same problem
    cands.splice(cands.indexOf(c), 1);
    const both = found.filter(y => [x.fingerprint, c.fingerprint].includes(y.fingerprint)), f = best(both), other = f && f.fingerprint === c.fingerprint ? x : c;
    if (f && f.verdict === 'rejected') { // its checker did not see it, but somebody else met it
      const others = (other.found_by || []).filter(id => id !== f.verified_by);
      if (both.length < 2 && others.length) say.push(`${others.join(', ')} met ${other.fingerprint}, which ${f.verified_by} rejected as ${f.fingerprint}: ${LOOK}`);
    } else if (f) { for (const y of [other, ...both.filter(r => r !== f && r.verdict === 'confirmed')]) add(f, y === other && both.some(r => r !== f && r.wcag) ? { ...y, wcag: undefined } : y, (other.found_by || []).filter(id => id !== f.verified_by), true); if (x.prior && f.verdict === 'confirmed') f.prior = x.prior; } // once checked, the check's criteria count, not the finder's
    add(x, c, c.found_by || [], true); x.also = uniq([...x.also, ...(c.also || [])]); x.prior ||= c.prior;
    x.root_causes = [...(x.root_causes || []), ...(c.root_causes || []).filter(y => !(x.root_causes || []).some(z => z.by === y.by))];
  }
  const kin = f => ({ ...f, fingerprint: name(f) });
  found.splice(0, found.length, ...found.filter(f => f === best(found.filter(y => name(y) === name(f)))).map(kin));
  const verdicts = of(/^verify-/).flatMap(([, r]) => r.records || []), stands = fp => [...found, ...verdicts].some(y => name(y) === fp && y.verdict !== 'rejected');
  const rest = (id, r, c) => { // what is left of a problem that is otherwise fixed must not end in its rejection
    const fp = `${c.fingerprint}-rest`, known = find(fp);
    if (!(r.records || []).some(y => name(y) === name(c) && y.verdict === 'rejected') || (!known && stands(name(c)))) return c;
    if (!known) say.push(`${id} rejected ${name(c)} but met something there itself. That is ${fp} now, for another checker`);
    return { ...c, fingerprint: fp };
  };
  for (const [id, r] of of(/^(lens|audit|verify)-/)) for (const c of [...(r.candidates || []), ...(r.new_candidates || []).map(c => rest(id, r, { ...c, prior: undefined }))]) { // only the earlier run's own findings are old
    let x = find(c.fingerprint);
    if (!x) cands.push(x = { ...c, evidence: [], found_by: [] });
    const f = found.find(y => y.fingerprint === x.fingerprint); // checked before this report came in
    if (f && f.verified_by !== id && !x.found_by.includes(id)) { if (f.verdict !== 'rejected') add(f, { ...c, wcag: undefined }, [id]); else say.push(`${id} met ${x.fingerprint}, which ${f.verified_by} rejected: ${LOOK}`); }
    add(x, c, [id]);
  }
  for (const [id, r] of of(/^audit-/)) for (const { fingerprint, ...why } of r.root_causes || []) {
    const x = find(fingerprint);
    if (!x) say.push(`${id} explains ${fingerprint}, which is not in candidates.json`);
    else if (!(x.root_causes ||= []).some(y => y.by === id)) {
      x.root_causes.push({ by: id, ...why });
      const rank = y => y.by === EARLIER ? 4 : (y.by.startsWith(`audit-${x.domain}-`) ? 0 : 2) + (y.location ? 0 : 1); // the first one counts: its fix goes into the report
      x.root_causes.sort((a, b) => rank(a) - rank(b));
    }
  }
  save('candidates.json', cands);
  say.push(`candidates.json: ${cands.length} (${Math.max(0, cands.length - before)} new)`);

  const ledger = read('coverage-ledger.json'), now = fps => uniq((fps || []).map(f => (find(f) || { fingerprint: f }).fingerprint));
  for (const [id, r] of of(/^(lens|audit)-/)) for (const u of r.units || []) {
    const x = ledger.find(y => y.coverage_id === u.coverage_id), ends = [u.outcome || u.disposition, u.b_outcome], bad = ends.find(o => ['failed', 'gave-up'].includes(o)); // a comparison ends each job on both addresses
    if (!x) { say.push(`${id}: ${u.coverage_id} is not in the ledger`); continue; }
    if (!['planned', 'in_progress'].includes(x.status) || (x.agent_id && x.agent_id !== id) || (x.attempts || []).some(a => a.agent_id === id)) continue; // merged before, sent again or reopened since
    if (bad && !(u.fingerprints || []).length) { say.push(`malformed, ask ${id} again: ${u.coverage_id} is ${bad} without a candidate`); continue; }
    const status = (u.fingerprints || []).length ? 'candidate' : ends.includes('blocked') ? 'blocked' : 'covered';
    Object.assign(x, { status, agent_id: id, evidence: u.evidence || [], fingerprints: u.fingerprints || [], unresolved: status === 'covered' ? [] : u.unresolved || [] }, u.outcome ? { outcome: u.outcome } : {}, u.b_outcome ? { b_outcome: u.b_outcome } : {});
  }
  for (const x of ledger.flatMap(u => [u, ...(u.attempts || [])])) if (x.fingerprints) x.fingerprints = now(x.fingerprints);
  const planned = c => (c.found_by || []).some(id => /^(lens|audit)-/.test(id)); // checkers and the parent have no units of their own
  const linked = new Set(ledger.flatMap(u => [u, ...(u.attempts || [])]).flatMap(u => u.fingerprints || []));
  for (const c of cands.filter(x => !linked.has(x.fingerprint))) { // a verifier's own find, an earlier finding, or one its agent forgot to list
    const ran = re => ledger.find(y => ['covered', 'candidate'].includes(y.status) && re(y.coverage_id)), onScreen = () => ran(id => id.startsWith(`screen:${(c.screen || {}).id}:`));
    const tried = c.journey && (c.found_by || ['']).some(a => !/^(audit-|recon\b)/.test(a)); // an auditor's or the parent's journey.lenses only passed there
    const u = tried ? ran(id => c.journey.lenses.some(l => id.startsWith(`journey:${c.journey.job}:${l}:`))) : onScreen();
    if (u) { u.fingerprints.push(c.fingerprint); u.status = 'candidate'; } else if (!c.prior && planned(c)) say.push(`${c.fingerprint}: no unit in the ledger names it. Add it to the "fingerprints" of the unit it came from, and set that unit's "status" to "candidate"`);
  }
  save('coverage-ledger.json', ledger);
  const open = ledger.filter(u => ['planned', 'in_progress'].includes(u.status)).length;
  say.push(`coverage-ledger.json: ${ledger.length - open} of ${ledger.length} units have a result`);

  const named = f => (find(f.fingerprint) || {}).verifier === f.verified_by, settle = id => `delete the record in findings.json, name ${id} as its "verifier" in candidates.json and run this again`; // whom the parent named goes first
  const all = of(/^verify-/).flatMap(([id, r]) => (r.records || []).map(x => ({ ...x, verified_by: id }))).sort((a, b) => named(b) - named(a) || rank(b) - rank(a)).map(kin), same = (x, y) => x.verified_by === y.verified_by && x.fingerprint === y.fingerprint;
  const records = all.filter((x, i) => all.findIndex(y => same(x, y)) === i), asReported = f => records.some(x => same(x, f) && x.verdict === f.verdict); // of a checker's two verdicts on one problem, the one that saw more
  if (records.length) {
    const rated = (results.find(([id]) => id === 'severity-1') || [])[1] || [];
    for (const r of records) {
      const c = find(r.fingerprint), twin = found.find(f => f.fingerprint === r.fingerprint);
      if (twin && (twin.verified_by === r.verified_by || level(r) === level(twin))) continue; // merged before, or they agree
      if (twin && !(named(r) && level(r) > level(twin) && asReported(twin))) { say.push(`${r.fingerprint}: ${twin.verified_by || 'findings.json'} has it as ${twin.verdict}, ${r.verified_by} as ${r.verdict}. The first counts. If the second is right, ${settle(r.verified_by)}`); continue; } // what the parent changed by hand stays
      const why = c && (c.root_causes || [])[0], breaks = r.wcag || (c && c.wcag); // a verifier's [] stands: it breaks none
      if (!c) { say.push(`${r.verified_by} returned ${r.fingerprint}, which is not in candidates.json`); continue; }
      if (twin) { found.splice(found.indexOf(twin), 1); say.push(`${r.fingerprint}: ${r.verdict} by ${r.verified_by} counts now, no longer ${twin.verdict} by ${twin.verified_by}. What you had changed in it (title, fix, part_of) is gone. If ${twin.verified_by} was right, ${settle(twin.verified_by)}`); }
      const by = (c.found_by || []).filter(id => id !== r.verified_by), base = { ...r, only_on: r.only_on ?? c.only_on, journey: r.journey === undefined ? c.journey || null : r.journey }, met = by.filter(id => /^verify-\d+$/.test(id));
      if (r.verdict === 'rejected' && met.length && met.length < by.length) say.push(`${met.join(', ')} met ${r.fingerprint}, which ${r.verified_by} rejected: ${LOOK}`); // a find that only verifiers reported was checked for that very reason
      if (r.verdict !== 'rejected' && r.found_by) add(base, { ...c, wcag: undefined }, by); // who reported it, also since the verifier got its input
      const own = (r.fix && r.fix.change) || r.fix, dated = why && why.by === EARLIER; // the app has changed since: its line numbers no longer hold, and the verifier saw what is left
      const fix = why && why.fix && !(dated && own) ? { change: why.fix, location: dated ? null : why.location || null, ...(why.tried && !dated ? { tried: why.tried } : {}) } : { change: own, location: null };
      if (dated && why.location && r.verdict === 'confirmed') say.push(`${r.fingerprint}: the earlier run put the fix at ${why.location}. Look it up in today's source and add it as "location" in findings.json`);
      found.push(r.verdict !== 'confirmed' ? { ...(r.verdict === 'needs_validation' ? { screen: c.screen, element: c.element, conditions: c.conditions } : {}), ...base, fix: r.verdict === 'needs_validation' && fix.change ? fix : undefined } : { ...base, ...(has('prior-findings.json') ? { prior: c.prior || r.prior || 'new' } : {}), wcag: breaks ? [breaks].flat() : undefined, ...(c.conditions && c.conditions !== 'default' ? { conditions: c.conditions } : {}), severity_votes: { verifier: r.severity }, fix });
    }
    for (const f of found.filter(x => x.verdict === 'confirmed')) {
      const c = find(f.fingerprint), v = rated.find(x => x.fingerprint === f.fingerprint), votes = f.severity_votes || {}; // the parent may have confirmed it by hand
      f.severity_votes = { parent: votes.parent || (c && c.severity), verifier: votes.verifier, rater: (v && v.severity) || votes.rater }; // it may have rated a corrected record again
      const s = severityOf(f); if (s) f.severity = s.severity;
      if (v && v.doubt) say.push(`severity-1 doubts ${f.fingerprint}: ${v.doubt}`);
    }
    say.push(`findings.json: ${['confirmed', 'needs_validation', 'rejected'].map(k => `${found.filter(f => f.verdict === k).length} ${k}`).join(', ')}`);
  }
  save('findings.json', found); // also empty: a clean run, or one that stopped early, gets its report too
  const kept = found, lost = cands.filter(c => results.some(([id]) => id === c.verifier) && !kept.some(f => f.fingerprint === c.fingerprint));
  if (lost.length) say.push(`no record came back for ${lost.map(c => `${c.fingerprint} (${c.verifier})`).join(', ')}`);
  const todo = k => cands.filter(c => !c[k] && !kept.some(f => f.fingerprint === c.fingerprint && (k === 'verifier' || f.verdict !== 'confirmed'))).length;
  if (todo('severity') || todo('verifier')) say.push(`still yours to add in candidates.json before a checker's step 2: severity on ${todo('severity')}, verifier on ${todo('verifier')}`);

  save('notes.json', { unresolved: results.flatMap(([, r]) => (r.units || []).flatMap(u => (u.unresolved || []).map(t => `${u.coverage_id}: ${t}`))), polish: results.flatMap(([, r]) => r.polish || []), in_their_own_words: Object.fromEntries(results.filter(([, r]) => r.in_my_own_words).map(([id, r]) => [id, r.in_my_own_words])) });
  return say;
}

module.exports = { merge };

if (require.main === module) {
  if (!process.argv[2]) { console.error('usage: node merge-results.cjs <output-dir>'); process.exit(2); }
  try { console.log(merge(path.resolve(process.argv[2])).join('\n')); } catch (err) { console.error(`merge-results: ${err.message}`); process.exit(1); }
}
