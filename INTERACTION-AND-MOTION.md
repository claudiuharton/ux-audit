# Interaction and Motion

#### When to use this file
`deep` runs, and questions about feedback, loading or animation. Auditor `motion` uses
`design-motion-principles/references/audit-checklist.md` and `accessibility.md`, plus `emil-design-eng`, as
rubrics only (see SCREEN-AUDITS.md). It adds `apple-design/SKILL.md` for gesture-driven UI.

## Core discipline (include in every agent prompt for this domain)
- Observe live: reopen the screen and act on it. Time the action and its visible response inside one `run-code` call
  (`const t = Date.now(); await …click(); await …waitFor(); return Date.now() - t`), because separate CLI calls add
  about 700 ms each. Use screenshot sequences as evidence, started by a click by position (`mousemove`, `mousedown`,
  `mouseup`): `click` returns only when the app's requests are done. Video recording is not used.
- Every point names the interaction (trigger → response), the measured or observed timing, and the journey step.
- Check every interaction twice: once normally and once with `set-reduced-motion reduce`.

## Classes
- **Response latency**: visible acknowledgement within about 100 ms of input (pressed state, spinner,
  optimistic update). Look for dead clicks and double submits caused by silence.
- **Loading states**: skeletons or progress for waits over 1 s; no layout shift when content arrives;
  partial data shown early.
- **Transitions and continuity**: motion explains where things came from and went (expand from the
  trigger, slide to the next step); durations around 150–300 ms; nothing that blocks input.
- **State change feedback**: toggles, saves, deletions and errors are visibly confirmed where the user's
  attention is.
- **Focus and scroll after actions**: after submit, delete or navigation, the user lands at the result
  and isn't left at the top of the page or scrolled away from the new item.
- **Hover-dependent UI**: nothing essential is reachable only on hover (touch and keyboard users).
- **Gestures**: swipe or drag have visible alternatives, interruptible momentum, and no conflict with
  browser gestures.
- **Reduced motion**: non-essential motion stops; essential motion becomes a fade.

## Validation rules
- Report measured timings; "feels slow" alone is not evidence.
- Motion taste with no effect is polish. A dead click or double submit that a lens hit is at least `medium`.
