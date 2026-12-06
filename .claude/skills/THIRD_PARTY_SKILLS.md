# Third-party Claude Code skills

These skills are vendored (copied, unmodified) so every Claude Code session in this repository
designs, builds and reviews VyapaarMate the same way. Each was read before it was added: no
skill here downloads code, runs remote scripts or changes system settings. Re-review a skill
before updating it.

| Skill | Source (commit) | Licence | Used for |
| --- | --- | --- | --- |
| frontend-design | anthropics/skills @ e4bb5d9 | Apache-2.0 (LICENSE.txt in folder) | Distinct, non-generic visual design |
| webapp-testing | anthropics/skills @ e4bb5d9 | Apache-2.0 (LICENSE.txt in folder) | Playwright checks of running pages |
| web-design-guidelines | vercel-labs/agent-skills @ 5a37a63 | MIT | UI review against Web Interface Guidelines |
| react-best-practices | vercel-labs/agent-skills @ 5a37a63 | MIT | React and Next.js performance rules |
| composition-patterns | vercel-labs/agent-skills @ 5a37a63 | MIT | Component architecture |
| react-view-transitions | vercel-labs/agent-skills @ 5a37a63 | MIT | Page and shared-element transitions |
| react-native-skills | vercel-labs/agent-skills @ 5a37a63 | MIT | Expo / React Native app (next phase) |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill @ a0d0410 | MIT (LICENSE in folder) | Design-system data and UX rules (`scripts/search.py`, local only) |
| brainstorming, writing-plans, executing-plans, test-driven-development, systematic-debugging, verification-before-completion, requesting-code-review, receiving-code-review, subagent-driven-development, dispatching-parallel-agents, finishing-a-development-branch, using-git-worktrees, using-superpowers, writing-skills | obra/superpowers @ 22f0b46 | MIT (superpowers-LICENSE.txt) | The full Superpowers workflow: brainstorm, plan, build test-first, debug, review, finish a branch |
| motion-framer, react-spring-physics, animejs, threejs-webgl, react-three-fiber, lightweight-3d-effects, animated-component-libraries, modern-web-design, web3d-integration-patterns | freshtechbro/claudedesignskills @ 1da73fe | MIT (claudedesignskills-LICENSE.txt) | Motion, scroll, 2D/3D and modern web design patterns for the website and apps |
| grill-me, grill-with-docs, handoff, domain-modeling, improve-codebase-architecture | mattpocock/skills @ 6f7f783 | MIT (mattpocock-skills-LICENSE.txt) | Questioning a plan before building, domain models, session hand-off |
| unslop | heydamir/unslop @ 8091f22, by Damir Sokolovsky (@heydamir) | CC BY 4.0 (unslop-LICENSE.txt); credit kept in the skill files | Finding and removing AI-looking UI and copy (audit, then spacing, colour, icons, copy, type, layout, details, visuals, motion). A design tool only: nothing from it ships in the product |

### Rules for the design skills

The design skills describe many libraries. Use only ones whose licence fits a commercial product:
Motion (framer-motion), React Spring, anime.js, Three.js, React Three Fiber, Zdog and Vanta are
MIT. Do not add GSAP (its free licence has use restrictions), Spline or Adobe Substance (paid,
proprietary tools), React Bits components (MIT with Commons Clause) or Lottie files whose author
and licence are unknown, without a written licence check first.

### Installed as plugins, not copied

`.claude/settings.json` registers these marketplaces, so Claude Code on any machine that opens
this project offers them (`/plugin` lists them):

- `claude-design-skillstack` (freshtechbro/claudedesignskills, MIT): all 23 design skills, for
  the ones not copied above.
- `superpowers-dev` (obra/superpowers, MIT).
- `mattpocock` (mattpocock/skills, MIT).
- `trailofbits` (trailofbits/skills, CC BY-SA 4.0): security review plugins. Its licence asks
  for attribution and share-alike on the skill text, so it is installed, not copied. Enabled:
  static-analysis, insecure-defaults, differential-review, supply-chain-risk-auditor,
  sharp-edges.

Considered from https://www.firecrawl.dev/blog/best-claude-code-skills and left out:
Andrej Karpathy guidelines (no licence file; the same ideas are written in our own words in
CLAUDE.md), Context Mode (Elastic License 2.0, not open source), Caveman (shortens answers,
which works against clear review notes), Firecrawl (paid web API; built-in web fetch is used),
Remotion (company licence needed above three employees).

Not vendored: AccessLint (no licence file in the repository) and Bencium UX Designer (no
licence stated). Without a licence they are "all rights reserved", so they stay out of the
product. Accessibility checks use the Vercel guidelines and UI/UX Pro Max rules instead.

The project's own reviewer agents live in `.claude/agents/`.
