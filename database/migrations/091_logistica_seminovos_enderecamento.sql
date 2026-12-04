BEGIN;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='logistica_barracoes' AND column_name='exige_enderecamento') THEN
ALTER TABLE logistica_barracoes ADD COLUMN exige_enderecamento BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE logistica_barracoes b SET exige_enderecamento=TRUE WHERE EXISTS(SELECT 1 FROM logistica_enderecos_wms e WHERE e.empresa_id=b.empresa_id AND e.filial=b.filial AND e.barracao=b.codigo AND e.ativo);
END IF;END $$;
COMMIT;
