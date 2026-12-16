# SHErpa — advanced assistant architecture

## Status

This branch introduces the first orchestration foundation for the existing SHErpa assistant. It does not yet constitute a complete multi-agent production rollout.

## Current request flow

1. The existing app-wide `AiAssistProvider` supplies route and page context.
2. The client sends the message to the existing authenticated `ai-assist` Edge Function.
3. The Edge Function validates the Supabase user, gathers current domain facts, and now selects a specialist profile with `resolveSherpaAgent`.
4. The selected specialist profile adds its purpose, operating instructions, allowed read domains, and confirmation-sensitive action list to the model's system prompt.
5. Existing session and message persistence remains in place.

## Specialist registry

- Shopping & Discovery
- Orders & Returns
- Vendor Operations
- Vendor Growth
- Community & Networking
- Messaging
- Learning & Classes
- Co-Work
- Account & Safety

The router is deterministic and runs before model generation. It does not create separate model instances yet. The profiles are operating contracts for a specialist stage; later phases can split high-value agents into independent workflows with their own tool schemas and evaluations.

## Non-negotiable action policy

- Model output is never authorization.
- Navigation and opening read-only screens can be offered as direct links.
- Any business mutation must be initiated by a clearly labelled user control and authorized again by the domain service.
- Refunds, cancellations, purchases, messages, listings, ads, payouts, invitations, meeting scheduling and similar changes require explicit member confirmation.
- The backend must validate ownership and role on every read and write. A prompt instruction is not an access-control boundary.

## Rollout phases

### Phase 1 — Safe orchestration foundation (this branch)
- Add specialist registry and deterministic router.
- Inject specialist-specific instructions and domain boundaries into the existing chat prompt.
- Record selected specialist ID in chat metadata and response.
- Remove automatic execution of model-suggested frontend actions.

### Phase 2 — Domain-specific tools
- Define typed, server-side tools for commerce, vendor operations, community, messaging, learning and Co-Work.
- Add per-tool authorization, input validation, idempotency, audit events, rate limits and confirmation tokens.
- Keep service-role access server-only and use least privilege.

### Phase 3 — Specialist workflows
- Add specialist-specific retrieval, tool selection, structured outputs, retry policy and human handoff.
- Use a shared conversation state and orchestrator; specialist agents do not bypass domain services.
- Add escalation for refunds/disputes, account security, safety reports and ambiguous permissions.

### Phase 4 — Evaluation and production readiness
- Unit tests for routing and action policy.
- Scenario tests by role (guest, customer, vendor, admin) and by application tab.
- Prompt-injection, cross-tenant access, replay, duplicate-action and unauthorized-write tests.
- Latency, token-cost, fallback and quality monitoring.
- Feature flags and staged rollout with rollback.

## Current limitations to resolve before enabling mutations

- The existing assistant uses a central Gemini call and product-level playbooks. The specialist registry currently selects a profile but does not yet run independent model/tool loops.
- Existing domain data retrieval is uneven across product areas and must be expanded only through owner-scoped queries and RLS-safe services.
- The existing Edge Function currently returns no general-purpose structured action plan from the main chat route. Typed tool execution and confirmation UX must be designed before adding new mutation capabilities.
- The owned CloudFront AI service is outside this repository and must be inspected separately before changing or retiring it.
- This branch has not yet been deployed to Supabase or the app hosting environment.

## Verification checklist

- [ ] Run Deno tests for the specialist router.
- [ ] Run app unit tests and TypeScript checks.
- [ ] Review all AI endpoint auth and CORS settings.
- [ ] Verify RLS and tenant ownership for each grounding query.
- [ ] Verify no mutation can run from a model response alone.
- [ ] Test existing assistant flows on web, iOS and Android.
