---
name: seo-indexing
description: Use when changing URLs, titles, metadata, structured data, sitemap, redirects, or the HTML served to search engines.
---

# seo-indexing

## Required References

- `docs/features/02-public-content/04-ssr-sitemap.md`
- `server/services/seo-html.ts`, `server/services/seo-sitemap.ts`, `server/services/og-meta.ts`, `shared/seo-titles.ts`

## Workflow

1. A new public page needs a title, description, canonical, server-rendered content, and a sitemap entry.
2. A moved page gets one permanent redirect to its final address, and the sitemap lists only final addresses.
3. The HTML for search engines states the same facts as the visible page.
4. Check with `curl` that the raw HTML holds the title, canonical, and main text.

## Safety Checklist

- [ ] Drafts, private content, dashboards, and test communities are not indexable.
- [ ] No redirect chains or loops.
- [ ] No keyword stuffing or invented claims.
