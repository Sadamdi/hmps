---
name: karya-feature
description: Use when changing Karya Mahasiswa: student accounts, portfolio projects, review queue, repository import, covers, or short links.
---

# karya-feature

## Required References

- `docs/features/13-karya-mahasiswa/00-README.md`
- `shared/karya.ts`, `server/routes/karya.ts`, `server/models/karya.ts`

## Workflow

1. Rules shared by both sides (email, NIM, media limits, slugs) belong in `shared/karya.ts`.
2. External repositories, videos, and previews are fetched only through the guarded server helpers (SOP 12, anti-SSRF).
3. Large covers go through the server's cached thumbnails, not the original image.
4. This feature is for the main site only; keep it out of communities.

## Safety Checklist

- [ ] Unreviewed or private work never appears in public lists, search, or the sitemap.
- [ ] A student can only change their own work.
- [ ] Removed media is cleaned up.
