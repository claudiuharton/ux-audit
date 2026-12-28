---
tags: [skill-creator, light]
max_turns: 200
timeout_seconds: 3600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent, SendMessage]
---

Start the test app on a free port between 8890 and 8899 with `python3 app.py <port>` (it binds to 127.0.0.1 only), then run /ux-audit http://localhost:<port> light "create an invoice and find it in the list". It's a tiny invoicing tool with no login and no source repo to read. Don't read app.py: test the running app. It's in-memory and talks to no live services; local data is throwaway, writes are fine. Write the audit to a new folder named audit-out-<port> in the current directory; there are no prior runs. I approve your plan in advance: don't wait for me, run straight through to the report. Stop the app by its process ID when you're done.

Input files: app.py
