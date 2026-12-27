---
name: prodi-content
description: Use when changing the study program pages, student hub, curriculum, lecturers, campus announcements, or their daily sync.
---

# prodi-content

## Required References

- `docs/features/04-organization-prodi/00-README.md`
- `server/services/prodi-sync.ts`, `server/services/prodi-student-resources.ts`, `server/services/campus-days.ts`
- `shared/prodi-student-hub.ts`, `shared/prodi-guide.ts`

## Workflow

1. Campus pages are read by scheduled jobs and stored. Public requests never fetch the campus site directly.
2. When the source layout changes, keep the last good data; never replace it with an empty result.
3. Announcement text often loses spaces and mixes formats; parse tolerantly and return nothing when unsure.
4. Facts for prospective students need an official source and a date.

## Safety Checklist

- [ ] The page still works when the campus site is down.
- [ ] Officers' manual edits are not overwritten by the sync.
- [ ] No fees, quotas, or dates written from memory.
