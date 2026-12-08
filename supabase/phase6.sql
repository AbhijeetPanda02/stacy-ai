-- Stacy Phase 6: search memories by meaning (pgvector + Gemini embeddings).
create extension if not exists vector with schema extensions;
alter table public.memories add column if not exists embedding extensions.vector(768);

create or replace function public.match_memories(query_embedding extensions.vector(768), match_count int default 8)
returns table (fact text, person text, similarity float)
language sql stable
set search_path = public, extensions
as $$
  select m.fact, coalesce(p.called, p.name), 1 - (m.embedding <=> query_embedding)
  from public.memories m left join public.people p on p.id = m.person_id
  where m.embedding is not null
  order by m.embedding <=> query_embedding
  limit least(match_count, 20);
$$;
revoke execute on function public.match_memories from public, anon, authenticated;
grant execute on function public.match_memories to service_role;
notify pgrst, 'reload schema';
