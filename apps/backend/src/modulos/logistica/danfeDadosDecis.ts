import sql from 'mssql';
type R=Record<string,any>;
const t=(v:unknown)=>String(v??'').trim(),digits=(v:unknown)=>t(v).replace(/\D/g,'');
const dec=(v:unknown,places=2)=>{const n=Number(v??0);if(!Number.isFinite(n))throw Error('Valor fiscal inválido.');return n.toFixed(places)};
const date=(v:unknown)=>{if(v instanceof Date)return v.toISOString().slice(0,19);const s=t(v);if(!s)return '';const br=s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/);if(br)return `${br[3]}-${br[2]}-${br[1]}${br[4]?'T'+br[4]:''}`;if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.replace(' ','T').slice(0,19);throw Error('Data fiscal não reconhecida no Decis.');};
export function situacaoDanfe(n:R){
 let chave=t(n.CHAVEACESSO??n.chave_acesso)||t(n.CODIGOACESSO),valida=/^\d{44}$/.test(chave)&&chave.slice(20,22)==='55'&&Number(chave.slice(25,34))===Number(n.NOTA_FISCAL)&&Number(chave.slice(22,25))===Number(n.SERIE);
 if(valida){let soma=0,peso=2;for(let k=42;k>=0;k--){soma+=Number(chave[k])*peso;if(++peso>9)peso=2;}const mod=11-soma%11;valida=Number(chave[43])===(mod>=10?0:mod);}
 if(!valida)chave='';const proto=t(n.PROTOCOLORETORNO??n.protocolo_retorno).match(/^(\d{15})\s+(.+)$/),aut=Boolean(valida&&proto&&/^(100|150)\b/.test(t(n.RESPOSTARECEITA??n.resposta_receita))),cancelada=t(n.FLAG_CANCELADO??n.cancelado)==='S';
 const situacao=cancelada?'CANCELADA':aut?'AUTORIZADA':'NAO_AUTORIZADA';return{chave,protocolo:aut?proto:null,autorizada:aut&&!cancelada,situacao,marca_dagua:situacao==='CANCELADA'?'NF-e CANCELADA':situacao==='NAO_AUTORIZADA'?'NF-e NÃO AUTORIZADA - SEM VALOR FISCAL':''};
}
export async function carregarDadosDanfe(pool:sql.ConnectionPool,nota:R,permitirIrregulares=false){
 const req=Object.assign(pool.request(),{overrides:{requestTimeout:20000}});
 for(const [k,v]of Object.entries({empresa:nota.EMPRESA,filial:nota.FILIAL,pessoa:nota.PESSOA,numero:nota.NOTA_FISCAL}))req.input(k,sql.Int,Number(v));
 req.input('serie',sql.VarChar(20),t(nota.SERIE));
 const r=await req.query(`SET TRANSACTION ISOLATION LEVEL READ COMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
 SELECT N.*,E.CHAVEACESSO,E.PROTOCOLORETORNO,E.RESPOSTARECEITA,V.DEPARTAMENTO AS departamento_nf_id,D.DESCRICAO AS departamento_nf FROM dbo.VDNOTAC N
 LEFT JOIN dbo.CGVENDEDOR V ON V.VENDEDOR=N.VENDEDOR
 LEFT JOIN dbo.CGDEPTO D ON D.EMPRESA=N.EMPRESA AND D.DEPARTAMENTO=V.DEPARTAMENTO
 OUTER APPLY(SELECT TOP 1 CHAVEACESSO,PROTOCOLORETORNO,RESPOSTARECEITA FROM dbo.VDNOTAELETRONICA E WHERE E.EMPRESA=N.EMPRESA AND E.FILIAL=N.FILIAL AND E.PESSOA=N.PESSOA AND E.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND E.NOTA_FISCAL=N.NOTA_FISCAL AND E.SERIE=N.SERIE ORDER BY CASE WHEN SEQUENCIA=1 THEN 0 ELSE 1 END,SEQUENCIA DESC) E
 WHERE N.EMPRESA=@empresa AND N.FILIAL=@filial AND N.PESSOA=@pessoa AND N.ENTRADA_SAIDA='S' AND N.NOTA_FISCAL=@numero AND N.SERIE=@serie;
 SELECT I.*,RTRIM(C.DESCRICAO) descricao_cadastro,RTRIM(C.CODIGONCM) ncm_cadastro,C.ORIGEM origem_cadastro FROM dbo.VDNOTAI I LEFT JOIN dbo.CEITEM C ON C.EMPRESA=I.EMPRESA AND C.ITEM=I.ITEM WHERE I.EMPRESA=@empresa AND I.FILIAL=@filial AND I.PESSOA=@pessoa AND I.ENTRADA_SAIDA='S' AND I.NOTA_FISCAL=@numero AND I.SERIE=@serie ORDER BY I.SEQUENCIA;
 SELECT F.* FROM dbo.CGFILIAL F WHERE F.EMPRESA=@empresa AND F.FILIAL=@filial;
 SELECT T.TITULO,T.PARCELA,T.VALOR,T.VENCIMENTO AS DATAVENCIMENTO,T.DOCUMENTO,T.PORTADOR FROM dbo.NOTA_FINANCEIRO T WHERE T.EMPRESA=@empresa AND T.FILIAL=@filial AND T.PESSOA=@pessoa AND T.ENTRADA_SAIDA='S' AND T.NOTA_FISCAL=@numero AND T.SERIE=@serie ORDER BY T.PARCELA,T.SEQUENCIA OPTION(RECOMPILE,MAXDOP 1);`);
 const enderecos=await pool.request().input('empresa',sql.Int,Number(nota.EMPRESA)).input('filial',sql.Int,Number(nota.FILIAL)).input('pessoa',sql.Int,Number(nota.PESSOA)).input('numero',sql.Int,Number(nota.NOTA_FISCAL)).input('serie',sql.VarChar(20),t(nota.SERIE)).query(`SET LOCK_TIMEOUT 1500;SELECT * FROM dbo.VDNotaEndereco WHERE Empresa=@empresa AND Filial=@filial AND Pessoa=@pessoa AND Entrada_Saida='S' AND Nota_Fiscal=@numero AND Serie=@serie AND FlagPerfil IN(1,2) ORDER BY FlagPerfil,Sequencia;`);
 const sets=r.recordsets as sql.IRecordSet<R>[];
 return montarDadosDanfe(sets[0]?.[0],sets[1]??[],sets[2]??[],sets[3]??[],enderecos.recordset,permitirIrregulares);
}
/** Rendering DTO only: never signs, saves, or transmits a replacement NF-e XML. */
export function montarDadosDanfe(n:R|undefined,itens:R[],filiais:R[],parcelas:R[]=[],enderecos:R[]=[],permitirIrregulares=false){
 if(!n)throw Error('Nota fiscal não encontrada.');
 const estado=situacaoDanfe(n),{chave}=estado,proto=estado.protocolo;
 if(!permitirIrregulares&&!estado.autorizada)throw Error(estado.situacao==='CANCELADA'?'Nota fiscal cancelada.':'Chave e protocolo de autorização não conferem com esta NF-e.');
 const emit=chave?filiais.filter(f=>digits(f.CNPJ)===chave.slice(6,20)):filiais;if(emit.length!==1)throw Error('O emitente não foi identificado de forma única na filial da nota.');const f=emit[0];
 if(!t(f.RAZAO_SOCIAL)||!t(f.ENDERECO)||!t(f.CIDADE)||!t(f.UF)||!digits(f.INSCRICAO_ESTADUAL))throw Error('Cadastro fiscal do emitente incompleto.');
 const docDest=digits(n.CNPJ);if(![11,14].includes(docDest.length)||!t(n.NOMEPESSOA)||!t(n.ENDERECO)||!t(n.MUNICIPIO)||!t(n.UF)||!t(n.NATUREZA)||!n.DATA_EMISSAO)throw Error('Destinatário, endereço, natureza ou emissão não estão completos no Decis.');
 if(Number(n.VALOR_SERVICO)>0)throw Error('Nota com serviço conjugado: é necessário conferir o mapeamento de ISS no banco do Decis.');
 if(!itens.length||itens.some(i=>Number(i.QUANTIDADE)<=0||!t(i.DESCRICAO||i.descricao_cadastro)||!/^\d{8}$/.test(digits(i.ncm_cadastro))||i.CST==null||!t(i.UNIDADE)))throw Error('Produtos, NCM, situação tributária, unidade ou quantidade incompletos.');
 const totalItens=itens.reduce((s,i)=>s+Number(i.VALOR_TOTAL),0),totalProdutos=Number(n.VALOR_PRODUTO),total=Number(n.VALOR_TOTAL);
 if(Math.abs(totalItens-totalProdutos)>0.02)throw Error(`Total dos produtos divergente: itens ${dec(totalItens)}, cabeçalho ${dec(totalProdutos)}.`);
 const desconto=Number(n.VALOR_DESCONTO??0);
 const calculado=totalProdutos-desconto+Number(n.VALOR_FRETE??0)+Number(n.VALOR_SEGURO??0)+Number(n.VALOR_OUTRAS_DESPESAS??0)+Number(n.VALOR_IPI??0)+Number(n.VALOR_SUBS_TRIB??0);
 if(Math.abs(calculado-total)>0.03)throw Error(`O total da nota não fecha com produtos, descontos, frete e impostos (${dec(calculado)} / ${dec(total)}). Confira os dados fiscais desta nota no Decis.`);
 const soma=(k:string)=>itens.reduce((s,i)=>s+Number(i[k]??0),0);
 for(const [campo,totalCampo]of [['VALOR_ICMS','VALOR_ICMS'],['VALOR_IPI','VALOR_IPI'],['VALOR_SUBST','VALOR_SUBS_TRIB']])if(Math.abs(soma(campo)-Number(n[totalCampo]??0))>0.03)throw Error('Impostos dos itens divergem do cabeçalho. É necessário conferir a nota.');
 const endereco=(o:R)=>({xLgr:t(o.ENDERECO),nro:t(o.NUMEROENDERECO??o.NUMERO),xCpl:t(o.Complemento),xBairro:t(o.BAIRRO),cMun:t(o.CODIGOMUNICIPIO),xMun:t(o.CIDADE||o.MUNICIPIO),UF:t(o.UF),CEP:digits(o.CEP),fone:digits(o.TELEFONE||o.FONE),cPais:'1058',xPais:'BRASIL'});
 const ide={situacaoFiscal:estado.situacao,cUF:chave.slice(0,2),natOp:t(n.NATUREZA),mod:'55',serie:String(Number(n.SERIE)),nNF:String(n.NOTA_FISCAL),dhEmi:date(n.DATA_EMISSAO),dhSaiEnt:date(n.DATA_MOVIMENTACAO),tpNF:'1',tpImp:'1',tpEmis:chave[34]||'1',tpAmb:'1',finNFe:String(n.FlagFinalidade||1),idDest:/^[67]/.test(String(n.MOVIMENTACAO_FISCAL))?'2':'1'};
 const det=itens.map((i,index)=>{
  const cst=digits(i.CST).padStart(2,'0'),origem=digits(i.origem_cadastro||0),icms:R={orig:origem,...(Number(cst)>=100?{CSOSN:cst}:{CST:cst}),modBC:String(i.ModalidadeBCIcms??3),vBC:dec(i.VALOR_BASE_ICMS),pICMS:dec(i.ALIQUOTA_ICMS),vICMS:dec(i.VALOR_ICMS),vBCST:dec(i.VALOR_BASE_SUBST),pICMSST:dec(i.AliqIcmsSubsTrib),vICMSST:dec(i.VALOR_SUBST)};
  const imposto:R={ICMS:{[(Number(cst)>=100?'ICMSSN':'ICMS')+cst]:icms},IPI:{IPITrib:{CST:t(i.CSTIPI||'99'),vBC:dec(i.ValorBCIPI),pIPI:dec(i.ALIQUOTA_IPI),vIPI:dec(i.VALOR_IPI)}},PIS:{PISAliq:{CST:t(i.CSTPIS||'99'),vBC:dec(i.ValorBCoPIS),pPIS:dec(i.AliqPercPIS),vPIS:dec(i.ValorPIS)}},COFINS:{COFINSAliq:{CST:t(i.CSTCOFINS||'99'),vBC:dec(i.ValorBCoCOFINS),pCOFINS:dec(i.AliqPercCOFINS),vCOFINS:dec(i.ValorCOFINS)}},vTotTrib:dec(i.ValorTotalTributacao)};
  if(Number(i.ValorInternaICMSDestino)||Number(i.ValorPartilhaICMSOrigem)||Number(i.ValorICMSCombatePobreza))imposto.ICMSUFDest={vBCUFDest:dec(i.BaseCalculoICMSDestino),pFCPUFDest:dec(i.AliquotaICMSCombatePobreza),pICMSUFDest:dec(i.AliquotaInternaICMSDestino),pICMSInter:dec(i.AliquotaInterestadualICMS),pICMSInterPart:dec(i.AliquotaPartilhaICMSDestino),vFCPUFDest:dec(i.ValorICMSCombatePobreza),vICMSUFDest:dec(i.ValorInternaICMSDestino),vICMSUFRemet:dec(i.ValorPartilhaICMSOrigem)};
  return {$:{nItem:String(index+1)},prod:{cProd:String(i.ITEM),cEAN:'SEM GTIN',xProd:t(i.DESCRICAO||i.descricao_cadastro),NCM:digits(i.ncm_cadastro),CFOP:digits(i.MOVIMENTACAOFISCAL||n.MOVIMENTACAO_FISCAL),uCom:t(i.UNIDADE),qCom:dec(i.QUANTIDADE,4),vUnCom:dec(i.VALOR_UNITARIO,10),vProd:dec(i.VALOR_TOTAL),vDesc:dec(Number(i.VALOR_DESCONTO_TOTAL??0)===0&&Number(i.VALOR_DESCONTO??0)>0?Number(i.VALOR_DESCONTO):Number(i.VALOR_DESCONTO_TOTAL??0)),uTrib:t(i.UnidadeTributada||i.UNIDADE),qTrib:dec(i.QuantidadeTributada||i.QUANTIDADE,4),vUnTrib:dec(i.PrecoUnitarioTributado||i.VALOR_UNITARIO,10),indTot:'1'},imposto,infAdProd:t(i.InformacoesAdicionais)};
 });
 const ecommerce=t(n.departamento_nf).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'')==='ECOMMERCE';
 const inf={ide,emit:{semMarcaFantasia:ecommerce,xNome:t(f.RAZAO_SOCIAL),xFant:t(f.FANTASIA),CNPJ:digits(f.CNPJ),IE:digits(f.INSCRICAO_ESTADUAL),IEST:t(n.INSCR_SUBST_TRIB),iEST:t(n.INSCR_SUBST_TRIB),CRT:t(f.LEISIMPLES)==='S'?'1':'3',enderEmit:endereco(f)},dest:{xNome:t(n.NOMEPESSOA),[docDest.length===11?'CPF':'CNPJ']:docDest,IE:t(n.INSCR_ESTADUAL),indIEDest:t(n.INSCR_ESTADUAL)==='ISENTO'?'2':digits(n.INSCR_ESTADUAL)?'1':'9',enderDest:endereco(n)},det,total:{ICMSTot:{vBC:dec(n.VALOR_BASE_ICMS),vICMS:dec(n.VALOR_ICMS),vBCST:dec(n.VALOR_BASE_SUBS_TRIB),vST:dec(n.VALOR_SUBS_TRIB),vProd:dec(n.VALOR_PRODUTO),vFrete:dec(n.VALOR_FRETE),vSeg:dec(n.VALOR_SEGURO),vDesc:dec(desconto),vII:dec(soma('ValorImpostoImportacao')),vIPI:dec(n.VALOR_IPI),vPIS:dec(soma('ValorPIS')),vCOFINS:dec(soma('ValorCOFINS')),vOutro:dec(n.VALOR_OUTRAS_DESPESAS),vNF:dec(n.VALOR_TOTAL),vTotTrib:dec(n.ValorTotalTributacao),vFCPUFDest:dec(soma('ValorICMSCombatePobreza')),vICMSUFDest:dec(soma('ValorInternaICMSDestino')),vICMSUFRemet:dec(soma('ValorPartilhaICMSOrigem'))}},transp:{modFrete:({'1':'0','2':'1','3':'2','4':'3','5':'4','9':'9'} as R)[t(n.TIPO_FRETE)]??t(n.TIPO_FRETE),transporta:{xNome:t(n.NOME_TRANSP),CNPJ:digits(n.CNPF_TRANSP),IE:t(n.INSCR_ESTADUAL_TRANSP),xEnder:t(n.ENDERECO_TRANSP),xMun:t(n.MUNICIPIO_TRANSP),UF:t(n.UF_TRANSP)},veicTransp:{placa:t(n.PLACA_TRANSP),UF:t(n.UF_VEICULO_TRANSP)},vol:{qVol:String(Number(n.QTDE_VOLUMES??0)),esp:t(n.ESPECIE),marca:t(n.MARCA),nVol:t(n.NUMERO),pesoL:dec(n.PESO_LIQUIDO,3),pesoB:dec(n.PESO_BRUTO,3)}},infAdic:{infCpl:[t(n.OBSERVACAO),t(n.DADOS_ADICIONAIS),t(n.OBSERVACAOAUX),t(n.DADOS_ADICIONAISAUX)].filter(Boolean).join('\n')}};
 const cobr=parcelas.length?{fat:{nFat:String(n.NOTA_FISCAL),vOrig:dec(total),vDesc:'0.00',vLiq:dec(total)},dup:parcelas.map(p=>({nDup:[t(p.TITULO),t(p.PARCELA)].filter(Boolean).join('/'),dVenc:date(p.DATAVENCIMENTO).slice(0,10),vDup:dec(p.VALOR)}))}:undefined;
 const entregas=[...new Map(enderecos.filter(e=>Number(e.FlagPerfil)===2).map(e=>[JSON.stringify([e.Logradouro,e.Numero,e.Complemento,e.Bairro,e.NomeMunicipio,e.UF,e.CEP]),e])).values()];
 if(entregas.length>1)throw Error('Mais de um endereço de entrega na nota. Confira os dados fiscais desta nota no Decis.');
 const montarEndereco=(e:R)=> ({xNome:t(e.Nome),xLgr:[t(e.TipoLogradouro),t(e.Logradouro)].filter(Boolean).join(' '),nro:t(e.Numero),xCpl:t(e.Complemento),xBairro:t(e.Bairro),cMun:t(e.CodigoMunicipio),xMun:t(e.NomeMunicipio),UF:t(e.UF),CEP:digits(e.CEP),fone:digits(e.Telefone),...(digits(e.CNPJCPF)?{[digits(e.CNPJCPF).length===11?'CPF':'CNPJ']:digits(e.CNPJCPF)}:{})});
 const e=entregas[0],entrega=e?montarEndereco(e):undefined;
 const retiradas=[...new Map(enderecos.filter(e=>Number(e.FlagPerfil)===1).map(e=>[JSON.stringify([e.Logradouro,e.Numero,e.Complemento,e.Bairro,e.NomeMunicipio,e.UF,e.CEP]),e])).values()];
 if(retiradas.length>1)throw Error('Mais de um endereço de retirada vinculado à nota. Confira o cadastro fiscal no Decis.');
 const retirada=retiradas[0]?montarEndereco(retiradas[0]):undefined;
 if(entrega&&(!entrega.xLgr||!entrega.xMun||!entrega.UF))throw Error('Endereço específico de entrega incompleto. Confira os dados fiscais desta nota no Decis.');
 if(entrega)inf.infAdic.infCpl+='\nLOCAL DE ENTREGA: '+[entrega.xLgr,entrega.nro,entrega.xCpl,entrega.xBairro,entrega.xMun+'/'+entrega.UF,entrega.CEP].filter(Boolean).join(', ');
 if(retirada)inf.infAdic.infCpl+='\nLOCAL DE RETIRADA: '+[retirada.xLgr,retirada.nro,retirada.xCpl,retirada.xBairro,retirada.xMun+'/'+retirada.UF,retirada.CEP].filter(Boolean).join(', ');
 const infNFe={$:{Id:'NFe'+chave},...inf,...(retirada?{retirada}:{}),...(entrega?{entrega}:{}),...(cobr?{cobr}:{})};
 const prot={chNFe:chave,nProt:proto?.[1]??'',dhRecbto:proto?date(proto[2]):'',cStat:proto?t(n.RESPOSTARECEITA).slice(0,3):'',tpAmb:'1'};
 return {inf:infNFe,proc:{NFe:{infNFe},protNFe:{infProt:prot}},chave,ecommerce,departamento_nf_id:n.departamento_nf_id??null,departamento_nf:t(n.departamento_nf),origem:'DADOS_DECIS',situacao:estado.situacao,marca_dagua:estado.marca_dagua};
}

