# Reconnaissance

### Phase 1: Map the app and plan coverage

The parent does this phase. For a large repo you may send one `recon` agent to map routes and the design
system and return the `app-map.md` content; the parent writes the file. Its prompt carries the no-secrets
rules from SKILL.md. Its prompt:

```text
You are recon, mapping an app's source for a usability audit. Read routes, page components, models and the
design system's tokens; return only the app-map.md sections the parent asks for. Drive no browser and run no
app. Never open .env*, config files with values, seed or fixture data, auth/ folders or the skill's evals/
folder, and never print or copy a key, token, password, connection string or card number.
```

Before the first browser session, write `<output-dir>/guard.js` from `checks/guard.js` with the primary
environment's hosts, and with a second URL also `guard-parity.js` with both (SKILL.md, "Hard off-host guard"), and run it after every `open` in this phase too. Add the blocked hosts once
step 5 has found them.

1. **Jobs.** List 2–8 real tasks, each with a clear end state, for example "create an invoice for a new client
   and send it". Sources, in order: the user's request, the README and docs, the main routes or navigation,
   and the model or table names (from the schema or `ls` of the models folder; never open seed or fixture
   files). Give each job:
   - a stable ID (`J-create-invoice`) that later runs reuse;
   - `core` or `secondary`;
   - its **role**;
   - a **situation**, which the personas get instead of the end state: who they are, what just happened, why it
     matters now, the facts to type in, and when they'd call it done (the end state in their words, so nothing the
     app can't do). Write it the way the user would say it. Button, menu and screen names give the answer away, so
     leave them out. For example: "You run a small design studio. This morning you finished a logo for Blue Fern
     Studio and agreed on 1200.50 EUR. You want to bill them before lunch. You're done when you're sure they've
     been billed.";
   - its **shortest path**: the fewest steps from the start page to the end state, counted the way JOURNEYS.md's STEP
     LOG counts them, for example "start page › New invoice › client › amount › Save" (5 steps). Read it from the
     source or look around in step 3 without submitting anything. It sets the step limits (JOURNEYS.md, "Lenses"),
     and only the `expert` and `parity` agents are told it;
   - a **stop point** for staging: the last safe click, named by its effect, for example "stop before the invoice
     goes to the client". Add the button's name only when it hides that effect (a "Continue" that sends). On every
     target, signup, password reset, invite and 2FA jobs stop at the first password, code or key field: agents
     never type one, so such a job is walked up to that field.

   Ask the user only if you can't infer the jobs.
2. **Roles and accounts.** List the logins the jobs need (for example `admin`, `member`) and the test
   accounts for each, by **user name or email only**: ask the user. An app with no login has one role, `anon`. Don't search seed or fixture files for
   them; passwords sit next to the emails there, in shapes no pattern reliably skips. Never read, copy or ask
   for a password. Note how many accounts exist per role. Lenses get separate
   accounts where possible.
3. **Screens.** List the routes the jobs are likely to touch, from the router or pages folder when there is
   source, otherwise from the navigation:
   `PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-recon open` (no URL), the
   guard, then `goto <url>` and `snapshot`. Use the screen ID rule from SKILL.md. Note which path segments are dynamic and
   write them to `<output-dir>/routes.json` as patterns, for example `["/projects/:id", "/u/:id/settings"]`.
   `build-screens.cjs` uses them, so `/projects/acme` and `/projects/globex` become one `S-projects-id`.
   Mark every route whose name suggests API keys, tokens, webhooks, developer settings or billing secrets
   (`/settings/api-keys`, `/developers`, `/tokens`) as **do not open**, from its name alone: don't visit it.
   Agents are told to stay away from these, since every page they open is saved to disk as text.
4. **Design system.** If there is source, note the token files, the component library, the CSS approach, the
   `lang` attribute and any i18n setup. Auditors compare screens against these, not against taste.
5. **Service safety and build type.** The audit uses **no secrets**: never open, print, grep or copy the
   values in `.env*`, config or auth files (keys, tokens, passwords, connection strings, live or test). List
   only the **variable names**, which say what the app talks to:
   ```bash
   find . -maxdepth 1 -name '.env*' -type f -exec awk 'FNR == 1 { q = ""; k = 0 } { sub(/\r$/, ""); l = $0; if (q != "\047") gsub(/\\./, "", l) } k { k = (l ~ /\\$/); next } q != "" { if (index(l, q)) q = ""; next } match($0, /^[ \t]*(export[ \t]+)?[A-Za-z_][A-Za-z0-9_]*[ \t]*=/) { s = substr($0, 1, RLENGTH); r = substr($0, RLENGTH + 1); sub(/^[ \t]*(export[ \t]+)?/, "", s); sub(/[ \t]*=$/, "", s); print s; sub(/^[ \t]*/, "", r); c = substr(r, 1, 1); rr = substr(r, 2); if (c != "\047") gsub(/\\./, "", rr); if ((c == "\"" || c == "\047" || c == "`") && index(rr, c) == 0) q = c; else if ($0 ~ /\\$/) k = 1 }' {} + | grep -E '^[A-Z][A-Z0-9_]{1,40}$' | sort -u
   ```
   It prints names only and skips the inside of multi-line quoted values (PEM keys). If your permissions block
   `.env` access, or the app is configured elsewhere (`config/*.yml`, compose files, a secrets manager), skip
   it and just ask the question below.
   For each name that points at a database, cache, mail, SMS, payment or storage service (for example
   `DATABASE_URL`, `REDIS_URL`, `SMTP_HOST`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY`), ask the user whether local
   uses a live service or a test/sandbox one, in ONE question that lists the names; they answer in words, never
   by pasting a value. Ask it even when no names were found ("does local talk to any live database, mail, SMS,
   payment or storage service?"). Until they say
   test or sandbox, treat local exactly like staging with no writes approved: agents create, send, pay and delete
   nothing there. Note whether the URL serves a dev build or a production build. Also list the analytics, ads and
   error-tracking domains the app calls (from source, and `requests` on one screen per job, since pixels
   often load only on inner pages); the guard blocks them and their subdomains. From the same `requests`,
   list every **API host** outside the targets. The guard blocks writes to it; if the app can't work
   without writing there, ask the user whether it is a test backend, and add it to the allowed hosts only on
   their yes. Otherwise treat it like a live service. List the locales the app ships, and whether any is right to left.
   Check whether the app registers a service worker (source: `serviceWorker.register`, `mockServiceWorker.js`,
   Workbox): the guard switches them off, so tell the user and note it for the report's Limits. If the app
   mocks its backend with MSW in the browser, it may not work at all under the guard: ask before going on.
6. **Environments.** Primary URL, second URL, the allowed hosts for each, and what differs between them (seed
   data, feature flags).
7. **The user logs in; Claude never types a password.** Open a visible browser on the login page and ask
   the user to log in there with the named test account, then save the session:
   ```bash
   PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-auth open --headed
   playwright-cli -s=ux-<run-tag>-auth run-code --filename=<output-dir>/guard-login.js   # see "Hosted login" below
   playwright-cli -s=ux-<run-tag>-auth goto <login URL>
   # ask the user to log in as <account> in that window and tell you when done; never fill the form yourself.
   # Run NO command on this session until they say done (a snapshot would save the typed password);
   # then check with: playwright-cli --raw -s=ux-<run-tag>-auth eval "location.pathname"
   playwright-cli -s=ux-<run-tag>-auth state-save <output-dir>/auth/<account>.json
   playwright-cli -s=ux-<run-tag>-auth close
   rm -rf <output-dir>/agents/recon/pw/*   # the CLI's own page copies from the login window
   # check it right away: a fresh session, guard, state-load the file, goto a protected page
   ```
   **Hosted login.** `guard-login.js` starts as a copy of `guard.js`. If the login page leaves the app (Sign in
   with Google, Auth0, Clerk, Keycloak) or its login request is blocked (chrome-error:// or ERR_BLOCKED_BY_CLIENT
   in the window), name the identity host to the user and, on their yes, add it to ALLOWED in
   `guard-login.js` only. Add it to `guard.js` too only if the app calls it after login (token refresh). The
   identity must be a test identity: `state-save` stores every cookie in the window, the identity provider's
   too. Google and some others refuse automation-launched browsers; recommend a password or magic-link test
   account instead.
   **Check each file right after saving it**: if the protected page redirects to the login page, the app keeps
   its session where `state-save` can't (IndexedDB, as Firebase does, or sessionStorage). Tell the user and
   run logged out or stop; never run a wave of agents that are silently logged out.
   Save one file per test account (parity: one on URL A and one on URL B; for URL B, add B's host to
   `guard-login.js` first), then copy it to
   `auth/<agent-id>.json` for each agent that uses that account; log in again only for accounts that need a
   fresh session. These files hold live session cookies: never open, print or read them; agents only
   `state-load` them. If the user prefers not to log in, run without a login and say so in the report's
   Limits. An app with no login needs no files: drop the `state-load` lines
   from the prompts. Wave-2 agents get their own files too. Agents that share an account can log each other
   out on apps that rotate refresh tokens; give those lenses separate accounts. Agents that clear the session (the `breaker`
   lens, its verifier and the perf auditor) need `auth/<agent-id>-back.json` from a **second** login by the user,
   since a copy of the same session may be revoked once the first one is cleared. Before Phases 2, 3 and 4, check that the files for the
   coming agents still log in: load one in a fresh session
   (`PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-authcheck open`, guard,
   `state-load`), `goto` a protected page, and look for a redirect to
   the login page, then close it and empty `agents/recon/pw` (use `guard-parity.js` for URL B files). For any that have expired, ask the user to log in again (as above).
8. **Select companions** using the FULL-AUDIT.md profile table. Record each one skipped, with the reason.
9. **Show the plan and wait for the user's yes** (FULL-AUDIT.md, "The plan needs a yes").

Write `app-map.md` with:
- the jobs table (ID, job, situation, end state, shortest path, core or secondary, role, stop point);
- accounts per role (no passwords);
- screens (ID, route, dynamic segments, purpose), and the "do not open" routes;
- design-system notes;
- service safety and build type;
- environments;
- selected and skipped companions;
- anything unknown.

## Prior-run input

See FULL-AUDIT.md, "Coverage and prior runs". A screen has changed if its route or components differ in the source
diff since the recorded `source.ref`, or if its snapshot differs noticeably in a black-box run.

## Coverage ledger

`coverage-ledger.json` is a JSON array of units. IDs are stable across runs:

- Journey unit: `journey:<job-id>:<lens>:<role>:<env>`, for example
  `journey:J-create-invoice:first-timer:member:local`. Parity units use lens `parity` and env `both`.
- Screen unit: `screen:<screen-id>:<domain>`, with domain one of `ux`, `a11y`, `craft`, `content`, `motion`,
  `perf`, `responsive`.

```json
{
  "coverage_id": "journey:J-create-invoice:first-timer:member:local",
  "kind": "journey",
  "status": "planned",
  "agent_id": null,
  "evidence": [],
  "fingerprints": [],
  "unresolved": [],
  "attempts": []
}
```

Seed journey units in Phase 1. Seed screen units in Phase 3, from the screen pack. Screens in `app-map.md` that
no journey reached get no units; the report's coverage section lists them as not reached.

State table, enforced by `validate.cjs --ledger`:

| status | agent_id | evidence (under `agents/<agent_id>/`) | fingerprints | unresolved |
|---|---|---|---|---|
| `planned` | null | empty | empty | empty |
| `in_progress` | set | empty | empty | empty |
| `covered` | set | non-empty | empty | empty |
| `candidate` | set | non-empty | non-empty | optional |
| `blocked` | set | optional | empty | non-empty |
| `deferred`, `out_of_scope`, `not_applicable` | null | empty | empty | non-empty reason |

A unit stays `candidate` after Phase 4 whatever the verdicts are; the verdicts live in `findings.json`, linked
by fingerprint. When candidates are merged under one fingerprint, **rewrite the old fingerprints in every
ledger unit** to the surviving one. When a critic reopens a unit, move its terminal state into `attempts` with
the reason (an attempt keeps its `fingerprints`, so its candidates stay linked), then reset it to `planned` for a next-wave agent (`-w<n+1>`).
