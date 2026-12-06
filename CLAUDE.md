@AGENTS.md

# Working rules for VyapaarMate

- Read docs/design-system-v2.md and the approved system plan (docs/system-plan.md, added once the user approves it) before building a
  screen. Build only screens the user has approved in the design review.
- Every screen follows docs/unslop.md (the unslop skill's direction and rules for this product): no emoji, no
  exclamation marks, one-sentence strings without a period, weights 400 to 600, the 4 px grid, no bounce.
- Think before coding: state the assumption you are making; if two readings of a request are
  possible, ask.
- Keep it simple: the smallest change that fully solves the problem. No speculative options.
- Surgical edits: change only what the task needs; leave unrelated code and formatting alone.
- Work to a checkable goal: write the test or the check first, and finish by running it.
- Skills live in .claude/skills (see THIRD_PARTY_SKILLS.md for sources and licence rules).
  Reviewer agents live in .claude/agents.
- Licences: only MIT, Apache-2.0, BSD, ISC, OFL or CC0 code, fonts and assets in the product.
- Money is integer paise; times are shown in Asia/Kolkata; phone numbers are Indian 10-digit.
- Never run migrations or seeds against a remote or production database.
