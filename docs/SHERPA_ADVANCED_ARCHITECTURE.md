# SHErpa — advanced AWS-first architecture

## Existing production integration

The SHEconomy app already integrates the AWS-hosted SHErpa service through CloudFront:
- Base URL is configured by `EXPO_PUBLIC_AI_SERVICE_URL`, with the existing CloudFront endpoint as fallback.
- Chat, suggestions and other supported AI actions are sent to `POST /v1/assist`.
- Ranking/recommendations are sent to `POST /v1/rank`.
- The app obtains the current Supabase access token and forwards it as a Bearer token.
- The client already maps active application routes to product and page context.
- Supabase Edge Function `ai-assist` remains a separate fallback/specialized path for some features.

The AWS implementation itself is not part of this mobile/web repository. Its internal model, prompt, tools, data access and deployment cannot be verified from this codebase alone.

## Target architecture

Keep one SHErpa identity and conversation experience in the SHEconomy app. Use the existing AWS service as the orchestration and inference layer, and Supabase as the source of truth for identity, permissions and product data.

1. App context: route, tab, page, locale, timezone, entity IDs and current user intent.
2. AWS API gateway/service: authenticate the Supabase JWT, validate claims and request shape, apply rate limits and correlation IDs.
3. SHErpa orchestrator: intent classification, policy evaluation, agent selection, tool routing, shared conversation state and human escalation.
4. Specialist agents: customer support, shopping, order/returns, vendor operations, vendor growth, community, messaging, learning, Co-Work and account/safety.
5. Domain tools: call narrow authenticated Supabase RPCs/Edge Functions or existing application APIs. Never let an LLM query arbitrary tables or bypass RLS.
6. Supabase: user identity, RLS, business records, conversation history (where already used), audit trail and consent/confirmation state.

## Specialist responsibilities

- Customer support: help center, order explanations and issue triage.
- Shopping advisor: live listing discovery, comparison and recommendations.
- Orders and returns: member-owned order state, payment and return-policy guidance.
- Vendor operations: owned shop, listings, stock, fulfilment and seller workflows.
- Vendor growth: seller analytics, listing quality and campaign recommendations.
- Community: feed, people, groups, jobs, events and networking.
- Messaging: participating conversations, suggested replies and chat assistance.
- Learning: classes, lessons and enrolment guidance.
- Co-Work: meeting preparation, scheduling drafts and collaboration support.
- Account and safety: profile, settings, onboarding, privacy and escalation.

## Mandatory security and action rules

- Verify Supabase JWTs server-side at the AWS boundary; never trust user IDs supplied in request JSON.
- Check ownership and role inside every Supabase RPC/Edge Function. Prompt instructions are not authorization.
- Use user-scoped access/RLS by default. Keep service-role keys and model/provider secrets server-side.
- Give each specialist a minimal tool allowlist and schema. Do not expose arbitrary SQL, unrestricted HTTP, or generic Supabase admin clients to the model.
- Treat user content and retrieved data as untrusted prompt-injection sources.
- Read-only actions may be offered directly. Every consequential write requires a clear preview and explicit user confirmation, followed by server-side authorization and idempotency.
- Audit tool calls with user, agent, action, target, confirmation, outcome and correlation ID; redact sensitive values.
- Escalate refunds/disputes, account security, safety reports and uncertain permissions to human support.

## Delivery plan

### A. Audit the AWS service before changing it
Obtain the AWS service source repository or service package, its OpenAPI/routes, agent configuration, current model/provider setup, deployment method and CloudWatch/observability design. Map every existing action to its owning specialist and Supabase data dependency.

### B. Introduce orchestration without breaking existing contracts
Add an orchestrator behind the existing `/v1/assist` API. Preserve request/response compatibility for current clients. Add specialist routing, typed tool registry, policy checks, bounded retries and human handoff.

### C. Expand tab-wise capabilities
Use the existing route context in the app. Add only missing context fields and specialist tools. Build tab-specific suggestions, grounded answers, action previews and feedback loops.

### D. Test and release safely
Add unit, integration, role/tenant isolation, prompt-injection, duplicate-write, confirmation replay and end-to-end tests. Roll out with feature flags and CloudWatch metrics; preserve rollback to the current AWS agent.

## Scope of this repository change

This repository change only prevents model-suggested UI actions from being auto-executed. It intentionally does not add a second orchestration engine to Supabase. Full multi-agent implementation must happen in the AWS service repository after its internals have been reviewed.
