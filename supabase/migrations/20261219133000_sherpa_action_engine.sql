-- SHErpa confirmation-gated workflows. Owner-only. Developer apply first.

CREATE TABLE IF NOT EXISTS public.sherpa_workflows (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  session_id text,
  tool_name text NOT NULL,
  state text NOT NULL,
  preview jsonb,
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb,
  error text,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_workflow_steps (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES public.sherpa_workflows (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  step_name text NOT NULL,
  state text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_action_requests (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES public.sherpa_workflows (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  tool_name text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_action_approvals (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES public.sherpa_workflows (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  tool_name text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_action_results (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES public.sherpa_workflows (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  tool_name text NOT NULL,
  ok boolean NOT NULL DEFAULT false,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_action_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  workflow_id text,
  event text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sherpa_idempotency_keys (
  user_id uuid NOT NULL,
  tool_name text NOT NULL,
  idempotency_key text NOT NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tool_name, idempotency_key)
);

CREATE INDEX IF NOT EXISTS sherpa_workflows_user_state_idx
  ON public.sherpa_workflows (user_id, state, updated_at DESC);

ALTER TABLE public.sherpa_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_workflow_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_action_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_action_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_action_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_action_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sherpa_idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sherpa_workflows_own ON public.sherpa_workflows;
CREATE POLICY sherpa_workflows_own
  ON public.sherpa_workflows
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_workflow_steps_own ON public.sherpa_workflow_steps;
CREATE POLICY sherpa_workflow_steps_own
  ON public.sherpa_workflow_steps
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_action_requests_own ON public.sherpa_action_requests;
CREATE POLICY sherpa_action_requests_own
  ON public.sherpa_action_requests
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_action_approvals_own ON public.sherpa_action_approvals;
CREATE POLICY sherpa_action_approvals_own
  ON public.sherpa_action_approvals
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_action_results_own ON public.sherpa_action_results;
CREATE POLICY sherpa_action_results_own
  ON public.sherpa_action_results
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_action_audit_own ON public.sherpa_action_audit;
CREATE POLICY sherpa_action_audit_own
  ON public.sherpa_action_audit
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS sherpa_idempotency_keys_own ON public.sherpa_idempotency_keys;
CREATE POLICY sherpa_idempotency_keys_own
  ON public.sherpa_idempotency_keys
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_workflows TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_workflow_steps TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_action_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_action_approvals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_action_results TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_action_audit TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_idempotency_keys TO authenticated;
