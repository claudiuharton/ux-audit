# AI agents as users

#### When to use this file
For the `agent` lens (JOURNEYS.md): can an AI assistant do the job for its user? Its findings have domain `agent`, a
section of their own in the report, and at most severity `medium`. Agents fail at things people find easy, so an agent's
failure never shows that people struggle.

## Core discipline
- Evidence comes from the accessibility snapshot, normal clicks and typing by ref, and the page's own text: no
  images, scripts, forced clicks or guessed addresses.
- If the same cause also stops people, the finding belongs to their domain, and `agent` stays in `journey.lenses`.
- Never suggest a change that makes the page worse for people, such as notes for robots inside labels that screen
  readers read out.

## Classes
- **Names and roles**: every control the job needs has a role and a name in the snapshot.
- **State in the page**: the snapshot shows what is selected, open, wrong or saved.
- **Nothing in the way**: a normal click works, with no "intercepts pointer events" error from an invisible layer.
- **Simple alternative**: sliders, drag and drop and canvas controls also work by typing or buttons.
- **Stays until used**: menus, pickers and messages stay until the next action, not for a few seconds.
- **Clear finish**: the page says in words that the job succeeded or failed, and names the result.
- **Stable layout**: nothing the agent is about to click moves or is replaced.
- **Person in charge**: paying, sending and deleting have a review step the assistant can show its user.

## Validation rules
- Rule out the agent first: a mistyped command, a stale ref or a guard message is not a finding.
- `llms.txt`, WebMCP and similar files are at most a `polish` note. Their absence is never a finding.
