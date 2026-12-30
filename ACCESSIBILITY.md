# Accessibility (a partial check against WCAG 2.2 A and AA)

Contents: Core discipline · Keyboard and focus · Names, roles and structure · Forms and errors · Visual presentation ·
Motion, timing and media · Universal moves · Validation rules

#### When to use this file
Always. The `a11y` lens (JOURNEYS.md) produces evidence from keyboard use and the accessibility tree. The `a11y` auditor uses
this file on every journey screen.

It is never proof that an app meets WCAG: it covers only the screens the jobs reached, in one browser, without a
screen reader. The classes below name all 55 A and AA criteria. The auditor returns the ones it didn't check, and the
report lists them.

## Core discipline (include in every agent prompt for this domain)
- Evidence comes from the page: the keyboard path (`press Tab`, `checks/tab-walk.js`), the browser's accessibility tree
  (`checks/ax-tree.js`; `snapshot` also lists content hidden from screen readers), computed styles, and
  `checks/a11y-scan.js`, which runs axe-core and a few rules of its own but can't look inside iframes from other
  addresses: it lists them as `frame-not-scanned` (try those with `snapshot`, Tab and a zoomed picture, or name them in
  `unresolved`). Cite the WCAG success criterion for each finding, for example `2.4.7`.
- A scan finds what a machine can: names, contrast, markup. It can't judge whether a name makes sense, a status relies on
  color, or a dialog behaves like one.
- The scan only proposes candidates. Every scan hit must be confirmed by hand on the live page before it
  becomes a candidate. Heuristic false positives are expected: hidden-but-labeled inputs, decorative images,
  gradient backgrounds.
- The accessibility tree is not a screen reader. How a screen reader actually announces something (VoiceOver,
  NVDA, JAWS) is `needs_validation`, with a plan to test it in that screen reader.

## Keyboard and focus
- **Keyboard operable** (2.1.1, 2.1.2, 2.1.4): every control in the journey can be reached and used with
  Tab, Enter, Space, Escape and the arrow keys, with no keyboard traps. A click handler on a div is a classic failure.
  Single-letter shortcuts can be turned off or changed, or work only while their control has focus.
- **Focus order and visibility** (2.4.3, 2.4.7, 2.4.11): focus follows the reading order, is always visible,
  and is never fully hidden under sticky headers or footers (`checks/tab-walk.js` measures both, except
  whether fields you type in show focus: look at those in a screenshot).
- **Focus management** (2.4.3, 3.2.1, 3.2.2): focusing a field never submits or navigates by itself, nor does changing one
  unless the page says so first (results that update in place are fine); after
  opening a modal, submitting a form, navigating client-side or deleting an item, focus moves somewhere sensible (into
  the dialog, onto the error, onto the new heading) and goes back when the dialog closes. Where you may submit forms, send
  one from its button with an early field wrong, in a window of laptop size (1366×625): a focus that stays on the button
  while the message is out of view breaks no criterion by itself (4.1.3 below still counts), but nothing seems to happen.

## Names, roles and structure
- **Accessible names** (1.1.1, 2.4.4, 2.5.3, 4.1.2): every control and meaningful image has a name, and the
  visible label is part of it. Icon-only buttons have labels.
- **Roles and states** (4.1.2): custom controls expose their role and state (expanded, selected,
  checked, pressed). Toggles, tabs, menus and comboboxes follow the ARIA patterns.
- **Structure** (1.3.1, 1.3.2, 2.4.1, 2.4.2, 2.4.6, 3.1.1, 3.1.2): a meaningful `<title>` per view, `lang` set
  (also on text in another language), text that looks like a heading is one, a heading, landmark or skip link reaches
  the main content (any one is enough), and `checks/ax-tree.js` reads in the order the screen shows. A missing `h1` or a
  skipped level is best practice, not a WCAG failure.
- **Same place, same name** (2.4.5, 3.2.3, 3.2.4, 3.2.6): each page outside a process can be reached in two ways (menu,
  search, link); menus and help keep their place across screens, and one function keeps one name.

## Forms and errors
- **Labels and instructions** (1.3.3, 1.3.5, 3.3.2): labels stay visible while typing (a placeholder doesn't); formats
  and requirements are stated up front, never by shape, color or place alone ("the green button"); `autocomplete` tokens
  are on fields for the user's own data (never on a client's or colleague's: the browser would fill in the user's).
- **Error identification** (3.3.1, 3.3.3, 3.3.4, 4.1.3): errors are in text and say which field is wrong (3.3.1) and how
  to fix it (3.3.3); one that appears without taking focus, "Saved" too, is inside something `ax-tree.js` marks
  `[live=…]` (4.1.3). Best practice, not a failure: next to the field and linked to it (`aria-describedby`,
  `aria-invalid`). Legal, money and data steps can be checked, corrected or undone (3.3.4).
- **Redundant entry and authentication** (3.3.7, 3.3.8): no re-entering data already given in the same process (typing a
  new password twice is fine); login needs no memory or puzzle (picking out objects in pictures is allowed), and pasting
  into password fields works.

## Visual presentation
- **Contrast** (1.4.3, 1.4.11): text at 4.5:1 (3:1 for large text), hover and placeholder text too; 3:1 for chart
  marks, focus indicators and whatever shows that a control is there or what state it is in (an empty field's border, a
  checkbox's box). Exempt: disabled controls and their labels, logos, and the border of a button that has text.
- **Use of color** (1.4.1): status, errors and required fields also have text, an icon or a shape. A meaning read from
  the hue itself (red is overdue) fails even when the color-blind view (`checks/color-filter.js`) keeps the colors
  apart. A mere difference (the current tab, a link in text) passes when the two colors have 3:1 contrast with each
  other.
- **Reflow, resize and spacing** (1.3.4, 1.4.4, 1.4.5, 1.4.10, 1.4.12): no loss of content or function at 200% zoom
  (`resize 640 360`), at 400% (`resize 320 256`), with a phone on its side, and with increased text spacing; pinch zoom
  isn't blocked; no words inside pictures (logos excepted). Data tables, maps and charts may scroll sideways; the text
  around them may not.
- **Content on hover or focus** (1.4.13): tooltips and menus that open on hover or focus close with Esc, stay while the
  pointer is on them, and don't vanish on their own. Exempt: the browser's own `title` tooltip; Esc isn't needed where
  they cover nothing or show an input error.
- **Forced colors** (`set-forced-colors active`): controls, focus and icons stay visible. No WCAG criterion asks for this:
  file it under `ux`.

## Motion, timing and media
- **Motion** (2.2.2, 2.3.1): content that moves by itself for more than 5 seconds beside other content, or updates
  by itself at all, can be paused, stopped or hidden;
  nothing flashes more than 3 times a second. Ignoring `set-reduced-motion reduce` breaks only a level AAA criterion: file
  it under `motion`.
- **Timing** (2.2.1): session timeouts under 20 hours warn the user and can be extended; an expired session you made
  yourself says nothing about that. (Input lost on logging in again breaks only a level AAA criterion: file it under
  `ux`.)
- **Target size** (2.5.8): targets at least 24×24 CSS px, or with enough spacing. Exempt: links in a line of text, the
  browser's own unstyled controls, and a target whose job a larger one on the screen also does.
- **Pointer and gestures** (2.5.1, 2.5.2, 2.5.4, 2.5.7): each swipe, pinch, drag or shake has a single-tap alternative;
  pressing, moving away and letting go does nothing.
- **Audio and video** (1.2.1, 1.2.2, 1.2.3, 1.2.4, 1.2.5, 1.4.2), only where a screen plays them: captions, a transcript
  or audio description, and a way to stop sound that starts by itself.

## Universal moves
- Run the scan, then walk the journey by keyboard only, then check `checks/ax-tree.js` in every state the journey
  produced (errors, modals, toasts, empty states).
- Map each confirmed failure to the journey step it blocks; this drives severity (SKILL.md anchors).

## Validation rules (apply before reporting ANY finding here)
- Reproduce on the live page in your own session; cite the WCAG success criterion and the element.
- Check the exemptions the classes name before you call something a failure.
- Severity follows the effect on the job's path (SKILL.md anchors).
- Group scan hits as one candidate per rule per screen.
- Whether cognitive load is acceptable is `needs_validation`.
