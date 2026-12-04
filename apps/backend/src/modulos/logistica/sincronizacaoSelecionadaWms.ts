import { z } from 'zod';
import { banco } from '../../banco/conexao.js';
import { lerDecis } from './integracaoDecisWms.js';
import { tiposConjuntoSqlWms } from './modeloWms.js';

export const selecaoDecisSchema=z.object({conexao_id:z.number().int().positive(),empresa_decis:z.number().int().positive(),
  escopo:z.enum(['produtos','estoque','enderecos']),produto_ids:z.array(z.number().int().positive()).max(500).default([]),
  endereco_ids:z.array(z.number().int().positive()).max(500).default([]),filial:z.string().trim().max(30).optional()
}).refine(d=>d.escopo==='enderecos'?d.endereco_ids.length>0:d.produto_ids.length>0,'Selecione os registros que deseja atualizar.');

export async function sincronizarSelecaoWms(empresa:number,usuario:number,entrada:unknown,aplicar:boolean){
  const d=selecaoDecisSchema.parse(entrada);
  const ids=[...new Set(d.escopo==='enderecos'?d.endereco_ids:d.produto_ids)];
  const selecionados=d.escopo==='enderecos'?(await banco.query('SELECT * FROM logistica_enderecos_wms WHERE empresa_id=$1 AND id=ANY($2::BIGINT[])',[empresa,ids])).rows:
    (await banco.query(`SELECT * FROM produtos WHERE empresa_id=$1 AND id=ANY($2::BIGINT[]) AND NOT excluido AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms})`,[empresa,ids])).rows;
  if(selecionados.length!==ids.length)throw new Error('Selecao inclui registros inexistentes ou de outra empresa.');
  const codigos=d.escopo==='enderecos'?[]:selecionados.map(p=>String(p.codigo_erp_decis??''));
  if(new Set(codigos).size!==codigos.length)throw new Error('Existem produtos com o mesmo codigo ERP. Revise antes de integrar.');
  const fonte=await lerDecis(empresa,d.conexao_id,d.empresa_decis,codigos,d.filial);
  const produtosFonte=new Map(fonte.produtos.map(p=>[p.codigo,p]));
  if(codigos.some(c=>!produtosFonte.has(c)))throw new Error('Um produto selecionado nao foi encontrado com cadastro valido no Decis.');
  const enderecosFonte=new Map(fonte.enderecos.map(e=>[e.localizacao,e]));
  const resumo={escopo:d.escopo,selecionados:ids.length,cadastros_atualizados:0,saldos_atualizados:0,localizacoes_preservadas:0,
    pendencias:[] as {produto_id?:string;filial?:string;endereco?:string;motivo:string}[],aplicado:aplicar};
  if(!aplicar)return {...resumo,produtos:fonte.produtos.length,enderecos_validos:selecionados.filter(e=>enderecosFonte.has(e.localizacao)).length,saldos_fisicos:fonte.saldos.length};
  const c=await banco.connect();
  try{
    await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
    if(d.escopo==='enderecos'){
      for(const local of selecionados){const origem=enderecosFonte.get(local.localizacao);
        if(!origem){resumo.pendencias.push({endereco:local.localizacao,motivo:'Endereco nao encontrado no padrao do Decis.'});continue;}
        await c.query(`UPDATE logistica_enderecos_wms SET nome_filial=$3,descricao_barracao=$4,descricao_corredor=$5,descricao_prateleira=$6,descricao_posicao=$7,alterado_em=NOW()
          WHERE empresa_id=$1 AND id=$2`,[empresa,local.id,origem.nome_filial,origem.descricao_barracao,origem.descricao_corredor,origem.descricao_prateleira,origem.descricao_posicao]);
        resumo.cadastros_atualizados++;
      }
    }else{
      for(const p of selecionados){const origem=produtosFonte.get(String(p.codigo_erp_decis))!;
        await c.query(`UPDATE produtos SET nome_interno=LEFT($3,180),descricao_interna=$3,ean_gtin=COALESCE($4,ean_gtin),codigo_fabricante=COALESCE(LEFT($5,80),codigo_fabricante),alterado_em=NOW(),alterado_por_usuario_id=$6
          WHERE empresa_id=$1 AND id=$2`,[empresa,p.id,origem.descricao,origem.ean,origem.referencia,usuario]);
        resumo.cadastros_atualizados++;
        if(d.escopo!=='estoque')continue;
        const locais=(await c.query('SELECT * FROM logistica_estoque_wms WHERE empresa_id=$1 AND produto_id=$2 AND ($3::TEXT IS NULL OR filial=$3) FOR UPDATE',[empresa,p.id,d.filial||null])).rows;
        const origemSaldos=[...fonte.saldos,...fonte.negativos].filter(s=>String(s.codigo)===String(p.codigo_erp_decis));
        const filiais=new Set<string>([...locais.map(s=>String(s.filial)),...origemSaldos.map(s=>String(s.filial)),...(d.filial?[d.filial]:[])]);
        for(const filial of filiais){
          const saldoOrigem=origemSaldos.filter(s=>String(s.filial)===filial);
          if(saldoOrigem.length>1)throw new Error('O Decis retornou saldo ambiguo para o produto/filial.');
          const alvo=Number(saldoOrigem[0]?.quantidade??0),estoques=locais.filter(s=>s.filial===filial);
          await c.query(`INSERT INTO logistica_saldos_decis_wms(empresa_id,produto_id,empresa_decis,filial,saldo) VALUES($1,$2,$3,$4,$5)
            ON CONFLICT(empresa_id,produto_id,empresa_decis,filial) DO UPDATE SET saldo=EXCLUDED.saldo,consultado_em=NOW()`,[empresa,p.id,d.empresa_decis,filial,alvo]);
          const pendencia=(motivo:string)=>resumo.pendencias.push({produto_id:String(p.id),filial,motivo});
          if(alvo<0){pendencia('Saldo negativo no Decis. Estoque operacional preservado.');continue;}
          const contando=(await c.query(`SELECT c.id FROM logistica_contagens_wms c LEFT JOIN logistica_contagem_itens_wms i ON i.sessao_id=c.id
            LEFT JOIN logistica_estoque_wms s ON s.id=i.estoque_id WHERE c.empresa_id=$1 AND c.filial=$2 AND c.status='ABERTO'
            AND (c.tipo='INVENTARIO' OR s.produto_id=$3) LIMIT 1`,[empresa,filial,p.id])).rowCount;
          if(contando){pendencia('Contagem aberta. Saldo operacional preservado ate finalizar.');continue;}
          const total=Math.round(estoques.reduce((n,s)=>n+Number(s.quantidade),0)*10000)/10000;
          if(total===alvo){resumo.localizacoes_preservadas+=estoques.filter(s=>s.endereco_id&&Number(s.quantidade)>0).length;continue;}
          if(estoques.some(s=>s.endereco_id||s.epc||s.numero_serie)||estoques.length>1){
            resumo.localizacoes_preservadas+=estoques.filter(s=>s.endereco_id&&Number(s.quantidade)>0).length;
            pendencia('Saldo diverge de unidades distribuidas/identificadas. Conciliar sem substituir a ultima localizacao.');continue;
          }
          if(estoques.length){await c.query('UPDATE logistica_estoque_wms SET quantidade=$3,atualizado_em=NOW() WHERE empresa_id=$1 AND id=$2',[empresa,estoques[0].id,alvo]);}
          else if(alvo>0){await c.query(`INSERT INTO logistica_estoque_wms(empresa_id,produto_id,filial,quantidade,origem,identificador_origem)
            VALUES($1,$2,$3,$4,'DECIS',$5)`,[empresa,p.id,filial,alvo,`DECIS:${d.empresa_decis}:${filial}:${p.codigo_erp_decis}:FISICO`]);}
          resumo.saldos_atualizados++;
        }
      }
    }
    await c.query('INSERT INTO logistica_sincronizacoes_wms(empresa_id,usuario_id,escopo,resumo) VALUES($1,$2,$3,$4::JSONB)',[empresa,usuario,d.escopo,JSON.stringify(resumo)]);
    await c.query('COMMIT');return resumo;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export async function statusSincronizacaoWms(empresa:number){
  return (await banco.query('SELECT id,escopo,resumo,criado_em FROM logistica_sincronizacoes_wms WHERE empresa_id=$1 ORDER BY id DESC LIMIT 10',[empresa])).rows;
}
