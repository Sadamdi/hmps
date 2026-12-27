---
name: browser-testing
description: Use to verify HMPS changes in a real browser: PC and phone, themes, times, roles, tenants, and the live site after a deploy.
---

# browser-testing

## Required References

- `.agents/knowledge/alur-kerja.md` (tabel Buktikan)
- `.agents/tools/README.md`
- `docs/SOP/05-testing-strategy.md`

## Workflow

1. Use a local database seeded with test data. Never point a test at the production database.
2. `npm run build`, start the built server, wait until `/api/settings` answers.
3. Write scripts on top of `.agents/tools/situs/dasar.mjs`: `hal()` sets device, clock, date, account, and reduced motion; `cek()` records results; page errors collect in `g.galat`.
4. Test behavior, not only presence: click, type, save, reload, and check the stored result.
5. Look at the screenshots. A passing script does not prove the page looks right.
6. At most two or three pages at once; more slows animation and gives false results.
7. On the live site only look. Do not save, submit, or delete anything.

## Safety Checklist

- [ ] Cookies and passwords stay outside the repo.
- [ ] Test data cleaned from the local database.
- [ ] Failures reported as failures; skipped checks named.
