-- ═══════════════════════════════════════════════════════════════════════
-- Auto Learn (Pro+) — the self-improving brain loop.
-- The edge-mcp worker harvests new conversations + resolved Owner-Inbox
-- answers on a schedule, extracts evidence-grounded facts, auto-saves the
-- high-confidence lane and queues the rest for owner review.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Per-page Auto Learn configuration ─────────────────────────────────
create table if not exists public.auto_learn_settings (
    page_id text primary key,
    enabled boolean not null default false,
    -- 'review'    → everything lands in the review queue (paused until approved)
    -- 'autopilot' → high-confidence facts go live instantly; low stays in review
    mode text not null default 'review' check (mode in ('review', 'autopilot')),
    last_run_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ── Run history — powers the drawer timeline + live "learning" status ──
create table if not exists public.auto_learn_runs (
    id uuid primary key default gen_random_uuid(),
    page_id text not null,
    status text not null default 'running' check (status in ('running', 'completed', 'failed')),
    trigger text not null default 'cron' check (trigger in ('cron', 'manual', 'agent')),
    stats jsonb,
    entries_added integer not null default 0,
    entries_review integer not null default 0,
    entries_flagged integer not null default 0,
    error text,
    started_at timestamptz not null default now(),
    finished_at timestamptz
);

create index if not exists idx_auto_learn_runs_page_started
    on public.auto_learn_runs (page_id, started_at desc);

-- ── Review lane on the brain itself ────────────────────────────────────
-- needs_review = true → the card is NOT injected into the AI prompt until
-- the owner approves it. learn_note carries the evidence / flag reason.
alter table public.knowledge_base
    add column if not exists needs_review boolean not null default false;
alter table public.knowledge_base
    add column if not exists learn_note text;

-- ── RLS: page-owner access (same pattern as knowledge_scan_suggestions) ─
alter table public.auto_learn_settings enable row level security;
alter table public.auto_learn_runs enable row level security;

drop policy if exists owner_all_auto_learn_settings on public.auto_learn_settings;
create policy owner_all_auto_learn_settings on public.auto_learn_settings
    for all using (
        exists (
            select 1 from public.facebook_pages fp
            where fp.page_id = auto_learn_settings.page_id
              and fp.user_id = auth.uid()
        )
    );

drop policy if exists owner_all_auto_learn_runs on public.auto_learn_runs;
create policy owner_all_auto_learn_runs on public.auto_learn_runs
    for all using (
        exists (
            select 1 from public.facebook_pages fp
            where fp.page_id = auto_learn_runs.page_id
              and fp.user_id = auth.uid()
        )
    );

-- ── Realtime: runs stream live into the drawer while learning ──────────
alter publication supabase_realtime add table public.auto_learn_settings;
alter publication supabase_realtime add table public.auto_learn_runs;
