-- Anticipatory Soul V3: atomic processing, mission learning, experiments,
-- governance, contact policy ledger, and scheduler observability.

alter table public.messenger_engagement_state
  add column if not exists processing_token uuid,
  add column if not exists processing_until timestamptz,
  add column if not exists next_evaluation_at timestamptz,
  add column if not exists soul_score jsonb,
  add column if not exists soul_strategy text,
  add column if not exists soul_last_decision text,
  add column if not exists soul_last_evaluated_at timestamptz,
  add column if not exists do_not_nudge boolean not null default false;

create index if not exists idx_soul_due_candidates
  on public.messenger_engagement_state (page_id, last_read_at, next_evaluation_at)
  where conversation_status = 'seen_waiting' and do_not_nudge = false;

create index if not exists idx_soul_processing_lease
  on public.messenger_engagement_state (processing_until)
  where processing_token is not null;

create table if not exists public.soul_strategy_outcomes (
  id uuid primary key default gen_random_uuid(),
  page_id text not null,
  user_sender_id text not null,
  mission_key text not null default 'general',
  blocker_key text not null default 'unknown',
  strategy_key text not null,
  score jsonb not null default '{}'::jsonb,
  experiment_arm text,
  message_id text,
  status text not null default 'selected'
    check (status in ('selected','sent','replied','completed','negative','expired','failed','escalated')),
  selected_at timestamptz not null default now(),
  sent_at timestamptz,
  replied_at timestamptz,
  completed_at timestamptz,
  negative_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_soul_outcomes_learning
  on public.soul_strategy_outcomes (page_id, mission_key, blocker_key, strategy_key, created_at desc);
create index if not exists idx_soul_outcomes_pending_reply
  on public.soul_strategy_outcomes (page_id, user_sender_id, sent_at desc)
  where status = 'sent';

alter table public.soul_strategy_outcomes enable row level security;
drop policy if exists "Owners view soul outcomes" on public.soul_strategy_outcomes;
create policy "Owners view soul outcomes" on public.soul_strategy_outcomes
  for select to authenticated
  using (exists (
    select 1 from public.facebook_pages fp
    where fp.page_id = soul_strategy_outcomes.page_id
      and fp.user_id = (select auth.uid())
  ));
drop policy if exists "Service manages soul outcomes" on public.soul_strategy_outcomes;
create policy "Service manages soul outcomes" on public.soul_strategy_outcomes
  for all to service_role using (true) with check (true);

create table if not exists public.proactive_contact_ledger (
  id uuid primary key default gen_random_uuid(),
  page_id text not null,
  user_sender_id text not null,
  protocol_type text not null,
  contact_kind text not null default 'message',
  message_id text,
  contacted_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists idx_contact_ledger_budget
  on public.proactive_contact_ledger (page_id, user_sender_id, contacted_at desc);
alter table public.proactive_contact_ledger enable row level security;
drop policy if exists "Owners view proactive contacts" on public.proactive_contact_ledger;
create policy "Owners view proactive contacts" on public.proactive_contact_ledger
  for select to authenticated
  using (exists (
    select 1 from public.facebook_pages fp
    where fp.page_id = proactive_contact_ledger.page_id
      and fp.user_id = (select auth.uid())
  ));
drop policy if exists "Service manages proactive contacts" on public.proactive_contact_ledger;
create policy "Service manages proactive contacts" on public.proactive_contact_ledger
  for all to service_role using (true) with check (true);

create table if not exists public.soul_run_heartbeats (
  id uuid primary key default gen_random_uuid(),
  invocation_id uuid not null unique,
  source text not null default 'cloudflare-cron',
  status text not null default 'running'
    check (status in ('running','completed','failed')),
  pages integer not null default 0,
  candidates integer not null default 0,
  sent integer not null default 0,
  escalated integer not null default 0,
  blocked integer not null default 0,
  errors integer not null default 0,
  duration_ms integer,
  error_summary text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists idx_soul_heartbeats_started
  on public.soul_run_heartbeats (started_at desc);
alter table public.soul_run_heartbeats enable row level security;
drop policy if exists "Service manages soul heartbeats" on public.soul_run_heartbeats;
create policy "Service manages soul heartbeats" on public.soul_run_heartbeats
  for all to service_role using (true) with check (true);

create or replace function public.claim_anticipatory_soul_candidates(
  p_page_id text,
  p_wait_hours double precision,
  p_max_followups integer,
  p_limit integer default 25,
  p_lease_minutes integer default 10
)
returns setof public.messenger_engagement_state
language sql
security definer
set search_path = ''
as $$
  with due as (
    select s.id
    from public.messenger_engagement_state s
    where s.page_id = p_page_id
      and s.conversation_status = 'seen_waiting'
      and s.do_not_nudge = false
      and s.last_read_at < now() - make_interval(secs => greatest(p_wait_hours, 0.016) * 3600)
      and s.follow_up_count < greatest(p_max_followups, 0)
      and (s.next_evaluation_at is null or s.next_evaluation_at <= now())
      and (s.processing_until is null or s.processing_until < now())
    order by s.last_read_at asc
    for update skip locked
    limit least(greatest(p_limit, 1), 100)
  )
  update public.messenger_engagement_state s
  set processing_token = gen_random_uuid(),
      processing_until = now() + make_interval(mins => least(greatest(p_lease_minutes, 1), 30)),
      updated_at = now()
  from due
  where s.id = due.id
  returning s.*;
$$;

revoke all on function public.claim_anticipatory_soul_candidates(text,double precision,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.claim_anticipatory_soul_candidates(text,double precision,integer,integer,integer) to service_role;

create or replace function public.release_anticipatory_soul_claim(
  p_id uuid,
  p_token uuid,
  p_next_evaluation_at timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messenger_engagement_state
  set processing_token = null,
      processing_until = null,
      next_evaluation_at = p_next_evaluation_at,
      updated_at = now()
  where id = p_id and processing_token = p_token;
  return found;
end;
$$;
revoke all on function public.release_anticipatory_soul_claim(uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.release_anticipatory_soul_claim(uuid,uuid,timestamptz) to service_role;
