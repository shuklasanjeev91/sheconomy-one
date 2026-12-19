# SHErpa workflows

State machine in `lib/ai/workflows.ts`:

`CREATED → PLANNING → WAITING_FOR_INPUT → VALIDATING → WAITING_FOR_APPROVAL → APPROVED → EXECUTING → VERIFYING → COMPLETED`

Terminal / recovery: `FAILED`, `PARTIALLY_COMPLETED`, `CANCELLED`.

Flagship path: Shop Builder (`A10`). Signed-in workflows persist in
`sherpa_workflows`. Reopening SHErpa resumes `WAITING_FOR_APPROVAL` or
`WAITING_FOR_INPUT`.

Approvals expire. A used approval cannot be replayed. `shop.create` is
idempotent per signed-in user and normalized shop name.
