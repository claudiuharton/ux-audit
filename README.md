# ux-audit

A [Claude Code](https://claude.com/claude-code) skill that audits a **running** web app by using it.

Persona agents do real jobs in the app (sign up, create an invoice, find it again), auditors explain where they struggled, and separate agents try to reproduce every problem before it is reported. You get findings with evidence, steps to reproduce, a severity and the smallest fix that works.

It works on local, staging, dev and QA URLs. It declines production sites and apps that aren't yours.

## Requirements

- Claude Code
- Node.js
- [playwright-cli](https://www.npmjs.com/package/@playwright/cli) and a browser for it:

```bash
npm install -g @playwright/cli
playwright-cli install-browser
```

Some auditors also use other design skills as rubrics when they are installed in `~/.claude/skills/`: `impeccable`, `interface-design`, `taste-skill`, `design-motion-principles`, `emil-design-eng` and `apple-design`. They are optional. Without them, an auditor uses this skill's own guides and the report says so.

## Install

```bash
git clone https://github.com/claudiuharton/ux-audit.git ~/.claude/skills/ux-audit
```

## Use

For a full audit, start your app and run:

```
/ux-audit http://localhost:3000
```

The full form is `/ux-audit <url> [second-url] [quick|standard|deep] [focus]`. A second URL adds a comparison, for example local against staging.

| Profile | Personas | Agent cap |
|---|---|---|
| `quick` | first-timer, keyboard-only, edge-case breaker | 16 |
| `standard` (default) | quick, plus power user and phone | 40 |
| `deep` | same as standard, with all jobs and a second wave | 80 |

Audits send many agents, so they use a lot of tokens. The skill shows you the jobs, the personas and the planned agent count, and waits for your yes before it sends the persona agents.

For a quick look at one screen, just ask: "Is the signup form OK for keyboard-only users?" That skips the full audit and writes no report.

## What you get

A full audit writes to `~/ux-audit/<app-name>/run-<N>/`:

- `REPORT.md`: the summary to read first
- `FINDINGS-DETAIL.md`: every confirmed finding, with evidence and a fix
- `NEEDS-VALIDATION.md`: open questions that need real users
- `findings.json`: the same results as data, following `report-schema.json`

Run it again later and it re-checks the earlier findings and marks them fixed, still open or new.

## Safety

- A browser guard blocks navigation and writes to hosts you didn't allow. Its known limits are listed at the top of `checks/guard.js`.
- You log in yourself, in a visible browser window. The agents are told never to type or read passwords, keys or card numbers.
- On staging, nothing is created, sent or deleted unless you approve it. Local gets the same treatment until you confirm it uses only test services.
- During a run, `auth/` in the output folder holds live session cookies. The skill deletes it at the end. If a run is cut off, delete it yourself.

## Limits

Simulated users finish tasks more easily than real people do. A persona that fails is strong evidence of a problem, but one that succeeds doesn't prove the screen is fine. Use this alongside testing with real users, not instead of it.

## Development

```bash
node validate.test.cjs
```

The tests have no dependencies. The "skip bad JSON" lines they print are expected.

| Path | What it is |
|---|---|
| `SKILL.md` | Entry point: modes, safety rules, severity |
| `FULL-AUDIT.md`, `RECONNAISSANCE.md`, `JOURNEYS.md`, `SCREEN-AUDITS.md`, `VALIDATION-AND-REPORTING.md` | The full audit, phase by phase |
| Other `.md` guides | One guide per domain, such as accessibility or copy |
| `checks/` | Browser scripts: host guard, accessibility scan, color-blindness filter |
| `build-screens.cjs`, `validate.cjs` | Build the screen list and validate the results |
| `evals/` | Test prompts, a small fixture app and graders |

## Credits

- The file structure and operating modes follow Cloudflare's [security-audit-skill](https://github.com/cloudflare/security-audit-skill).
- The idea for the color-blindness check comes from mobile-agent-testers.

## License

[MIT](LICENSE)
