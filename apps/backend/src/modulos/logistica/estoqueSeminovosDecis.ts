import {consultarSaidaDevolucao,registrarDevolucaoSeminovos} from './devolucaoSeminovos.js';
import {documentarSeminovos} from './documentoSeminovos.js';
import {saldosUnidadeSeminovos,planejarUnidadeSeminovos,planejarRetornoSeminovos,origemUnidadeSeminovos} from './saldoUnidadeSeminovos.js';
import sql from 'mssql';
import {codigoDecis,serieReferenciaEpc,produtoDecis,ConflitoIdentificacao} from './identificacaoDecis.js';
import {validarUsuarioDecis} from './usuarioDecis.js';
export type OperacaoTriagem='AUTO'|'TRANSFERENCIA'|'INCLUSAO'|'VINCULAR_EXISTENTE';
export type MovimentoSeminovos={empresa:number;chave:string;produto:string;epc:string;serie:string|null;filialDestino:string;filialOrigem:string|null;localDestino:number;operacao:OperacaoTriagem;observacao:string;caracteristicas:unknown[];usuario:number;filiaisPermitidas?:string[]|null;barracao?:string;localizacao?:string|null;somenteTroca?:boolean;devolucaoSaida?:string|null;retornoEstoque?:boolean;trocaCaracteristica?:boolean;temFoto?:boolean;exigirFotoMovimento?:boolean};
export async function aplicarEstoqueSeminovos(t:sql.Transaction,d:MovimentoSeminovos){
 await validarUsuarioDecis(t,d.usuario);if(!await produtoDecis(t,d.empresa,d.produto))throw new ConflitoIdentificacao('Produto não encontrado ou inativo no Decis.');
 const somenteReceber=d.localDestino===9&&!d.retornoEstoque;
 if(![9,11].includes(d.localDestino)||(d.retornoEstoque&&d.localDestino!==9)||(d.trocaCaracteristica&&d.localDestino!==11))throw new ConflitoIdentificacao('Estoque de destino inválido.');
 if(somenteReceber&&(!d.devolucaoSaida||d.somenteTroca))throw new ConflitoIdentificacao('Confirme o recebimento da unidade com saída pendente.');
 const ref=await serieReferenciaEpc(t,d.empresa,d.epc),epc=await codigoDecis(t,d.empresa,d.epc,true);
 if(d.serie){if(!ref||ref.codigo!==d.produto||ref.numero_serie.toUpperCase()!==d.serie.toUpperCase())throw new ConflitoIdentificacao('O vínculo EPC/série do Decis mudou. Identifique o produto novamente.');}
 else if((ref&&ref.codigo!==d.produto)||(!ref&&!epc.length)||epc.length>1||epc.some(r=>r.codigo!==d.produto||Number(r.tipo)!==6))throw new ConflitoIdentificacao('O EPC precisa estar cadastrado no mesmo produto.');
 await new sql.Request(t).query('SELECT TOP(1) 1 AS bloqueio FROM dbo.CEMOVQTDE WITH(TABLOCKX,HOLDLOCK)');
 const anterior=(await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave).query('SELECT Item,EPC,FilialDestino,LocalDestino,Barracao,Localizacao,Resultado FROM dbo.CSH_WmsTriagens WHERE Empresa=@empresa AND Chave=@chave')).recordset[0];
 if(anterior?.Resultado){if(String(anterior.Item)!==d.produto||anterior.EPC!==d.epc||String(anterior.FilialDestino)!==d.filialDestino||Number(anterior.LocalDestino)!==d.localDestino||String(anterior.Barracao??'')!==String(d.barracao??'')||String(anterior.Localizacao??'')!==String(d.localizacao??''))throw new ConflitoIdentificacao('Esta operação já foi aplicada a outro destino.');const r=JSON.parse(anterior.Resultado);return documentarSeminovos(t,d,{...r,movimentos:r.movimentos??[]}).catch(e=>{e.etapa='DOCUMENTAR_ANTERIOR';throw e;});}
 const produto=(await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('item',sql.Int,Number(d.produto)).query('SELECT ComposicaoVolume FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item')).recordset[0];
 const quantidadeSeminovos=Number(produto?.ComposicaoVolume)===2?0.5:1;
 const saldos=await saldosUnidadeSeminovos(t,d.empresa,d.produto,d.epc,d.serie);
 let plano=planejarUnidadeSeminovos(saldos,d.filialDestino,quantidadeSeminovos);
 if(d.retornoEstoque){
  if(!d.observacao.trim())throw new ConflitoIdentificacao('Informe a observação do retorno ao estoque.');
  const entrada=(await new sql.Request(t).input('empresa',sql.Int,d.empresa)
   .query("SELECT Historico FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa AND TipoQuantidade=0 AND Direcao='E'")).recordset[0]?.Historico;
  if(!Number.isInteger(entrada))throw new ConflitoIdentificacao('Configure a instrução de retorno de Semi Novos ao Físico e Disponível.');
  plano=planejarRetornoSeminovos(saldos,d.filialDestino,quantidadeSeminovos,entrada);
 }
 if(d.trocaCaracteristica){
  const origem=origemUnidadeSeminovos(saldos,quantidadeSeminovos);
  if(origem!==d.filialDestino)throw new ConflitoIdentificacao('A filial da unidade mudou. Leia o EPC novamente.');
  plano={acao:'TROCA_CARACTERISTICA',origens:[origem],movimentos:[]};
 }
 if((d.retornoEstoque||d.exigirFotoMovimento)&&(somenteReceber||plano.movimentos.length)&&!d.temFoto)
  throw new ConflitoIdentificacao('A foto do produto é obrigatória para movimentar estoque.');
 let devolucao:Awaited<ReturnType<typeof registrarDevolucaoSeminovos>>|null=null;
 if(!d.somenteTroca&&plano.acao==='INCLUSAO'){
  const elegibilidade=await consultarSaidaDevolucao(t,d.empresa,d.produto,d.serie??d.epc,quantidadeSeminovos);
  if(elegibilidade.motivo)throw new ConflitoIdentificacao(elegibilidade.motivo);
  if(elegibilidade.saida){
   const saida=elegibilidade.saida;
   if(d.devolucaoSaida!==saida.filial+':'+saida.romaneio)throw new ConflitoIdentificacao('Leia a série novamente e confirme o recebimento da devolução indicada no Hub.');
   if(d.filiaisPermitidas&&!d.filiaisPermitidas.includes(d.filialDestino))throw new ConflitoIdentificacao('Usuário não autorizado para a filial de recebimento da devolução.');
   devolucao=await registrarDevolucaoSeminovos(t,d,saida,quantidadeSeminovos);
   plano=planejarUnidadeSeminovos([1,9].map(tipo=>({filial:d.filialDestino,tipo,quantidade:quantidadeSeminovos})),d.filialDestino,quantidadeSeminovos);
  }else if(d.devolucaoSaida)throw new ConflitoIdentificacao('A saída confirmada mudou. Leia a série novamente.');
 }else if(d.devolucaoSaida)throw new ConflitoIdentificacao('O saldo desta série mudou. Leia a unidade novamente antes de confirmar.');

 if(somenteReceber){
  if(!devolucao)throw new ConflitoIdentificacao('A saída pendente não foi confirmada. Leia a série novamente.');
  const retorno={acao:'DEVOLUCAO_ESTOQUE',epc:d.epc,filial_destino:Number(d.filialDestino),local_destino:9,
   barracao:d.barracao??null,localizacao:d.localizacao??null,
   usuario_decis:d.usuario,documento:String(devolucao.documento.numero),devolucao:devolucao.documento,
   movimentos:devolucao.movimentos,documentos:[{...devolucao.documento,direcao:'E',estoque:9,estoques:'1,9'}],vinculo_documental:true};
  await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave)
   .input('item',sql.Int,Number(d.produto)).input('epc',sql.VarChar(100),d.epc).input('serie',sql.VarChar(100),d.serie)
   .input('filial',sql.Int,Number(d.filialDestino)).input('usuario',sql.Int,d.usuario).input('documento',sql.VarChar(10),retorno.documento)
   .input('barracao',sql.VarChar(30),d.barracao??null).input('localizacao',sql.VarChar(180),d.localizacao??null)
   .input('resultado',sql.NVarChar(sql.MAX),JSON.stringify(retorno)).query(`
   INSERT INTO dbo.CSH_WmsTriagens(Empresa,Chave,Item,EPC,NumeroSerie,FilialDestino,LocalDestino,Usuario,Observacao,Caracteristicas,Documento,Resultado,Barracao,Localizacao)
   VALUES(@empresa,@chave,@item,@epc,@serie,@filial,9,@usuario,N'Devolução direta ao estoque','[]',@documento,@resultado,@barracao,@localizacao);
   IF @barracao IS NOT NULL
   BEGIN
    UPDATE dbo.CSH_WmsUnidades SET Filial=@filial,LocalEstoque=9,Barracao=@barracao,Localizacao=@localizacao,
     NumeroSerie=@serie,UltimaOperacao=@chave,UsuarioAlteracao=@usuario,AtualizadoEm=GETDATE()
    WHERE Empresa=@empresa AND EPC=@epc AND Item=@item;
    IF @@ROWCOUNT=0 INSERT INTO dbo.CSH_WmsUnidades(Empresa,EPC,Item,NumeroSerie,Filial,LocalEstoque,UltimaOperacao,UsuarioAlteracao,Barracao,Localizacao)
     VALUES(@empresa,@epc,@item,@serie,@filial,9,@chave,@usuario,@barracao,@localizacao);
   END;
   `);
  return retorno;
 }

 if(d.somenteTroca&&!saldos.some(s=>s.tipo===11&&s.quantidade>0))throw new ConflitoIdentificacao('A unidade não está mais em Semi Novos. Leia novamente o EPC.');
 if(d.filiaisPermitidas&&plano.origens.some(f=>!d.filiaisPermitidas!.includes(f)))throw new ConflitoIdentificacao('Usuário não autorizado para a filial de origem identificada automaticamente.');
 const r=await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave).input('item',sql.Int,Number(d.produto)).input('epc',sql.VarChar(100),d.epc).input('serie',sql.VarChar(100),d.serie)
 .input('barracao',sql.VarChar(30),d.barracao??'').input('localizacao',sql.VarChar(180),d.localizacao??null).input('movimentos',sql.NVarChar(sql.MAX),'<movimentos>'+plano.movimentos.map(m=>`<m filial="${m.filial}" tipo="${m.tipo}" delta="${m.delta}" historico="${m.historico}"/>`).join('')+'</movimentos>').input('plano',sql.NVarChar(sql.MAX),JSON.stringify(plano)).input('destino',sql.Int,Number(d.filialDestino)).input('origem',sql.Int,d.filialOrigem?Number(d.filialOrigem):null).input('local',sql.Int,d.localDestino).input('modo',sql.VarChar(24),d.operacao).input('usuario',sql.Int,d.usuario).input('observacao',sql.NVarChar(4000),d.observacao).input('caracteristicas',sql.NVarChar(sql.MAX),JSON.stringify(d.caracteristicas)).query(`
 SET NOCOUNT ON; SET LOCK_TIMEOUT 5000;
 IF OBJECT_ID('dbo.CSH_WmsTriagens','U') IS NULL THROW 51001,'Instale o controle de integração de Seminovos no Decis.',1;
 -- The legacy trigger reads one INSERTED row. Insert each movement separately.
 -- Lock the movement table before its cached balances, preserving the ERP trigger lock order.
 SELECT TOP(1) 1 AS bloqueio FROM dbo.CEMOVQTDE WITH(TABLOCKX,HOLDLOCK);
 DECLARE @anterior NVARCHAR(MAX),@id BIGINT,@doc VARCHAR(10),@acao VARCHAR(24),@uf INT,@ul INT,@ui INT,@ub VARCHAR(30),@ue VARCHAR(180);
 SELECT @anterior=Resultado FROM dbo.CSH_WmsTriagens WITH(UPDLOCK,HOLDLOCK) WHERE Empresa=@empresa AND Chave=@chave;
 IF @anterior IS NOT NULL
 BEGIN
  IF NOT EXISTS(SELECT 1 FROM dbo.CSH_WmsTriagens WHERE Empresa=@empresa AND Chave=@chave AND Item=@item AND EPC=@epc AND FilialDestino=@destino AND LocalDestino=@local AND ISNULL(Barracao,'')=@barracao AND ISNULL(Localizacao,'')=ISNULL(@localizacao,'')) THROW 51001,'A chave já identifica outra movimentação.',1;
  SELECT @anterior AS resultado; RETURN;
 END;
 IF EXISTS(SELECT 1 FROM dbo.CSH_WmsTriagens WHERE Empresa=@empresa AND Chave=@chave) THROW 51001,'Movimentação anterior sem confirmação. Revise a integração.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.CEESTOQUE WHERE EMPRESA=@empresa AND FILIAL=@destino AND ITEM=@item) THROW 51001,'Cadastre o produto no estoque da filial de destino no Decis antes de movimentar.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.CETIPOQTDE WHERE EMPRESA=@empresa AND TIPO_QTDE=@local) THROW 51001,'Local de destino não encontrado no Decis.',1;
 SELECT @uf=Filial,@ul=LocalEstoque,@ui=Item,@ub=Barracao,@ue=Localizacao FROM dbo.CSH_WmsUnidades WITH(UPDLOCK,HOLDLOCK) WHERE Empresa=@empresa AND EPC=@epc;
 IF @ui IS NOT NULL AND @ui<>@item THROW 51001,'EPC já controlado em outro produto.',1;
 DECLARE @mov TABLE(ordem INT IDENTITY(1,1),filial INT,tipo INT,delta DECIMAL(28,6),historico INT,antes FLOAT,depois FLOAT);
 SET @acao=JSON_VALUE(@plano,'$.acao');
 IF @acao='TROCA_CARACTERISTICA' AND @ui IS NOT NULL AND
    (@uf<>@destino OR @ul<>11 OR ISNULL(@ub,'')<>@barracao OR ISNULL(@ue,'')<>ISNULL(@localizacao,''))
   THROW 51001,'O barracão ou o endereço da unidade mudou. Leia o EPC novamente.',1;
 IF @acao IN('RECLASSIFICACAO','TROCA_BARRACAO') AND @ui IS NOT NULL AND (ISNULL(@ub,'')<>@barracao OR ISNULL(@ue,'')<>ISNULL(@localizacao,'')) SET @acao='TROCA_BARRACAO';
 DECLARE @xml XML=CONVERT(XML,@movimentos);
 INSERT INTO @mov(filial,tipo,delta,historico) SELECT n.value('(@filial)[1]','int'),n.value('(@tipo)[1]','int'),n.value('(@delta)[1]','decimal(28,6)'),n.value('(@historico)[1]','int') FROM @xml.nodes('/movimentos/m') x(n);

 UPDATE m SET antes=ISNULL(dbo.BUSCASALDO(@empresa,m.filial,@item,m.tipo,GETDATE()),0) FROM @mov m;
 IF EXISTS(SELECT 1 FROM @mov WHERE delta<0 AND antes+delta<0) THROW 51001,'Estoque físico, disponível ou de Seminovos insuficiente. Nenhum saldo foi alterado.',1;
 IF EXISTS(SELECT 1 FROM @mov m WHERE NOT EXISTS(SELECT 1 FROM dbo.CEHISTQTDE h WHERE h.EMPRESA=@empresa AND h.HIST_QTDE=m.historico AND h.ENTRADA_SAIDA=CASE WHEN m.delta>0 THEN 'E' ELSE 'S' END)) THROW 51001,'Históricos de ajuste do Decis não conferem com a movimentação.',1;
 INSERT INTO dbo.CSH_WmsTriagens(Empresa,Chave,Item,EPC,NumeroSerie,FilialDestino,LocalDestino,Usuario,Observacao,Caracteristicas,Barracao,Localizacao) VALUES(@empresa,@chave,@item,@epc,@serie,@destino,@local,@usuario,@observacao,@caracteristicas,@barracao,@localizacao);
 SET @id=SCOPE_IDENTITY();IF @id>99999999 THROW 51001,'Limite de identificação de documentos de integração atingido.',1;
 SET @doc='HS'+RIGHT('00000000'+CONVERT(VARCHAR(8),@id),8);
 IF EXISTS(SELECT 1 FROM dbo.CEMOVQTDE WHERE DOCUMENTO=@doc) THROW 51001,'Documento de integração já utilizado. Consulte a auditoria.',1;
 DECLARE @i INT=1,@n INT=(SELECT COUNT(*) FROM @mov),@f INT,@tipo INT,@delta DECIMAL(28,6),@hist INT,@seq INT,@saldo FLOAT,@dia DATETIME=CONVERT(DATE,GETDATE());
 WHILE @i<=@n
 BEGIN
  SELECT @f=filial,@tipo=tipo,@delta=delta,@hist=historico FROM @mov WHERE ordem=@i;
  SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@f AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
  SET @saldo=ISNULL((SELECT TOP(1) QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@f AND ITEM=@item AND TIPO_QTDE=@tipo AND (DATA<@dia OR(DATA=@dia AND SEQUENCIA<@seq)) ORDER BY DATA DESC,SEQUENCIA DESC),0);
  INSERT INTO dbo.CEMOVQTDE(EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO) VALUES(@empresa,@f,@item,@tipo,@dia,@seq,@hist,ABS(@delta),@saldo+@delta,GETDATE(),@usuario,@doc);
  UPDATE @mov SET depois=ISNULL(dbo.BUSCASALDO(@empresa,@f,@item,@tipo,GETDATE()),0) WHERE ordem=@i;
  IF EXISTS(SELECT 1 FROM @mov WHERE ordem=@i AND ABS(depois-antes-delta)>0.000001) THROW 51001,'O Decis retornou saldo diferente do esperado. Operação revertida.',1;
  SET @i=@i+1;
 END;
 UPDATE dbo.CSH_WmsUnidades SET Filial=@destino,LocalEstoque=@local,Barracao=@barracao,Localizacao=@localizacao,NumeroSerie=@serie,UltimaOperacao=@chave,UsuarioAlteracao=@usuario,AtualizadoEm=GETDATE() WHERE Empresa=@empresa AND EPC=@epc;
 IF @@ROWCOUNT=0 INSERT INTO dbo.CSH_WmsUnidades(Empresa,EPC,Item,NumeroSerie,Filial,LocalEstoque,UltimaOperacao,UsuarioAlteracao,Barracao,Localizacao) VALUES(@empresa,@epc,@item,@serie,@destino,@local,@chave,@usuario,@barracao,@localizacao);
 DECLARE @resultado NVARCHAR(MAX)=(SELECT @id AS id,@doc AS documento,@acao AS acao,@epc AS epc,@destino AS filial_destino,@local AS local_destino,@usuario AS usuario_decis,@uf AS filial_origem,@ub AS barracao_origem,@ue AS localizacao_origem,@barracao AS barracao,@localizacao AS localizacao,JSON_QUERY(COALESCE((SELECT filial,tipo,delta,antes,depois FROM @mov ORDER BY ordem FOR JSON PATH),'[]')) AS movimentos FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
 UPDATE dbo.CSH_WmsTriagens SET Documento=@doc,Resultado=@resultado WHERE Id=@id;
 SELECT @resultado AS resultado;`);
 const valor=(r.recordsets as sql.IRecordSet<any>[]).flatMap((s:any)=>s).find((l:any)=>l.resultado)?.resultado;if(!valor)throw new Error('Movimentação não confirmada pelo Decis.');const resultado=JSON.parse(valor);
 const documentado=await documentarSeminovos(t,d,{...resultado,movimentos:resultado.movimentos??[]}).catch(e=>{e.etapa='DOCUMENTAR_NOVO';throw e;});
 if(!devolucao)return documentado;
 const recebido={...documentado,filial_origem:Number(d.filialDestino),devolucao:devolucao.documento,
  movimentos:[...devolucao.movimentos,...documentado.movimentos],
  documentos:[{...devolucao.documento,direcao:'E',estoque:9,estoques:'1,9'},...documentado.documentos]};
 const salvo=await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave)
  .input('resultado',sql.NVarChar(sql.MAX),JSON.stringify(recebido)).query('UPDATE dbo.CSH_WmsTriagens SET Resultado=@resultado WHERE Empresa=@empresa AND Chave=@chave;');
 if(salvo.rowsAffected[0]!==1)throw new Error('Não foi possível vincular a devolução ao apontamento.');
 return recebido;
}
export async function movimentarEstoqueSeminovos(pool:sql.ConnectionPool,d:MovimentoSeminovos){const t=new sql.Transaction(pool);let ativo=false;try{await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);ativo=true;const r=await aplicarEstoqueSeminovos(t,d);await t.commit();ativo=false;return r;}catch(e){if(ativo)await t.rollback().catch(()=>{});throw e;}}
