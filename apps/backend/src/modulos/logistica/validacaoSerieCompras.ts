import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

export function normalizarSerieCompra(valor:string){return valor.trim().toUpperCase();}
function modeloNormalizado(valor:string){
 return normalizarSerieCompra(valor).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/^(?:MODELO|MODEL|MOD\.?|REFERENCIA|REF\.?|PART NUMBER|P\/N|PN)(?:\s*[:#=]\s*|\s+)/,'').replace(/[^A-Z0-9]/g,'');
}
export function modeloNoLugarDaSerie(serie:string,referencias:unknown[],descricao=''){
 const candidatos=referencias.filter((v):v is string=>typeof v==='string'&&Boolean(v.trim()));
 const modeloDescricao=descricao.match(/(?:MODELO|MODEL|MOD\.)\s*[:=]\s*([^\s;,]+)/i)?.[1];
 if(modeloDescricao)candidatos.push(modeloDescricao);
 const lido=modeloNormalizado(serie);
 return Boolean(lido)&&candidatos.some(r=>{const modelo=modeloNormalizado(r);return Boolean(modelo)&&lido.includes(modelo);});
}
export const sqlValidarSerieCompra=`
 SET NOCOUNT ON; SET LOCK_TIMEOUT 3000;
 SELECT DISTINCT NULLIF(LTRIM(RTRIM(REFERENCIA)),'') referencia FROM dbo.CEESTRUTURA
 WHERE EMPRESA=@empresa AND ITEM=@codigo AND NULLIF(LTRIM(RTRIM(REFERENCIA)),'') IS NOT NULL;
 -- A igualdade direta usa I_NoSerie. Não aplique UPPER/TRIM à coluna indexada.
 SELECT TOP(1) C.FILIAL filial,C.ORCAMENTO romaneio,I.ITEM codigo
 FROM dbo.VDORCAMENTOI I INNER LOOP JOIN dbo.VDORCAMENTOC C
 ON C.EMPRESA=I.EMPRESA AND C.FILIAL=I.FILIAL AND C.ORCAMENTO=I.ORCAMENTO
 WHERE I.EMPRESA=@empresa AND I.NO_SERIE=@serie AND C.INSTRUCAO=52 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E';
 SELECT TOP(1) C.FILIAL filial,C.ORCAMENTO romaneio,N.Item codigo
 FROM dbo.VDOrcamentoINumeroSerie N INNER LOOP JOIN dbo.VDORCAMENTOC C
 ON C.EMPRESA=N.Empresa AND C.FILIAL=N.Filial AND C.ORCAMENTO=N.Orcamento
 WHERE N.Empresa=@empresa AND N.NumeroSerie=@serie AND C.INSTRUCAO=52 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E';
 SELECT TOP(1) ITEM codigo FROM dbo.CECODIGOBARRAS
 WHERE EMPRESA=@empresa AND CODIGOBARRAS=@serie AND ITEM<>@codigo;
`;
export async function validarSerieCompraDecis(empresa:number,contexto:{conexao_id:number;empresa_decis:number},codigo:number,valor:string,referencia?:string|null,descricao=''){
 const serie=normalizarSerieCompra(valor);
 if(modeloNoLugarDaSerie(serie,[referencia],descricao))return `O código ${serie} é o modelo/referência do produto ${codigo}, não o número de série. Leia a etiqueta S/N ou número de série do equipamento.`;
 const a=await abrirDecisIdentificacao(empresa,contexto);
 try{
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('codigo',sql.Int,codigo).input('serie',sql.VarChar(100),serie).query(sqlValidarSerieCompra);
  const sets=r.recordsets as sql.IRecordSet<Record<string,any>>[];
  if(modeloNoLugarDaSerie(serie,(sets[0]??[]).map(r=>r.referencia),descricao))return `O código ${serie} é o modelo/referência do produto ${codigo}, não o número de série. Leia a etiqueta S/N ou número de série do equipamento.`;
  const usada=sets[1]?.[0]??sets[2]?.[0];
  if(usada)return `A série ${serie} já foi utilizada em uma entrada no Decis: romaneio ${usada.romaneio}, filial ${usada.filial}, produto ${usada.codigo}. Leia outra série ou consulte Compras para revisar o registro.`;
  const outro=sets[3]?.[0];
  if(outro)return `O código ${serie} já está associado ao produto ${outro.codigo} no Decis. Ele não pode ser usado como série do produto ${codigo}. Confira a etiqueta S/N.`;
  return null;
 }finally{await a.pool.close();}
}
