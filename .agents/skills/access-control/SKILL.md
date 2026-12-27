---
name: access-control
description: Use when touching login, sessions, OTP, roles, divisions, permissions, or per-person overrides.
---

# access-control

## Required References

- `docs/features/01-auth-access/00-README.md`
- `docs/SOP/12-runtime-security-operations.md`
- `server/auth.ts`, `server/division-permissions.ts`, `server/main-storage.ts`

## Workflow

1. A person's rights come from three places: role, division, and personal override. Check all three before calling something a bug.
2. Protect routes with `authenticate` plus `requirePermission(...)`; use `mainOnly` for main-site-only routes. Hiding a button is not protection.
3. Only the owner role manages another owner; use `canManageRole` and `assertTopRoleImmutable`.
4. A new permission needs: seed in `main-storage.ts`, division grants if any, dashboard label, server check, docs.
5. Staff, students, and buyers have separate accounts and cookies. Do not mix them.

## Safety Checklist

- [ ] Tested as guest, a role without the permission, the permission holder, and owner.
- [ ] Editing shared content does not grant deleting it.
- [ ] Error messages do not reveal whether an account exists.
- [ ] No token, OTP, or hash in responses or logs.
