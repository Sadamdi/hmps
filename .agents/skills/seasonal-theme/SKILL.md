---
name: seasonal-theme
description: Use when adding a holiday or season, changing its dates, decorations, hats, or greetings, or fixing graduation and academic dates.
---

# seasonal-theme

## Required References

- `docs/features/14-ilustrasi-maskot/02-tema-musiman.md`
- `docs/SOP/15-ilustrasi-maskot-dan-aset.md`
- `shared/seasons.ts`

## Workflow

1. Add one entry to `SEASONS`: `label`, `scene`, `looks`, `hat`, `bits`, `greet`, `lines`, `when`, and `calm` for solemn days.
2. Dates: `day()` for fixed days, `{ moon }` for lunar ones, `{ campus }` for the academic calendar.
3. A new official date (SKB, SK Rektor): add it to `RESMI` in `.agents/tools/kalender/hitung.mjs` or to `kalender/uji.ts`, run both, commit the regenerated `shared/season-dates.ts`.
4. New decorations: `kampus/hias.py` and `musim.py`, rendered day and night. Changed images need a new `assets/musim/<n>` folder and `SEASON_ASSETS`.
5. Screenshot with `situs/tema.mjs` at day and night.

## Safety Checklist

- [ ] `npx tsx .agents/tools/kalender/uji.ts` passes.
- [ ] Never edit `shared/season-dates.ts` by hand.
- [ ] Solemn days: no game, burst, or fireworks.
- [ ] Greetings are respectful and in the site's language.
- [ ] Graduation is only announced from the campus announcement or marked as an estimate.
