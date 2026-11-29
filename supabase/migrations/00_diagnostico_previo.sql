-- ==============================================================================
-- DeereMax · DIAGNÓSTICO PREVIO (SOLO LECTURA)
-- Ejecuta este script ANTES de 20261129_seguridad_integral.sql en el SQL Editor
-- de Supabase. No modifica nada: solo consulta el estado actual.
-- ==============================================================================

-- 1) Usuarios de Auth y su perfil/rol actual en la tabla perfiles_usuario.
--    Verifica que Olman, Ervin y Juan Carlos aparezcan y con qué rol quedarán.
select
  u.id,
  u.email,
  u.last_sign_in_at,
  p.rol      as rol_actual_en_bd,
  p.estado   as estado_actual,
  case
    when lower(u.email) like '%olman%' then 'Super Admin'
    when lower(u.email) like '%juancarlos%' or lower(u.email) like '%jcmunoz%' then 'Supervisor'
    when lower(u.email) like '%ervin%' then 'Operador'
    else '(sin cambio)'
  end as rol_que_asignara_la_migracion
from auth.users u
left join public.perfiles_usuario p on p.id = u.id
order by u.created_at;

-- 2) Estado de RLS por tabla (rowsecurity = true significa RLS activado).
select c.relname as tabla, c.relrowsecurity as rls_activado, c.relforcerowsecurity as rls_forzado
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('productores','reportes','detalle_reporte','perfiles_usuario',
                    'auditoria_eventos','notificaciones','webauthn_credentials')
order by 1;

-- 3) Políticas RLS existentes (revisa roles = {public} o {anon} y USING true).
select tablename, policyname, cmd, roles, qual as using_expr, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4) Privilegios del rol anon sobre las tablas.
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as privilegios_anon
from information_schema.role_table_grants
where grantee = 'anon' and table_schema = 'public'
group by table_name
order by table_name;

-- 5) Duplicados que impedirían crear índices únicos (debe devolver 0 filas).
select 'reportes' as tabla, productor_id::text as clave, anio, semana, count(*)
from public.reportes group by productor_id, anio, semana having count(*) > 1
union all
select 'detalle_reporte', reporte_id::text, null, null, count(*)
from public.detalle_reporte group by reporte_id, fecha having count(*) > 1;

-- 6) Políticas de Storage del bucket avatars.
select policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'storage' and tablename = 'objects';
