-- MascotasNube: tabla, bucket y políticas RLS
drop policy if exists "subir fotos de mascotas a mi carpeta" on storage.objects;
drop policy if exists "borrar fotos de mascotas de mi carpeta" on storage.objects;
drop table if exists public.mascotas cascade;

create table public.mascotas (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null,
  especie    text not null,
  ruta       text not null,
  tipo       text,
  created_at timestamptz not null default now()
);

alter table public.mascotas enable row level security;

create policy "ver mis mascotas"
  on public.mascotas for select to authenticated
  using (auth.uid() = user_id);

create policy "registrar mis mascotas"
  on public.mascotas for insert to authenticated
  with check (auth.uid() = user_id);

create policy "borrar mis mascotas"
  on public.mascotas for delete to authenticated
  using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mascotas', 'mascotas', true, 2097152,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "subir fotos de mascotas a mi carpeta"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'mascotas' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "borrar fotos de mascotas de mi carpeta"
  on storage.objects for delete to authenticated
  using (bucket_id = 'mascotas' and (storage.foldername(name))[1] = auth.uid()::text);
