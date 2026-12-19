# SHErpa permissions

| Actor | Chat | Read own orders/shop | Create shop / save draft | Admin tools |
|---|---|---|---|---|
| Guest | yes | no | no | no |
| Member | yes | yes | yes after confirm | no |
| Vendor | yes | yes | yes after confirm | no |
| Staff (`A/S/L/F`) | yes | yes | yes after confirm | visible, still gated |

Shop create uses the signed-in user. Listing draft save uses `getMyShop()` for
that user, not a shop ID from the model or the client message.
