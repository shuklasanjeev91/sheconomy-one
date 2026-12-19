# SHErpa testing

Unit (`yarn test:unit`):

- `tests/unit/ai/orchestrator.test.ts` — 40-agent map + legacy family
- `tests/unit/ai/workflows.test.ts` — confirmation, expiry, replay, idempotency
- `tests/unit/ai/policy.test.ts` — session, staff, ignored client IDs

Browser: open SHErpa, ask to create a shop, see the preview, cancel, confirm
only after approval. Listing page and `/profile/%`, `/u/%` still load safely.

Native shares the same JS. Device results are reported only when run.
