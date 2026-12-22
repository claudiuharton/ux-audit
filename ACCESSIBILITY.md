# Accessibility (WCAG 2.2 AA)

#### When to use this file
Always. The `a11y` lens (JOURNEYS.md) produces evidence from keyboard and snapshot use. The `a11y` auditor uses
this file on every journey screen.

## Core discipline (include in every agent prompt for this domain)
- `checks/a11y-scan.js` does not look inside shadow DOM or iframes: on web-component or embedded screens, check
  those parts by keyboard and snapshot, and say the scan didn't cover them.
- Evidence comes from the page: the keyboard path (`press Tab` plus the focus eval in JOURNEYS.md, which strips typed values),
  the accessibility snapshot (`snapshot`), computed styles, and `checks/a11y-scan.js` output. Cite the WCAG
  success criterion for each finding, for example `2.4.7`.
- The scan only proposes candidates. Every scan hit must be confirmed by hand on the live page before it
  becomes a candidate. Heuristic false positives are expected: hidden-but-labeled inputs, decorative images,
  gradient backgrounds.
- The accessibility tree is not a screen reader. How a screen reader actually announces something (VoiceOver,
  NVDA, JAWS) is `needs_validation`, with a plan to test it in that screen reader.

## Keyboard and focus
- **Keyboard operable** (2.1.1, 2.1.2): every control in the journey can be reached and used with
  Tab, Enter, Space and the arrow keys, with no keyboard traps. A click handler on a div is a classic failure.
- **Focus order and visibility** (2.4.3, 2.4.7, 2.4.11): focus follows the reading order, is always visible,
  and is never hidden under sticky headers or footers. The `a11y` lens checks the outline and box-shadow after
  each Tab. `outline: none` with no shadow is only a suspicion, since focus may show through a border or
  background change, so it compares focused and unfocused screenshots before logging (see JOURNEYS.md).
- **Focus management** (2.4.3, 3.2.1): after opening a modal, submitting a form, navigating client-side or
  deleting an item, focus moves somewhere sensible (into the dialog, onto the error, onto the new heading) and
  goes back when the dialog closes.

## Names, roles and structure
- **Accessible names** (1.1.1, 2.4.4, 2.5.3, 4.1.2): every control and meaningful image has a name, and the
  visible label is part of it. Icon-only buttons have labels. A placeholder alone is not a label.
- **Roles and states** (4.1.2): custom controls expose their role and state (expanded, selected,
  checked, pressed). Toggles, tabs, menus and comboboxes follow the ARIA patterns.
- **Structure** (1.3.1, 2.4.1, 2.4.2, 2.4.6, 3.1.1): one `h1`, logical heading levels, landmarks (`main`,
  `nav`), a meaningful `<title>` per view, `lang` set, and a skip link on content-heavy pages.

## Forms and errors
- **Labels and instructions** (3.3.2, 1.3.5): labels stay visible while typing; formats and requirements are
  stated up front; `autocomplete` tokens are on personal-data fields.
- **Error identification** (3.3.1, 3.3.3, 4.1.3): errors are in text, next to the field, linked
  programmatically (`aria-describedby` or `aria-invalid`), announced as status messages, and suggest a fix.
- **Redundant entry and authentication** (3.3.7, 3.3.8): no re-entering data already given in the same
  process; no cognitive tests at login, and pasting into password fields is allowed.

## Visual presentation
- **Contrast** (1.4.3, 1.4.11): text at 4.5:1 (3:1 for large text); UI component borders, focus indicators
  and chart marks at 3:1. Check hover, disabled and placeholder states too.
- **Use of color** (1.4.1): status, errors and required fields are not shown by color alone. The `a11y` auditor
  checks this under the color-blind view (`checks/color-filter.js`).
- **Reflow, resize and spacing** (1.4.4, 1.4.10, 1.4.12): no loss of content or function at 320 CSS px
  wide or 200% zoom (`resize 640 800` is a stand-in), and with increased text spacing.
- **Forced colors** (`set-forced-colors active`): controls, focus and icons stay visible.

## Motion, timing and media
- **Motion** (2.2.2, 2.3.1, 2.3.3): auto-moving content can be paused; nothing flashes; with
  `set-reduced-motion reduce`, non-essential animation stops.
- **Timing** (2.2.1): session timeouts warn the user and can be extended, and the user's input survives
  logging in again.
- **Target size** (2.5.8): targets at least 24×24 CSS px, or with enough spacing.

## Universal moves
- Run the scan, then walk the journey by keyboard only, then check the snapshot of every state the journey
  produced (errors, modals, toasts, empty states).
- Map each confirmed failure to the journey step it blocks; this drives severity (SKILL.md anchors).

## Validation rules (apply before reporting ANY finding here)
- Reproduce on the live page in your own session; cite the WCAG success criterion and the element.
- Severity follows the effect on the job's path (SKILL.md anchors). A Level A failure on an element the job
  requires that blocks the `a11y` lens is **critical**. An A or AA failure on a required element that slowed the
  lens or forced a workaround is **high**. A failure on a core screen that didn't touch the job's path is at
  most **medium**. Off-journey failures are capped at **medium**.
- Group scan hits as one candidate per rule per screen.
- What a screen reader actually announces, and whether cognitive load is acceptable, is `needs_validation`.
