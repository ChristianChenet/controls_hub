UPDATE logistica_cargas
SET status_consolidado = 'Finalizada',
  alterado_em = NOW()
WHERE encerrada = TRUE
  AND UPPER(COALESCE(status_consolidado, '')) = 'ENCERRADA';
