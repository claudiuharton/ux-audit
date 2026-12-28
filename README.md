# ux-audit

A [Claude Code](https://claude.com/claude-code) skill that audits a **running** web app by using it.

Persona agents do real jobs in the app (sign up, create an invoice, find it again), auditors explain where they
struggled, and separate agents try to reproduce every problem before it is reported. Editors then check each fix against
your source code and the other fixes. You get findings with evidence, steps to reproduce, a severity and the smallest fix
that works.

It works on local, staging, dev and QA URLs. It declines production sites and apps that aren't yours.

**[See it at work](https://claudiuharton.github.io/ux-audit/)**: try a small app with a real bug, see what you can ask and what
you get back, and read a complete example report.

## Requirements

- Claude Code
- Node.js
- [playwright-cli](https://www.npmjs.com/package/@playwright/cli) and a browser for it:

```bash
npm install -g @playwright/cli
playwright-cli install-browser
```

Some auditors also use other design skills as rubrics when they are installed in `~/.claude/skills/`: `impeccable`,
`interface-design`, `taste-skill`, `design-motion-principles`, `emil-design-eng` and `apple-design`. They are optional.
Without them, an auditor uses this skill's own guides and the report says so.

## Install

```bash
git clone https://github.com/claudiuharton/ux-audit.git ~/.claude/skills/ux-audit
```

## Use

For a full audit, start your app and run:

```
/ux-audit http://localhost:3000
```

The full form is `/ux-audit <url> [second-url] [light|quick|standard|deep] [focus]`. A second URL adds a comparison, for
example local against staging. For the comparison alone, say so: "Only tell me what differs." In tests that took 7
or 8 agents and 2 to 4 hours.

| Profile | Personas | Agent cap |
|---|---|---|
| `quick` | first-timer, keyboard-only, edge-case breaker | 24 |
| `standard` (default) | quick, plus power user, phone and AI assistant | 48 |
| `deep` | same as standard, with all jobs and a second wave | 80 |

Audits send many agents, so they use a lot of tokens and time. In tests on small apps, a `quick` run took 10 to 16
agents, 2 to 5 hours (6.5 on an overloaded computer) and 1 to 3 million output tokens, a `standard` or `deep` one 22 to
27 agents, 4 to 8 hours and about 5 million. Those tests had no editors yet: they add one agent for every 20 problems
and, side by side, about half an hour in all. Testers and auditors also ran on the session's own model then.
A larger app takes more agents, up to the cap.

Now testers use Sonnet when your own model is larger, and you choose the auditors' model when you approve the plan. Your own
model finds more. Sonnet is cheaper: two `quick` runs with testers and auditors on it took 12 agents each, and about
0.25 and 0.5 million output tokens. But in the second, the auditors reported only 2 of 13 problems that a larger model's had
found on the same website, and 8 of the 13 were missing from the report. That is one comparison on one site, and the Sonnet
auditors had fewer screens to look at.

The skill shows you the jobs, the personas and the planned agent count, and waits for your yes before it sends the persona
agents.

For a first impression of one flow, run a light audit: `/ux-audit http://localhost:3000 light "sign up"`. One persona agent
does that one job, and you get a one-page report. No second agent repeats what it found, so the report says "not
independently checked" at the top and gives no severities. It takes the first-timer unless you name another persona. In
the only test so far, on a tiny app, the agent needed 3 minutes.

For a quick look at one screen, just ask: "Is the signup form OK for keyboard-only users?" That skips the full audit and
writes no report.

## What you get

A full audit writes to `~/ux-audit/<app-name>/run-<N>/`:

- `REPORT.md`: the summary to read first, with an effort estimate for each fix (S, M or L) and the quick wins
- `FINDINGS-DETAIL.md`: every confirmed finding, with evidence and a fix
- `NEEDS-VALIDATION.md`: open questions that need real users, each with a test and often a small fix that spares you the test
- `findings.json`: the same results as data, shaped like `record-examples.json`

A light audit writes only a `REPORT.md`, and the agent's log and pictures, to `~/ux-audit/<app-name>/light-<N>/`.

Run it again later and it re-checks the earlier findings, marks each as fixed or still open, and adds what is new. For
that check alone, ask "Are the problems from the last audit gone?" In a test, 24 findings took 7 agents and 70 minutes.

## Safety

- A browser guard blocks navigation and writes to hosts you didn't allow, and keeps the app from opening your mail
  program, the computer's Share menu, a passkey window or a question about the microphone or camera. Its known limits
  are listed at the top of `checks/guard.js`.
- You log in yourself, in a visible browser window. The agents are told never to type or read passwords, keys or card numbers.
- On staging, the agents are told to create, send and delete nothing unless you approve it. Screens that save by
  themselves can still leave a draft or change a record; the report lists those the agents noticed. Local gets the same
  treatment until you confirm it uses only test services.
- During a run, `auth/` in the output folder holds live session cookies, and `agents/*/pw/` holds a copy of every page
  visited. The skill deletes both at the end. If a run is cut off, delete them yourself.
- The reports quote text from your app and show its screens. Check them for personal data before you share them.

## Limits

Simulated users finish tasks more easily than real people do. A persona that fails points to a likely problem, which a
second agent then checks. One that succeeds doesn't prove the screen is fine. Use this alongside testing with real
users, not instead of it.

## Development

```bash
node validate.test.cjs
```

The tests need only Node.js; with playwright-cli installed, they also try the browser scripts on a real page. The "skip bad
JSON" lines they print are expected.

The evals check what an agent does with the skill. `claude plugin eval` can't run the ones with a fixture app (those that
have a `files/` folder): with Claude Code 2.1.358 its sandbox lets no app open a local port, so the test stops at once and
the low score says nothing about the skill. Run those by hand: copy the eval's `files/` into an empty folder, start a
Claude Code session there, give it the text of `prompt.md` below the second `---`, and compare what it wrote and did with
each file in `graders/`. Two of the three run a real audit and use tokens like one.

| Path | What it is |
|---|---|
| `SKILL.md` | Entry point: modes, safety rules, severity |
| `FULL-AUDIT.md`, `RECONNAISSANCE.md`, `JOURNEYS.md`, `SCREEN-AUDITS.md`, `VALIDATION-AND-REPORTING.md` | The full audit, phase by phase |
| `LIGHT-AUDIT.md` | The light audit: one agent, one job, one page |
| Other `.md` guides | One guide per domain, such as accessibility or copy |
| `prompts/` | The templates of the agents' instructions |
| `checks/` | Browser scripts and settings: host guard, accessibility scan (with axe-core), screen-reader view, Tab walk, color-blindness filter |
| `build-prompts.cjs`, `merge-results.cjs`, `build-screens.cjs`, `validate.cjs`, `build-report.cjs` | Write each agent's instructions, collect the results, build the screen list, validate the findings, write the reports |
| `evals/` | Test prompts, a small fixture app and graders |
| `docs/` | The [presentation page](https://claudiuharton.github.io/ux-audit/) with the example report. The skill itself doesn't use it |

## Credits

- The file structure and operating modes follow Cloudflare's
  [security-audit-skill](https://github.com/cloudflare/security-audit-skill).
- The idea for the color-blindness check comes from mobile-agent-testers.
- `checks/axe.min.js` is an unmodified copy of [axe-core](https://github.com/dequelabs/axe-core) 4.14.1 by Deque Systems.

## License

[MIT](LICENSE), except `checks/axe.min.js`, which is under the [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/).
