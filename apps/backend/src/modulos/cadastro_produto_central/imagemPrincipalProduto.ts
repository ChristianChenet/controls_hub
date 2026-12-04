import type { PoolClient } from 'pg';

type Dados = Record<string, any>;
export function imagemComMatch(registros: Dados[]) {
  for (const r of registros) {
    const encontrados=r.dados?._CONFIANCA_MODELO?.codigos_encontrados;
    if (!(Array.isArray(encontrados)&&encontrados.length) && !(Number(r.confiabilidade?.correspondencias)>0)) continue;
    const imagens=r.dados?.__MIDIA_CANDIDATOS?.imagens;
    if (!Array.isArray(imagens)) continue;
    for (const valor of imagens) {
      if (typeof valor!=='string') continue;
      try {const url=new URL(valor);if(['http:','https:'].includes(url.protocol))return {url:url.href,fonte_id:r.fonte_id,anuncio_url:r.anuncio_url};} catch { /* Ignora URLs invalidas da coleta. */ }
    }
  }
  return null;
}

export async function garantirImagemPrincipalProduto(c: PoolClient,empresa: number,produto: number,usuario?: number) {
  const p=(await c.query('SELECT id,nome_comercial FROM produtos WHERE empresa_id=$1 AND id=$2 AND NOT excluido FOR UPDATE',[empresa,produto])).rows[0];
  if(!p)return {criada:false,motivo:'PRODUTO_AUSENTE'};
  const estado=(await c.query('SELECT bloqueado FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2',[empresa,produto])).rows[0];
  if(estado?.bloqueado)return {criada:false,motivo:'REVISAO_BLOQUEADA'};
  const vinculadas=(await c.query(`SELECT a.id,a.url,v.principal FROM ativos_digitais a JOIN ativos_digitais_produtos_vinculos v ON v.ativo_digital_id=a.id
    WHERE a.empresa_id=$1 AND v.produto_id=$2 AND a.status='ATIVO' AND a.tipo LIKE 'IMAGEM%' AND a.url ~* '^https?://' ORDER BY v.principal DESC,v.ordem,a.id`,[empresa,produto])).rows;
  if(vinculadas.some(a=>a.principal))return {criada:false,motivo:'PRINCIPAL_EXISTENTE'};
  const registros=(await c.query(`SELECT r.dados,r.confiabilidade,r.fonte_id,r.anuncio_url FROM pim_comparacao_registros r JOIN pim_comparacao_fontes f ON f.id=r.fonte_id
    WHERE r.empresa_id=$1 AND r.produto_id=$2 AND f.tipo_fonte='CONCORRENTE' AND f.ativo
    ORDER BY CASE WHEN r.confiabilidade->>'exata'='true' THEN 0 ELSE 1 END,f.prioridade,f.nome,r.id DESC`,[empresa,produto])).rows;
  const candidata=imagemComMatch(registros);
  if(!candidata)return {criada:false,motivo:'SEM_MATCH_COM_IMAGEM'};
  const url=vinculadas[0]?.url??candidata.url;
  let asset=vinculadas[0]??(await c.query("SELECT id FROM ativos_digitais WHERE empresa_id=$1 AND url=$2 AND tipo LIKE 'IMAGEM%' AND status='ATIVO' ORDER BY id LIMIT 1",[empresa,url])).rows[0];
  if(!asset)asset=(await c.query(`INSERT INTO ativos_digitais(empresa_id,nome,tipo,url,texto_alternativo,status,criado_por_usuario_id)
    VALUES($1,$2,'IMAGEM_PRINCIPAL',$3,$4,'ATIVO',$5) RETURNING id`,[empresa,`Imagem principal - ${produto}`,url,p.nome_comercial,usuario??null])).rows[0];
  await c.query(`UPDATE ativos_digitais_produtos_vinculos v SET principal=FALSE FROM ativos_digitais a WHERE v.ativo_digital_id=a.id AND a.empresa_id=$1 AND v.produto_id=$2 AND a.tipo LIKE 'IMAGEM%' AND v.principal`,[empresa,produto]);
  await c.query(`INSERT INTO ativos_digitais_produtos_vinculos(ativo_digital_id,produto_id,tipo_vinculo,ordem,principal) VALUES($1,$2,'PRINCIPAL',0,TRUE)
    ON CONFLICT(ativo_digital_id,produto_id,tipo_vinculo) DO UPDATE SET principal=TRUE,ordem=0`,[asset.id,produto]);
  await c.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos)
    VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','SUGERIR_IMAGEM_PRINCIPAL','produtos',$3,'Imagem principal sugerida a partir de concorrente com match. Requer conferencia na revisao.',$4::jsonb)`,[empresa,usuario??null,produto,JSON.stringify({ativo_id:asset.id,url,fonte_id:candidata.fonte_id,anuncio_url:candidata.anuncio_url,confirmacao_pendente:true})]);
  return {criada:true,url};
}
