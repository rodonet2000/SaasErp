-- Migration 017: Fixes de revision del webhook de agenda/citas
--
-- 1) decrement_horario_ocupados(): la rama NEW.status = 'reagendada' es
--    codigo muerto porque citas_status_check no permite ese valor.
--    Se redefine sin esa rama (sin cambio de comportamiento real).
--
-- 2) Documentar que RLS habilitado sin policies en citas/sucursales es
--    intencional: la app se conecta como rol "postgres" (superusuario),
--    que ignora RLS. Si en el futuro se agrega un rol con menos privilegios,
--    van a hacer falta policies explicitas.

CREATE OR REPLACE FUNCTION public.decrement_horario_ocupados()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF OLD.horario_id IS NOT NULL AND OLD.tipo_estudio IS NOT NULL AND
     OLD.status IN ('agendada', 'confirmada') AND
     NEW.status = 'cancelada' THEN
    UPDATE horarios_disponibles
    SET ocupados = GREATEST(0, ocupados - 1)
    WHERE id = OLD.horario_id;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON TABLE citas IS 'RLS habilitado sin policies: bypass intencional, la app se conecta como rol postgres (superusuario, ignora RLS). Si se agrega un rol con menos privilegios, hacen falta policies explicitas.';
COMMENT ON TABLE sucursales IS 'RLS habilitado sin policies: bypass intencional, la app se conecta como rol postgres (superusuario, ignora RLS). Si se agrega un rol con menos privilegios, hacen falta policies explicitas.';
