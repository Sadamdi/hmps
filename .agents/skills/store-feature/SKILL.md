---
name: store-feature
description: Use when changing the store: products, variants, bundles, campaigns, cart, checkout, payments, shipping, orders, buyers, or reviews.
---

# store-feature

## Required References

- `docs/features/06-store-toko/00-README.md`
- `server/routes/store.ts`, `server/routes/store-logic.ts`, `server/routes/buyer.ts`
- `shared/store-pricing.ts`, `shared/store-discounts.ts`, `shared/store-order-status.ts`, `shared/store-path.ts`

## Workflow

1. Prices, discounts, and stock are computed on the server with the shared helpers. The client only displays them.
2. Order status changes follow `shared/store-order-status.ts`; do not set a status string by hand.
3. Build store links with `shared/store-path.ts`; the main site and communities have different paths.
4. Test the whole path: product, cart, checkout, payment proof, admin confirmation, buyer order page.

## Safety Checklist

- [ ] A tampered price, quantity, or voucher is rejected by the server.
- [ ] Buyers only see their own orders.
- [ ] Payment proofs are not publicly listed.
- [ ] Empty stock, expired campaigns, and failed shipping lookups show a clear state.
