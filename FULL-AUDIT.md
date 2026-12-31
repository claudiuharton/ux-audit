# Full audit

Contents: Full audit setup · Write isolation · Full audit planning · Profiles · The plan needs a yes · Coverage and
prior runs · Full audit workflow

Read this file when entering full audit mode (SKILL.md, "Operating modes"). Everything in SKILL.md
"Execution safety" and "Core principles" still applies.

## Full audit setup

Resolve these before reconnaissance:

- **Preflight**: `playwright-cli --version` and `node --version` both work, a throwaway session opens and closes
  (`p=ux-preflight-$(openssl rand -hex 3); PLAYWRIGHT_MCP_OUTPUT_DIR=$(mktemp -d) playwright-cli -s=$p open &&
  playwright-cli --raw -s=$p eval "navigator.userAgent"; playwright-cli -s=$p close` in one command, which also prints the
  browser's version for `browser` in `run-metadata.json`; if no browser is installed, say so and point to `playwright-cli
  install-browser`), and you can send agents (Agent tool) and continue them (SendMessage, or the fallback in
  VALIDATION-AND-REPORTING.md). Without the Agent tool a full audit can't run here: say so and offer guidance mode. If
  this session asks the user before shell commands, tell them that every agent will wait at its first ones, so someone
  has to be there to answer.
- **Run tag**: `openssl rand -hex 3`; every browser session of this run, the parent's included, is named
  `ux-<run-tag>-<name>` (SKILL.md, "Terminology").
- **Skill directory**: the absolute folder containing `SKILL.md`.
- **Targets**: the primary URL, which all lenses use (when one of two is local, that one), and an optional second URL, which
  only the `parity` lens uses. Check both against the host rules and run `curl -s -m 10 -o /dev/null -w "%{http_code}"` on each.
  No agent gets past the browser's own name-and-password box (`401`) or a self-signed certificate (`000`, while `curl -k` gets
  through): ask the user for an address without it. A password page in front of a public app is a login (RECONNAISSANCE.md
  step 7): name that role `visitor`, since `anon` agents get no saved session.
- **Source**: the repo root, if the working directory is the app's repo. Without one the run is black-box and
  fixes name screens and elements instead of files.
- **Build type**: whether the primary URL serves a dev build (for example `next dev` or `vite`) or a
  production build. Timing findings from a dev build are `needs_validation` until measured on a production
  build.
- **App name**: a stable identifier from the repo's main folder (not a worktree's), or from its package if that says
  nothing (`repo`), in lowercase letters, digits and dashes (`my-app`; in a repo with several apps the app's own folder
  too, `my-repo-admin`, unless its earlier runs lie under the repo's name alone), or the host name plus port
  (`localhost-3000`). A prior run counts only with a final `run_status` (a run still `running` may be another audit in
  progress: if one has the same host and port, tell the user before going on, since two runs share the test accounts and
  double the load on the app).
- **Output directory**: a new folder outside the target, with no space in its path. The default is
  `~/ux-audit/<app-name>/run-<N>`; create it with `mkdir -p -m 700 ~/ux-audit/<app-name> && mkdir -m 700
  ~/ux-audit/<app-name>/run-<N>` (no `-p` on the last part) and take the next N if it already exists, so two runs never
  share a folder. Use a folder inside a git repo only if the user picks it **and** it is gitignored; elsewhere, the
  folder the user names (if it exists already, it has to be empty and gets `chmod 700`).

### Write isolation

The parent is the only writer of the shared files: `run-metadata.json`, `jobs.json`, `app-map.md`,
`coverage-ledger.json`, `candidates.json`, `screens.md`, `findings.json`, `notes.json`, `verify-inputs/`,
`severity-input.json`, `guard.js`, `guard-parity.js`, `guard-login.js`, `routes.json`, `locale.json`, `auth/` (create it
with `mkdir -m 700`), `PLAN.md`, `prior-findings.json`, `report.json` and the three reports. Each agent writes only to
its own folder (`agents/<agent-id>/`), where `build-prompts.cjs` first puts its `prompt.md`. That script also keeps
`versions.json` (the versions of this skill and its tools, for the report): leave it as it is.

`run-metadata.json` holds `run_id` (the folder's name), `run_tag`, `app`, `targets` (a list of `{url, env,
allowed_hosts}`; `build-screens.cjs` skips steps on any other host), `build` ("dev build", "production build", or what
you know about it; the testers read this, so name no weak spot), `source` (`{repo, ref}`, or null), `profile`, `focus`
(null unless the run is scoped), `agent_cap`, `roles`, `start_dir` (the absolute folder every playwright-cli command
runs from), `login` (true or false), `do_not_open` (a list of routes), `writes` (what agents may save on the first URL:
`local` once the user said local uses only test services, `approved` for staging writes they approved, else `none`),
`approved_writes` (the kinds they approved on staging, be it the first URL or the second; leave it out if none),
`limits` (what else the user asked nobody to do, touch or report, in a sentence written to the agents; only this field
reaches those who use the browser), `companions` (the selected ones), `tester_model` and `auditor_model` (which model the lens
agents and the auditors ran on, such as `sonnet`), `own_model` (yours, which all others run on), `browser` (name and
version from the preflight, such as `Chrome 159`) and `run_status` (`running` when written at the end of setup; at the end `complete` or `incomplete`).

## Full audit planning

### Profiles

This table is the single source of truth. The default is `standard`. `light` isn't one of them: it checks nothing twice and
has its own file, [LIGHT-AUDIT.md](LIGHT-AUDIT.md).

| | `quick` | `standard` | `deep` |
|---|---|---|---|
| Lenses (each × role, primary env) | `first-timer`, `a11y`, `breaker` | `first-timer`, `expert`, `mobile`, `a11y`, `breaker`, `agent` | same as standard |
| Jobs per lens | core jobs | core jobs | all jobs |
| `parity` lens (× role) | with a second URL | with a second URL | with a second URL |
| Auditors | `ux`, `a11y` | `ux`, `a11y`, `craft`, `content`, `responsive`; plus `perf` when the logs show errors, slow steps or parity differences | standard, plus `perf` and `motion` |
| Journey waves | 1 | 1 | 2 |
| Critics | none: the parent defers what didn't run | none | 1 after wave 1 |
| Verifiers | one per lens × role (and parity × role) with candidates, plus 1 spare | same | same |
| Severity rater | 1 | 1 | 1 |
| Editors | one per 20 fixes | same | same |
| Agent cap | 24 | 48 | 80 |

**Planned agents** = lenses × roles + parity × roles + auditors + critics + verifiers (lenses × roles + parity × roles +
1) + 1 severity rater + 2 editors. For example, `standard` with 2 roles and a second URL comes to 12 + 2 + 6 + 0 + 15 +
1 + 2 = 38 of 48. This is a lower bound (a `recon` agent, split auditors and wave-2 lenses add more): after Phase 3 the
parent recounts verifiers (one per 10 candidates in each group) and editors (one per 20 in all) and, if the new total
exceeds the cap, asks the user before Phase 4. With no one to ask, stay within the cap: candidates left without a check
make the run `incomplete` (below). If the plan exceeds the cap or the user's budget, propose a narrower scope (fewer
roles, or a focus; fewer jobs don't lower the count) or a smaller profile. Never thin the evidence bar instead.

A **scoped run** (the user wants only some jobs, screens or one subject) seeds only the units in scope, none for all the
rest: the report says by itself which kinds of user and which specialists nobody sent. Set `focus` in words the report can
print after "only": "the checkout", "accessibility". `jobs.json` then holds only the jobs in scope, since every lens agent
gets all core jobs in it. `quick` and scoped runs must present themselves as partial coverage.

When the user **only wants two addresses compared**:
- Set `focus` to "the differences between the two addresses" and `profile` to `standard`, and describe both versions in
  `build`. Send just the `parity` agents, their verifiers, the severity rater and the editors, no auditors (in tests,
  without editors, 7 or 8 agents and 2 to 4 hours), but do run `build-screens.cjs`: the report takes its addresses from
  there.
- Set `writes` to `none`, unless agents may save on both. Then set it as for the first URL, name what they may save in
  `approved_writes` and give every job a `stop`, both also when the two are local. A record that a job starts from has
  to exist on both.
- Mark every job as `core`, since `standard` gives the agents no others.

### The plan needs a yes

At the end of Phase 1, show the user the jobs with their situations, why each matters and stop points, roles, lenses,
auditors, the planned agent count against the cap, how long that takes and what it uses (in tests on small apps 10
agents took under 2 hours and 1 million output tokens, 16 that had to share logins, one after another, 5 hours and 3
million, 22 to 27 agents 4 to 8 hours and 5 million; it takes longer when the computer is busy with other work), and ask
whether analytics or support complaints point to other jobs or screens. Also show whether local uses only test services
(otherwise it gets no writes, like staging), and the staging writes you'd like (default: none). Close any session you
still have open (`ux-<run-tag>-recon` included), then **wait for their yes** before Phase 2. If the request already
approved the plan in advance ("don't wait for me"), write the plan to `PLAN.md`, take the defaults for anything it
didn't settle (no staging writes, no writes on local unless the user said it uses test services; with no one to log in,
run logged out, mark login-only units `deferred` with reason `no_login` and say so in Limits), and go on. With no one to
ask and no advance approval, stop after Phase 1 and report the plan. Record what was approved in `run-metadata.json`. If
verification later runs out of planned verifiers, set `run_status: "incomplete"` and list the unverified fingerprints.
An unverified candidate is never reported as a finding.

**The auditors' model is the user's choice.** When your own model is larger than Sonnet, ask for it together with the yes, and
give both sides before they answer:
- **Your model** (recommended): finds more, and costs more.
- **Sonnet**: uses far fewer tokens, but misses problems, above all in accessibility. In the only comparison so far, on one
  website, Sonnet auditors reported 2 of the 13 problems that a larger model's auditors had found there and checkers had
  confirmed; other agents caught 3 more, and 8 were missing from the report. Checkers throw out wrong findings, but nobody
  looks for missed ones, so a short report then says less about the app.

If the request already names the model, take it and state its risk in the plan. With no answer, or no one to ask, use your
own. With Sonnet, `build-report.cjs` puts the warning into the report's limits, going by `auditor_model`: don't repeat it in
`notes`.

### Coverage and prior runs

No single pass is complete. [RECONNAISSANCE.md](RECONNAISSANCE.md) seeds `coverage-ledger.json` with
**journey units** (job × lens × role × env) and **screen units** (screen × domain). The parent updates the
ledger after every agent result and checks it with `node <skill-dir>/validate.cjs --ledger <output-dir>/coverage-ledger.json`.

If there are earlier runs, start with `node <skill-dir>/validate.cjs --earlier-runs <output-dir>`. It writes
`prior-findings.json`: the newest record of every finding from the finished runs beside this one. That file stands for
"the previous run" from here on, so a scoped or unfinished run in between loses nothing. Between two local addresses
the port and name may differ. It leaves out a run on any other address and says so: when the app has only moved (a new
preview deployment, or staging before and a local copy now), add `--any-address`, and say in the report's `notes`
where the earlier run took place, since what is fixed here may still be open there. In a scoped run, set
`"out_of_scope": true` on the records outside the scope, open questions too, and in a run without the second address
on those with `only_on` "b" or "b?": they need no re-check, and the report lists them. Also read the last run's
`coverage-ledger.json` and `jobs.json`, and ask the user to delete the records earlier audits left (their names start
with that run's `run_tag`). Any that stay never count in a list length, a duplicate or a measurement. Then:
1. A prior `confirmed` finding on an unchanged screen is a **regression check**. `merge-results.cjs` puts it in
   `candidates.json`; it goes straight to Phase 4 and ends as `confirmed` with `prior: "still-open"`, or `rejected` with
   `prior: "fixed"`.
2. Prior `deferred` and `blocked` items, and any changed screen, become current work. An earlier open question that
   nobody meets again is listed in the report as not checked again. When a candidate, what a verifier meets or a polish
   note tells of one, give it that question's fingerprint and put its own in `also`, or the report lists it twice. Every
   prior `confirmed` fingerprint, on a changed screen too, still ends `confirmed` with `prior: "still-open"` or
   `rejected` with `prior: "fixed"` (also when that screen or control is gone, with that as the reason); `validate.cjs
   --prior` checks this.
3. New confirmed findings carry `prior: "new"`, which `merge-results.cjs` adds. Without a previous run, records have no `prior`.
4. If the user only wants to know which earlier findings are fixed, this is a **re-check**: leave the ledger empty
   (`[]`), set `focus` to "the earlier findings" and go from the end of Phase 1 straight to Phase 4, with no lens agents
   and no auditors. It needs the last run's `jobs.json`, with new `records` and corrected where the app or the dates
   have changed, and no `app-map.md`. Give each finding to a verifier of one of its `journey.lenses`, so that the groups
   come out even, with at most 10 in each, and give each verifier only the jobs of its findings
   (`verify-1=lens-a11y-member-w1:J-a,J-b`; no agent with that name has to exist). Planned agents = these verifiers + 1
   severity rater + 1 editor per 20 that are still open, under the last run's `profile`. New problems they meet aren't
   checked: record each, with its `journey`, as `needs_validation` with blocker "seen by one agent only", and offer a
   full audit. Say in the report's `summary` which numbers the open ones had in the last report.

If there is no prior run, say so. Never imply that one run covers the whole app.

## Full audit workflow

1. **Reconnaissance**: map jobs, stop points, roles, screens and the design system; check local services; the user logs
   in to each test account, and a second time to those the `breaker` lens uses; seed the ledger; **get the user's yes on
   the plan**. See [RECONNAISSANCE.md](RECONNAISSANCE.md).
2. **Journey waves**: `node <skill-dir>/build-prompts.cjs <output-dir> <agent-id> …` writes each agent's instructions
   (here and in every later phase) and prints the line to send it. The line names no model: set it as SKILL.md says
   under "Terminology", and note what lens agents and auditors get as `tester_model` and `auditor_model` in
   `run-metadata.json`.
   Send up to 6 lens agents at once, the next as soon as one is done (in `deep`, then a coverage critic). Once all
   have replied, here and in phases 3 and 4,
   `node <skill-dir>/merge-results.cjs <output-dir>` collects the results. See [JOURNEYS.md](JOURNEYS.md).
3. **Screen audits**: `node <skill-dir>/build-screens.cjs <output-dir>` builds the screen pack, then domain
   auditors apply rubrics. See [SCREEN-AUDITS.md](SCREEN-AUDITS.md), [HEURISTICS.md](HEURISTICS.md) and the
   selected companions.
4. **Candidate validation**: verifiers run blind first, and only then receive the candidates. It ends when no problem
   rests on one agent's word. See [VALIDATION-AND-REPORTING.md](VALIDATION-AND-REPORTING.md).
5. **Structured output**: `merge-results.cjs` writes `findings.json`; edit what takes judgment and run
   `node <skill-dir>/validate.cjs <output-dir>/findings.json --ledger <output-dir>/coverage-ledger.json --complete`
   (add `--prior <output-dir>/prior-findings.json` when there is one)
   until it passes. Leave out `--complete` only for an incomplete run.
6. **Report**: write `report.json`, have the editors check every fix, and run `node <skill-dir>/build-report.cjs
   <output-dir>`, which writes the three reports, then run `node <skill-dir>/validate.cjs --scan-text <output-dir>`. At
   each file and line it names (a login URL, a token-like query, a key or a token), replace the value with `:redacted`,
   never delete an evidence file, then re-run step 5's validation, the build and the scan until all pass, before you
   clean up or tell the user.

Companions are chosen in Phase 1 from the table in SKILL.md ("Companion files"). Each auditor reads the rubric
files listed in [SCREEN-AUDITS.md](SCREEN-AUDITS.md).

Don't end the run before one of exactly two states: (a) all Phase 6 files are written and `validate.cjs` passes with
`--complete`, or (b) `run_status: "incomplete"` is recorded with its reason and the gap is stated in the report. Then
clean up (SKILL.md, "Execution safety"), give the user the top 3–5 findings with a link to `REPORT.md`, and offer once
to publish the report as a shareable artifact page. Say in the offer that it quotes text from the app and shows its
screens, so it may hold personal data. On that page, HTML-escape all text that came from the app, and leave out every
screenshot that shows personal data.
