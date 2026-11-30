-- ==============================================================================
-- DeereMax · MIGRACIÓN 2026-11-29 · ENDURECIMIENTO INTEGRAL DE SEGURIDAD
-- ==============================================================================
-- Qué corrige (ver docs/INFORME_AUDITORIA_2026-11.md):
--   C1  productores / reportes / detalle_reporte eran legibles sin iniciar sesión.
--   C2  Cualquier usuario autenticado podía cambiar su propio rol a 'Super Admin'
--       (perfiles_usuario con UPDATE USING (true) / INSERT WITH CHECK (... or true)).
--   C3  auditoria_eventos aceptaba INSERT de anon y permitía suplantar usuario_id.
--   A1  Funciones SECURITY DEFINER sin search_path fijo.
--   A2  Bucket avatars: cualquier usuario podía borrar/reemplazar fotos de otros
--       y se permitía SVG.
--   A3  Usuarios nuevos (registro público) recibían rol 'Operador' por defecto.
--
-- Garantías:
--   * NO elimina tablas, filas, usuarios ni columnas.
--   * NO cambia contraseñas, correos ni identificadores.
--   * Es idempotente: puede ejecutarse más de una vez.
--   * Todo corre en una transacción: si algo falla, no se aplica nada.
--
-- Procedimiento:
--   1. Ejecuta 00_diagnostico_previo.sql y revisa la columna
--      rol_que_asignara_la_migracion.
--   2. Ejecuta este archivo completo en el SQL Editor (rol postgres).
--   3. Ejecuta supabase/tests/verificar_rls.sql y confirma todo en "OK".
-- ==============================================================================

begin;

-- ------------------------------------------------------------------------------
-- 1. Perfiles: columnas requeridas y normalización de roles
-- ------------------------------------------------------------------------------
create table if not exists public.perfiles_usuario (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text,
  email text,
  telefono text,
  cargo text,
  rol text,
  foto_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.perfiles_usuario add column if not exists rol text;
alter table public.perfiles_usuario add column if not exists estado text default 'activo';
alter table public.perfiles_usuario add column if not exists ultimo_acceso timestamptz;
alter table public.perfiles_usuario add column if not exists biometria_activa boolean default false;

-- Un perfil sin rol explícito ya NO recibe 'Operador' automáticamente.
alter table public.perfiles_usuario alter column rol set default 'Pendiente';

create or replace function public.dm_normalizar_rol(p_rol text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rol is null or btrim(p_rol) = '' then 'Pendiente'
    -- 'supervisor' contiene 'super': Supervisor se evalúa ANTES que Super Admin.
    when lower(p_rol) like '%supervis%' or lower(p_rol) like '%lectura%' or lower(p_rol) like '%auditor%' then 'Supervisor'
    when lower(p_rol) like '%super%admin%' or lower(p_rol) like '%admin%' or lower(p_rol) like '%propietario%' then 'Super Admin'
    when lower(p_rol) like '%operador%' or lower(p_rol) like '%operac%' then 'Operador'
    else 'Pendiente'
  end;
$$;

-- Asegura que los tres usuarios principales tengan el rol que la aplicación
-- ya les asignaba (antes se calculaba en el navegador a partir del correo).
-- Solo afecta cuentas existentes en auth.users. No crea ni modifica cuentas.
insert into public.perfiles_usuario (id, email, nombre, rol, estado)
select
  u.id,
  u.email,
  coalesce(nullif(u.raw_user_meta_data ->> 'nombre', ''), split_part(u.email, '@', 1)),
  case
    when lower(u.email) like '%olman%' then 'Super Admin'
    when lower(u.email) like '%juancarlos%' or lower(u.email) like '%jcmunoz%' then 'Supervisor'
    when lower(u.email) like '%ervin%' then 'Operador'
  end,
  'activo'
from auth.users u
where lower(u.email) like '%olman%'
   or lower(u.email) like '%juancarlos%'
   or lower(u.email) like '%jcmunoz%'
   or lower(u.email) like '%ervin%'
on conflict (id) do update
  set rol = excluded.rol,
      email = coalesce(public.perfiles_usuario.email, excluded.email),
      estado = coalesce(nullif(public.perfiles_usuario.estado, ''), 'activo');

-- Normaliza valores históricos ('Administrador', 'Operaciones', null...).
update public.perfiles_usuario
set rol = public.dm_normalizar_rol(rol)
where rol is distinct from public.dm_normalizar_rol(rol);

update public.perfiles_usuario set estado = 'activo' where estado is null or estado not in ('activo', 'inactivo');

alter table public.perfiles_usuario drop constraint if exists perfiles_usuario_rol_valido;
alter table public.perfiles_usuario add constraint perfiles_usuario_rol_valido
  check (rol in ('Super Admin', 'Operador', 'Supervisor', 'Pendiente'));

alter table public.perfiles_usuario drop constraint if exists perfiles_usuario_estado_valido;
alter table public.perfiles_usuario add constraint perfiles_usuario_estado_valido
  check (estado in ('activo', 'inactivo'));

-- ------------------------------------------------------------------------------
-- 2. Funciones de autorización (fuente única de verdad para RLS)
-- ------------------------------------------------------------------------------
create or replace function public.dm_rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol
  from public.perfiles_usuario p
  where p.id = auth.uid()
    and coalesce(p.estado, 'activo') = 'activo'
    and p.rol in ('Super Admin', 'Operador', 'Supervisor');
$$;

create or replace function public.dm_puede_leer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.dm_rol_actual() in ('Super Admin', 'Operador', 'Supervisor'), false);
$$;

create or replace function public.dm_puede_escribir()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.dm_rol_actual() in ('Super Admin', 'Operador'), false);
$$;

create or replace function public.dm_es_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.dm_rol_actual() = 'Super Admin', false);
$$;

-- Compatibilidad: funciones antiguas (sin search_path) ahora delegan en las nuevas
-- y solo responden por el usuario autenticado (antes permitían consultar a otros).
create or replace function public.obtener_rol_usuario(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_user_id = auth.uid() then coalesce(public.dm_rol_actual(), 'Pendiente') else null end;
$$;

create or replace function public.puede_escribir(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id = auth.uid() and public.dm_puede_escribir();
$$;

create or replace function public.es_super_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id = auth.uid() and public.dm_es_super_admin();
$$;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'set_updated_at') then
    alter function public.set_updated_at() set search_path = '';
  end if;
end $$;

revoke all on function public.dm_rol_actual() from public, anon;
revoke all on function public.dm_puede_leer() from public, anon;
revoke all on function public.dm_puede_escribir() from public, anon;
revoke all on function public.dm_es_super_admin() from public, anon;
revoke all on function public.obtener_rol_usuario(uuid) from public, anon;
revoke all on function public.puede_escribir(uuid) from public, anon;
revoke all on function public.es_super_admin(uuid) from public, anon;
grant execute on function public.dm_rol_actual() to authenticated;
grant execute on function public.dm_puede_leer() to authenticated;
grant execute on function public.dm_puede_escribir() to authenticated;
grant execute on function public.dm_es_super_admin() to authenticated;
grant execute on function public.obtener_rol_usuario(uuid) to authenticated;
grant execute on function public.puede_escribir(uuid) to authenticated;
grant execute on function public.es_super_admin(uuid) to authenticated;

-- ------------------------------------------------------------------------------
-- 3. Protección de campos privilegiados del perfil (anti escalada de privilegios)
-- ------------------------------------------------------------------------------
create or replace function public.dm_proteger_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admins_restantes integer;
begin
  -- Operaciones desde el SQL Editor / service_role (sin usuario JWT) no se restringen.
  if auth.uid() is null then
    return new;
  end if;

  if not public.dm_es_super_admin() then
    if tg_op = 'INSERT' then
      if new.id is distinct from auth.uid() then
        raise exception 'No autorizado para crear perfiles de otros usuarios' using errcode = '42501';
      end if;
      new.rol := 'Pendiente';
      new.estado := 'activo';
      new.email := coalesce(auth.jwt() ->> 'email', new.email);
    else
      new.id := old.id;
      new.rol := old.rol;
      new.estado := old.estado;
      new.email := old.email;
    end if;
  elsif tg_op = 'UPDATE'
        and old.rol = 'Super Admin'
        and (new.rol <> 'Super Admin' or new.estado = 'inactivo') then
    -- Evita dejar el sistema sin ningún Super Admin activo.
    select count(*) into v_admins_restantes
    from public.perfiles_usuario
    where rol = 'Super Admin' and coalesce(estado, 'activo') = 'activo' and id <> old.id;
    if v_admins_restantes = 0 then
      raise exception 'Debe existir al menos un Super Admin activo' using errcode = '42501';
    end if;
  end if;

  new.rol := public.dm_normalizar_rol(new.rol);
  return new;
end;
$$;

drop trigger if exists trg_dm_proteger_perfil on public.perfiles_usuario;
create trigger trg_dm_proteger_perfil
before insert or update on public.perfiles_usuario
for each row execute function public.dm_proteger_perfil();

-- ------------------------------------------------------------------------------
-- 4. Auditoría: identidad forzada en servidor e inmutabilidad
-- ------------------------------------------------------------------------------
create table if not exists public.auditoria_eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  accion text not null,
  descripcion text not null,
  modulo text not null,
  usuario_id uuid references auth.users(id) on delete set null,
  usuario_email text,
  usuario_nombre text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists auditoria_eventos_created_at_idx on public.auditoria_eventos (created_at desc);
create index if not exists auditoria_eventos_usuario_idx on public.auditoria_eventos (usuario_id, created_at desc);

create or replace function public.dm_auditoria_sellar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.usuario_id := auth.uid();
    new.usuario_email := auth.jwt() ->> 'email';
  end if;
  new.created_at := now();
  new.tipo := left(coalesce(new.tipo, 'system'), 40);
  new.accion := left(coalesce(new.accion, 'N/A'), 120);
  new.modulo := left(coalesce(new.modulo, 'General'), 80);
  new.descripcion := left(coalesce(new.descripcion, ''), 1000);
  new.usuario_nombre := left(new.usuario_nombre, 160);
  if new.metadata is not null and pg_column_size(new.metadata) > 8192 then
    new.metadata := jsonb_build_object('truncado', true);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_dm_auditoria_sellar on public.auditoria_eventos;
create trigger trg_dm_auditoria_sellar
before insert on public.auditoria_eventos
for each row execute function public.dm_auditoria_sellar();

-- ------------------------------------------------------------------------------
-- 5. Integridad de datos de producción (no destructivo)
-- ------------------------------------------------------------------------------
create index if not exists reportes_productor_semana_idx on public.reportes (productor_id, anio, semana);
create index if not exists reportes_fecha_inicio_idx on public.reportes (fecha_inicio desc);
create index if not exists detalle_reporte_reporte_fecha_idx on public.detalle_reporte (reporte_id, fecha);

do $$
begin
  if not exists (select 1 from public.reportes group by productor_id, anio, semana having count(*) > 1) then
    create unique index if not exists reportes_productor_anio_semana_uidx
      on public.reportes (productor_id, anio, semana);
  else
    raise notice 'AVISO: existen reportes duplicados por productor/semana. Índice único NO creado. Revisa el diagnóstico.';
  end if;

  if not exists (select 1 from public.detalle_reporte group by reporte_id, fecha having count(*) > 1) then
    create unique index if not exists detalle_reporte_reporte_fecha_uidx
      on public.detalle_reporte (reporte_id, fecha);
  else
    raise notice 'AVISO: existen días duplicados en detalle_reporte. Índice único NO creado.';
  end if;

  if not exists (select 1 from pg_constraint where conname = 'detalle_reporte_valores_no_negativos') then
    alter table public.detalle_reporte add constraint detalle_reporte_valores_no_negativos
      check (cestas_a >= 0 and cestas_h >= 0 and americana_4 >= 0 and americana_5 >= 0
             and americana_7 >= 0 and hindu_4 >= 0 and hindu_5 >= 0 and hindu_7 >= 0) not valid;
    begin
      alter table public.detalle_reporte validate constraint detalle_reporte_valores_no_negativos;
    exception when check_violation then
      raise notice 'AVISO: hay filas históricas con valores negativos; la restricción aplica solo a datos nuevos.';
    end;
  end if;
end $$;

-- ------------------------------------------------------------------------------
-- 6. Row Level Security: se eliminan TODAS las políticas previas de estas tablas
--    (incluidas las creadas desde el panel con acceso público) y se recrean.
--    Esto NO borra datos.
-- ------------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('productores', 'reportes', 'detalle_reporte', 'perfiles_usuario',
                        'auditoria_eventos', 'notificaciones', 'webauthn_credentials')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table public.productores enable row level security;
alter table public.reportes enable row level security;
alter table public.detalle_reporte enable row level security;
alter table public.perfiles_usuario enable row level security;
alter table public.auditoria_eventos enable row level security;

-- Defensa en profundidad: anon no tiene ningún privilegio sobre datos de negocio.
revoke all on table public.productores, public.reportes, public.detalle_reporte,
                    public.perfiles_usuario, public.auditoria_eventos from anon;
grant select, insert, update, delete on table public.productores, public.reportes,
                    public.detalle_reporte to authenticated;
grant select, insert, update on table public.perfiles_usuario to authenticated;
revoke delete on table public.perfiles_usuario from authenticated;
grant select, insert on table public.auditoria_eventos to authenticated;
revoke update, delete, truncate on table public.auditoria_eventos from authenticated;

-- productores: leen los 3 roles; crean/editan Super Admin y Operador; elimina solo Super Admin.
create policy dm_productores_select on public.productores
  for select to authenticated using (public.dm_puede_leer());
create policy dm_productores_insert on public.productores
  for insert to authenticated with check (public.dm_puede_escribir());
create policy dm_productores_update on public.productores
  for update to authenticated using (public.dm_puede_escribir()) with check (public.dm_puede_escribir());
create policy dm_productores_delete on public.productores
  for delete to authenticated using (public.dm_es_super_admin());

-- reportes y detalle: leen los 3 roles; Super Admin y Operador operan capturas
-- (incluida la eliminación de una semana, función operativa existente de Ervin).
create policy dm_reportes_select on public.reportes
  for select to authenticated using (public.dm_puede_leer());
create policy dm_reportes_insert on public.reportes
  for insert to authenticated with check (public.dm_puede_escribir());
create policy dm_reportes_update on public.reportes
  for update to authenticated using (public.dm_puede_escribir()) with check (public.dm_puede_escribir());
create policy dm_reportes_delete on public.reportes
  for delete to authenticated using (public.dm_puede_escribir());

create policy dm_detalle_select on public.detalle_reporte
  for select to authenticated using (public.dm_puede_leer());
create policy dm_detalle_insert on public.detalle_reporte
  for insert to authenticated with check (public.dm_puede_escribir());
create policy dm_detalle_update on public.detalle_reporte
  for update to authenticated using (public.dm_puede_escribir()) with check (public.dm_puede_escribir());
create policy dm_detalle_delete on public.detalle_reporte
  for delete to authenticated using (public.dm_puede_escribir());

-- perfiles: cada quien ve y edita su propio perfil (sin rol/estado); Super Admin todo. Sin DELETE.
create policy dm_perfiles_select on public.perfiles_usuario
  for select to authenticated using (id = auth.uid() or public.dm_es_super_admin());
create policy dm_perfiles_insert on public.perfiles_usuario
  for insert to authenticated with check (id = auth.uid() or public.dm_es_super_admin());
create policy dm_perfiles_update on public.perfiles_usuario
  for update to authenticated
  using (id = auth.uid() or public.dm_es_super_admin())
  with check (id = auth.uid() or public.dm_es_super_admin());

-- auditoría: inserción solo autenticada (identidad sellada por trigger);
-- lectura completa para Super Admin y Supervisor; cada usuario ve su propia actividad.
-- Sin UPDATE ni DELETE: los registros son inmutables desde la API.
create policy dm_auditoria_insert on public.auditoria_eventos
  for insert to authenticated with check (auth.uid() is not null);
create policy dm_auditoria_select on public.auditoria_eventos
  for select to authenticated
  using (usuario_id = auth.uid() or public.dm_rol_actual() in ('Super Admin', 'Supervisor'));

-- notificaciones (si existe la tabla)
do $$
begin
  if to_regclass('public.notificaciones') is not null then
    execute 'alter table public.notificaciones enable row level security';
    execute 'revoke all on table public.notificaciones from anon';
    execute 'revoke update on table public.notificaciones from authenticated';
    execute 'grant select, insert, delete on table public.notificaciones to authenticated';
    execute 'grant update (leida) on table public.notificaciones to authenticated';
    execute 'create policy dm_notif_select on public.notificaciones for select to authenticated
             using (user_id = auth.uid() or (user_id is null and public.dm_puede_leer()))';
    execute 'create policy dm_notif_update on public.notificaciones for update to authenticated
             using (user_id = auth.uid()) with check (user_id = auth.uid())';
    execute 'create policy dm_notif_insert on public.notificaciones for insert to authenticated
             with check (public.dm_es_super_admin())';
    execute 'create policy dm_notif_delete on public.notificaciones for delete to authenticated
             using (user_id = auth.uid() or public.dm_es_super_admin())';
  end if;
end $$;

-- webauthn_credentials: tabla heredada. La biometría ahora usa Passkeys nativos de
-- Supabase Auth (challenge validado en servidor). Se conserva la tabla sin borrar
-- datos, pero ya no admite nuevas inserciones desde el navegador.
do $$
begin
  if to_regclass('public.webauthn_credentials') is not null then
    execute 'alter table public.webauthn_credentials enable row level security';
    execute 'revoke all on table public.webauthn_credentials from anon';
    execute 'revoke insert, update on table public.webauthn_credentials from authenticated';
    execute 'create policy dm_webauthn_select on public.webauthn_credentials for select to authenticated
             using (user_id = auth.uid() or public.dm_es_super_admin())';
    execute 'create policy dm_webauthn_delete on public.webauthn_credentials for delete to authenticated
             using (user_id = auth.uid() or public.dm_es_super_admin())';
  end if;
end $$;

-- ------------------------------------------------------------------------------
-- 7. RPC del reporte general: search_path fijo, sin acceso anónimo, respeta RLS
-- ------------------------------------------------------------------------------
create or replace function public.reporte_general_semanal_productores(
  p_semana integer,
  p_anio integer
)
returns table (
  productor_id uuid,
  productor text,
  total_cestas_americanas_enviadas bigint,
  total_cestas_hindu_enviadas bigint,
  total_americanas_empacadas bigint,
  total_hindu_empacadas bigint,
  total_cestas_enviadas bigint,
  total_cajas_empacadas bigint,
  fecha_inicio date,
  fecha_fin date
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    r.productor_id,
    coalesce(p.nombre, 'SIN NOMBRE') as productor,
    coalesce(sum(d.cestas_a), 0)::bigint,
    coalesce(sum(d.cestas_h), 0)::bigint,
    coalesce(sum(d.americana_4 + d.americana_5 + d.americana_7), 0)::bigint,
    coalesce(sum(d.hindu_4 + d.hindu_5 + d.hindu_7), 0)::bigint,
    coalesce(sum(d.cestas_a + d.cestas_h), 0)::bigint,
    coalesce(sum(d.americana_4 + d.americana_5 + d.americana_7 + d.hindu_4 + d.hindu_5 + d.hindu_7), 0)::bigint,
    min(r.fecha_inicio),
    max(r.fecha_fin)
  from public.reportes r
  inner join public.productores p on p.id = r.productor_id
  left join public.detalle_reporte d on d.reporte_id = r.id
  where r.semana = p_semana
    and r.anio = p_anio
    and p_semana between 1 and 53
    and p_anio between 2000 and 2100
  group by r.productor_id, p.nombre
  order by p.nombre;
$$;

revoke all on function public.reporte_general_semanal_productores(integer, integer) from public, anon;
grant execute on function public.reporte_general_semanal_productores(integer, integer) to authenticated;

-- ------------------------------------------------------------------------------
-- 8. Storage: bucket avatars
--    Lectura pública (las fotos se muestran por URL), escritura restringida:
--      usuarios/<uid>/...   -> el propio usuario o Super Admin
--      productores/...      -> Super Admin u Operador
--    SVG deshabilitado (puede contener scripts).
-- ------------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'avatars';

drop policy if exists "Avatars acceso público de lectura" on storage.objects;
drop policy if exists "Avatars subida para usuarios autenticados" on storage.objects;
drop policy if exists "Avatars actualización para usuarios autenticados" on storage.objects;
drop policy if exists "Avatars eliminación para usuarios autenticados" on storage.objects;
drop policy if exists dm_avatars_select on storage.objects;
drop policy if exists dm_avatars_insert on storage.objects;
drop policy if exists dm_avatars_update on storage.objects;
drop policy if exists dm_avatars_delete on storage.objects;

create policy dm_avatars_select on storage.objects
  for select using (bucket_id = 'avatars');

create policy dm_avatars_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'avatars' and (
      ((storage.foldername(name))[1] = 'usuarios'
        and ((storage.foldername(name))[2] = auth.uid()::text or public.dm_es_super_admin()))
      or ((storage.foldername(name))[1] = 'productores' and public.dm_puede_escribir())
    )
  );

create policy dm_avatars_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars' and (
      ((storage.foldername(name))[1] = 'usuarios'
        and ((storage.foldername(name))[2] = auth.uid()::text or public.dm_es_super_admin()))
      or ((storage.foldername(name))[1] = 'productores' and public.dm_puede_escribir())
    )
  )
  with check (
    bucket_id = 'avatars' and (
      ((storage.foldername(name))[1] = 'usuarios'
        and ((storage.foldername(name))[2] = auth.uid()::text or public.dm_es_super_admin()))
      or ((storage.foldername(name))[1] = 'productores' and public.dm_puede_escribir())
    )
  );

create policy dm_avatars_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'avatars' and (
      ((storage.foldername(name))[1] = 'usuarios'
        and ((storage.foldername(name))[2] = auth.uid()::text or public.dm_es_super_admin()))
      or ((storage.foldername(name))[1] = 'productores' and public.dm_puede_escribir())
    )
  );

commit;

-- Resultado esperado: sin errores. Revisa los avisos (NOTICE) en la consola.
-- Luego ejecuta supabase/tests/verificar_rls.sql
