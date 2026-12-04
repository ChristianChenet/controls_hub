type L=Record<string,any>;

// The relationship uses the full fiscal key on both sides. Note numbers alone
// are repeated between branches, people and series in Decis.
export const sqlVinculosMateriaisServico=`(
 SELECT D.Sequencia AS sequencia,D.EmpresaDevolucao AS empresa,D.FilialDevolucao AS filial,
  D.PessoaDevolucao AS pessoa,D.Entrada_SaidaDevolucao AS entrada_saida,D.Nota_FiscalDevolucao AS numero,
  RTRIM(D.SerieDevolucao) AS serie,D.Item AS item,D.Quantidade AS quantidade,D.SequenciaItemOrigem AS sequencia_item,
  CAST(NC.VALOR_TOTAL AS DECIMAL(28,2)) AS valor_nota,NC.ROMANEIO AS romaneio,
  CONVERT(VARCHAR(23),NC.DATA_EMISSAO,126) AS emissao,RTRIM(NC.NATUREZA) AS natureza,
  CASE WHEN NC.FLAG_CANCELADO='S' THEN 1 ELSE 0 END AS cancelada,
  ORC.INSTRUCAO AS instrucao,INS.DESCRICAO AS descricao_instrucao,
  CASE WHEN D.Quantidade>0 AND (D.Item>0 OR D.SequenciaItemOrigem>0) AND IT.linhas=1
    THEN CAST(IT.valor/NULLIF(IT.quantidade,0)*D.Quantidade AS DECIMAL(28,2)) END AS valor_itens_vinculados
 FROM dbo.VDNOTADEVOLUCAO D
 LEFT JOIN dbo.VDNOTAC NC ON NC.EMPRESA=D.EmpresaDevolucao AND NC.FILIAL=D.FilialDevolucao
  AND NC.PESSOA=D.PessoaDevolucao AND NC.ENTRADA_SAIDA=D.Entrada_SaidaDevolucao
  AND NC.NOTA_FISCAL=D.Nota_FiscalDevolucao AND NC.SERIE=D.SerieDevolucao
 OUTER APPLY(SELECT TOP 1 O.INSTRUCAO FROM dbo.VDORCAMENTOC O
  WHERE O.EMPRESA=NC.EMPRESA AND O.ORCAMENTO=NC.ROMANEIO
   AND (O.FILIAL=NC.FILIAL OR (NOT EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC EX
    WHERE EX.EMPRESA=NC.EMPRESA AND EX.FILIAL=NC.FILIAL AND EX.ORCAMENTO=NC.ROMANEIO)
    AND (SELECT COUNT(*) FROM dbo.VDORCAMENTOC UN WHERE UN.EMPRESA=NC.EMPRESA AND UN.ORCAMENTO=NC.ROMANEIO)=1))
  ORDER BY CASE WHEN O.FILIAL=NC.FILIAL THEN 0 ELSE 1 END,O.FILIAL) ORC
 OUTER APPLY(SELECT TOP 1 I.DESCRICAO FROM dbo.VDINSTRUCAO I WHERE I.INSTRUCAO=ORC.INSTRUCAO ORDER BY I.DESCRICAO) INS
 OUTER APPLY(SELECT COUNT(*) AS linhas,SUM(CAST(I.VALOR_TOTAL AS DECIMAL(28,6))) AS valor,
  SUM(CAST(I.QUANTIDADE AS DECIMAL(28,6))) AS quantidade FROM dbo.VDNOTAI I
  WHERE I.EMPRESA=NC.EMPRESA AND I.FILIAL=NC.FILIAL AND I.PESSOA=NC.PESSOA AND I.ENTRADA_SAIDA=NC.ENTRADA_SAIDA
   AND I.NOTA_FISCAL=NC.NOTA_FISCAL AND I.SERIE=NC.SERIE
   AND (D.Item IS NULL OR D.Item=0 OR I.ITEM=D.Item)
   AND (D.SequenciaItemOrigem IS NULL OR D.SequenciaItemOrigem=0 OR I.SEQUENCIA=D.SequenciaItemOrigem)
   AND D.Quantidade>0 AND (D.Item>0 OR D.SequenciaItemOrigem>0)) IT
 WHERE D.Empresa=N.EMPRESA AND D.Filial=N.FILIAL AND D.Pessoa=N.PESSOA AND D.Entrada_Saida=N.ENTRADA_SAIDA
  AND D.Nota_Fiscal=N.NOTA_FISCAL AND D.Serie=N.SERIE
 ORDER BY D.Sequencia FOR JSON PATH
)`;

const dinheiro=(texto:string)=>Number(texto.replace(/\./g,'').replace(',','.'));
const centavos=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;

export function comporNotasMateriaisServico(n:L){
 const notas:L[]=typeof n.notas_materiais_json==='string'?JSON.parse(n.notas_materiais_json||'[]'):n.notas_materiais_json??[];
 const texto=String(n.observacao_nota??'')+'\n'+String(n.descricao_completa??'');
 const valores=new Map<number,number[]>();
 // Values explicitly applied in this NFS-e take precedence over full note totals.
 const rx=/\bNF(?:-?e)?\s*[nº°.:#-]*\s*([\d.]+)(?:\s*\/\s*[A-Z0-9]+)?\s*[-–:]?\s*Valor\s*R\$\s*(\d[\d.]*,\d{2}|\d+(?:\.\d{2})?)/gi;
 for(const m of texto.matchAll(rx)){
  const numero=Number(m[1].replace(/\./g,'')),valor=dinheiro(m[2]);
  if(Number.isFinite(valor)){const anteriores=valores.get(numero)??[];if(!anteriores.includes(valor))anteriores.push(valor);valores.set(numero,anteriores);}
 }
 const grupos=new Map<string,L>();
 for(const r of notas){
  const chave=[r.empresa,r.filial,r.pessoa,r.entrada_saida,r.numero,r.serie].join(':');
  const g=grupos.get(chave)??{...r,valor_itens_vinculados:null,vinculos:[]};
  if(g.vinculos.some((v:L)=>Number(v.sequencia)===Number(r.sequencia)))continue;
  g.vinculos.push(r);grupos.set(chave,g);
 }
 const numeros=new Map<number,number>();for(const g of grupos.values())numeros.set(Number(g.numero),(numeros.get(Number(g.numero))??0)+1);
 const declaracao=n.valor_materiais==null?null:Number(n.valor_materiais);
 const somaIntegrais=centavos([...grupos.values()].reduce((s,r)=>s+Number(r.valor_nota??0),0));
 const integraisConferidos=declaracao!==null&&Number.isFinite(declaracao)&&Math.abs(somaIntegrais-declaracao)<=0.02;
 const linhas=[...grupos.values()].map(r=>{
  const explicitos=valores.get(Number(r.numero))??[];
  let valor:number|null=null,criterio='Não informado no vínculo';
  if(explicitos.length===1&&numeros.get(Number(r.numero))===1){valor=explicitos[0];criterio='Valor aplicado informado na NFS-e';}
  else if(r.vinculos.length&&r.vinculos.every((v:L)=>v.valor_itens_vinculados!=null)){
   valor=centavos(r.vinculos.reduce((s:number,v:L)=>s+Number(v.valor_itens_vinculados),0));criterio='Item e quantidade vinculados';
  }else if(integraisConferidos&&r.valor_nota!=null){valor=Number(r.valor_nota);criterio='Valor integral · soma conferida com a NFS-e';}
  const categoria=r.cancelada?'CANCELADA':Number(r.instrucao)===4503?'COMPLEMENTAR':r.instrucao==null?'NAO_IDENTIFICADO':'MATERIAIS';
  return {...r,valor_utilizado:valor==null?null:centavos(valor),criterio_valor:criterio,categoria,
   quantidade:r.vinculos.reduce((s:number,v:L)=>s+Number(v.quantidade??0),0)||null};
 });
 const somar=(tipo:string)=>centavos(linhas.filter(l=>l.categoria===tipo).reduce((s,l)=>s+Number(l.valor_utilizado??0),0));
 const materiais=somar('MATERIAIS'),complementar=somar('COMPLEMENTAR'),semClassificacao=somar('NAO_IDENTIFICADO');
 const apurado=centavos(materiais+complementar+semClassificacao);
 const completo=linhas.length>0&&linhas.every(l=>l.valor_utilizado!==null&&l.categoria!=='NAO_IDENTIFICADO'&&l.categoria!=='CANCELADA');
 const base=Number(n.valor),pct=(valor:number)=>base>0?Math.round(valor/base*1000000)/10000:null;
 const declarado=declaracao!==null&&Number.isFinite(declaracao)?declaracao:null;
 const diferenca=declarado===null?null:centavos(declarado-apurado);
 return {notas_materiais:linhas,materiais_vinculos_quantidade:linhas.length,composicao_materiais:{completa:completo,valor_declarado:declarado,valor_apurado:apurado,
  valor_materiais:materiais,valor_complementar:complementar,valor_sem_classificacao:semClassificacao,diferenca,
  valores_pendentes:linhas.filter(l=>l.valor_utilizado===null).length},
  percentual_materiais:n.percentual_materiais??(completo?pct(apurado):null),
  valor_materiais:declarado??(completo?apurado:null),
  valor_materiais_efetivos:materiais,valor_complementar:complementar,
  percentual_materiais_efetivos:completo?pct(materiais):null,percentual_complementar:completo?pct(complementar):null};
}
