# Reconnaissance

Contents: Phase 1, with step 1 Jobs, 2 Roles and accounts, 3 Screens, 4 Design system, 5 Service safety and build type,
6 Environments, 7 The user logs in, 8 Companions, 9 The plan · Prior-run input · Coverage ledger

### Phase 1: Map the app and plan coverage

The parent does this phase. For a large repo you may send one `recon` agent to map routes and the design
system and return the `app-map.md` content; the parent writes the file. Its prompt carries the no-secrets
rules from SKILL.md. Its prompt:

```text
You are recon, mapping the source at {{repo}} for a usability audit. Read routes, page components, models and the
design system's tokens. Return only these app-map.md sections: {{sections}}. Drive no browser and run no
app. Never open .env*, config files with values, seed or fixture data, auth/ folders or the skill's evals/
folder, and never print or copy a key, token, password, connection string or card number.
```

Before the first browser session, write `<output-dir>/guard.js` from `checks/guard.js` with the primary environment's
hosts, and with a second URL also `guard-parity.js` with both (SKILL.md, "Hard off-host guard"), and run it after every
`open` in this phase too. Add the blocked hosts once step 5 has found them.

1. **Jobs.** Write `<output-dir>/jobs.json`: 2–8 real tasks in all, each with a clear end state, for example "create an invoice
   for a new client and send it". One `core` job puts a mistake right: it edits, cancels or deletes a record. Where a
   list has search or filters, another `core` job finds an older record by what its user would remember (part of a name,
   last month), opens it, goes back and opens another. Sources, in order: the user's request, the README and docs, the
   main routes or navigation, and the model or table names (from the schema or `ls` of the models folder; never open
   seed or fixture files). Give each job these fields:
   - `id`: a stable ID (`J-create-invoice`) that later runs reuse, and `name`: the job in plain words for the report ("Send an
     invoice");
   - `core`: true for every job this run should try (in `deep`, which tries them all, only for what people can't do
     without: the severity depends on it), false for one that can wait: only `deep` gives agents those too, and
     the report names the ones nobody tried. To have one tried by a single agent, name it after the agent's ID, with all
     jobs this agent gets (`lens-expert-staff-w1:J-a,J-b`), and later after its verifier's;
   - `why` it matters: done often, costly when it goes wrong, or known to cause trouble;
   - `role`: one role; a job two roles do is listed once per role, each with its own ID;
   - `end_state`: what you can see when it is done;
   - `situation`, which the personas get instead of the end state: who they are, what just happened, why it matters now,
     the facts to type in (email addresses at example.com), and when they'd call it done (the end state in their words,
     so nothing the app can't do). Write it the way the user would say it. Button, menu and screen names give the answer
     away, so leave them out. For example: "You run a small design studio. This morning you finished a logo for Blue
     Fern Studio and agreed on 1200.50 EUR. You want to bill them before lunch. You're done when you're sure they've
     been billed.";
   - `path`: its shortest path, a list of the fewest steps from the start page to the end state, one for each click,
     filled field, key, scroll or page load, for example `["New invoice", "client", "amount", "due date", "Save"]` (5
     steps). Read it from the source or look around in step 3 without submitting anything, and guess what follows a
     save. If a bug ends the job early, write the steps it should take. It sets the step limits (JOURNEYS.md, "Lenses"),
     and only the `expert` and `parity` agents are told it;
   - `needs`: the IDs of the same role's jobs that must come first, if any (verifiers do the jobs in reverse order, so one that
     cancels or deletes a record also needs those that change or read it). Agents change only records they made
     themselves, so a job that corrects, chases or cancels a record needs one that makes it. When another role makes it
     (an expense to approve), or some lens may get stuck making it and never reach this job, leave `needs` out: where
     agents may save, make such records yourself, after the yes to the plan and before you send the agents (set `WRITES = true` in `guard.js` for
     that; for a comparison make the same ones on both addresses, under `guard-parity.js`), in the account that makes them, their names, or a note in them if they have none, starting with
     `<run-tag>-<agent-id>`: one for each lens agent, two for each verifier (it does the job, then checks), three for
     `breaker` and its verifier (each test uses one up). If the app can't hold that many (a desk with 12 items
     to lend), drop the spare ones first: each agent keeps one for each such job, and one record can serve two of its jobs,
     such as extend, then return (the second job `needs` the first). Make the verifiers' ones just before Phase 4, all at
     once, so that none waits for another. Make room only with the audit's own records, once their agents are done with
     them, and with those the user calls throwaway: what else was there before the audit stays as it is. If that isn't
     enough, ask the user which ones you may use. If making records takes a payment or another step the audit never does,
     or the app fails to save them, ask the user to make them, or hand out existing ones the user calls throwaway, new
     ones in every run:
     `"records": {"lens-expert-staff-w1": "order 1042", "lens-breaker-staff-w1": "orders 1043 to 1045"}` in the job
     (nothing but the records: the report lists them for the clean-up), the verifiers added in Phase 4. Of each state that agents
     can't bring back, such as overdue, leave one record that no job gets and that you don't touch either: the verifiers have to see it too. A setting all agents
     share (opening hours, a price) is handed out the same way, a part for each, such as another weekday; where there are no parts (a profile), have each agent put the old value back;
   - `stop`: its **stop point** for staging (leave it out if there is just one address, a local one, and agents may save
     there; for a job that only reads, also one that ends at a login form, write just "none, this job saves nothing"):
     the last safe click, named by its effect, for example "stop before the invoice goes to the client". Add the
     button's name only when it hides that effect (a "Continue" that sends). If a step before it already saves something
     (a cart, a wizard's "Next"), ask for exactly that write in the plan: without it the agents end the job there. On
     every target, signup, password reset, invite and 2FA jobs stop at the first password, code or key field: agents
     never type one, so such a job is walked up to that field.

   Ask the user only if you can't infer the jobs.
2. **Roles and accounts.** List the logins the jobs need (for example `admin`, `member`) and the test accounts for each,
   by **user name or email only**: ask the user. An app with no login has one role, `anon`. In an app with a login, jobs
   that start logged out (signup, password reset, a public page) get the role `anon` too. Don't search seed or fixture
   files for them; passwords sit next to the emails there, in shapes no pattern reliably skips. Never look for, copy or
   ask for a password, and leave one that the README shows where it is. Note how many accounts exist per role. Lenses
   get separate accounts where possible, above all when the account keeps what their jobs change (a cart, bookings, a
   profile). If there is only one such account, send the agents that log in to it one after another, verifiers and
   auditors that submit forms included, and say in the plan that this takes longer. If the app looks different with no
   data yet (empty lists, onboarding), also ask for one untouched account per role and save it as
   `auth/fresh-<role>.json`: only the ux auditor and the verifiers load it, and they create nothing on it. Ask which
   account holds as much data as a busy customer's, and use that one for the lenses; if none does, long lists and search
   go into `notes` as not tested.
3. **Screens.** If the app has a login, do step 7 first, and `state-load` that file after the guard here and for the
   `requests` in step 5: the login page shows neither the app's screens nor the services it calls. List the routes the
   jobs are likely to touch, from the router or pages folder when there is source, otherwise from the navigation:
   `PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-recon open` (no URL), the
   guard, then `goto <url>` and `snapshot`. Use the screen ID rule from SKILL.md. Note which path segments are dynamic
   and write them to `<output-dir>/routes.json` as patterns, for example
   `["/projects/:id", "/projects/new", "/u/:id/settings"]`. `build-screens.cjs` uses them, so `/projects/acme` and
   `/projects/globex` become one `S-projects-id`. Mark every route whose name suggests API keys, tokens, webhooks,
   developer settings or billing secrets (`/settings/api-keys`, `/developers`, `/tokens`) as **do not open**, from its
   name alone: don't visit it. Put each one in `do_not_open` in `run-metadata.json`: only that list reaches the agents,
   and every page they open is saved to disk as text.
4. **Design system.** If there is source, note the token files, the component library, the CSS approach, the
   `lang` attribute and any i18n setup. Auditors compare screens against these, not against taste.
5. **Service safety and build type.** The audit uses **no secrets**: never open, print, grep or copy the
   values in `.env*`, config or auth files (keys, tokens, passwords, connection strings, live or test). List
   only the **variable names**, which say what the app talks to:
   ```bash
   find . -maxdepth 1 -name '.env*' -type f -exec awk 'FNR == 1 { q = ""; k = 0 } { sub(/\r$/, ""); l = $0; if (q != "\047") gsub(/\\./, "", l) } k { k = (l ~ /\\$/); next } q != "" { if (index(l, q)) q = ""; next } match($0, /^[ \t]*(export[ \t]+)?[A-Za-z_][A-Za-z0-9_]*[ \t]*=/) { s = substr($0, 1, RLENGTH); r = substr($0, RLENGTH + 1); sub(/^[ \t]*(export[ \t]+)?/, "", s); sub(/[ \t]*=$/, "", s); print s; sub(/^[ \t]*/, "", r); c = substr(r, 1, 1); rr = substr(r, 2); if (c != "\047") gsub(/\\./, "", rr); if ((c == "\"" || c == "\047" || c == "`") && index(rr, c) == 0) q = c; else if ($0 ~ /\\$/) k = 1 }' {} + | grep -E '^[A-Z][A-Z0-9_]{1,40}$' | sort -u
   ```
   It prints names only and skips the inside of multi-line quoted values (PEM keys). If your permissions block `.env`
   access, or the app is configured elsewhere (`config/*.yml`, compose files, a secrets manager), skip it and just ask
   the question below. For each name that points outside the app: a backend API, database, cache, mail, SMS, payment,
   storage, chat, CRM, push or AI service, or a webhook (for example `API_URL`, `DATABASE_URL`, `SMTP_HOST`,
   `STRIPE_SECRET_KEY`, `SLACK_WEBHOOK_URL`, `OPENAI_API_KEY`), ask the user whether local uses a live service or a
   test/sandbox one, in ONE question that lists the names; they answer in words, never by pasting a value. Ask it even
   when no names were found ("does local talk to any live service, such as a backend API, database, mail, SMS, payment,
   storage, Slack, a CRM or AI, also through a proxy or rewrite in the dev server?"): calls the app's own server
   forwards look local in the browser, so neither `requests` nor the guard can tell. With source, look for one first
   (`server.proxy` in a Vite config, `rewrites` in a Next.js one). Until they say test or sandbox, treat local exactly
   like staging with no writes approved: agents create, send, pay and delete nothing there. Note whether the URL serves
   a dev build or a production build. Also list the analytics, ads and error-tracking domains the app calls (from
   source, and `requests --static` on one screen per job: without `--static` it leaves out scripts and pixels, and
   pixels often load only on inner pages); the guard blocks them and their subdomains. Analytics the app forwards from
   its own address (PostHog `/ingest`, a Sentry tunnel, `/_vercel/insights`) go in as host and path, such as
   `localhost:3000/ingest`, and so does a newsletter form that signs people up with a GET (JSONP,
   `list-manage.com/subscribe/post-json`). From the same `requests`, list every **API host** outside the targets. The
   guard blocks writes to it; if the app can't work without writing there, ask the user whether it is a test backend,
   and add it to the allowed hosts only on their yes. Otherwise treat it like a live service. List the locales the app
   ships, and whether any is right to left. Check whether the app registers a service worker (source:
   `serviceWorker.register`, `mockServiceWorker.js`, Workbox): the guard switches them off, so tell the user and note it
   for the report's Limits. If the app mocks its backend with MSW in the browser, it may not work at all under the
   guard: ask before going on.
6. **Environments.** Primary URL, second URL, the allowed hosts for each, and what the user says differs between them on
   purpose: put each such thing (a test banner, a feature behind a flag) in `limits` as "Don't report that …", the only
   field the agents see. "It's a newer version" is no such thing: what changed in it is what the user wants to know.
7. **The user logs in; Claude never types a password.** Open a visible browser on the login page and ask the user to log
   in there with the named test account, then save the session (session files the user already has are copied unopened
   and checked as below):
   ```bash
   PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-auth open --headed
   playwright-cli -s=ux-<run-tag>-auth run-code --filename=<output-dir>/guard-login.js   # see "Hosted login" below
   playwright-cli -s=ux-<run-tag>-auth goto <a page deep in the app that needs the login, or the login URL>
   # ask the user to log in as <account> in that window and tell you when done; never fill the form yourself.
   # Run NO command on this session until they say done (a snapshot would save the typed password);
   # then check with: playwright-cli --raw -s=ux-<run-tag>-auth eval "location.pathname"
   # You opened a page deep in the app and now see another? Then people lose their place by signing in, which no agent
   # can see (none types a password): add it to candidates.json as needs_validation, found_by ["recon"], with a picture
   # of where it led
   playwright-cli -s=ux-<run-tag>-auth state-save <output-dir>/auth/<account>.json
   playwright-cli -s=ux-<run-tag>-auth close
   rm -rf <output-dir>/agents/recon/pw/*   # the CLI's own page copies from the login window
   # check it right away: a fresh session, guard, state-load the file, goto a protected page
   ```
   **Hosted login.** `guard-login.js` starts as a copy of `guard.js` with `WRITES = true`. If the login page leaves the
   app (Sign in with Google, Auth0, Clerk, Keycloak) or its login request is blocked (chrome-error:// or
   ERR_BLOCKED_BY_CLIENT in the window), name the identity host to the user and, on their yes, add it to ALLOWED in
   `guard-login.js` only. Add it to `guard.js` too only if the app calls it after login (token refresh). The identity
   must be a test identity: `state-save` stores every cookie in the window, the identity provider's too. Google and some
   others refuse automation-launched browsers; recommend a password or magic-link test account instead. **Check each
   file right after saving it**: if the protected page redirects to the login page, the app keeps its session where
   `state-save` can't (IndexedDB, as Firebase does, or sessionStorage). Tell the user and run logged out or stop; never
   run a wave of agents that are silently logged out. Save one file per test account (parity: one on URL A and one on
   URL B; for URL B, add B's host to `guard-login.js` first), then copy it to `auth/<agent-id>.json` (parity:
   `<agent-id>-a.json` and `<agent-id>-b.json`) for each agent that uses that account; log in again only for accounts
   that need a fresh session. These files hold live session cookies: never open, print or read them; agents only
   `state-load` them. If the user prefers not to log in, run without a login and say so in the report's Limits
   (`login: false`). Agents with the role `anon` get no file. Wave-2 agents get their own files too. Agents that share an
   account can log each other out on apps that rotate refresh tokens; there the user logs in once per agent (the same
   account will do). Agents that clear the session (the `breaker` lens, its verifier and the perf auditor) need
   `auth/<agent-id>-back.json`, copies of one **second** login by the user (keep one of the first role in `jobs.json`
   for the auditor, chosen later), since a copy of the same session may be revoked once the first one is cleared. Before
   Phases 2, 3 and 4, check that the files for the coming agents still log in: load one in a fresh session
   (`PLAYWRIGHT_MCP_OUTPUT_DIR=<output-dir>/agents/recon/pw playwright-cli -s=ux-<run-tag>-authcheck open`, guard,
   `state-load`), `goto` a protected page, and look for a redirect to the login page, then close it and empty
   `agents/recon/pw` (use `guard-parity.js` for URL B files). For any that have expired, ask the user to log in again
   (as above).
8. **Select companions** using the FULL-AUDIT.md profile table. Record each one skipped, with the reason.
9. **Show the plan and wait for the user's yes** (FULL-AUDIT.md, "The plan needs a yes").

Write `app-map.md` with:
- accounts per role (no passwords);
- screens (ID, route, dynamic segments, purpose), and the "do not open" routes;
- design-system notes;
- service safety and build type;
- environments;
- selected and skipped companions;
- anything unknown.

## Prior-run input

See FULL-AUDIT.md, "Coverage and prior runs". A screen has changed if its route or components differ in the source diff
since the recorded `source.ref` (`git diff --name-only <ref>` first, then only those files, never seed or fixture data),
or if its snapshot differs noticeably in a black-box run.

## Coverage ledger

`coverage-ledger.json` is a JSON array of units. IDs are stable across runs:

- Journey unit: `journey:<job-id>:<lens>:<role>:<env>`, for example
  `journey:J-create-invoice:first-timer:member:local`. Parity units use lens `parity` and env `both`;
  `build-prompts.cjs` adds one for the job `pages`, a look at the menu's other pages. Name it like any job when a second
  try or a verifier needs it (`lens-parity-member-w1r1:J-a,pages`).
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

Seed journey units in Phase 1, only for jobs the agents will get (outside `deep` the core ones and those you name).
`build-prompts.cjs` adds the screen units in Phase 3. Screens in `app-map.md` that no journey reached get no units; the
report's coverage section lists them as not reached.

State table, enforced by `validate.cjs --ledger`:

| status | agent_id | evidence (under `agents/<agent_id>/`) | fingerprints | unresolved |
|---|---|---|---|---|
| `planned` | null | empty | empty | empty |
| `in_progress` | set | empty | empty | empty |
| `covered` | set | non-empty | empty | empty |
| `candidate` | set | non-empty | non-empty | optional |
| `blocked` | set | optional | empty | non-empty |
| `deferred`, `out_of_scope`, `not_applicable` | null | empty | empty | non-empty reason |

A journey unit that is `covered` or `candidate` also has `outcome`: the one you count after checking the end state (JOURNEYS.md,
"Parent consolidation").

A unit stays `candidate` after Phase 4 whatever the verdicts are; the verdicts live in `findings.json`, linked by
fingerprint. `merge-results.cjs` fills in planned and running units from the agents' results, links every candidate to
the unit that covers it, and rewrites merged fingerprints. When a critic reopens a unit, move its terminal state into
`attempts` with the reason (an attempt keeps its `agent_id`, or the script puts the old result back, and its
`fingerprints`), then reset it to `planned` for a next-wave agent (`-w<n+1>`).
