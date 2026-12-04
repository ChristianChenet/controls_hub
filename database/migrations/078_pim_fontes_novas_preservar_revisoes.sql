BEGIN;
-- Uma fonte vazia nao altera valores de nenhum produto. A insercao de registros
-- continua invalidando a revisao do produto pelo gatilho da tabela de registros.
DROP TRIGGER IF EXISTS pim_revisao_invalidar ON pim_comparacao_fontes;
CREATE TRIGGER pim_revisao_invalidar AFTER UPDATE OR DELETE ON pim_comparacao_fontes
FOR EACH ROW EXECUTE FUNCTION pim_invalidar_revisao();
COMMIT;
