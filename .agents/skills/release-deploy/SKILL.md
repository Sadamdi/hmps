---
name: release-deploy
description: Use when finishing a work unit: version bump, commit, push to main, watch the automatic deploy, and verify the live site.
---

# release-deploy

## Required References

- `docs/SOP/11-documentation-maintenance.md`
- `docs/SOP/07-deployment.md`
- `.agents/knowledge/alur-kerja.md` (bagian Rilis)

## Workflow

1. `npm run check` and `npm run build` are clean; the matrix in `alur-kerja.md` is done.
2. Write `docs/version/release/<new>.md` from the template, then `python .agents/tools/rilis/naik.py <old> <new> "<title>" MINOR "<summary>"`.
3. Read the full diff: no secrets, server addresses, personal paths, provider names, uploads, or leftover test code.
4. Stage explicit paths. Commit as the repository owner, without AI attribution in any form.
5. Before pushing: `git fetch` and confirm the branch is on top of `origin/main`. Never force-push.
6. Pushing to `main` deploys automatically. The site shows a maintenance page for 3 to 5 minutes.
7. Verify the live site on PC and phone size.
8. Check that the `sync-github-release` workflow succeeded and the version appears on GitHub Releases.
9. The owner's mirror repository copies new commits by itself every 30 minutes (`.github/workflows/mirror.yml`, active where the repository variable `MIRROR_SOURCE` is set). Run `KIRIM=1 bash .agents/tools/rilis/salin.sh <remote>` by hand only when a commit changes `.github/workflows`; the built-in token may not push those.

## Safety Checklist

- [ ] Owner agreed to the push.
- [ ] Runtime changes grouped in one push.
- [ ] Commit history checked for AI attribution before and after pushing.
- [ ] What was not tested is written in the release note.
