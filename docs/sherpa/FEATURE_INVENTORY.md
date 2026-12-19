# SHErpa feature inventory

Coverage for the current pass. Paths are the real implementations.

| Area | Understand | Execute | Confirm | Unsupported |
|---|---|---|---|---|
| Chat Q&A `/v1/assist` | yes `lib/ai/client.ts` | n/a | n/a | streaming |
| Human handoff | yes `wantsHumanHandoff` | deep-link `/help` | n/a | live agent takeover |
| Shop name check | yes `checkShopNameAvailability` | n/a | n/a | |
| Shop draft | yes `draftShopWithAi` | preview card | n/a | |
| Shop create | yes A10 | `createShop` | required | GST upload / KYC |
| Listing draft text/image | yes | preview card | n/a | inventing materials |
| Listing save draft | yes A12 | `publishListing` draft | required | silent publish |
| Cart add | yes | `addListingToCart` | required | autoExecute writes |
| Wishlist | yes | `addWishlistItem` | required | |
| Support ticket | yes | `createSupportTicket` | required | |
| Order lookup | yes buyer history | n/a | n/a | refund issue |
| Shop health | yes dashboard | n/a | n/a | |
| Search | yes `searchListingsPage` | n/a | n/a | |
| Post / meeting drafts | yes | existing composers | user confirms on screen | send without confirm |
| Payments / checkout pay | understand | | | deep-link only |
| Payouts, refunds, KYC | understand | | | secure vendor/admin UI |
| Admin A39 | hidden | | | non-staff |
| Voice output, documents, automations | | | | later phase |

## Persistence already in use

`ai_sessions`, `ai_messages`, `conversation_context`, `support_knowledge_base`,
`ai_analytics`, `support_tickets`.

New owner-scoped tables: `sherpa_workflows`, `sherpa_workflow_steps`,
`sherpa_action_requests`, `sherpa_action_approvals`, `sherpa_action_results`,
`sherpa_action_audit`, `sherpa_idempotency_keys`.
