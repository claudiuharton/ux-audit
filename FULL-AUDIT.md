# Full audit

Read this file when entering full audit mode (SKILL.md, "Operating modes"). Everything in SKILL.md
"Execution safety" and "Core principles" still applies.

## Full audit setup

Resolve these before reconnaissance:

- **Preflight**: `playwright-cli --version` and `node --version` both work, a throwaway session opens and
  closes (`p=ux-preflight-$(openssl rand -hex 3); PLAYWRIGHT_MCP_OUTPUT_DIR=$(mktemp -d) playwright-cli -s=$p open && playwright-cli -s=$p close`
  in one command; if no browser is installed, say so
  and point to `playwright-cli install-browser`), and you can send agents (Agent
  tool) and continue them (SendMessage, or the fallback in VALIDATION-AND-REPORTING.md). Without the Agent tool
  a full audit can't run here: say so and offer guidance mode.
- **Run tag**: `openssl rand -hex 3`; every browser session of this run, the parent's included, is named
  `ux-<run-tag>-<name>` (SKILL.md, "Terminology").
- **Skill directory**: the absolute folder containing `SKILL.md`.
- **Targets**: the primary URL, which all lenses use, and an optional second URL, which only the `parity` lens
  uses. Check both against the host rules and run `curl -s -m 10 -o /dev/null -w "%{http_code}"` on each.
- **Source**: the repo root, if the working directory is the app's repo. Without one the run is black-box and
  fixes name screens and elements instead of files.
- **Build type**: whether the primary URL serves a dev build (for example `next dev` or `vite`) or a
  production build. Timing findings from a dev build are `needs_validation` until measured on a production
  build.
- **App name**: a stable identifier from the repo folder, or the host name plus port (`localhost-3000`). A
  prior run counts only if its `run-metadata.json` targets match and it has a final `run_status` (a run still
  `running` may be another audit in progress: if one has the same targets, tell the user before going on, since
  two runs share the test accounts and double the load on the app).
- **Output directory**: a new folder outside the target. The default is `~/ux-audit/<app-name>/run-<N>`; create it
  with `mkdir -p -m 700 ~/ux-audit/<app-name> && mkdir -m 700 ~/ux-audit/<app-name>/run-<N>` (no `-p` on the last part)
  and take the next N if it already exists, so two runs never share a folder.
  Use a folder inside a git repo only if the user picks it **and** it is gitignored; elsewhere, the folder the
  user names.

### Write isolation

The parent is the only writer of the shared files: `run-metadata.json`, `app-map.md`, `coverage-ledger.json`,
`screens.md`, `findings.json`, `notes.json`, `verify-inputs/`, `guard.js`, `guard-parity.js`, `guard-login.js`, `routes.json`,
`locale.json`, `auth/` (create it with `mkdir -m 700`), `PLAN.md`, `REPORT.md`, `FINDINGS-DETAIL.md` and
`NEEDS-VALIDATION.md`. Each agent writes only to its own folder (`agents/<agent-id>/`).

`run-metadata.json` holds `run_id`, `run_tag`, `app`, `targets` (a list of `{url, env, allowed_hosts}`; `build-screens.cjs`
skips steps on any other host), `build`, `source`
(repo path and git ref, or null), `profile`, `focus`, `agent_cap`, `roles`, `staging_writes_approved`,
prior-run paths, selected companions and `run_status` (`running` when written at the end of setup; at the
end `complete` or `incomplete`).

## Full audit planning

### Profiles

This table is the single source of truth. The default is `standard`.

| | `quick` | `standard` | `deep` |
|---|---|---|---|
| Lenses (each × role, primary env) | `first-timer`, `a11y`, `breaker` | `first-timer`, `expert`, `mobile`, `a11y`, `breaker` | same as standard |
| Jobs per lens | core jobs | core jobs | all jobs |
| `parity` lens (× role) | with a second URL | with a second URL | with a second URL |
| Auditors | `ux`, `a11y` | `ux`, `a11y`, `craft`, `content`, `responsive`; plus `perf` when the logs show errors, slow steps or parity differences | standard, plus `perf` and `motion` |
| Journey waves | 1 | 1 | 2 |
| Critics | none: the parent defers what didn't run | none | 1 after wave 1 |
| Verifiers | one per lens × role (and parity × role) with candidates, plus 1 spare | same | same |
| Agent cap | 16 | 40 | 80 |

**Planned agents** = lenses × roles + parity × roles + auditors + critics + verifiers (lenses × roles +
parity × roles + 1). For example, `standard` with 2 roles and a second URL comes to 10 + 2 + 6 + 0 + 13 = 31
of 40. This is a lower bound (a `recon` agent, split auditors and wave-2 lenses add more): after Phase 3 the
parent recounts verifiers (one per 10 candidates in each
group) and, if the new total exceeds the cap, asks the user before Phase 4.
With no one to ask, stay within the cap and mark the rest `deferred` with reason `agent_cap`.
If the plan exceeds the cap or the user's budget, propose a narrower scope (fewer roles or jobs, or a focus)
or a smaller profile. Never thin the evidence bar instead.

A **scoped run** (named jobs, screens or a focus such as `checkout` or `a11y`) seeds only in-scope units and
records the rest as `out_of_scope`. `quick` and scoped runs must present themselves as partial coverage.

### The plan needs a yes

At the end of Phase 1, show the user the jobs with their situations and stop points, roles, lenses, auditors, the planned agent
count against the cap, whether local uses only test services (otherwise it gets no writes, like staging), and the staging writes you'd like (default: none).
Close any session you still have open (`ux-<run-tag>-recon` included), then **wait for their yes** before Phase 2. If the request already approved the plan in advance ("don't wait for
me"), write the plan to `PLAN.md`, take the defaults for anything it didn't settle (no staging writes, no writes on local unless the user said it uses test services; with no one to log in, run logged out, mark
login-only units `deferred` with reason `no_login` and say so in Limits), and go on. With no one to ask and no advance
approval, stop after Phase 1 and report the plan. Record what was approved in `run-metadata.json`. If verification later
runs out of planned verifiers, set `run_status: "incomplete"` and list the unverified fingerprints. An unverified
candidate is never reported as a finding.

### Coverage and prior runs

No single pass is complete. [RECONNAISSANCE.md](RECONNAISSANCE.md) seeds `coverage-ledger.json` with
**journey units** (job × lens × role × env) and **screen units** (screen × domain). The parent updates the
ledger after every agent result and checks it with `node <skill-dir>/validate.cjs --ledger <output-dir>/coverage-ledger.json`.

If prior runs exist under `~/ux-audit/<app-name>/`, read their `findings.json` and `coverage-ledger.json`
first:
1. A prior `confirmed` finding on an unchanged screen is a **regression check**. It goes straight to Phase 4
   and ends as `confirmed` with `prior: "still-open"`, or `rejected` with `prior: "fixed"`.
2. Prior `needs_validation`, `deferred` and `blocked` items, and any changed screen, become current work.
   Add each carried-over fingerprint to the ledger unit that re-checks it.
   Every prior `confirmed` fingerprint, on a changed screen too, still ends `confirmed` with `prior: "still-open"`
   or `rejected` with `prior: "fixed"`; `validate.cjs --prior` checks this.
3. When there is a prior run, new confirmed findings carry `prior: "new"`; without one, records have no `prior`. The report has a "Fixed / still open / new" section.

If there is no prior run, say so. Never imply that one run covers the whole app.

## Full audit workflow

1. **Reconnaissance**: map jobs, stop points, roles, screens and the design system; check local services; the
   user logs in once per test account; seed the ledger; **get the user's yes on the plan**. See [RECONNAISSANCE.md](RECONNAISSANCE.md).
2. **Journey waves**: lens agents in batches of up to 6 (in `deep`, then a coverage critic). See [JOURNEYS.md](JOURNEYS.md).
3. **Screen audits**: `node <skill-dir>/build-screens.cjs <output-dir>` builds the screen pack, then domain
   auditors apply rubrics. See [SCREEN-AUDITS.md](SCREEN-AUDITS.md), [HEURISTICS.md](HEURISTICS.md) and the
   selected companions.
4. **Candidate validation**: verifiers run blind first, and only then receive the candidates. See
   [VALIDATION-AND-REPORTING.md](VALIDATION-AND-REPORTING.md).
5. **Structured output**: write `findings.json` and run
   `node <skill-dir>/validate.cjs <output-dir>/findings.json --ledger <output-dir>/coverage-ledger.json --complete`
   (add `--prior <previous run>/findings.json` when there is a previous run)
   until it passes. Leave out `--complete` only for an incomplete run.
6. **Report**: write `REPORT.md`, `FINDINGS-DETAIL.md` and `NEEDS-VALIDATION.md` from the final records only,
   then run `node <skill-dir>/validate.cjs --scan-text <output-dir>`. For each line it names (a login URL or a
   token-like query), redact that value in place (write `:redacted`), never delete an evidence file, then re-run
   step 5's validation and the scan until both pass, before you clean up or tell the user.

Companions are chosen in Phase 1 from the table in SKILL.md ("Companion files"). Each auditor reads the rubric
files listed in [SCREEN-AUDITS.md](SCREEN-AUDITS.md).

Don't end the run before one of exactly two states: (a) all Phase 6 files are written and `validate.cjs`
passes with `--complete`, or (b) `run_status: "incomplete"` is recorded with its reason and the gap is stated
in the report. Then clean up (SKILL.md, "Execution safety"), give the user the top 3–5 findings with a link to
`REPORT.md`, and offer once to publish the report as a shareable artifact page.
