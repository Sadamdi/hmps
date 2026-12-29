---
name: enco-mascot
description: Use when changing Enco (3D poses, props, hats, perching, behavior, tap games, scenes, lines, recorded moves) and whenever a page, floating element, or decorative asset is added, because he must be able to use it.
---

# enco-mascot

## Required References

- `docs/SOP/15-ilustrasi-maskot-dan-aset.md`
- `docs/features/14-ilustrasi-maskot/03-enco.md`
- `.agents/knowledge/jebakan.md` (bagian Enco)
- `.agents/tools/README.md`

## Which File

| Change | File |
|--------|------|
| Pose | `client/src/revamp/mascot/model.js` (`POSE`) |
| Held prop | `client/src/revamp/mascot/props.js` (`BENDA`) |
| Hat | `client/src/revamp/mascot/topi.js`, `shared/hat-height.ts` |
| Move usable in scenes and the dashboard | `shared/enco-moves.ts` |
| Lines and page-specific moves | `client/src/revamp/mascot/scene-lines.ts` |
| What happens when he is tapped: talks, riddles, games | `client/src/revamp/mascot/play.ts`, `play-lines.ts`, `shared/enco-play.ts` |
| Where he may perch | `client/src/revamp/mascot/perch.js` |
| Decisions, physics, page reactions | `client/src/revamp/mascot/brain.js` |
| Moves inside illustrations | `client/src/revamp/world/enco-figure.tsx`, `poses.ts`, `enco-art.ts` |

## Workflow

1. Write the pose or prop, then render a sheet with `node .agents/tools/enco/studio.mjs lihat "<pose:prop:facing>" out.png` and look at it. Iterate here, not on the site.
2. Register it in `shared/enco-moves.ts`; automatic scenes and the dashboard editor pick it up.
3. For illustrations: record, compose, copy the two webp files, add the name to `POSES`, `POSE_LABEL`, and `NEAR`.
4. New behavior goes through `#ke()` (movement) and `#muat()` (fits without covering content). Never set the position directly.
5. New page: add it to `PAGE_KINDS` and `PAGE_TALKS`. New floating or decorative element: nothing, unless its edge is invisible (`data-enco-perch`) or he must stay off it (`data-enco-skip`).
6. Run `npx tsx ops/verify/verify-enco-play.mts`.
7. Run `situs/nangkring.mjs` and `situs/interaksi.mjs` for `pc` and `hp`.

## Safety Checklist

- [ ] Model and clothes unchanged.
- [ ] Hands really hold the prop; feet on the line.
- [ ] Never covers text, buttons, inputs, photos, or videos.
- [ ] Tapping him never opens the chat by itself; the chat button stays visible and uncovered.
- [ ] Still with reduced motion; no downloads with data saver.
- [ ] Dashboard: stays in the corner while someone is working.
- [ ] Works on the main site and on a community site.
