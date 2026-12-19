# SHErpa tool registry

Typed tools live in `lib/ai/tools.ts`. Execution lives in `lib/ai/execute.ts`.
Every write needs a signed-in session and an explicit confirmation. Client
user/shop IDs are ignored; the engine reads the session and owned shop.

Legend: **U** understand · **E** execute after confirm · **C** confirmation · **X** unsupported this pass

| Tool | API | Mode | Risk |
|---|---|---|---|
| `shop.check_name` | `checkShopNameAvailability` | U | low |
| `shop.draft` | `draftShopWithAi` | U | low |
| `shop.create` | `createShop` / `seller_create_shop_with_points` | E+C | high |
| `product.draft_from_text` | user text only; no invented fabric/weight/certs | U | low |
| `product.draft_from_image` | `draftListingFromImage` | U | low |
| `product.save_draft` | `listingPublishOrchestrator.publishListing(..., { publishImmediately: false })` | E+C | high |
| `cart.add` | `addListingToCart` via cart identity | E+C | medium |
| `cart.open` | navigate `/cart` | U | low |
| `wishlist.add` | `addWishlistItem` | E+C | medium |
| `support.ticket.create` | `createSupportTicket` | E+C | medium |
| `search.listings` | `searchListingsPage` | U | low |
| `order.lookup` | `fetchCustomerOrderHistory` in `commerce/lib/buyer-account.ts` | U | medium |
| `shop.health` | `getMyShop` + `getShopDashboard` | U | medium |
| `meeting.draft` | `draftMeetingWithAi` | U | low |
| `post.draft` | `draftPostWithAi` | U | low |
| payments, KYC, refunds, payouts, publish, send message, delete | existing secure screens | X | blocked |

Silent publish, auto-run cart writes, and admin tools for non-staff stay blocked.
