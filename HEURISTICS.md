# Usability Heuristics

These are the usability core, used in every run. Findings cite a class as `HEURISTICS.md#<class name>`, using
the bold name exactly.

## Core discipline
Judge each screen against the lens's **intent at that step**, not in the abstract. Every class needs an
observed effect in a step log, or a reproducible one. A class that applies on paper with no effect on
anyone goes under `polish`; a visible defect off every journey's path is a candidate with `journey: null`.

## Classes

- **Task completion**: can the job be finished at all? Look for dead ends, missing actions, flows that need
  knowledge from outside the screen, and success states that never come.
- **Findability and navigation**: can the user find where to start and where they are? Look for labels that
  don't match the user's words, entry points buried in menus, no indication of the current location, and
  search that misses obvious terms.
- **System status and feedback**: does every action visibly respond within about 100 ms, and every wait
  over 1 s show progress? Look for silent saves, spinners with no end, success messages that are easy to
  miss, and stale data after an action.
- **Match with the user's world**: words, order and concepts from the user's domain, not the database's.
  Look for internal jargon, IDs shown as names, unnatural field order and unfamiliar units or formats.
- **User control and freedom**: undo, cancel, back, escape hatches and saved drafts. Look for modals that
  can't be closed, lost input after going back, and no way to undo destructive or bulk actions.
- **Consistency and standards**: the same thing looks and acts the same everywhere, and follows platform
  conventions. Look for several names for one concept, primary actions that move around, and non-standard
  controls such as a div acting as a button or a fake link.
- **Error prevention**: constraints, sensible defaults, confirmation for destructive actions, disabling
  impossible actions with a stated reason. Look for required fields that aren't enforced, free text where a
  picker fits, and destructive buttons next to safe ones.
- **Error recovery**: error messages say what happened, why, and how to fix it, next to the field, with the input kept.
  Look for generic "Something went wrong", errors shown while people are still typing, cleared forms, errors only at the
  top of the page, and raw codes.
- **Recognition over recall**: options visible, and context carried between steps. Look for forms that make
  users remember earlier values, hidden filters, and icon-only actions with no labels.
- **Efficiency for experts**: shortcuts, bulk actions, remembered choices, fewest steps. Look for repeated
  data entry, paging through long lists, and no keyboard path for frequent actions.
- **Cognitive load and focus**: one clear primary action per screen, progressive disclosure, density that
  fits the task. Look for competing calls to action, walls of options, and long single-page forms with no
  grouping.
- **Onboarding and empty states**: first use and zero data explain what to do next. Look for blank tables,
  "No data" with no action, and features that only work after setup nobody explained.
- **Help and documentation**: where people need an explanation, help is there, easy to find, and says in steps what to do.
  Look for a field or step nobody explains, help that takes people away from their unfinished work, help that describes
  an older version, dead help links, and no way to ask someone when stuck. A screen that explains itself needs no help.
- **Deceptive patterns**: the design chooses for the user or presses them. Look for paid or consent options already
  ticked, costs added late, an account demanded in the middle of another job, guilt-worded ways to say no, fake urgency,
  and cancelling that is harder than signing up. The element itself is the effect: no lens has to trip over it.
- **Trust and clarity at commitment points**: price, fees, consequences and privacy are clear before
  irreversible actions. Look for surprise costs, vague confirmation dialogs, and permissions asked for with
  no reason.

## Universal moves
- Compare what the lens expected with what it observed. The gap is the finding, and the class names why.
- Check the state after the action: does the next screen confirm what happened and show the next step?
- Check the same job across lenses. A step that only `first-timer` failed on points to findability or
  wording; one only `mobile` failed on points to layout or performance.

## Validation rules
- An agent's success does not clear a class. An agent's failure plus a class name is a candidate.
- "Users might not understand X" with no failure is `needs_validation` with a real-user test (for example a
  5-second test, a first-click test or a comprehension question). It is not a finding.
