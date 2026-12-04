import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {validarSessaoUsuario} from './balancoWms.js';

const leitura = z.object({
  epcs: z.array(z.string().trim().regex(/^[0-9A-F]{24}$/i).transform(epc => epc.toUpperCase())).min(1).max(250),
});

export async function identificarEpcsInventario(empresa: number, usuario: number, id: number, body: unknown) {
  const {epcs} = leitura.parse(body);
  const sessao = await validarSessaoUsuario(empresa, usuario, id);
  if (sessao.status !== 'ABERTO' || !sessao.barracao) throw new Error('Abra uma contagem com filial e barracão para usar o leitor RFID.');
  const resultado = await banco.query(`
    WITH lidos AS (SELECT DISTINCT unnest($3::text[]) AS epc),
    esperados AS (
      SELECT x.epc, i.id, i.esperado, i.retrato_decis AS produto
      FROM lidos x JOIN logistica_contagem_itens_wms i
        ON i.empresa_id=$1 AND i.sessao_id=$2 AND upper(i.retrato_decis->>'epc')=x.epc
    ),
    cadastros AS (
      SELECT x.epc, d.codigo, d.descricao,
        CASE WHEN d.sem_serie THEN NULL ELSE NULLIF(d.numero_serie,'') END AS numero_serie,
        CASE WHEN d.filial=$4 AND COALESCE(e.barracao,d.barracao)=$5 THEN COALESCE(e.localizacao,d.localizacao) END AS localizacao
      FROM lidos x JOIN logistica_conferencia_decis d
        ON d.empresa_id=$1 AND d.epc=x.epc AND d.ativo AND d.tipo='SERIE'
      LEFT JOIN logistica_enderecos_wms e
        ON e.empresa_id=d.empresa_id AND e.filial=d.filial AND e.localizacao=d.localizacao_mapa AND e.ativo
      UNION ALL
      SELECT x.epc, i.codigo_produto, i.descricao, i.numero_serie, NULL
      FROM lidos x JOIN logistica_identificacoes_wms i ON i.empresa_id=$1 AND i.epc=x.epc AND i.status='INTEGRADO'
      JOIN logistica_jobs_wms j ON j.empresa_id=i.empresa_id AND j.rotina='CONFERENCIA'
        AND j.conexao_id=i.conexao_id AND j.empresa_decis=i.empresa_decis
    )
    SELECT x.epc,
      (SELECT jsonb_agg(jsonb_build_object(
        'item_id',e.id::text,'esperado',e.esperado,'codigo',e.produto->>'codigo',
        'descricao',e.produto->>'descricao','numero_serie', CASE WHEN e.produto->>'sem_serie'='true' THEN NULL ELSE e.produto->>'numero_serie' END,
        'localizacao',e.produto->>'localizacao')) FROM esperados e WHERE e.epc=x.epc) AS esperados,
      (SELECT jsonb_agg(to_jsonb(c)) FROM cadastros c WHERE c.epc=x.epc) AS cadastros
    FROM lidos x
  `, [empresa,id,epcs,sessao.filial,sessao.barracao]);
  return resultado.rows.map(row => {
    const previstos = row.esperados ?? [];
    const cadastros = row.cadastros ?? [];
    const codigos = new Set(cadastros.map((v: {codigo: string}) => v.codigo));
    const series = new Set(cadastros.map((v: {numero_serie: string | null}) => v.numero_serie).filter(Boolean));
    const previsto = previstos[0];
    if (previstos.length > 1 || codigos.size > 1 || series.size > 1 ||
        (previsto && codigos.size && !codigos.has(previsto.codigo)) ||
        (previsto?.numero_serie && series.size && !series.has(previsto.numero_serie))) {
      return {epc: row.epc, status: 'CONFLITO'};
    }
    if (previsto) {
      // Uma etiqueta identifica uma peça. Nos produtos fracionados, a peça vale 0,5.
      const quantidade = Number(previsto.esperado);
      return {epc: row.epc, ...previsto, status: quantidade === 0.5 || quantidade === 1 ? 'CONTAGEM' : 'REVISAR', quantidade};
    }
    if (!cadastros.length) return {epc: row.epc, status: 'SEM_VINCULO'};
    const locais = [...new Set(cadastros.map((v: {localizacao: string | null}) => v.localizacao).filter(Boolean))];
    return {epc: row.epc, status: 'FORA_CONTAGEM', codigo: cadastros[0].codigo,
      descricao: cadastros[0].descricao, numero_serie: [...series][0] ?? null,
      localizacao: locais.length === 1 ? locais[0] : null};
  });
}
