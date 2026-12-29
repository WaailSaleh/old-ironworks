# Tools

Some of these tools are in use. Others are only being considered. Checked on 25 December 2026. The GitHub and Jidka rows were added on 26 December.

If a tool isn't in this file, it isn't approved. "In use" doesn't mean you've signed it off.

## What the words mean

- **First party:** made and supported by the owner of a platform we build on. That's Anthropic for Claude Code and claude.ai, GitHub for the repo, and Jidka, the game's host, which is the owner's own platform. The game itself runs on open browser standards, which nobody owns.
- **Third party:** everyone else, even when the name includes "Godot" or "Claude", or the tool calls itself "official".
- **Ours:** the code, data, art, sounds, scripts and skills in this repo.
- **Supported:** the maker lists our version, or a test shows it working, and the project is still active.
- **Safe for this job:** safe enough for this use, going by public pages.

## In the game players run

All third party.

| Tool | Maker | Open source | Supported? | Safe for this job? | What it can touch | Status |
|---|---|---|---|---|---|---|
| three.js r187 (3D) | Ricardo Cabello and contributors | Yes, MIT | Yes. Released 30 October 2026. r188 followed on 21 December | Yes. Rebuilt from the official source, and identical apart from the licence notice. Scanned: no eval, no tracking, no network calls except its own file loaders, which we don't use | The player's browser tab | In use, copied into `vendor/three/`. r188 was skipped because it was under two weeks old |
| Fonts: Jersey 15 and Atkinson Hyperlegible | The Soft Type Project Authors, and Braille Institute of America | Yes, both SIL Open Font License 1.1 | Not checked. Fonts need little upkeep | Yes. Trimmed to Latin characters, shapes unchanged | Text on screen | In use, copied into `vendor/fonts/` with their licences |

Everything else in the game is ours: code, pixel art drawn by Claude, sounds made in code.

## Used to build, test and host

| Tool | Maker | Open source | Supported? | Safe for this job? | What it can touch | Status |
|---|---|---|---|---|---|---|
| Claude Code | Anthropic, first party | No | Yes, vendor supported | Yes, if you review its changes | Project files, and commands on its machine | In use |
| claude.ai artifacts | Anthropic, first party | No | Yes, vendor supported | Yes. Pages start private, and outside network calls are blocked | A hosted copy of the game | In use for sharing drafts |
| Node.js 22 and its test runner | OpenJS Foundation, third party | Yes, MIT | Yes, until April 2027 | Yes. `npm test` needs no other packages | The test machine | In use |
| Playwright 1.63.0 | Microsoft, third party | Yes, Apache-2.0 | Yes. Our playthrough passes | Yes. It opens only our page | The test machine and its browser | In use, pinned in `package.json` |
| Google Chrome | Google, third party | No, but Chromium, its base, is | Yes. Our playthrough passes | Yes, for tests | The test machine. It also calls Google | In use. CI uses the Chromium that Playwright downloads |
| esbuild 0.28.2, and Python with fontTools | Evan Wallace, Python Software Foundation and the fontTools project, all third party | Yes. MIT, PSF licence and MIT | Not checked | Yes. The three.js bundle matches a fresh build from the official source | Only the files in `vendor/` | Used once, to bundle three.js and trim the fonts |
| Pillow | The Pillow project, third party | Yes, MIT-CMU | Not checked | Yes. It only draws the contact sheet | `tools/sprites/` | Optional |
| GitHub and its Actions | GitHub, first party for the repo | No, but its own actions are | Yes, vendor supported | Yes, with the least access each job needs. Every job can only read the repo, and only the deploy job can ask for an identity token | The repo. It holds no secrets | In use: `.github/workflows/check.yml` |
| `actions/checkout` v7.0.1 | GitHub, first party for the repo | Yes, MIT | Yes, vendor supported | Yes. It doesn't keep its token after the checkout | A copy of the repo, on a CI machine | In use, pinned to commit `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node` v7.2.0 | GitHub, first party for the repo | Yes, MIT | Yes, vendor supported | Yes | Installs Node.js and keeps downloaded packages, on a CI machine | In use, pinned to commit `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/upload-artifact` v7.0.2 | GitHub, first party for the repo | Yes, MIT | Yes, vendor supported | Yes. Screenshots only, and only after a failure | Files kept with a CI run for 7 days, which anyone signed in to GitHub can download | In use, pinned to commit `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| Jidka hosting | Jidka, first party. The owner's own platform | No | Yes, by the owner | Yes. It takes deploys only from this repo's `main`, proved by GitHub | The public copy of the game | In use once `JIDKA_SITE` is set |
| Jidka CLI 1.5.0 | Jidka, first party | No, but it's one readable file | Yes, by the owner | Yes. The workflow checks its SHA-256 before running it: `138d929e25419c3c280904b8b034fcf86acb069f2ec46de28975f1ce46e6b1ac` | `dist/`, `jidka.json`, `package-lock.json` and the deploy job's identity token | In use, only in the deploy job |

## Only if we move to Godot

All third party, though Godot would become first party.

| Tool | Maker | Open source | Supported? | Safe for this job? | What it can touch | Status |
|---|---|---|---|---|---|---|
| Godot 4.7.2 | Godot Foundation and contributors | Yes, MIT | Yes. The newest 4.7, fully supported until 4.8.1. 4.8 is out, but 4.8.1 isn't | Yes, from godotengine.org or its GitHub releases, with the checksum verified | Runs our code | Engine choice is open. Move to 4.8 once a released gdUnit4 lists it |
| gdUnit4 v6.2.3 (tests) | godot-gdunit-labs, led by Mike Schulze | Yes, MIT | Yes. Released 1 November 2026. Lists Godot 4.7, 4.7.1 and 4.8.dev7, and a published test ran it on 4.7.2. v7 is unreleased | Yes. Left out of the exported game | Same as Godot, during tests | Pin it |
| gdUnit4-action v1.4.3 (CI) | Same as gdUnit4 | Yes, MIT | Yes. Small but active | Partly. Set `version`, which otherwise means latest, and `publish-report: false`, so a read-only token is enough | CI jobs | Pin a full commit ID |
| gdtoolkit 4.8.0 (linting) | Scony (Pawel Lampe) | Yes, MIT | Partly. Released 13 December 2026. Needs Python 3.11 or newer. Doesn't name Godot 4.7 | Partly. It loads its config with an unsafe YAML loader, so a malicious file could run code. Only ever use our own config | Script files. Formatting can lose data, so only check | Install an exact version from PyPI, never its `@master` action |
| gdstyle v0.8.1 (linting) | Atelico | Yes, MIT | Partly. Young, but gdUnit4 uses it | Not checked | Script files | Fallback |
| Xvfb and Mesa (virtual screen) | X.Org and Mesa, from Ubuntu | Yes, MIT-style | Yes, as Ubuntu packages | Yes, for tests | CI and cloud machines | For tests that click |
| godot-mcp-runtime v4.0.1 (live debugging) | Erodenn, an individual | Yes, MIT | Partly. Small. Needs Godot 4.5 or later | Partly. Not sandboxed, so only on your own machine | Anything your account can | Optional |

## On hold

All third party. The game must still run without them.

| Tool | Maker | Open source | Supported? | Safe for this job? | What it can touch | Status |
|---|---|---|---|---|---|---|
| awesome-gamedev-agent-skills v3.1.0 | Abhishek Barali and contributors | Yes, Apache-2.0 | Partly. Volunteers. Released 21 December 2026 | Not checked | The AI's instructions. A skill can grant itself tool access | Read each skill first |
| PixelLab (sprites) | PixelLab | No, a paid service | Yes, but it can end access anytime | Partly. Prompts and reference sprites go to its servers | Its key stays outside the repo | Hold until the loop is fun |
| Kenney asset packs | Kenney | Yes, public domain (CC0) | Partly. No help with importing | Yes. Art files only, no code | The game's art. Keep each pack's licence file | Not used in the playable |
| itch.io and butler v15.32.0 (uploads) | itch.io | Partly. butler is MIT, the site is closed | Yes. Commits up to 15 December 2026 | Partly. It needs an upload key | Only the release job may read the key | Optional |
| OpenSSF Scorecard v5.7.0 | Open Source Security Foundation | Yes, Apache-2.0 | Yes, active | Not checked | Public repos, with a GitHub token | Not run yet |

## Skills

- **First party:** Claude Code's built-in run, verify and code-review skills, and Anthropic's skill-creator.
- **Ours:** level, character, enemy and item drafts. The level review command uses Node and the existing game rules.
- **Ours, still to write:** material, implementation, bug fix and release workflows.
- **Third party:** on hold.

## Rules for adding a tool

1. Use a browser standard or a first-party feature if it does the job.
2. Prefer MIT, Apache-2.0, BSD or CC0, or the SIL Open Font License for fonts. Ask before using anything GPL or closed.
3. Check that it's active and supports our version.
4. Write down what it can touch: files, network, secrets.
5. Run OpenSSF Scorecard and record the result. A score is one input, not a pass.
6. Pin it: game libraries in `vendor/` with their licence, packages at an exact version, third-party GitHub Actions at a full commit ID.
7. Add a row here in the same pull request. You approve it.

A thread can propose a tool but can't add one alone. `npm test` fails on any `vendor/` folder, package or GitHub action that isn't listed here, and on any action that isn't pinned to a full commit ID.

## What wasn't checked

- Vetting was paused at your request.
- Only three.js was scanned. Nobody audited any tool's source code.
- Scorecard hasn't been run.
- Older facts come from pages read between October and December 2026.
- From general knowledge, to confirm: Node.js 22's end date and the Xvfb licence.

## Sources

- Web: [three.js](https://github.com/mrdoob/three.js), [Google Fonts](https://github.com/google/fonts), [Playwright](https://playwright.dev), [Node.js](https://nodejs.org)
- Claude Code: [terms](https://code.claude.com/docs/en/legal-and-compliance), [Projects](https://code.claude.com/docs/en/claude-projects), [MCP safety](https://code.claude.com/docs/en/mcp)
- GitHub: [secure use of Actions](https://docs.github.com/en/enterprise-cloud@latest/actions/reference/security/secure-use)
- Godot: [release policy](https://docs.godotengine.org/en/4.8/about/release_policy.html), [releases](https://godotengine.org/blog/release/), [gdUnit4](https://github.com/godot-gdunit-labs/gdUnit4), [gdUnit4-action](https://github.com/godot-gdunit-labs/gdUnit4-action), [6.2.3 on 4.7.2](https://ziva.sh/blogs/godot-gut-gdunit4-simulate-input), [gdtoolkit](https://github.com/Scony/godot-gdscript-toolkit), [gdstyle](https://github.com/atelico/gdstyle), [Mesa licence](https://doc.qt.io/qt/qt-attribution-llvmpipe.html), [godot-mcp-runtime](https://github.com/Erodenn/godot-mcp-runtime)
- On hold: [skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/releases), [PixelLab terms](https://www.pixellab.ai/termsofservice), [Kenney licence](https://kenney.nl/support), [butler](https://github.com/itchio/butler), [Scorecard](https://github.com/ossf/scorecard)
