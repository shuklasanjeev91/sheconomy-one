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


## Verified AWS and Supabase deployment (2026-12-16)

The existing AWS source bundle was located in S3 and inspected. There is no need to create or assume a separate SHErpa repository.

- CloudFront distribution `d314vqsvc8rb4h.cloudfront.net` (distribution `EJHDDR93ERIQL`) forwards to the Elastic Beanstalk environment `sherpa-live`.
- Elastic Beanstalk application: `sherpa`; live environment status was `Ready` / `Green`; deployed application version was `v49`.
- Runtime: Python 3.12 on Amazon Linux 2023. The source bundle contains the `sheconomy_ai` package.
- The backend exposes the existing `/v1/assist` and `/v1/rank` contracts used by the app.
- The source includes intent/product routing, customer-vs-seller support routing, tab playbooks, listing/document retrieval, commerce ranking, suggestion ranking, catalog synchronization, and Supabase data loaders.
- Model configuration in the deployed environment uses Gemini for selected generation/vision paths and local Ollama configured with `qwen2.5:7b`; the embedding configuration is `BAAI/bge-small-en-v1.5` with a local SQLite index. This is a single Python service with internal routing and rankers, not multiple independently deployed Bedrock Agents.
- The Supabase `sheconomy_db` project is active in `ap-south-1`. Its deployed `ai-assist` Edge Function is active at version 91 and is a separate AI/fallback path.
- Existing Supabase tables include `ai_sessions`, `ai_messages`, `conversation_context`, `support_knowledge_base`, `chat_routing_rules`, `ai_learning_data`, and `ai_analytics`. Reuse these where their semantics and RLS policies are suitable; do not create a parallel memory or orchestration schema by default.

## Updated implementation sequence

1. Extend the existing Python `sheconomy_ai` service in place. Keep the CloudFront URL and existing API request/response contracts backward-compatible.
2. Refactor internal intent routing into typed specialist dispatch for Commerce/Shopping, Orders/Returns, Seller Operations/Growth, Community, Chat, Class, Co-Work, and Account/Safety. Specialists share one conversation and one policy layer; they are modules within the current service, not new infrastructure stacks.
3. Give each specialist narrow, typed tools backed by existing Supabase data loaders/RPCs and the member's verified JWT. Keep service-role operations confined to explicit trusted background jobs such as catalog synchronization.
4. Add conversation-aware context, tool-result grounding, response citations/deep links, bounded retries, feedback capture and human escalation while preserving existing actions.
5. Add integration tests for member/role isolation, RLS, prompt injection, data minimization, idempotency and confirmation replay. Deploy a new Elastic Beanstalk application version only after tests and a rollback plan are ready.

## Deployment security findings to address before expanding tool access

The read-only AWS configuration inspection surfaced items requiring a focused security review:
- The Elastic Beanstalk SSH source restriction is `0.0.0.0/0`; restrict SSH to a controlled administrative source or remove direct SSH access in favor of managed access.
- The service CORS configuration currently permits `*`; restrict browser origins to the actual SHEconomy web origins where browser access is required.
- A Gemini provider key is stored as an Elastic Beanstalk environment setting. Move provider secrets to AWS Secrets Manager or Systems Manager Parameter Store with least-privilege instance access and rotation.
- The environment is configured with one minimum and one maximum instance. Review availability and capacity before enabling more specialist/tool workloads.
- Supabase security checks reported critical findings including tables in the exposed public schema without RLS, policies on tables where RLS is disabled, and a view flagged for possible exposure of `auth.users`. These findings need table-by-table ownership/policy review before SHErpa is granted additional data access. Do not mass-enable RLS without verifying intended public access and application behavior.

These are audit findings, not changes made by this PR. No AWS configuration, S3 object, Elastic Beanstalk environment, Supabase schema, or deployed Edge Function was modified by the audit.
