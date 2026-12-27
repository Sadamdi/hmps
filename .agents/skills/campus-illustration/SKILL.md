---
name: campus-illustration
description: Use when adding or changing the campus world, page banners, history, vision, team rooms, opening, or any rendered illustration.
---

# campus-illustration

## Required References

- `docs/SOP/15-ilustrasi-maskot-dan-aset.md`
- `docs/features/14-ilustrasi-maskot/01-dunia-kampus.md`
- `.agents/tools/README.md` (Blender)

## Workflow

1. Reuse an existing place (`PLACES` in `shared/world.ts`) before rendering a new one.
2. New buildings: compose from the helpers in `.agents/tools/kampus/bentuk.py`, register in `cerita.py` (`TEMPAT`), render day and night at low scale first (`... petakan 0.4 <index>`), then full scale.
3. Convert with `kampus/pasang.py`; add the place to `PLACES`, `PLACE_LABEL`, and `PLACE_POSE`.
4. In React, use `useSky()` for the time of day and `useSeason()` for decorations. Do not hardcode day or night.
5. New settings go through `settings.uiConfig` (schema, defaults and permission, editor, page) so officers can change them.
6. Show the owner an example before replacing an approved look.

## Safety Checklist

- [ ] Buildings follow the real UIN Malang campus.
- [ ] Day, night, morning, and evening checked, on PC and phone.
- [ ] Text on the banner stays readable (WCAG AA) at every time of day.
- [ ] Decorative images have `alt=""`; dimensions reserved.
- [ ] Unknown divisions, empty data, and community sites still look complete.
- [ ] `design/` and raw renders not committed.
