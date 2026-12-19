# SHErpa progress

## This pass

- Phase 0 docs and Cursor rules
- 40 logical agents behind one sheet
- Typed tools, policy, confirmation, workflow state
- Developer-only workflow tables
- Shop Builder preview, listing preview, confirm/cancel/resume
- Confirmed `shop.create` and listing draft save through existing APIs
- Remaining ILIKE/search sanitization
- Develop browser: shop preview, cancel, listing draft card, listing page,
  `/profile/%`, `/u/%`

## Blockers

- Owned AWS Python source is not in this repo. Engine lives in TypeScript here.
- Staging/production/AWS deploys are out of scope until develop is verified.
- Native device pass is not claimed unless a simulator is run.
- Developer `public` still has RLS disabled on unrelated tables (`meetings`,
  `programs`, `companypages`, `follows`, …). That needs a separate policy
  migration; this pass does not auto-enable those.

## Out of scope

Full 100% operation coverage, automations, voice output, document pipelines,
admin AI console.
