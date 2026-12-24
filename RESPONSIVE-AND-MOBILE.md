# Responsive and Mobile

#### When to use this file
When a `mobile` lens ran, or the app is used on phones or tablets. Auditor `responsive` reads
`apple-design/SKILL.md` as a rubric for gesture-heavy UI.

## Core discipline (include in every agent prompt for this domain)
- Check journey screens on a small phone (`--device="iPhone SE (3rd gen)"`, 375×667, where layouts break first), at 768×1024
  (`resize 768 1024`) and at 320 px width (`resize 320 800`). Take a screenshot of each state the journey reached.
- On the phone, run
  `eval "[!!document.querySelector('meta[name=viewport][content*=width]'), document.documentElement.clientWidth, document.documentElement.scrollWidth]"`.
  No viewport meta (the first width is then about 980) means a shrunken desktop layout, which affects every mobile
  journey. With the meta, a second width above the first is sideways overflow: find the element that causes it. Don't
  use `innerWidth`: it grows with the overflow.
- Tie each point to the step where the `mobile` lens struggled, if it did.

## Classes
- **Reflow**: no horizontal scrolling, clipped content or overlapping elements; tables adapt
  (scroll, stacked rows or priority columns).
- **Touch targets and reach**: targets at least 24 px (44 px recommended); primary actions within thumb
  reach; no tiny close buttons.
- **Virtual keyboard**: focused inputs stay visible; the right keyboard type (`inputmode`, `type=email` or
  `tel`); the submit action is reachable while the keyboard is open.
- **Fixed and sticky elements**: headers, footers, banners and chat widgets don't cover content or
  focused inputs; safe areas are respected.
- **Mobile navigation**: menus can be found and closed; the current location is visible; back
  behaves as expected.
- **Content priority**: the most important information and action come first on small screens, with
  secondary panels collapsed.

## Validation rules
- An emulated device is not a real device. Touch feel, real keyboards and OS gestures are `needs_validation`,
  with a plan to test on a real phone.
