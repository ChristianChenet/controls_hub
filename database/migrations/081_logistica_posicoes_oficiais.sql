BEGIN;
CREATE TABLE IF NOT EXISTS logistica_posicoes_oficiais_wms(
 empresa_id BIGINT NOT NULL REFERENCES empresas(id),filial VARCHAR(30) NOT NULL,barracao VARCHAR(30) NOT NULL,
 localizacao VARCHAR(180) NOT NULL,corredor VARCHAR(30) NOT NULL,origem_celula VARCHAR(20) NOT NULL,
 PRIMARY KEY(empresa_id,localizacao)
);
CREATE INDEX IF NOT EXISTS idx_wms_mapa_oficial_barracao ON logistica_posicoes_oficiais_wms(empresa_id,filial,barracao);
CREATE OR REPLACE FUNCTION proteger_posicao_oficial_wms() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE corredor_oficial TEXT;
BEGIN
 IF EXISTS(SELECT 1 FROM logistica_posicoes_oficiais_wms l WHERE l.empresa_id=NEW.empresa_id AND l.filial=NEW.filial AND l.barracao=NEW.barracao) THEN
  SELECT p.corredor INTO corredor_oficial FROM logistica_posicoes_oficiais_wms p WHERE p.empresa_id=NEW.empresa_id AND p.localizacao=NEW.localizacao;
  NEW.ativo:=FOUND;
  IF NEW.ativo THEN NEW.corredor:=corredor_oficial;END IF;
  NEW.descricao_barracao:='Barracão '||NEW.barracao;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS proteger_posicao_oficial_wms ON logistica_enderecos_wms;
CREATE TRIGGER proteger_posicao_oficial_wms BEFORE INSERT OR UPDATE ON logistica_enderecos_wms FOR EACH ROW EXECUTE FUNCTION proteger_posicao_oficial_wms();
COMMIT;
