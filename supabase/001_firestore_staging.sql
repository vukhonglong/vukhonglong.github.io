-- VKL: safe Firestore-to-Supabase staging layer
-- Run this in Supabase SQL Editor. It does NOT modify Firebase or the live website.
-- Preserve Firestore documents as JSONB first; normalize only after data reconciliation.

create table if not exists public.vkl_firestore_documents (
  collection_name text not null,
  document_id text not null,
  document_data jsonb not null,
  source_updated_at timestamptz,
  imported_at timestamptz not null default now(),
  primary key (collection_name, document_id),
  constraint vkl_collection_name_not_empty check (length(trim(collection_name)) > 0),
  constraint vkl_document_id_not_empty check (length(trim(document_id)) > 0),
  constraint vkl_document_data_object check (jsonb_typeof(document_data) = 'object')
);

create index if not exists vkl_firestore_documents_collection_idx
  on public.vkl_firestore_documents (collection_name);

create table if not exists public.vkl_migration_runs (
  id bigint generated always as identity primary key,
  source_name text not null default 'firebase_firestore',
  status text not null default 'started'
    check (status in ('started', 'completed', 'failed', 'verified')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  notes text
);

-- No browser/client policies are intentionally created yet.
-- Only trusted server-side operations using the Supabase service role may access these tables.
alter table public.vkl_firestore_documents enable row level security;
alter table public.vkl_migration_runs enable row level security;

comment on table public.vkl_firestore_documents is
  'Temporary lossless JSONB staging copy of VKL Firestore documents; keep until migration is verified.';
comment on table public.vkl_migration_runs is
  'Audit log for controlled VKL data migration batches.';
