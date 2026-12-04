import { banco } from '../../banco/conexao.js';
import { jsonHistoricoAmazon } from '../marketplace_amazon/repositorioAmazon.js';

export async function eventoMercadoLivre(pedido: string, etapa: string, resultado: string, descricao: string, dados: unknown = {}) {
  await banco.query(`INSERT INTO marketplace_meli_eventos(pedido_id,etapa,resultado,descricao,dados)
    VALUES($1,$2,$3,$4,$5)`,[pedido,etapa,resultado,descricao,jsonHistoricoAmazon(dados)]);
}

// Projeção compatível com a tela atual, preservando os registros Amazon originais.
const projecao = `SELECT 'AMAZON'::text AS canal,'AMAZON:'||id::text AS id,empresa_id,
    pedido_amazon AS pedido_marketplace,pedido_decis,status,etapa,motivo,assunto,tentativas,
    financeiro_confirmado,criado_em,atualizado_em,finalizado_em
  FROM marketplace_amazon_mensagens
  UNION ALL
  SELECT 'MERCADO_LIVRE','MERCADO_LIVRE:'||id::text,empresa_id,COALESCE(id_marketplace,pedido_decis::text),
    pedido_decis,status,etapa,motivo,'Mercado Livre · atributos do DECIS',tentativas,
    financeiro_confirmado,criado_em,atualizado_em,finalizado_em
  FROM marketplace_meli_pedidos`;

export async function listarMarketplace(empresa: number, canal: string, status: string, busca: string, pagina: number) {
  const args=[empresa,canal,status,busca];
  const filtro=`empresa_id=$1 AND ($2='' OR canal=$2) AND ($3='' OR status=$3)
    AND ($4='' OR pedido_marketplace ILIKE '%'||$4||'%' OR pedido_decis::text=$4 OR assunto ILIKE '%'||$4||'%')`;
  const [linhas,resumo,execucoes]=await Promise.all([
    banco.query(`WITH registros AS (${projecao}) SELECT *,pedido_marketplace AS pedido_amazon,COUNT(*) OVER() AS total
      FROM registros WHERE ${filtro} ORDER BY atualizado_em DESC,id DESC LIMIT 40 OFFSET $5`,[...args,(pagina-1)*40]),
    banco.query(`WITH registros AS (${projecao}) SELECT status,COUNT(*)::int AS quantidade FROM registros
      WHERE empresa_id=$1 AND ($2='' OR canal=$2) GROUP BY status`,[empresa,canal]),
    banco.query(`SELECT * FROM (
      SELECT 'AMAZON'::text AS canal,id,empresa_id,simulacao,status,motivo,quantidade,iniciado_em,finalizado_em FROM marketplace_amazon_execucoes
      UNION ALL SELECT 'MERCADO_LIVRE',id,empresa_id,simulacao,status,motivo,quantidade,iniciado_em,finalizado_em FROM marketplace_meli_execucoes
      ) e WHERE empresa_id=$1 AND ($2='' OR canal=$2) ORDER BY iniciado_em DESC LIMIT 5`,[empresa,canal])
  ]);
  return {mensagens:linhas.rows,resumo:resumo.rows,execucoes:execucoes.rows,pagina,total:Number(linhas.rows[0]?.total??0)};
}

export async function detalheMarketplace(empresa: number, canal: 'AMAZON'|'MERCADO_LIVRE', id: string) {
  if(canal==='AMAZON') {
    const {detalheAmazon}=await import('../marketplace_amazon/repositorioAmazon.js');
    const r=await detalheAmazon(empresa,id);
    return r ? {...r,mensagem:{...r.mensagem,canal,pedido_marketplace:r.mensagem.pedido_amazon}} : null;
  }
  const r=(await banco.query('SELECT * FROM marketplace_meli_pedidos WHERE empresa_id=$1 AND id=$2',[empresa,id])).rows[0];
  if(!r)return null;
  const eventos=(await banco.query('SELECT * FROM marketplace_meli_eventos WHERE pedido_id=$1 ORDER BY id',[id])).rows;
  const totais=r.origem?.totais??{};
  return {mensagem:{...r,canal,pedido_marketplace:r.id_marketplace||String(r.pedido_decis),pedido_amazon:r.id_marketplace||String(r.pedido_decis),
    dados_email:{...totais,itens:r.origem?.componentes??[]},corpo:JSON.stringify(r.origem,null,2),remetente:'DECIS · GDDocumentoAtributoValor',
    assunto:'Mercado Livre · atributo 9'},eventos};
}
