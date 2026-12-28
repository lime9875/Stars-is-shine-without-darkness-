-- 1) Sessions table
create table if not exists public.psychsec_sessions (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  alias text not null default 'مجهول',
  mode text not null default 'full',
  status text not null default 'in_progress',
  aggro int default 0,
  iq int default 0,
  motive int default 0,
  social int default 0,
  love int default 0,
  consistency int default 95,
  margin int default 0,
  answers_json jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  completed_at timestamptz
);

-- 2) Per-answer realtime table
create table if not exists public.psychsec_answers (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id text not null references public.psychsec_sessions(id) on delete cascade,
  question_index int not null,
  axis int default 0,
  question_text text,
  option_index int,
  option_text text,
  hesitation_ms int default 0,
  changes int default 0,
  rapid_flags int default 0,
  answered_at timestamptz default now(),
  unique (session_id, question_index)
);

-- 3) Enable RLS & Owner-Only policies
alter table public.psychsec_sessions enable row level security;
alter table public.psychsec_answers enable row level security;

drop policy if exists "allow_all_sessions" on public.psychsec_sessions;
drop policy if exists "allow_all_answers" on public.psychsec_answers;
drop policy if exists "owner_only_sessions" on public.psychsec_sessions;
drop policy if exists "owner_only_answers" on public.psychsec_answers;

create policy "owner_only_sessions"
  on public.psychsec_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "owner_only_answers"
  on public.psychsec_answers
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Ensure rapid_flags is always 0 on insert/update
create or replace function public.force_zero_rapid_flags()
returns trigger
language plpgsql
as $$
begin
  new.rapid_flags := 0;
  return new;
end;
$$;

drop trigger if exists trg_psychsec_answers_zero_flags on public.psychsec_answers;
create trigger trg_psychsec_answers_zero_flags
  before insert or update on public.psychsec_answers
  for each row
  execute function public.force_zero_rapid_flags();

-- Multi-AI telemetry & visit events table
create table if not exists public.ai_telemetry_events (
  id bigserial primary key,
  session_id text not null,
  event_type text not null,
  alias text default 'مجهول',
  path text default '/',
  referrer text default 'direct',
  timezone text default 'UTC',
  viewport text default '',
  rapid_flags int not null default 0 check (rapid_flags = 0),
  payload jsonb default '{}'::jsonb,
  ai_models jsonb default '[]'::jsonb,
  ai_summary text default '',
  created_at timestamptz default now()
);

alter table public.ai_telemetry_events enable row level security;

create or replace function public.force_zero_ai_flags()
returns trigger language plpgsql as $$
begin
  new.rapid_flags := 0;
  return new;
end;
$$;

drop trigger if exists trg_ai_telemetry_zero_flags on public.ai_telemetry_events;
create trigger trg_ai_telemetry_zero_flags
  before insert or update on public.ai_telemetry_events
  for each row execute function public.force_zero_ai_flags();


-- Zero-Knowledge Encrypted User Results Table (owner cannot read plaintext)
create table if not exists public.encrypted_user_results (
  id bigserial primary key,
  session_id text not null,
  user_id text not null,
  event_type text not null default 'answer_analysis',
  encrypted_blob jsonb not null, -- { alg: 'AES-GCM-256', iv: '...', ct: '...' }
  rapid_flags int not null default 0 check (rapid_flags = 0),
  created_at timestamptz default now()
);

alter table public.encrypted_user_results enable row level security;

drop policy if exists "e2ee_owner_only" on public.encrypted_user_results;
create policy "e2ee_owner_only"
  on public.encrypted_user_results
  for all
  using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);
