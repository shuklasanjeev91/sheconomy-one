# SHErpa security

- Never trust client-supplied user IDs or shop IDs. Resolve `auth.getUser()` and
  `getMyShop()`.
- Private tools require a session. Guests can still chat and search.
- Writes need a fresh, unused approval owned by the same user.
- Hide A39 admin tools from non-staff (`canAccessStaffConsole`).
- No service-role key in the client.
- Payments, KYC, refunds, payouts, publish, and account deletion stay on the
  existing secure screens.
- Listing drafts must not invent fabric, weight, or certifications.
- Workflow tables are owner-only RLS. Do not enable RLS on unrelated tables in
  this pass.
