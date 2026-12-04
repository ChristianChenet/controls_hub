import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { banco } from '../../banco/conexao.js';
import { codigoLocalizacao, contagemWmsSchema, decomporCelula, enderecoWmsSchema, normalizarEpc, sessaoWmsSchema, tiposConjuntoSqlWms, transferenciaWmsSchema } from './modeloWms.js';
import {pesquisarExatoOuContemSql} from './pesquisaWms.js';

async function transacao<T>(empresa: number, executar: (c: import('pg').PoolClient) => Promise<T>) {
  const c = await banco.connect();
  try {
    await c.query('BEGIN');
    // Serialize stock writes per tenant so count snapshots and transfers cannot race.
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
    const r = await executar(c); await c.query('COMMIT'); return r;
  }
  catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
export async function consultarWms(empresa: number, recurso: string, q: Record<string, unknown>) {
  const termo = String(q.busca ?? '').trim().slice(0,120);
  const busca = `%${termo.replace(/[\\%_]/g,'\\$&')}%`;
  const filial = String(q.filial ?? '') || null;
  const tamanho=String(q.exportar)==='1'?5000:100;
  const pagina = Math.max(0, Math.min(100000, Number(q.pagina) || 0));
  const params = [empresa,busca,filial,pagina*tamanho];
  if (recurso === 'produtos') return pesquisarExatoOuContemSql(`SELECT p.id,p.codigo_interno,p.codigo_erp_decis,
    p.nome_interno,p.descricao_interna,p.ean_gtin,p.codigo_fabricante AS referencia,
    COALESCE(w.obriga_epc,FALSE) AS obriga_epc, COUNT(*) OVER() AS total
    FROM produtos p LEFT JOIN logistica_produtos_wms w ON w.empresa_id=p.empresa_id AND w.produto_id=p.id
    WHERE p.empresa_id=$1 AND p.excluido=FALSE AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms})
    AND (p.codigo_interno ILIKE $2 OR p.nome_interno ILIKE $2 OR p.descricao_interna ILIKE $2 OR p.ean_gtin ILIKE $2 OR p.codigo_erp_decis ILIKE $2 OR p.codigo_fabricante ILIKE $2)
    ORDER BY p.codigo_interno,p.id LIMIT ${tamanho} OFFSET $3`,[empresa,busca,pagina*tamanho],termo,['codigo_interno','codigo_erp_decis','nome_interno','descricao_interna','ean_gtin','referencia']);
  if (recurso === 'enderecos' || recurso === 'mapa') {
    const limite = recurso === 'mapa' ? 2000 : tamanho;
    return pesquisarExatoOuContemSql(`SELECT e.*, COALESCE(s.quantidade,0) AS quantidade,
      CASE WHEN e.capacidade IS NULL THEN NULL ELSE COALESCE(s.quantidade,0)/e.capacidade*100 END AS ocupacao,
      COUNT(*) OVER() AS total FROM logistica_enderecos_wms e
      LEFT JOIN LATERAL(SELECT SUM(quantidade) AS quantidade FROM logistica_conferencia_decis s WHERE s.empresa_id=e.empresa_id AND s.filial=e.filial AND s.localizacao_mapa=e.localizacao AND s.ativo AND s.tipo='SERIE' AND s.quantidade>0) s ON TRUE
      WHERE e.empresa_id=$1 AND e.ativo AND (e.localizacao ILIKE $2 OR e.descricao_posicao ILIKE $2 OR e.nome_filial ILIKE $2 OR e.prateleira ILIKE $2 OR e.descricao_prateleira ILIKE $2 OR e.corredor ILIKE $2 OR e.barracao ILIKE $2)
      AND ($3::TEXT IS NULL OR e.filial=$3) ORDER BY e.filial,e.barracao,e.corredor,e.prateleira,e.apartamento,e.andar,e.lado
      LIMIT ${limite} OFFSET $4`,params,termo,['localizacao','descricao_posicao','nome_filial','prateleira','descricao_prateleira','corredor','barracao']);
  }
  if (recurso === 'estoque') return pesquisarExatoOuContemSql(`SELECT s.*,p.codigo_interno,p.codigo_erp_decis,p.nome_interno,p.ean_gtin,
    p.codigo_fabricante AS referencia, e.localizacao,e.nome_filial,erp.saldo AS saldo_decis,erp.consultado_em AS consultado_decis_em,
    CASE WHEN erp.saldo IS NULL THEN NULL ELSE erp.saldo<>COALESCE(fisico.total,0) END AS divergencia_erp,COUNT(*) OVER() AS total
    FROM logistica_estoque_wms s JOIN produtos p ON p.id=s.produto_id AND p.empresa_id=s.empresa_id
    LEFT JOIN logistica_enderecos_wms e ON e.id=s.endereco_id AND e.empresa_id=s.empresa_id
    LEFT JOIN LATERAL(SELECT d.saldo,d.consultado_em FROM logistica_saldos_decis_wms d WHERE d.empresa_id=s.empresa_id AND d.produto_id=s.produto_id AND d.filial=s.filial ORDER BY d.consultado_em DESC LIMIT 1) erp ON TRUE
    LEFT JOIN LATERAL(SELECT SUM(f.quantidade) AS total FROM logistica_estoque_wms f WHERE f.empresa_id=s.empresa_id AND f.produto_id=s.produto_id AND f.filial=s.filial) fisico ON TRUE
    WHERE s.empresa_id=$1 AND s.quantidade>0 AND ($3::TEXT IS NULL OR s.filial=$3)
    AND (p.codigo_interno ILIKE $2 OR p.codigo_erp_decis ILIKE $2 OR p.codigo_fabricante ILIKE $2 OR p.nome_interno ILIKE $2 OR p.ean_gtin ILIKE $2 OR s.epc ILIKE $2 OR s.numero_serie ILIKE $2 OR e.localizacao ILIKE $2)
    AND ($5::BIGINT IS NULL OR s.endereco_id=$5)
    ORDER BY s.atualizado_em DESC,s.id LIMIT ${tamanho} OFFSET $4`,[...params,q.endereco_id ? z.coerce.number().int().positive().parse(q.endereco_id) : null],termo,['codigo_interno','codigo_erp_decis','referencia','nome_interno','ean_gtin','epc','numero_serie','localizacao']);
  if (recurso === 'movimentos') return pesquisarExatoOuContemSql(`SELECT m.*,o.localizacao AS origem,d.localizacao AS destino,
    p.nome_interno,p.codigo_interno,p.codigo_erp_decis,u.nome AS responsavel,COUNT(*) OVER() AS total FROM logistica_movimentos_wms m
    JOIN logistica_estoque_wms s ON s.id=m.estoque_id AND s.empresa_id=m.empresa_id
    JOIN produtos p ON p.id=s.produto_id JOIN usuarios u ON u.id=m.usuario_id
    LEFT JOIN logistica_enderecos_wms o ON o.id=m.origem_id JOIN logistica_enderecos_wms d ON d.id=m.destino_id
    WHERE m.empresa_id=$1 AND (p.nome_interno ILIKE $2 OR p.codigo_interno ILIKE $2 OR p.codigo_erp_decis ILIKE $2 OR d.localizacao ILIKE $2 OR o.localizacao ILIKE $2 OR u.nome ILIKE $2 OR m.motivo ILIKE $2)
    AND ($3::TEXT IS NULL OR s.filial=$3) AND ($5::BIGINT IS NULL OR s.produto_id=$5)
    ORDER BY m.id DESC LIMIT ${tamanho} OFFSET $4`,[...params,q.produto_id?z.coerce.number().int().positive().parse(q.produto_id):null],termo,['codigo_interno','codigo_erp_decis','nome_interno','origem','destino','responsavel','motivo']);
  if (recurso === 'contagens') return pesquisarExatoOuContemSql(`SELECT c.*,COUNT(i.id)::INT AS itens,
    COUNT(i.contado)::INT AS contados,COUNT(*) OVER() AS total FROM logistica_contagens_wms c
    LEFT JOIN logistica_contagem_itens_wms i ON i.sessao_id=c.id
    WHERE c.empresa_id=$1 AND (c.descricao ILIKE $2 OR c.tipo ILIKE $2 OR c.status ILIKE $2 OR c.id::TEXT ILIKE $2) AND ($3::TEXT IS NULL OR c.filial=$3)
    GROUP BY c.id ORDER BY c.id DESC LIMIT ${tamanho} OFFSET $4`,params,termo,['descricao','tipo','status','id']);
  throw new Error('Consulta WMS desconhecida.');
}
export async function salvarEnderecoWms(empresa: number, dados: unknown) {
  const d = enderecoWmsSchema.parse(dados), partes = decomporCelula(d.celula);
  return (await banco.query(`INSERT INTO logistica_enderecos_wms(empresa_id,filial,nome_filial,barracao,descricao_barracao,
    corredor,descricao_corredor,prateleira,descricao_prateleira,celula,lado,andar,apartamento,descricao_posicao,localizacao,capacidade)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [empresa,d.filial,d.nome_filial,d.barracao,d.descricao_barracao,d.corredor,d.descricao_corredor,d.prateleira,d.descricao_prateleira,d.celula,
      partes.lado,partes.andar,partes.apartamento,d.descricao_posicao,codigoLocalizacao(d),d.capacidade])).rows[0];
}
export async function configurarProdutoWms(empresa: number, produto: number, dados: unknown, usuario: number) {
  const d=z.object({obriga_epc:z.boolean()}).parse(dados);
  return transacao(empresa,async c=>{
    const p=(await c.query(`SELECT id FROM produtos WHERE empresa_id=$1 AND id=$2 AND excluido=FALSE AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) FOR UPDATE`,[empresa,produto])).rows[0];
    if(!p)throw new Error('Produto central nao encontrado.');
    if(d.obriga_epc && (await c.query('SELECT id FROM logistica_estoque_wms WHERE empresa_id=$1 AND produto_id=$2 AND quantidade>0 AND epc IS NULL LIMIT 1',[empresa,produto])).rowCount)throw new Error('Vincule os EPCs ao estoque existente antes de obrigar o controle.');
    return (await c.query(`INSERT INTO logistica_produtos_wms(empresa_id,produto_id,obriga_epc,alterado_por) VALUES($1,$2,$3,$4)
      ON CONFLICT(empresa_id,produto_id) DO UPDATE SET obriga_epc=EXCLUDED.obriga_epc,alterado_em=NOW(),alterado_por=EXCLUDED.alterado_por RETURNING *`,[empresa,produto,d.obriga_epc,usuario])).rows[0];
  });
}
export async function transferirWms(empresa: number, usuario: number, dados: unknown) {
  const d=transferenciaWmsSchema.parse(dados);
  return transacao(empresa,async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`${empresa}:${d.chave}`]);
    const anterior=(await c.query('SELECT * FROM logistica_movimentos_wms WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave])).rows[0];
    if(anterior) {
      if(String(anterior.estoque_id)!==String(d.estoque_id)||String(anterior.destino_id)!==String(d.destino_id)||Number(anterior.quantidade)!==d.quantidade)throw new Error('Chave ja utilizada em outra transferencia.');
      return anterior;
    }
    const s=(await c.query('SELECT * FROM logistica_estoque_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,d.estoque_id])).rows[0];
    if(!s || Number(s.quantidade)<d.quantidade)throw new Error('Saldo insuficiente. Atualize a consulta.');
    if((await c.query(`SELECT c.id FROM logistica_contagens_wms c LEFT JOIN logistica_contagem_itens_wms i ON i.sessao_id=c.id
      WHERE c.empresa_id=$1 AND c.filial=$2 AND c.status='ABERTO' AND (c.tipo='INVENTARIO' OR i.estoque_id=$3) LIMIT 1`,[empresa,s.filial,s.id])).rowCount)throw new Error('Finalize a contagem em andamento antes de movimentar este estoque.');
    const destino=(await c.query('SELECT * FROM logistica_enderecos_wms WHERE empresa_id=$1 AND id=$2 AND ativo FOR UPDATE',[empresa,d.destino_id])).rows[0];
    if(!destino||destino.filial!==s.filial)throw new Error('Destino deve pertencer a mesma filial.');
    if(String(s.endereco_id)===String(destino.id))throw new Error('Escolha uma localizacao diferente da origem.');
    const total=(await c.query('SELECT COALESCE(SUM(quantidade),0) AS quantidade FROM logistica_estoque_wms WHERE empresa_id=$1 AND endereco_id=$2',[empresa,d.destino_id])).rows[0];
    if(destino.capacidade!=null && Number(total.quantidade)+d.quantidade>Number(destino.capacidade))throw new Error('Capacidade do destino excedida.');
    if((s.epc||s.numero_serie)&&d.quantidade!==Number(s.quantidade))throw new Error('EPC ou serie deve ser transferido integralmente.');
    if(d.quantidade===Number(s.quantidade))await c.query('UPDATE logistica_estoque_wms SET endereco_id=$3,atualizado_em=NOW() WHERE empresa_id=$1 AND id=$2',[empresa,s.id,d.destino_id]);
    else {
      await c.query('UPDATE logistica_estoque_wms SET quantidade=quantidade-$3,atualizado_em=NOW() WHERE empresa_id=$1 AND id=$2',[empresa,s.id,d.quantidade]);
      await c.query(`INSERT INTO logistica_estoque_wms(empresa_id,produto_id,filial,endereco_id,quantidade,origem,identificador_origem)
        VALUES($1,$2,$3,$4,$5,'WMS',$6)`,[empresa,s.produto_id,s.filial,d.destino_id,d.quantidade,randomUUID()]);
    }
    return (await c.query(`INSERT INTO logistica_movimentos_wms(empresa_id,chave,estoque_id,origem_id,destino_id,quantidade,motivo,usuario_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[empresa,d.chave,s.id,s.endereco_id,d.destino_id,d.quantidade,d.motivo,usuario])).rows[0];
  });
}
export async function criarContagemWms(empresa: number, usuario: number, dados: unknown) {
  const d=sessaoWmsSchema.parse(dados);
  return transacao(empresa,async c=>{
    const sessao=(await c.query(`INSERT INTO logistica_contagens_wms(empresa_id,tipo,filial,descricao,usuario_id) VALUES($1,$2,$3,$4,$5) RETURNING *`,[empresa,d.tipo,d.filial,d.descricao,usuario])).rows[0];
    if(d.tipo==='BALANCO') {
      const ids=[...new Set(d.estoque_ids)];
      const linhas=await c.query(`INSERT INTO logistica_contagem_itens_wms(empresa_id,sessao_id,estoque_id,esperado)
        SELECT empresa_id,$2,id,quantidade FROM logistica_estoque_wms WHERE empresa_id=$1 AND filial=$3 AND id=ANY($4::BIGINT[]) RETURNING id`,[empresa,sessao.id,d.filial,ids]);
      if(linhas.rowCount!==ids.length)throw new Error('Selecao inclui estoque de outra filial ou inexistente.');
    }
    return sessao;
  });
}
export async function detalharContagemWms(empresa: number, id: number) {
  return (await banco.query(`SELECT i.*,p.ean_gtin,COALESCE(s.produto_id,(i.retrato_decis->>'produto_id')::bigint) AS produto_id,COALESCE(p.codigo_interno,i.retrato_decis->>'codigo') AS codigo_interno,COALESCE(p.codigo_erp_decis,i.retrato_decis->>'codigo') AS codigo_erp_decis,COALESCE(p.nome_interno,i.retrato_decis->>'descricao') AS nome_interno,COALESCE(s.epc,i.retrato_decis->>'epc') AS epc,COALESCE(s.numero_serie,i.retrato_decis->>'numero_serie') AS numero_serie,COALESCE(e.localizacao,i.retrato_decis->>'localizacao') AS localizacao,
    CASE WHEN i.contado IS NULL THEN NULL ELSE i.contado-i.esperado END AS divergencia
    FROM logistica_contagem_itens_wms i LEFT JOIN logistica_estoque_wms s ON s.id=i.estoque_id
    LEFT JOIN produtos p ON p.id=COALESCE(s.produto_id,(i.retrato_decis->>'produto_id')::bigint) AND p.empresa_id=i.empresa_id LEFT JOIN logistica_enderecos_wms e ON e.id=s.endereco_id
    WHERE i.empresa_id=$1 AND i.sessao_id=$2 ORDER BY i.id LIMIT 5000`,[empresa,id])).rows;
}
export async function contarWms(empresa: number, usuario: number, sessao: number, dados: unknown) {
  const d=contagemWmsSchema.parse(dados);
  return transacao(empresa,async c=>{
    const s=(await c.query('SELECT * FROM logistica_contagens_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,sessao])).rows[0];
    if(!s||s.status!=='ABERTO')throw new Error('Contagem nao esta aberta.');
    const item=(await c.query('SELECT * FROM logistica_estoque_wms WHERE empresa_id=$1 AND id=$2 AND filial=$3 FOR UPDATE',[empresa,d.estoque_id,s.filial])).rows[0];
    if(!item)throw new Error('Estoque nao localizado nesta filial.');
    if((item.epc||item.numero_serie)&&![0,1].includes(d.quantidade))throw new Error('Unidade identificada permite contagem zero ou um.');
    const repetida=(await c.query('SELECT * FROM logistica_contagem_itens_wms WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave])).rows[0];
    if(repetida) {
      if(String(repetida.sessao_id)!==String(sessao)||String(repetida.estoque_id)!==String(d.estoque_id)||Number(repetida.contado)!==d.quantidade)throw new Error('Chave de leitura ja utilizada.');
      return repetida;
    }
    if(s.tipo==='BALANCO' && !(await c.query('SELECT id FROM logistica_contagem_itens_wms WHERE sessao_id=$1 AND estoque_id=$2',[sessao,item.id])).rowCount)throw new Error('Item fora da lista definida para o balanco.');
    return (await c.query(`INSERT INTO logistica_contagem_itens_wms(empresa_id,sessao_id,estoque_id,esperado,contado,chave,usuario_id,contado_em)
      VALUES($1,$2,$3,$4,$5,$6,$7,NOW()) ON CONFLICT(sessao_id,estoque_id) DO UPDATE SET contado=EXCLUDED.contado,chave=EXCLUDED.chave,usuario_id=EXCLUDED.usuario_id,contado_em=NOW() RETURNING *`,[empresa,sessao,item.id,item.quantidade,d.quantidade,d.chave,usuario])).rows[0];
  });
}
export async function finalizarContagemWms(empresa: number, id: number) {
  return transacao(empresa,async c=>{
    const s=(await c.query('SELECT * FROM logistica_contagens_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,id])).rows[0];
    if(!s||s.status!=='ABERTO')throw new Error('Contagem nao esta aberta.');
    const itens=(await c.query('SELECT COUNT(*)::INT AS total,COUNT(contado)::INT AS contados FROM logistica_contagem_itens_wms WHERE empresa_id=$1 AND sessao_id=$2',[empresa,id])).rows[0];
    if(!itens.total || itens.total!==itens.contados)throw new Error('Conte todos os itens antes de finalizar.');
    return (await c.query(`UPDATE logistica_contagens_wms SET status='FINALIZADO',finalizado_em=NOW() WHERE empresa_id=$1 AND id=$2 RETURNING *`,[empresa,id])).rows[0];
  });
}

const cargaSchema=z.object({itens:z.array(z.object({identificador:z.string().trim().min(1).max(180),produto_id:z.coerce.number().int().positive(),
  filial:z.string().trim().min(1).max(30),endereco_id:z.coerce.number().int().positive().nullable().default(null),
  numero_serie:z.string().trim().max(180).default(''),epc:z.string().nullable().default(null),quantidade:z.coerce.number().nonnegative().max(1000000)
})).min(1).max(1000)});
export async function importarEstoqueWms(empresa:number,dados:unknown){
  const d=cargaSchema.parse(dados);
  return transacao(empresa,async c=>{
    for(const i of d.itens){
      const epc=normalizarEpc(i.epc)||null;
      const p=(await c.query(`SELECT p.id,w.obriga_epc FROM produtos p LEFT JOIN logistica_produtos_wms w ON w.produto_id=p.id AND w.empresa_id=p.empresa_id
        WHERE p.empresa_id=$1 AND p.id=$2 AND NOT p.excluido AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) FOR UPDATE OF p`,[empresa,i.produto_id])).rows[0];
      if(!p)throw new Error(`Produto ${i.produto_id} inexistente no cadastro central.`);
      if(p.obriga_epc&&!epc)throw new Error('Produto exige EPC.');
      if((epc||i.numero_serie)&&![0,1].includes(i.quantidade))throw new Error('EPC/serie identifica uma unidade.');
      if(i.endereco_id && !(await c.query('SELECT id FROM logistica_enderecos_wms WHERE empresa_id=$1 AND id=$2 AND filial=$3 AND ativo',[empresa,i.endereco_id,i.filial])).rowCount)throw new Error('Endereco invalido para a filial.');
      const existente=(await c.query(`SELECT * FROM logistica_estoque_wms WHERE empresa_id=$1 AND origem='DECIS' AND identificador_origem=$2 FOR UPDATE`,[empresa,i.identificador])).rows[0];
      if(existente && (String(existente.produto_id)!==String(i.produto_id)||existente.filial!==i.filial))throw new Error('Identificador de origem pertence a outro produto/filial.');
      if((await c.query(`SELECT c.id FROM logistica_contagens_wms c LEFT JOIN logistica_contagem_itens_wms ci ON ci.sessao_id=c.id
        WHERE c.empresa_id=$1 AND c.filial=$2 AND c.status='ABERTO' AND (c.tipo='INVENTARIO' OR ci.estoque_id=$3) LIMIT 1`,[empresa,i.filial,existente?.id??null])).rowCount)throw new Error('Contagem em andamento. Tente integrar apos a finalizacao.');
      if(existente && (await c.query('SELECT id FROM logistica_movimentos_wms WHERE empresa_id=$1 AND estoque_id=$2 LIMIT 1',[empresa,existente.id])).rowCount){
        throw new Error(`Estoque ${i.identificador} movimentado no WMS. Concilie antes de substituir o saldo do ERP.`);
      }
      if(i.endereco_id){
        const destino=(await c.query('SELECT capacidade FROM logistica_enderecos_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,i.endereco_id])).rows[0];
        const ocupado=(await c.query('SELECT COALESCE(SUM(quantidade),0) AS quantidade FROM logistica_estoque_wms WHERE empresa_id=$1 AND endereco_id=$2 AND ($3::BIGINT IS NULL OR id<>$3)',[empresa,i.endereco_id,existente?.id??null])).rows[0];
        if(destino.capacidade!=null&&Number(ocupado.quantidade)+i.quantidade>Number(destino.capacidade))throw new Error('Carga excede a capacidade da localizacao.');
      }
      await c.query(`INSERT INTO logistica_estoque_wms(empresa_id,produto_id,filial,endereco_id,numero_serie,epc,quantidade,origem,identificador_origem)
        VALUES($1,$2,$3,$4,$5,$6,$7,'DECIS',$8) ON CONFLICT(empresa_id,origem,identificador_origem)
        DO UPDATE SET quantidade=EXCLUDED.quantidade,epc=EXCLUDED.epc,numero_serie=EXCLUDED.numero_serie,endereco_id=EXCLUDED.endereco_id,atualizado_em=NOW()`,
        [empresa,i.produto_id,i.filial,i.endereco_id,i.numero_serie,epc,i.quantidade,i.identificador]);
    }
    return {importados:d.itens.length};
  });
}
