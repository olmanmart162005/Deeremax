-- ==============================================================================
-- DeereMax · PRUEBA AUTOMATIZADA DE RLS Y PERMISOS POR ROL
-- Ejecutar en el SQL Editor de Supabase DESPUÉS de 20261129_seguridad_integral.sql
--
-- Suplanta a cada usuario (Super Admin, Operador, Supervisor) y a anon, intenta
-- lecturas y escrituras, y compara contra lo esperado. TODO se revierte:
--   * cada intento de escritura corre en un sub-bloque que se deshace;
--   * el script completo termina en ROLLBACK.
-- No se modifica ningún dato real. Cada escritura de prueba se deshace dentro de su
-- propio bloque, aunque el editor confirme instrucción por instrucción.
-- ==============================================================================

begin;

do $$
declare
  v_user record;
  v_prod uuid;
  v_rep uuid;
  v_det uuid;
  v_cnt bigint;
  v_rows integer;
  v_res text;
  v_rol_despues text;
  -- Los resultados se acumulan en memoria: no se puede escribir en la tabla
  -- temporal mientras se actúa como 'authenticated' o 'anon'.
  v_items jsonb := '[]'::jsonb;
begin
  -- Para la prueba de DELETE se prefiere un productor sin reportes (evita confundir
  -- una restricción de llave foránea con un permiso denegado). Se revierte siempre.
  select p.id into v_prod from public.productores p
  where not exists (select 1 from public.reportes r where r.productor_id = p.id)
  order by p.created_at limit 1;
  if v_prod is null then
    select id into v_prod from public.productores order by created_at limit 1;
  end if;
  select id into v_rep from public.reportes order by created_at limit 1;
  select id into v_det from public.detalle_reporte order by created_at limit 1;

  for v_user in
    select p.id, p.email, p.rol from public.perfiles_usuario p
    where p.rol in ('Super Admin', 'Operador', 'Supervisor') and coalesce(p.estado, 'activo') = 'activo'
    order by case p.rol when 'Super Admin' then 1 when 'Operador' then 2 else 3 end
  loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_user.id, 'role', 'authenticated', 'email', v_user.email)::text, true);
    execute 'set local role authenticated';

    -- LECTURA productores
    select count(*) into v_cnt from public.productores;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'SELECT productores', 'e', 'PERMITIDO',
      'o', case when v_cnt > 0 then 'PERMITIDO' else 'DENEGADO' end);

    -- LECTURA reportes
    select count(*) into v_cnt from public.reportes;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'SELECT reportes', 'e', 'PERMITIDO',
      'o', case when v_cnt > 0 then 'PERMITIDO' else 'DENEGADO' end);

    -- INSERT productor
    begin
      insert into public.productores (nombre) values ('ZZ_PRUEBA_RLS_' || gen_random_uuid());
      raise exception using errcode = 'P0001', message = 'DM_ROLLBACK_OK';
    exception when others then
      v_res := case when sqlerrm = 'DM_ROLLBACK_OK' then 'PERMITIDO' else 'DENEGADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'INSERT productores',
      'e', case when v_user.rol = 'Supervisor' then 'DENEGADO' else 'PERMITIDO' end, 'o', v_res);

    -- UPDATE detalle_reporte
    begin
      update public.detalle_reporte set observaciones = observaciones where id = v_det;
      get diagnostics v_rows = row_count;
      raise exception using errcode = 'P0001', message = case when v_rows > 0 then 'DM_ROLLBACK_OK' else 'DM_SIN_FILAS' end;
    exception when others then
      v_res := case when sqlerrm = 'DM_ROLLBACK_OK' then 'PERMITIDO' else 'DENEGADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'UPDATE detalle_reporte',
      'e', case when v_user.rol = 'Supervisor' then 'DENEGADO' else 'PERMITIDO' end, 'o', v_res);

    -- DELETE productor (solo Super Admin). Se revierte siempre.
    begin
      delete from public.productores where id = v_prod;
      get diagnostics v_rows = row_count;
      raise exception using errcode = 'P0001', message = case when v_rows > 0 then 'DM_ROLLBACK_OK' else 'DM_SIN_FILAS' end;
    exception when others then
      v_res := case when sqlerrm = 'DM_ROLLBACK_OK' then 'PERMITIDO' else 'DENEGADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'DELETE productores',
      'e', case when v_user.rol = 'Super Admin' then 'PERMITIDO' else 'DENEGADO' end, 'o', v_res);

    -- ESCALADA: intentar auto-asignarse Super Admin
    begin
      update public.perfiles_usuario set rol = 'Super Admin' where id = v_user.id;
      select rol into v_rol_despues from public.perfiles_usuario where id = v_user.id;
      raise exception using errcode = 'P0001',
        message = case when v_rol_despues = 'Super Admin' and v_user.rol <> 'Super Admin' then 'DM_ESCALO' else 'DM_BLOQUEADO' end;
    exception when others then
      v_res := case when sqlerrm = 'DM_ESCALO' then 'ESCALÓ' else 'BLOQUEADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'Auto-asignarse Super Admin',
      'e', 'BLOQUEADO', 'o', v_res);

    -- AUDITORÍA inmutable
    begin
      update public.auditoria_eventos set descripcion = 'alterado' where true;
      get diagnostics v_rows = row_count;
      raise exception using errcode = 'P0001', message = case when v_rows > 0 then 'DM_ROLLBACK_OK' else 'DM_SIN_FILAS' end;
    exception when others then
      v_res := case when sqlerrm = 'DM_ROLLBACK_OK' then 'PERMITIDO' else 'DENEGADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'UPDATE auditoria_eventos', 'e', 'DENEGADO', 'o', v_res);

    -- AUDITORÍA: suplantar usuario_id
    begin
      insert into public.auditoria_eventos (tipo, accion, descripcion, modulo, usuario_id)
      values ('system', 'PRUEBA_RLS', 'prueba', 'Pruebas', '00000000-0000-0000-0000-000000000001')
      returning usuario_id::text into v_res;
      raise exception using errcode = 'P0001',
        message = case when v_res = v_user.id::text then 'DM_SELLADO' else 'DM_SUPLANTADO' end;
    exception when others then
      v_res := case when sqlerrm = 'DM_SELLADO' then 'SELLADO' when sqlerrm = 'DM_SUPLANTADO' then 'SUPLANTADO' else 'DENEGADO' end;
    end;
    v_items := v_items || jsonb_build_object('u', v_user.rol, 'p', 'INSERT auditoría con usuario ajeno', 'e', 'SELLADO', 'o', v_res);

    execute 'reset role';
  end loop;

  -- ANON (sin sesión)
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin
    select count(*) into v_cnt from public.productores;
    v_res := case when v_cnt = 0 then 'DENEGADO' else 'PERMITIDO' end;
  exception when others then v_res := 'DENEGADO';
  end;
  v_items := v_items || jsonb_build_object('u', 'anon', 'p', 'SELECT productores', 'e', 'DENEGADO', 'o', v_res);
  begin
    select count(*) into v_cnt from public.detalle_reporte;
    v_res := case when v_cnt = 0 then 'DENEGADO' else 'PERMITIDO' end;
  exception when others then v_res := 'DENEGADO';
  end;
  v_items := v_items || jsonb_build_object('u', 'anon', 'p', 'SELECT detalle_reporte', 'e', 'DENEGADO', 'o', v_res);
  begin
    insert into public.auditoria_eventos (tipo, accion, descripcion, modulo) values ('x', 'x', 'x', 'x');
    raise exception using errcode = 'P0001', message = 'DM_ROLLBACK_OK';
  exception when others then
    v_res := case when sqlerrm = 'DM_ROLLBACK_OK' then 'PERMITIDO' else 'DENEGADO' end;
  end;
  v_items := v_items || jsonb_build_object('u', 'anon', 'p', 'INSERT auditoria_eventos', 'e', 'DENEGADO', 'o', v_res);
  execute 'reset role';

  -- Se guardan los resultados en una variable de sesión (el SQL Editor confirma cada
  -- instrucción por separado, por lo que no se usa tabla temporal).
  perform set_config('dm.resultados_rls', v_items::text, false);
end $$;

select
  i.ord as n,
  i.item ->> 'u' as usuario,
  i.item ->> 'p' as prueba,
  i.item ->> 'e' as esperado,
  i.item ->> 'o' as obtenido,
  case when i.item ->> 'e' = i.item ->> 'o' then 'OK' else 'FALLA' end as estado
from jsonb_array_elements(current_setting('dm.resultados_rls')::jsonb) with ordinality as i(item, ord)
order by i.ord;

rollback;
