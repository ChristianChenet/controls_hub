import sql from 'mssql';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {consultarEntradaCompras} from './entradaCompras.js';
import {lerReplicaCompras,iniciarReplicaCompras,estadoReplicaCompras} from './replicaCompras.js';
export {estadoReplicaCompras};
export function iniciarSincronizacaoCompras(log:{warn:(dados:object,mensagem:string)=>void}){return iniciarReplicaCompras(carregarFonteCompras,log);}
export const etapasWorkflowCompras=[
 {codigo:'AGUARDANDO',nome:'Aguardando Recebimento',cor:'#b87522'},
 {codigo:'PARCIAL',nome:'Recebimento Parcial',cor:'#d39b1e'},
 {codigo:'FALTA',nome:'Recebimento com Falta de Equipamento',cor:'#c42d47'},
 {codigo:'AVARIA',nome:'Recebimento com Equipamento Avariado',cor:'#a9486d'},
 {codigo:'RECEBIDO',nome:'Equipamento Recebido',cor:'#13856e'},
];
type R=Record<string,any>;
const chave=(n:R)=>[n.filial,n.fornecedor,n.numero,String(n.serie).trim()].join(':');
const data=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).default('');
const filtros=z.object({fornecedor:z.string().max(12000).default(''),nota:z.string().max(120).default(''),
 data_inicial:data,data_final:data,equipamentos:z.string().max(12000).default(''),referencias:z.string().max(12000).default(''),
 entrada_inicial:data,entrada_final:data,conferencia_inicial:data,conferencia_final:data,finalizacao_inicial:data,finalizacao_final:data,
 atualizar:z.enum(['0','1']).default('0')});

export function etapasNotaCompra(n:R,e?:R,recebimentos:R[]=[],contados=0,esperado=0,produtos:R[]=[]){
 const abertas=recebimentos.filter(r=>!r.resolvido_em);
 const falta=abertas.some(r=>r.divergencias?.some((d:R)=>d.tipo==='FALTA'));
 const avaria=abertas.some(r=>r.avarias?.length);
 const etapas:string[]=[];if(falta)etapas.push('FALTA');if(avaria)etapas.push('AVARIA');
 const recebeu=Boolean(e?.recebido_liberado_em)||Boolean(n.conferida)||Boolean(e?.status==='INTEGRADA'&&esperado>0&&contados===esperado);
 if(recebeu&&!falta&&!avaria)return ['RECEBIDO'];
 const ultimas=new Map<number,R>();for(const r of [...recebimentos].sort((a,b)=>Number(b.id??0)-Number(a.id??0)))for(const d of r.divergencias??[])if(!ultimas.has(d.produto))ultimas.set(d.produto,d);
 const parcial=[...ultimas.values()].some(d=>d.tipo==='PARCIAL'&&(!produtos.length||produtos.some(p=>p.codigo===d.produto&&p.contados<p.esperado)));
 if(esperado>contados&&((e?.status==='EM_CONFERENCIA'&&contados>0)||parcial))etapas.push('PARCIAL');
 if(!etapas.length)etapas.push(contados>0?'PARCIAL':'AGUARDANDO');return etapas;
}
export async function carregarFonteCompras(empresa:number,inicio:string,fim:string){
 const a=await abrirDecisIdentificacao(empresa);try{
 // Consulta exclusiva do worker. A tela nunca aguarda esta conexão.
 (a.pool as sql.ConnectionPool & {config:sql.config}).config.requestTimeout=90000;
 const conhecidas=(await banco.query('SELECT filial,fornecedor,numero,serie FROM logistica_compras_recebidas_decis WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3',[empresa,a.conexao,a.empresa])).rows;
 const xmlSerie=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const recebidasXml='<n>'+conhecidas.map(n=>'<i f="'+Number(n.filial)+'" p="'+Number(n.fornecedor)+'" n="'+n.numero+'" s="'+xmlSerie(n.serie)+'"/>').join('')+'</n>';
 const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('recebidas',sql.NVarChar(sql.MAX),recebidasXml).input('inicio',sql.VarChar(10),inicio||null).input('fim',sql.VarChar(10),fim||null).query(`
 SET NOCOUNT ON; SET DEADLOCK_PRIORITY LOW; SET LOCK_TIMEOUT 8000;
 SELECT n.NOTA_FISCAL numero,n.FILIAL filial,n.PESSOA fornecedor,RTRIM(n.SERIE) serie,
 COALESCE(NULLIF(RTRIM(n.NOMEPESSOA),''),CONVERT(varchar(20),n.PESSOA)) nome,
 CONVERT(varchar(10),n.DATA_EMISSAO,23) emissao,CONVERT(varchar(19),n.DATA_MOVIMENTACAO,126) entrada_em,
 CONVERT(varchar(19),n.DataHoraConferencia,126) conferencia_em,
 CONVERT(bit,CASE WHEN n.DataHoraConferencia IS NOT NULL OR (c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E') THEN 1 ELSE 0 END) conferida,
 n.VALOR_TOTAL valor,n.PESO_BRUTO peso,n.QTDE_VOLUMES volumes,n.ROMANEIO romaneio,
 COALESCE(NULLIF(c.FilialEstoque,0),NULLIF(n.FilialEstoque,0),n.FILIAL) filial_estoque,
 NULLIF(RTRIM(n.CODIGOACESSO),'') chave
 INTO #notas FROM dbo.VDNOTAC n JOIN dbo.VDORCAMENTOC c
 ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO
 WHERE n.EMPRESA=@empresa AND n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N'
 AND (@inicio IS NULL OR n.DATA_EMISSAO>=CONVERT(date,@inicio,23))
 AND (@fim IS NULL OR n.DATA_EMISSAO<DATEADD(day,1,CONVERT(date,@fim,23)))
 AND ((c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E') OR EXISTS(SELECT 1 FROM dbo.VDINSTRUCAO_MOVIMENTACAO m JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HISTORICO
 WHERE m.EMPRESA=n.EMPRESA AND m.INSTRUCAO=c.INSTRUCAO AND m.TIPOQUANTIDADE=8 AND h.ENTRADA_SAIDA='E'));
 CREATE UNIQUE CLUSTERED INDEX IX_compras_notas ON #notas(filial,fornecedor,numero,serie);
 -- Reconhece baixas manuais recentes sem depender da marca DataHoraConferencia.
 -- As compras parciais integradas pelo Hub são tratadas pelo seu próprio histórico acumulado.
 DECLARE @conhecidasXml xml=CONVERT(xml,@recebidas);
 SELECT i.value('@f','int') filial,i.value('@p','int') fornecedor,i.value('@n','bigint') numero,i.value('@s','varchar(12)') serie
 INTO #comprasConhecidas FROM @conhecidasXml.nodes('/n/i') r(i);
 CREATE INDEX IX_compras_conhecidas ON #comprasConhecidas(filial,fornecedor,numero,serie);
 SELECT n.filial_estoque filial,n.fornecedor pessoa,MIN(CONVERT(date,n.emissao,23)) inicio
 INTO #comprasAlvos FROM #notas n
 LEFT JOIN #comprasConhecidas k ON k.filial=n.filial AND k.fornecedor=n.fornecedor AND k.numero=n.numero AND k.serie=n.serie
 WHERE n.conferida=0 AND k.numero IS NULL GROUP BY n.filial_estoque,n.fornecedor;
 CREATE UNIQUE CLUSTERED INDEX IX_compras_alvos ON #comprasAlvos(filial,pessoa);
 SELECT c.FILIAL filial,c.PESSOA pessoa,c.ORCAMENTO romaneio,c.DATA_ORCAMENTO ocorreu_em,
 REPLACE(REPLACE(REPLACE(REPLACE(CONVERT(nvarchar(max),o.OBSERVACAO),N'.',N''),N':',N' '),CHAR(13),N' '),CHAR(10),N' ')+N' ' observacao
 INTO #comprasBaixas FROM #comprasAlvos a
 JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=@empresa AND c.FILIAL=a.filial AND c.PESSOA=a.pessoa AND c.DATA_ORCAMENTO>=a.inicio
 JOIN dbo.VDORCAMENTOOBS o ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO
 WHERE c.INSTRUCAO=52 AND c.STATUS_ESTOQUE='E' AND c.SITUACAO='E'
 AND CONVERT(nvarchar(max),o.OBSERVACAO) LIKE N'%Notas Fiscais:%'
 AND NOT EXISTS(SELECT 1 FROM dbo.CSH_EntradaComprasParcelas r WHERE r.Empresa=c.EMPRESA AND r.FilialEstoque=c.FILIAL AND r.Romaneio=c.ORCAMENTO);
 CREATE INDEX IX_compras_baixas ON #comprasBaixas(filial,pessoa,ocorreu_em);
 UPDATE n SET conferida=1,conferencia_em=CONVERT(varchar(19),b.ocorreu_em,126)
 FROM #notas n CROSS APPLY(SELECT TOP(1) b.ocorreu_em FROM #comprasBaixas b
 WHERE b.filial=n.filial_estoque AND b.pessoa=n.fornecedor AND b.ocorreu_em>=CONVERT(date,n.emissao,23)
 AND CHARINDEX(N' '+CONVERT(nvarchar(12),n.numero)+N' ',b.observacao)>0 ORDER BY b.ocorreu_em,b.romaneio) b
 WHERE n.conferida=0;
 SELECT * FROM #notas ORDER BY emissao,filial,numero;
 SELECT n.filial,n.fornecedor,n.numero,n.serie,i.ITEM codigo,RTRIM(p.DESCRICAO) descricao,
 MAX(r.referencia) referencia,CASE WHEN p.ComposicaoVolume=2 THEN 2 ELSE 1 END volumes,
 SUM(CONVERT(decimal(20,6),i.QUANTIDADE))*CASE WHEN p.ComposicaoVolume=2 THEN 2 ELSE 1 END esperado,
 SUM(CONVERT(decimal(20,6),i.QUANTIDADE)) quantidade,
 SUM(CONVERT(decimal(20,6),i.QUANTIDADE)*i.VALOR_UNITARIO) valor
 FROM #notas n JOIN dbo.VDNOTAI i ON i.EMPRESA=@empresa AND i.FILIAL=n.filial AND i.PESSOA=n.fornecedor AND i.NOTA_FISCAL=n.numero AND i.SERIE=n.serie AND i.ENTRADA_SAIDA='E'
 JOIN dbo.CEITEM p ON p.EMPRESA=i.EMPRESA AND p.ITEM=i.ITEM
 OUTER APPLY(SELECT MAX(NULLIF(RTRIM(e.REFERENCIA),'')) referencia FROM dbo.CEESTRUTURA e WHERE e.EMPRESA=i.EMPRESA AND e.ITEM=i.ITEM) r
 GROUP BY n.filial,n.fornecedor,n.numero,n.serie,i.ITEM,p.DESCRICAO,p.ComposicaoVolume;
 `);const sets=r.recordsets as sql.IRecordSet<R>[];return {notas:sets[0]??[],itens:sets[1]??[],conexao_id:Number(a.conexao),empresa_decis:a.empresa};
 }finally{await a.pool.close();}
}
export async function opcoesWorkflowCompras(empresa:number,body:unknown){
 const d=z.object({inicio:data,fim:data}).parse(body),base=await lerReplicaCompras(empresa,d.inicio,d.fim,false),equipamentos=new Map<string,string>(),referencias=new Set<string>(),fornecedores=new Map<string,string>();
 for(const p of base.itens){equipamentos.set(String(p.codigo),p.descricao);if(p.referencia)referencias.add(p.referencia);}
 for(const n of base.notas)fornecedores.set(String(n.fornecedor),n.nome);
 return {atualizado_em:base.atualizado_em,sincronizacao:base.sincronizacao,equipamentos:[...equipamentos].map(([codigo,descricao])=>({codigo,descricao})),referencias:[...referencias].map(v=>({codigo:v,descricao:v})),fornecedores:[...fornecedores].map(([codigo,descricao])=>({codigo,descricao}))};
}
const diaRecebimento=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'});
const periodo=(valor:unknown,inicio:string,fim:string)=>{if(!inicio&&!fim)return true;const texto=String(valor??'');const d=valor instanceof Date?diaRecebimento.format(valor):/[Zz]|[+-]\d{2}:\d{2}$/.test(texto)?diaRecebimento.format(new Date(texto)):texto.slice(0,10);return Boolean(d)&&(!inicio||d>=inicio)&&(!fim||d<=fim);};
export async function consultarWorkflowCompras(empresa:number,body:unknown){
 const d=filtros.parse(body),comeco=Date.now();for(const[a,b]of [[d.data_inicial,d.data_final],[d.entrada_inicial,d.entrada_final],[d.conferencia_inicial,d.conferencia_final],[d.finalizacao_inicial,d.finalizacao_final]])if(a&&b&&a>b)throw new Error('A data inicial deve ser anterior à data final.');
 const [base,locais,rs,leituras,legadas]=await Promise.all([
 lerReplicaCompras(empresa,d.data_inicial,d.data_final,d.atualizar==='1'),
 banco.query('SELECT * FROM logistica_entradas_compras WHERE empresa_id=$1',[empresa]),
 banco.query(`SELECT r.*,u.nome conferente,u2.nome resolvido_por_nome FROM logistica_compras_recebimentos r JOIN logistica_entradas_compras e ON e.id=r.entrada_id JOIN usuarios u ON u.id=r.conferido_por LEFT JOIN usuarios u2 ON u2.id=r.resolvido_por WHERE e.empresa_id=$1`,[empresa]),
 banco.query(`SELECT l.entrada_id,l.produto,count(*)::int contados,COUNT(*) FILTER(WHERE l.avariada)::int avariados,MAX(l.criado_em) ultima FROM logistica_entradas_compras_leituras l JOIN logistica_entradas_compras e ON e.id=l.entrada_id WHERE e.empresa_id=$1 GROUP BY l.entrada_id,l.produto`,[empresa]),banco.query('SELECT filial,fornecedor,numero,serie,conexao_id,empresa_decis,recebido_em::text recebido_em,origem FROM logistica_compras_recebidas_decis WHERE empresa_id=$1',[empresa])]);
 const recebidas=new Map(legadas.rows.filter(n=>Number(n.conexao_id)===base.conexao_id&&Number(n.empresa_decis)===base.empresa_decis).map(n=>[chave(n),n]));
 const entradas=new Map(locais.rows.filter(e=>Number(e.conexao_id)===base.conexao_id&&Number(e.empresa_decis)===base.empresa_decis).map(e=>[chave(e),e])),itens=new Map<string,R[]>(),recebimentos=new Map<string,R[]>(),contagens=new Map<string,R[]>();
 for(const p of base.itens){const k=chave(p);if(!itens.has(k))itens.set(k,[]);itens.get(k)!.push(p);}
 for(const r of rs.rows){if(!recebimentos.has(r.entrada_id))recebimentos.set(r.entrada_id,[]);recebimentos.get(r.entrada_id)!.push(r);}
 for(const r of leituras.rows){if(!contagens.has(r.entrada_id))contagens.set(r.entrada_id,[]);contagens.get(r.entrada_id)!.push(r);}
 const equipamentos=new Map<string,string>(),referencias=new Set<string>(),fornecedores=new Map<string,string>();
 const cards=base.notas.map<R>(n=>{
 const e=entradas.get(chave(n)),l=e?contagens.get(e.id)??[]:[],r=e?recebimentos.get(e.id)??[]:[];
 const produtos=(itens.get(chave(n))??[]).map<R>(p=>({...p,esperado:Number(p.esperado),contados:l.find(v=>v.produto===p.codigo)?.contados??0,avariados:l.find(v=>v.produto===p.codigo)?.avariados??0}));
 for(const p of produtos){equipamentos.set(String(p.codigo),p.descricao);if(p.referencia)referencias.add(p.referencia);}fornecedores.set(String(n.fornecedor),n.nome);
 const contados=l.reduce((s,p)=>s+p.contados,0),esperado=produtos.reduce((s,p)=>s+p.esperado,0);
 const legado=recebidas.get(chave(n)),parcialGerenciado=r.some(v=>v.retorno_decis)&&contados<esperado&&!n.conferida;
 const conferida=Boolean(n.conferida||(legado&&!parcialGerenciado));
 const conferencia_decis=n.conferencia_em??(!parcialGerenciado?legado?.recebido_em:null);
 const ultima=[...l.map(p=>new Date(p.ultima).toISOString()),...r.map(v=>new Date(v.criado_em).toISOString())].sort().at(-1)??conferencia_decis;
 const entrada_em=r.filter(v=>v.integrado_em&&v.retorno_decis).map(v=>new Date(v.integrado_em).toISOString()).sort()[0]??conferencia_decis;
 const finalizado_em=e?.recebido_liberado_em??(e?.status==='INTEGRADA'?e.alterado_em:null)??conferencia_decis;
 return {...n,conferida,entrada_em,filial_estoque:e?.nota.destino_estoque??n.filial_estoque,conexao_id:base.conexao_id,empresa_decis:base.empresa_decis,id:chave(n),entrada_id:e?.id??null,status:e?.status,contados,esperado,produtos,recebimentos:r,ultima_conferencia:ultima,finalizado_em,
 etapas:etapasNotaCompra({...n,conferida},e,r,contados,esperado,produtos)};
 }).filter(n=>n.produtos.length);
 const termos=d.fornecedor.trim().toLocaleLowerCase('pt-BR'),fornecedoresFiltro=termos.split(',').filter(Boolean),notas=d.nota.split(/[;,\s]+/).filter(Boolean),eq=d.equipamentos.split(',').filter(Boolean),refs=d.referencias.split(',').filter(Boolean);
 const filtrados=cards.filter(n=>(!termos||fornecedoresFiltro.includes(String(n.fornecedor))||n.nome.toLocaleLowerCase('pt-BR').includes(termos))&&(!notas.length||notas.includes(String(n.numero))||notas.includes(String(n.chave)))&&(!eq.length||n.produtos.some((p:R)=>eq.includes(String(p.codigo))))&&(!refs.length||n.produtos.some((p:R)=>refs.includes(p.referencia)))&&periodo(n.entrada_em,d.entrada_inicial,d.entrada_final)&&periodo(n.ultima_conferencia,d.conferencia_inicial,d.conferencia_final)&&(!n.etapas.includes('RECEBIDO')||periodo(n.finalizado_em,d.finalizacao_inicial,d.finalizacao_final)));
 return {cards:filtrados,opcoes:{etapas:etapasWorkflowCompras,equipamentos:[...equipamentos].map(([codigo,descricao])=>({codigo,descricao})),referencias:[...referencias].map(v=>({codigo:v,descricao:v})),fornecedores:[...fornecedores].map(([codigo,descricao])=>({codigo,descricao}))},atualizado_em:base.atualizado_em,sincronizacao:base.sincronizacao,consulta_ms:Date.now()-comeco};
}
export async function detalharWorkflowCompras(empresa:number,body:unknown){
 const d=z.object({filial:z.number().int().positive(),fornecedor:z.number().int().positive(),numero:z.number().int().positive(),serie:z.string().max(12),entrada_id:z.coerce.number().int().positive().nullable().optional(),conexao_id:z.coerce.number().int().positive().optional(),empresa_decis:z.coerce.number().int().positive().optional()}).parse(body);
 const id=d.entrada_id??(await banco.query(`SELECT id FROM logistica_entradas_compras WHERE empresa_id=$1 AND filial=$2 AND fornecedor=$3 AND numero=$4 AND serie=$5 AND ($6::bigint IS NULL OR conexao_id=$6) AND ($7::int IS NULL OR empresa_decis=$7) ORDER BY id DESC LIMIT 1`,[empresa,d.filial,d.fornecedor,d.numero,d.serie,d.conexao_id??null,d.empresa_decis??null])).rows[0]?.id;
 if(!id)return {sessao:null,eventos:[]};
 const sessao=await consultarEntradaCompras(empresa,Number(id));
 if(chave(sessao.nota)!==chave(d))throw new Error('A conferência não pertence à nota selecionada.');
 const eventos=(await banco.query(`SELECT e.*,u.nome usuario FROM logistica_entradas_compras_eventos e JOIN usuarios u ON u.id=e.usuario_id WHERE entrada_id=$1 ORDER BY e.id DESC`,[id])).rows;
 return {sessao,eventos};
}
export async function resolverOcorrenciaCompra(empresa:number,usuario:number,body:unknown){
 const d=z.object({recebimento:z.coerce.number().int().positive(),versao:z.number().int().nonnegative(),observacao:z.string().trim().min(1).max(2000),liberar:z.boolean().default(false)}).parse(body),c=await banco.connect();
 try{await c.query('BEGIN');const ponte=(await c.query(`SELECT r.entrada_id FROM logistica_compras_recebimentos r JOIN logistica_entradas_compras e ON e.id=r.entrada_id WHERE r.id=$1 AND e.empresa_id=$2`,[d.recebimento,empresa])).rows[0];if(!ponte)throw new Error('Ocorrência não encontrada.');
 const e=(await c.query('SELECT * FROM logistica_entradas_compras WHERE id=$1 FOR UPDATE',[ponte.entrada_id])).rows[0];
 const r=(await c.query('SELECT * FROM logistica_compras_recebimentos WHERE id=$1 FOR UPDATE',[d.recebimento])).rows[0];
 if((r.resolvido_em&&!d.liberar)||r.versao!==d.versao)throw new Error('Ocorrência atualizada por outro usuário. Atualize o detalhe.');
 if(e.status!=='INTEGRADA'||!r.integrado_em)throw new Error('Conclua a conferência e a integração antes da liberação pelo Compras.');
 if(!r.avarias.length&&!r.divergencias.some((x:R)=>x.tipo==='FALTA'))throw new Error('O recebimento parcial permanece aberto até a chegada do saldo.');
 if(!r.resolvido_em)await c.query('UPDATE logistica_compras_recebimentos SET resolvido_em=now(),resolvido_por=$2,resolucao=$3,versao=versao+1 WHERE id=$1',[r.id,usuario,d.observacao]);
 if(d.liberar){const pendentes=(await c.query(`SELECT 1 FROM logistica_compras_recebimentos WHERE entrada_id=$1 AND resolvido_em IS NULL AND (jsonb_array_length(avarias)>0 OR EXISTS(SELECT 1 FROM jsonb_array_elements(divergencias) d WHERE d->>'tipo'='FALTA')) LIMIT 1`,[e.id])).rowCount;
 if(pendentes)throw new Error('Resolva todas as faltas e avarias antes de liberar a nota.');
 const contagens=(await c.query('SELECT produto,count(*)::int contados FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 GROUP BY produto',[e.id])).rows;
 const todas=(await c.query('SELECT divergencias FROM logistica_compras_recebimentos WHERE entrada_id=$1 ORDER BY id DESC',[e.id])).rows;
 const parcial=(e.produtos as R[]).some(p=>{if((contagens.find(c=>c.produto===p.codigo)?.contados??0)>=p.esperado)return false;const ultimo=todas.flatMap(r=>r.divergencias as R[]).find(d=>d.produto===p.codigo);return !ultimo||ultimo.tipo!=='FALTA';});
 if(parcial)throw new Error('Há saldo aguardando recebimento parcial. Confira o restante antes de liberar.');
 await c.query('UPDATE logistica_entradas_compras SET recebido_liberado_em=now(),recebido_liberado_por=$2,versao=versao+1,alterado_em=now() WHERE id=$1',[e.id,usuario]);}
 await c.query(`INSERT INTO logistica_entradas_compras_eventos(entrada_id,usuario_id,evento,detalhe) VALUES($1,$2,'RESOLVIDA',$3)`,[e.id,usuario,'Compras resolveu o recebimento '+r.id+(d.liberar?' e liberou a nota. ':'. ')+d.observacao]);
 await c.query('COMMIT');return {resolvido:true};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
