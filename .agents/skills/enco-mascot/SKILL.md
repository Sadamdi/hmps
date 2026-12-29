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
| What he knows about a card, photo, fact or paragraph | `client/src/revamp/mascot/atlas.ts`, `shared/content-facts.ts` (automatic; never add content by hand) |
| Things he recognizes on a page | `client/src/revamp/mascot/things.ts` (`data-enco-thing`) |
| Which line he says, peekaboo targets | `client/src/revamp/mascot/scenes.ts` (`remark`, `peekScene`), lines in `scene-lines.ts` |
| Topics he understands in titles and descriptions | `client/src/revamp/mascot/subjects.ts` |
| Personality, name, learned preferences | `client/src/revamp/mascot/mind.ts`; device only, never sent to the server |
| What he remembers about a visitor | `client/src/revamp/mascot/diary.ts`; only true events, only public pages |
| Per-account storage | `client/src/revamp/mascot/pocket.ts`; every new key goes in `KEYS` |
| Life in the chat button and window | `chat-life.ts`, `chat-lines.ts`; events through `chat-events.ts`. Seller chat, store inbox, and comments pass `where` and an empty `text` |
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
7. Changed the chat window or button: run `situs/chat.mjs`. Changed seller chat, store inbox, or comments: `situs/obrolan.mjs`. Changed hiding: `situs/ciluk.mjs`. Changed animation cost: run `situs/lancar.mjs` alone.
8. Run `situs/nangkring.mjs` and `situs/interaksi.mjs` for `pc` and `hp`.
9. Before a release that touches him, run `situs/semua-halaman.mjs` in parts (`publik 1/2`, `toko`, `dashboard 1/2`) for `pc` and `hp`, and look at the screenshots.

## Safety Checklist

- [ ] Model and clothes unchanged.
- [ ] Hands really hold the prop; feet on the line.
- [ ] Never covers text, buttons, inputs, photos, or videos.
- [ ] Tapping him never opens the chat by itself; the chat button stays visible and uncovered.
- [ ] Still with reduced motion; no downloads with data saver.
- [ ] Dashboard: stays in the corner while someone is working.
- [ ] Works on the main site and on a community site.
