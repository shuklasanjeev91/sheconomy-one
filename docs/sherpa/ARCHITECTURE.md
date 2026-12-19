# SHErpa architecture

SHErpa is one assistant across web, Android, and iOS. This repo owns the UI,
client routing, confirmation-gated action engine, and Supabase fallback. The live
model host is an existing CloudFront service; its Python source is not in this
repository.

## Surfaces

| Layer | Path |
|---|---|
| FAB / sheet | `components/ai/AiAssistFab.tsx`, `components/ai/AiAssistSheet.tsx` |
| Provider | `providers/AiAssistProvider.tsx`, `providers/ai-assist-context.tsx` |
| Client | `lib/ai/client.ts`, `lib/ai/owned-service.ts` |
| Orchestrator | `lib/ai/orchestrator.ts`, `lib/ai/agents.ts` |
| Action engine | `lib/ai/tools.ts`, `lib/ai/policy.ts`, `lib/ai/workflows.ts`, `lib/ai/planner.ts`, `lib/ai/execute.ts` |
| Owned host | `https://d314vqsvc8rb4h.cloudfront.net` (`/v1/assist`, `/v1/rank`, `/health`) |
| Edge fallback | `supabase/functions/ai-assist/index.ts` |

## Request flow

```mermaid
flowchart TD
  user[User_text_voice]
  ui[AiAssistSheet]
  orch[Orchestrator_A01_A40]
  plan[Planner]
  preview[Preview_and_confirmation]
  tools[Typed_tool_registry]
  apis[Existing_shop_listing_cart_APIs]
  verify[Verify_persisted_result]
  host[Owned_/v1/assist]
  user --> ui --> orch --> host
  ui --> plan --> preview --> tools --> apis --> verify --> ui
```

Chat replies still go through `/v1/assist`. Writes never execute from the model
payload alone. The TypeScript engine plans a workflow, shows a preview, waits
for confirmation, then calls the same services the screens already use.

## Compatibility

- Keep one conversation. Specialist labels are display-only.
- Send `sherpa_agent` as the legacy family (`shopping`, `vendor_support`, …) so
  the current host and edge function stay compatible.
- Send `sherpa_specialist` (`A01`–`A40`) for the new map.
- If the engine or host is down, the sheet still shows a friendly retry and Help
  link. It must not blank the app.

## Environments

Local `.env` stays on developer Supabase `gltdpaejvweihkpvfozd`. Workflow tables
for this pass are applied on that project only. Staging, production, and AWS
deploys are out of scope.
