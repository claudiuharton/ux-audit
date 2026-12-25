# Screen Audits

### Phase 3: Build the screen pack, then send the domain auditors

## Screen pack

Merge the lens results first (JOURNEYS.md, "Parent consolidation and ledger update"), then run:

```bash
node <skill-dir>/build-screens.cjs <output-dir>
```

It reads `candidates.json` and every `agents/lens-*/steps.jsonl` and `scan-*.json`, normalizes screen IDs from the URLs (using
`routes.json` from Phase 1 for dynamic segments), and writes
`screens.md`. Each entry, one per screen ID, lists:
- the problems the lenses reported there, each with its fingerprint, for the auditors to explain;
- the jobs that pass it, from which step and by which lenses;
- screenshots;
- the steps with confusion ≥ 3, an error, a parity difference or a wait over 2 s (`agent · job/step · element · intent →
  expected → observed · confusion · why`), and a count of the calm ones;
- the worst confusion;
- the jobs that failed or were abandoned there;
- scan hit counts and the scan files they come from, or NOT SCANNED when the `a11y` lens never got there.

Entries are sorted worst first. It also prints any screen ID an agent logged that differs from the URL-derived one. If
they show a missing dynamic segment, add its pattern to `routes.json`; if a fixed route was taken for an ID
(`/onboarding/step-1-company-details`), add that route as it is; if an agent logged an address that the app doesn't have,
or the wrong page, correct `url` and `screen` in its `steps.jsonl`, since edits in `screens.md` are lost with the next
build. Then run it again. Once auditors were sent, do so only if there is one per domain (the next ones then see what the
others found): with more, a new order gives `audit-<domain>-2` other screens.

Then copy a saved session file per role for each planned auditor (`auth/<agent-id>-<role>.json`, so that it can open every
role's screens), and check the saved files still work (RECONNAISSANCE.md, step 7). `build-prompts.cjs` adds the units
(`screen:<id>:<domain>`) of each auditor you send. When packs or the agent cap run out, add those of the others yourself, as
`deferred` with reason `agent_cap`.

## Auditors use design skills as rubrics, not workflows

The design skills are written for interactive design work: they run launchers, start their own sub-agents,
write snapshot files and ask the user questions. An auditor must **not** run any of that. It reads the listed
rubric files and applies their criteria to the screens. When there is source, every auditor may read it to
cite `file:line` in its fixes.

| domain | Companion | Rubric files to read (under `~/.claude/skills/`) |
|---|---|---|
| `ux` | HEURISTICS.md | `impeccable/reference/critique-rubric.md` (its cognitive-load and heuristics parts; skip its personas: the lenses cover them) |
| `a11y` | ACCESSIBILITY.md | none |
| `craft` | VISUAL-DESIGN.md | Product UI: `interface-design/SKILL.md` (its principles; skip the build workflow). Marketing, landing or onboarding pages: `taste-skill/SKILL.md` (its finishing checks) |
| `content` | CONTENT-AND-COPY.md | `impeccable/reference/clarify.md` (how to audit and rewrite text) |
| `responsive` | RESPONSIVE-AND-MOBILE.md | `apple-design/SKILL.md`, only if the app uses gestures |
| `perf` | RESILIENCE-AND-PERFORMANCE.md | none |
| `motion` | INTERACTION-AND-MOTION.md | `design-motion-principles/references/audit-checklist.md` and `accessibility.md`, `emil-design-eng/SKILL.md`, and `apple-design/SKILL.md` if the app uses gestures |

The profile table in FULL-AUDIT.md decides which auditors run. If a rubric file or part is missing, the auditor uses the
companion alone, and the report's method notes say so. A pack of more than 20 screens is split evenly between
`audit-<domain>-1`, `-2` and so on, about 15 each, as far as the agent cap allows; `build-screens.cjs` prints how many it
takes. Send at most 6 auditors at once, the next as soon as one is done (one by one on a shared account that keeps what they
change).

## Send the auditors

`node <skill-dir>/build-prompts.cjs <output-dir> audit-ux-1 audit-a11y-1 …` writes their instructions, gives
`audit-<domain>-1` the worst screens, `-2` the next ones, and prints the line to send each auditor.

## Structured auditor result

```json
{
  "agent_id": "audit-ux-1",
  "units": [{"coverage_id": "screen:S-invoices-new:ux", "disposition": "covered|candidate|blocked",
             "evidence": ["agents/audit-ux-1/notes.md"], "fingerprints": [], "unresolved": []}],
  "root_causes": [
    {"fingerprint": "S-invoices-new:due-date:swaps-day-and-month",
     "cause": "The form reads every typed date as month/day, whatever the user's language",
     "heuristic": "HEURISTICS.md#Error prevention",
     "fix": "Read typed dates in the user's own order, and show the result in words ('5 March 2027') under the field",
     "location": "src/invoices/NewForm.tsx:42, src/lib/dates.ts:8", /* every place that has to change; only with source */
     "tried": "With the day read first on the open page, 05/03 gave '5 March 2027'. How the server reads it wasn't tried." /* only if tried */}
  ],
  "candidates": [
    {"fingerprint": "S-invoices:status-column:colour-only", "proposed_verdict": "confirmed|needs_validation",
     "title": "Paid and overdue invoices differ only by colour", "domain": "ux",
     "screen": {"id": "S-invoices", "url": "/invoices", "state": "list with 3 invoices"}, "element": "Status column",
     "journey": null, "expected": "…", "observed": "…", "effect": "…", "needs_fresh_state": false, "conditions": "default",
     "heuristic": "HEURISTICS.md#…", "wcag": ["1.4.1"],
     "evidence": [{"kind": "screenshot", "ref": "agents/audit-ux-1/status-column.png", "description": "…"}]}
  ],
  "polish": ["S-invoices-new: 'Amt' abbreviation; inconsistent button styles"],
  "wcag_not_checked": [ /* a11y only */ {"criterion": "3.2.6", "why": "no help link on these screens"} ],
  "condition_screens": [ /* a11y only: where you tried zoom, forced colors, contrast and the color-blind view */ "S-invoices-new" ]
}
```

`root_causes` hold a cause, a heuristic, a fix and its location for lens candidates and the auditor's own alike: lenses and
verifiers don't read the source. `candidates` are new problems the auditor found. Consolidate as
described in JOURNEYS.md ("Parent consolidation and ledger update").
