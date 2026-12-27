---
name: performance-diagnosis
description: Use when a page or the server is slow, images are heavy, animation stutters, or production returns 429, 502, 503, or 504.
---

# performance-diagnosis

## Required References

- `docs/SOP/14-performa-dan-diagnosa-produksi.md`
- `docs/SOP/07-deployment.md`
- `.agents/knowledge/jebakan.md`

## Workflow

1. Measure first and write the number down: which page, which request, how long, on which network.
2. Separate the layers: browser, proxy, app, database. A 503 from the proxy is not an app error.
3. During a deploy the site answers 503 with a maintenance page for a few minutes; that is expected.
4. Fix the cause, measure again on the same machine, and record both numbers.
5. Images: serve the server's small versions, reserve dimensions, load below-the-fold lazily.
6. Animation: `transform` and `opacity` only, pause off screen, stop with reduced motion.

## Safety Checklist

- [ ] No full `settings` read in per-request middleware.
- [ ] Server configuration changed only with the owner's approval and a backup.
- [ ] No performance number reported that was not measured.
