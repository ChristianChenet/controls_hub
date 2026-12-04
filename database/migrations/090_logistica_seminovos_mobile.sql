UPDATE usuarios
SET preferencias_interface=jsonb_set(preferencias_interface,'{logistica_menus_mobile}',(preferencias_interface->'logistica_menus_mobile')||'["logisticaSeminovos"]'::jsonb,TRUE)
WHERE NOT COALESCE(excluido,FALSE)
 AND jsonb_typeof(preferencias_interface->'logistica_menus_mobile')='array'
 AND CASE WHEN jsonb_typeof(preferencias_interface->'logistica_menus_mobile')='array' THEN jsonb_array_length(preferencias_interface->'logistica_menus_mobile')>0 ELSE FALSE END
 AND NOT ((preferencias_interface->'logistica_menus_mobile') @> '["logisticaSeminovos"]'::jsonb)
RETURNING id;
