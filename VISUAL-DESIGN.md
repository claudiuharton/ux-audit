# Visual Design and Craft

#### When to use this file
`standard` and `deep` runs, and any run focused on design. Auditor `craft` uses the rubric files listed in
SCREEN-AUDITS.md (`interface-design` for product UI, `taste-skill` sections 9 and 14 for marketing pages) as
criteria only.

## Core discipline (include in every agent prompt for this domain)
- Judge against the app's **own design system first**: the tokens, components and patterns noted in
  `app-map.md`. Inconsistency with the app's own system is evidence. Disagreeing with your personal taste is
  not.
- Every point names the screen, the element and the visual property: size, weight, color token, spacing,
  alignment or elevation.
- Tie each point to a journey step when one exists: "The primary action is visually weaker than the secondary
  one, and first-timer clicked Cancel at J-create-invoice step 5." Taste points with no effect are polish.

## Classes
- **Visual hierarchy**: the primary action and the key information stand out first, and the reading order
  matches the task order. Look for competing primaries, a CTA styled like secondary text, and important
  status hidden in small grey type.
- **Layout and spacing rhythm**: consistent spacing scale, alignment and grouping (proximity shows
  relationships). Look for unrelated items grouped together, ragged alignment, and cramped or floating
  sections.
- **Typography**: a limited type scale, readable size and line length (45–90 characters), sensible
  weights. Look for too many sizes, body text under 14 px, and long all-caps passages.
- **Color and tokens**: meaningful, consistent use of color, with the same token for the same meaning.
  Look for one-off hex values, status colors used for decoration, and dark-mode gaps.
- **Component consistency**: the same component looks and behaves the same everywhere. Look for three button
  styles meaning the same thing, inconsistent inputs, and mixed icon sets.
- **Affordance and states**: things that are clickable look clickable, and every control has hover,
  focus, active, disabled, loading and error states. Look for flat text buttons, links with no underline in
  body text, and missing disabled styles.
- **Density and whitespace**: density fits the task (dense for expert data work, airy for occasional
  flows). Look for walls of fields, or a single field per screen in a frequent task.
- **Generic or templated look**: stock patterns that hurt clarity or trust, for example uniform card grids
  where a table fits the task, decorative gradients over content, or placeholder copy left in. Report this
  only with an effect on a lens or on trust.

## Universal moves
- Use the screenshots in the screen pack at every viewport, and compare the same component across screens.
- When a lens misread or missed something, ask which visual property caused it.

## Validation rules
- A finding without a journey effect is at most `low`. Pure taste is `informational` or polish.
- "Users would find this ugly or untrustworthy" with no observed effect is `needs_validation`, with a plan to
  test it with real users (for example a 5-second test or a preference test with 5 or more people).
