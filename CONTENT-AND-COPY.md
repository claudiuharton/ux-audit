# Content and Copy

#### When to use this file
`standard` and `deep` runs. Auditor `content` uses `impeccable/reference/clarify.md` as a rubric only
(see SCREEN-AUDITS.md).

## Core discipline (include in every agent prompt for this domain)
- Quote the exact current text, then propose the exact replacement. No generic "make it clearer".
- Compare against the user's words: what the lens *expected* to see in the step logs is the best glossary.
- Keep a terminology table across screens (concept → every label used). Several labels for one concept is a
  finding when a lens tripped over it.

## Classes
- **Labels and actions**: buttons say what happens ("Save invoice", not "Go" or "Submit"); fields use
  whole words ("Amount", not "Amt"); links describe where they lead.
- **Error messages**: say what happened, why, and how to fix it, in plain language, without blaming the user
  and without raw codes. Check every error state the `breaker` lens produced.
- **Empty and zero states**: explain what will appear and offer the first action.
- **Confirmation and success**: say what changed and what comes next ("Invoice #1042 sent to ACME ·
  View"), not just "Saved".
- **Terminology consistency**: one name per concept across navigation, headings, buttons, emails and
  errors.
- **Instructions and help**: requirements stated before input rather than after the error; help sits next
  to the decision.
- **Tone and length**: matches the moment (calm on errors, brief in frequent flows); no jargon or
  internal names.
- **Internationalization readiness**: long strings (try German or long names), truncation, date, number
  and currency formats, no text in images, and no concatenated sentences. Check with the `breaker` lens's
  long-text steps.

## Validation rules
- Every finding gives the screen, the element, the exact current text and the exact proposed text.
- Whether users understand a term, when no lens failed on it, is `needs_validation` (a comprehension test
  with real users).
