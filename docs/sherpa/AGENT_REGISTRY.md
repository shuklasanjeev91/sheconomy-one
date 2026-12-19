# SHErpa agent registry

These are logical modules inside one SHErpa conversation, not 40 servers.
Routing lives in `lib/ai/agents.ts` and `lib/ai/orchestrator.ts`.

| ID | Agent | Product | Family sent to `/v1/assist` |
|---|---|---|---|
| A01 | Master Orchestrator | all | shopping |
| A02 | Customer Support | commerce, account | customer_support |
| A03 | Customer Recommendation | commerce | shopping |
| A04 | Shopping Agent | commerce | shopping |
| A05 | Cart & Checkout | commerce | customer_support |
| A06 | Order Agent | commerce | customer_support |
| A07 | Returns & Refunds | commerce | customer_support |
| A08 | Vendor Support | shop | vendor_support |
| A09 | Vendor Recommendation | shop | vendor_growth |
| A10 | Shop Builder | shop | vendor_support |
| A11 | Shop Designer | shop | vendor_support |
| A12 | Product Listing | shop | vendor_support |
| A13 | Catalog Management | shop | vendor_support |
| A14 | Inventory | shop | vendor_support |
| A15 | Pricing | shop | vendor_growth |
| A16 | Vendor Order Management | shop | vendor_support |
| A17 | Shipping | shop | vendor_support |
| A18 | Marketing | shop | vendor_growth |
| A19 | Promotions | shop | vendor_growth |
| A20 | SEO | shop | vendor_growth |
| A21 | Business Analytics | shop | vendor_growth |
| A22 | Finance & Payouts | shop | vendor_support |
| A23 | Community | community | community |
| A24 | Content Creator | community | community |
| A25 | Networking | community | community |
| A26 | Jobs & Career | community | community |
| A27 | Events | community | community |
| A28 | Chat | chat | chat_cowork |
| A29 | Translation | all | chat_cowork |
| A30 | Class | class | chat_cowork |
| A31 | AI Tutor | class | chat_cowork |
| A32 | Educator | class | chat_cowork |
| A33 | Co-Work | cowork | chat_cowork |
| A34 | Meeting | cowork | chat_cowork |
| A35 | Productivity | cowork | chat_cowork |
| A36 | Account | account | customer_support |
| A37 | Global Search | all | shopping |
| A38 | Trust & Safety | all | customer_support |
| A39 | Admin | account | customer_support |
| A40 | Workflow Automation | all | shopping |

A39 tools are hidden unless `profiles.role` is a staff role (`A`, `S`, `L`, `F`).
The UI never exposes a second assistant.
