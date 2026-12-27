# Ironworks

A short browser game for desktop and phone. You study a material by striking it, heating it and looking closely, then answer questions to prove you understand it. Each proof unlocks a power. Oxygen lets you breathe under water, dash through a current and fall slowly. Iron lets you raise blocks, shape bridges, and break rusted gates and armour.

**Play it:** https://ironworks.jidka.org (coming soon)

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. The game itself has nothing to install.

```bash
npm start        # play at http://127.0.0.1:8080/
npm test         # rules, content and build
```

To let a scripted player finish the game in a real browser:

```bash
npm ci
npx playwright install chromium
npm run playthrough        # desktop, phone upright, phone sideways, and a made-up second material
npm run playthrough:dist   # the built copy
```

To contribute, run `npm install` first. It turns on hooks that stop keys and passwords from being committed.

## How it's made

Plain JavaScript modules with three.js, and no framework. The facts, questions, levels and numbers are in `data/`, the rules are in `src/rules.js`, and `src/render.js` draws them. `CLAUDE.md` is the guide to working on it, `SPEC.md` says what it's meant to be, and `TOOLS.md` lists everything third-party.

## How it's published

GitHub runs every test on each pull request. When a change reaches `main` and passes, `npm run build` writes `dist/`, the workflow sends it to Jidka, and `tools/smoke.mjs` checks the live site.

## Credits

- [three.js](https://threejs.org) by Ricardo Cabello and contributors
- Jersey 15 by The Soft Type Project Authors
- Atkinson Hyperlegible by the Braille Institute of America
- Built with Claude Code. Each fact in the game has a link to its source

## Licence

The game's own code, art and text are under [MITNC-1.0](LICENSE). It gives MIT-style rights to everyone except Anthropic, so the game is source-available rather than open source. The files in `vendor/` keep their own licences: MIT for three.js, and the SIL Open Font License 1.1 for the fonts.
