import {validarIntegridadeComprasDecis} from './validarIntegridadeComprasDecis.js';
import {documentarSeminovos} from './documentoSeminovos.js';
import {randomUUID} from 'node:crypto';
import sql from 'mssql';
import {abrirDecisIdentificacao,gravarCodigosDecisNaTransacao} from './identificacaoDecis.js';
import {ConflitoIdentificacao} from './errosIdentificacao.js';
import {validarUsuarioDecis} from './usuarioDecis.js';

export type ChaveNotaCompra={numero:number;filial:number;fornecedor:number;serie:string;romaneio:number|null};
export type VolumeCompra={produto:number;ean:string;numero_serie:string|null;epc:string;avariada?:boolean;caracteristica?:string;observacao?:string};
type RomaneioCompra={romaneio:number;filial:number;origem:number;instrucao:52};
const xml=(v:string)=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// O Decis da Monvizo usa compatibilidade 100.
function xmlVolumes(volumes:VolumeCompra[]){
 return '<volumes>'+volumes.map((v,i)=>
  '<v seq="'+(i+1)+'" item="'+v.produto+'" serie="'+xml(v.numero_serie??'')+'" epc="'+xml(v.epc)+'" avariada="'+(v.avariada?1:0)+'"/>',
 ).join('')+'</volumes>';
}

export async function lancarRecebimentoComprasDecis(
 empresa:number,operador:number,conexao:{conexao_id:number;empresa_decis:number},
 nota:ChaveNotaCompra&{destino_estoque?:number;previstos:{produto:number;quantidade:number;volumes:number}[]},volumes:VolumeCompra[],chave:string,
 {simular=false}:{simular?:boolean}={},
):Promise<RomaneioCompra>{
 if(!volumes.length||!nota.romaneio)throw new ConflitoIdentificacao('A nota precisa ter um romaneio de compra e volumes conferidos.');
 if(volumes.some(v=>(v.numero_serie?.length??0)>50))throw new ConflitoIdentificacao('Um número de série ultrapassa os 50 caracteres suportados pelo romaneio.');
 const a=await abrirDecisIdentificacao(empresa,conexao);
 const t=new sql.Transaction(a.pool);
 let ativa=false;
 try{
  await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  ativa=true;
  await validarUsuarioDecis(t,operador);
  await new sql.Request(t).query('SELECT TOP(1) 1 bloqueio FROM dbo.CEMOVQTDE WITH(TABLOCKX,HOLDLOCK)');
  const request=(t:sql.Transaction)=>new sql.Request(t).input('empresa',sql.Int,a.empresa)
   .input('filial',sql.Int,nota.filial).input('pessoa',sql.Int,nota.fornecedor)
   .input('nota',sql.Int,nota.numero).input('serieNF',sql.VarChar(12),nota.serie);
  const anterior=(await request(t).input('chave',sql.VarChar(100),chave).query<RomaneioCompra&{chave:string}>(`
   SELECT Romaneio AS romaneio,FilialEstoque AS filial,Origem AS origem,52 AS instrucao,ChaveOperacao AS chave
   FROM dbo.CSH_EntradaComprasParcelas WITH (UPDLOCK,HOLDLOCK)
   WHERE Empresa=@empresa AND ChaveOperacao=@chave;
  `)).recordset[0];
  if(anterior){
   if(anterior.chave!==chave)throw new ConflitoIdentificacao('Esta nota já foi lançada no Decis em outra conferência.');
   await validarIntegridadeComprasDecis(t,a.empresa,nota,volumes,anterior);
   await t.rollback();ativa=false;
   const {chave:_chave,...resultado}=anterior;
   return resultado;
  }
  const resultado=await request(t).input('usuario',sql.Int,operador).input('origem',sql.Int,nota.romaneio)
   .input('previstos',sql.NVarChar(sql.MAX),'<itens>'+nota.previstos.map(p=>'<i item="'+p.produto+'" quantidade="'+p.quantidade+'" volumes="'+p.volumes+'"/>').join('')+'</itens>').input('chave',sql.VarChar(100),chave).input('destinoEscolhido',sql.Int,nota.destino_estoque??null).input('volumes',sql.NVarChar(sql.MAX),xmlVolumes(volumes))
   .query<RomaneioCompra>(sqlLancamentoCompras);
  const romaneio=resultado.recordset[0];
  const movimentos=(resultado.recordsets as unknown as sql.IRecordSet<{epc:string;filial:number;tipo:number;data_movimento:string;sequencia:number;quantidade:number;historico:number}>[])[1]??[];
  if(!romaneio)throw new Error('O Decis não confirmou o romaneio de compras.');
  for(const v of [...volumes].sort((a,b)=>a.epc.localeCompare(b.epc))){
   await gravarCodigosDecisNaTransacao(t,a.empresa,{
    ...v,sem_serie:v.numero_serie===null,codigo_produto:String(v.produto),chave:randomUUID(),
   },operador,{removerTipo6Legado:true});
   if(v.avariada){
    const operacao=randomUUID(),movimento=movimentos.find(m=>m.epc===v.epc&&m.tipo===11);
    if(!movimento)throw new ConflitoIdentificacao('Movimento individual da unidade avariada não confirmado. Nenhuma entrada será efetivada.');
    const identificacao=await new sql.Request(t).input('empresa',sql.Int,a.empresa).input('item',sql.Int,v.produto)
     .input('epc',sql.VarChar(100),v.epc).input('serie',sql.VarChar(100),v.numero_serie)
     .input('filial',sql.Int,romaneio.filial).input('usuario',sql.Int,operador).input('operacao',sql.UniqueIdentifier,operacao)
     .input('documento',sql.VarChar(10),String(romaneio.romaneio))
     .input('observacao',sql.NVarChar(4000),'Compra NF '+nota.numero+'/'+nota.serie+' | Avaria: '+(v.caracteristica??'')+' | '+(v.observacao??''))
     .input('resultado',sql.NVarChar(sql.MAX),JSON.stringify({acao:'ENTRADA_COMPRA_AVARIADA',filial_destino:romaneio.filial,local_destino:11,documento:String(romaneio.romaneio),compra:nota.numero}))
     .query(`
      INSERT INTO dbo.CSH_WmsTriagens(Empresa,Chave,Item,EPC,NumeroSerie,FilialDestino,LocalDestino,Usuario,Observacao,Caracteristicas,Documento,Resultado)
      VALUES(@empresa,@operacao,@item,@epc,@serie,@filial,11,@usuario,@observacao,N'[]',@documento,@resultado);
      SELECT CONVERT(bigint,SCOPE_IDENTITY()) id;
      UPDATE dbo.CSH_WmsUnidades SET Item=@item,NumeroSerie=@serie,Filial=@filial,LocalEstoque=11,UltimaOperacao=@operacao,UsuarioAlteracao=@usuario,AtualizadoEm=GETDATE()
      WHERE Empresa=@empresa AND EPC=@epc;
      IF @@ROWCOUNT=0 INSERT INTO dbo.CSH_WmsUnidades(Empresa,EPC,Item,NumeroSerie,Filial,LocalEstoque,UltimaOperacao,UsuarioAlteracao)
      VALUES(@empresa,@epc,@item,@serie,@filial,11,@operacao,@usuario);
     `);
    const id=Number(identificacao.recordset[0]?.id);
    if(!Number.isSafeInteger(id)||id<1||id>99999999)throw new ConflitoIdentificacao('Não foi possível identificar o documento individual de Semi Novos.');
    const temporario='HS'+String(id).padStart(8,'0');
    await new sql.Request(t).input('empresa',sql.Int,a.empresa).input('item',sql.Int,v.produto)
     .input('filial',sql.Int,movimento.filial).input('data',sql.VarChar(10),movimento.data_movimento)
     .input('sequencia',sql.Int,movimento.sequencia).input('anterior',sql.VarChar(10),String(romaneio.romaneio))
     .input('temporario',sql.VarChar(10),temporario).query(`
      UPDATE dbo.CEMOVQTDE SET DOCUMENTO=@temporario
      WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11
        AND DATA=CONVERT(date,@data,23) AND SEQUENCIA=@sequencia AND DOCUMENTO=@anterior;
      IF @@ROWCOUNT<>1 THROW 51001,'Não foi possível vincular a unidade avariada ao movimento individual. Operação revertida.',1;
     `);
    await documentarSeminovos(t,{empresa:a.empresa,chave:operacao,produto:String(v.produto),epc:v.epc,serie:v.numero_serie,
     filialDestino:String(romaneio.filial),filialOrigem:null,localDestino:11,operacao:'INCLUSAO',usuario:operador,
     observacao:'Compra NF '+nota.numero+'/'+nota.serie+' | Avaria: '+(v.caracteristica??'')+' | '+(v.observacao??''),caracteristicas:[]},
     {acao:'ENTRADA_COMPRA_AVARIADA',epc:v.epc,usuario_decis:operador,documento:temporario,filial_destino:romaneio.filial,local_destino:11,compra:nota.numero,
      movimentos:[{filial:movimento.filial,tipo:11,delta:Number(movimento.quantidade),historico:movimento.historico}]});

   }

  }
  await validarIntegridadeComprasDecis(t,a.empresa,nota,volumes,romaneio);
  if(simular)await t.rollback();
  else await t.commit();
  ativa=false;
  return romaneio;
 }catch(e){
  if(ativa)await t.rollback().catch(()=>{});
  if((e as {number?:number}).number===51001)throw new ConflitoIdentificacao((e as Error).message);
  throw e;
 }finally{await a.pool.close();}
}

// Instrução 52. O gatilho CETRI001 atualiza CEMOVQTDEITEM a cada movimento individual.
const sqlLancamentoCompras=`
 SET NOCOUNT ON;
 DECLARE @agora datetime=GETDATE(),@dia datetime=CONVERT(date,GETDATE()),@destino int,@emissao date,
         @conferenciaAnterior datetime2(7),@estoqueOrigem int,@histAvaria int,@vendedor int,@frete int,@forma int,@numero int,@numeracao int,@sequencial int;
 SELECT @destino=COALESCE(NULLIF(c.FilialEstoque,0),NULLIF(n.FilialEstoque,0),n.FILIAL),
        @conferenciaAnterior=n.DataHoraConferencia,@vendedor=c.Vendedor,@frete=c.TIPO_FRETE,@forma=c.FORMA_PGTO,@emissao=n.DATA_EMISSAO
 FROM dbo.VDNOTAC n WITH (UPDLOCK,HOLDLOCK)
 JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO
 WHERE n.EMPRESA=@empresa AND n.FILIAL=@filial AND n.PESSOA=@pessoa AND n.NOTA_FISCAL=@nota
   AND n.SERIE=@serieNF AND n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N'
   AND n.ROMANEIO=@origem AND c.INSTRUCAO<>52
   AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E';
 SET @estoqueOrigem=@destino; SET @destino=COALESCE(@destinoEscolhido,@destino);
 IF @estoqueOrigem IS NULL THROW 51001,'A nota já foi conferida ou o romaneio de compra não está efetivado no Decis.',1;
 IF EXISTS(
   SELECT 1 FROM dbo.VDORCAMENTOC c WITH (HOLDLOCK) JOIN dbo.VDORCAMENTOOBS o WITH (HOLDLOCK)
    ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO
   CROSS APPLY (SELECT CONVERT(nvarchar(max),o.OBSERVACAO) obs) a
   WHERE c.EMPRESA=@empresa AND c.FILIAL=@destino AND c.PESSOA=@pessoa AND c.INSTRUCAO=52
    AND c.STATUS_ESTOQUE='E' AND c.SITUACAO='E' AND c.DATA_ORCAMENTO>=@emissao
    AND NOT EXISTS(SELECT 1 FROM dbo.CSH_EntradaComprasParcelas r WHERE r.Empresa=c.EMPRESA AND r.FilialEstoque=c.FILIAL AND r.Romaneio=c.ORCAMENTO)
    AND a.obs LIKE N'%Notas Fiscais:%'
    AND CHARINDEX(N' '+CONVERT(nvarchar(12),@nota)+N' ',
       REPLACE(REPLACE(REPLACE(REPLACE(a.obs,N'.',N''),N':',N' '),CHAR(13),N' '),CHAR(10),N' ')+N' ')>0
 ) THROW 51001,'A nota já consta em uma O.C. Baixa de Material no Decis.',1;

 DECLARE @tipos TABLE(tipo int PRIMARY KEY,historico int,sinal int);
 INSERT INTO @tipos VALUES (1,124,1),(9,124,1),(8,77,-1);
 IF NOT EXISTS(SELECT 1 FROM dbo.VDINSTRUCAO WHERE EMPRESA=@empresa AND INSTRUCAO=52
   AND ENTRADA_SAIDA='E' AND FLAG_ESTOQUE=1 AND ISNULL(FLAG_FINANCEIRO,0)=0 AND ISNULL(FLAG_FISCAL,0)=0)
 OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=52)<>3
 OR (SELECT COUNT(*) FROM @tipos t JOIN dbo.VDINSTRUCAO_MOVIMENTACAO m
     ON m.EMPRESA=@empresa AND m.INSTRUCAO=52 AND m.TIPOQUANTIDADE=t.tipo AND m.HISTORICO=t.historico
     JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HISTORICO
       AND h.ENTRADA_SAIDA=CASE WHEN t.sinal=1 THEN 'E' ELSE 'S' END)<>3
   THROW 51001,'A configuração da instrução 52 no Decis diverge da baixa de compras esperada.',1;

 DECLARE @itens TABLE(item int PRIMARY KEY,quantidade decimal(20,6),volume int,preco decimal(20,6),custo decimal(20,6));
 INSERT INTO @itens
 SELECT i.ITEM,SUM(i.QUANTIDADE),CASE WHEN p.ComposicaoVolume=2 THEN 2 ELSE 1 END,
   SUM(i.QUANTIDADE*ISNULL(i.VALOR_UNITARIO,0))/NULLIF(SUM(i.QUANTIDADE),0),
   SUM(i.QUANTIDADE*COALESCE(i.valorcusto,i.VALOR_UNITARIO,0))/NULLIF(SUM(i.QUANTIDADE),0)
 FROM dbo.VDNOTAI i JOIN dbo.CEITEM p ON p.EMPRESA=i.EMPRESA AND p.ITEM=i.ITEM
 WHERE i.EMPRESA=@empresa AND i.FILIAL=@filial AND i.PESSOA=@pessoa AND i.NOTA_FISCAL=@nota
   AND i.SERIE=@serieNF AND i.ENTRADA_SAIDA='E'
 GROUP BY i.ITEM,p.ComposicaoVolume;
 DECLARE @esperados TABLE(item int PRIMARY KEY,quantidade decimal(20,6),volumes int);
 DECLARE @xmlEsperado xml=CONVERT(xml,@previstos);
 INSERT INTO @esperados SELECT n.value('@item','int'),n.value('@quantidade','decimal(20,6)'),n.value('@volumes','int') FROM @xmlEsperado.nodes('/itens/i') x(n);
 IF EXISTS(SELECT 1 FROM @itens i FULL JOIN @esperados e ON e.item=i.item WHERE i.item IS NULL OR e.item IS NULL OR ABS(i.quantidade-e.quantidade)>0.000001 OR i.volume<>e.volumes)
 THROW 51001,'Os itens ou quantidades da nota foram alterados. Entre em contato com Compras antes de continuar.',1;
 DECLARE @lidos TABLE(seq int PRIMARY KEY,item int,serie varchar(50),epc varchar(100),avariada bit);
 DECLARE @xml xml=CONVERT(xml,@volumes);
 INSERT INTO @lidos SELECT v.l.value('@seq','int'),v.l.value('@item','int'),
   NULLIF(v.l.value('@serie','varchar(50)'),''),v.l.value('@epc','varchar(100)'),v.l.value('@avariada','bit')
 FROM @xml.nodes('/volumes/v') v(l);
 IF NOT EXISTS(SELECT 1 FROM @lidos) OR EXISTS(SELECT 1 FROM @lidos l LEFT JOIN @itens i ON i.item=l.item WHERE i.item IS NULL)
 THROW 51001,'Produto fora da nota. Entre em contato com Compras.',1;
 IF EXISTS(SELECT 1 FROM @itens i OUTER APPLY(
  SELECT SUM(d.Quantidade) quantidade FROM dbo.CSH_EntradaComprasParcelas r
  JOIN dbo.CSH_EntradaComprasParcelaItens d ON d.Empresa=r.Empresa AND d.ChaveOperacao=r.ChaveOperacao
  WHERE r.Empresa=@empresa AND r.Filial=@filial AND r.Fornecedor=@pessoa AND r.Nota=@nota AND r.Serie=@serieNF AND d.Item=i.item
 ) anterior OUTER APPLY(SELECT COUNT(*) volumes FROM @lidos l WHERE l.item=i.item) atual
 WHERE ISNULL(anterior.quantidade,0)+atual.volumes*1.0/i.volume>i.quantidade+0.000001 OR i.quantidade<=0)
 THROW 51001,'Os recebimentos acumulados ultrapassam a quantidade atual da nota.',1;
 -- O carimbo de conferência da NF não comprova entrada física. Valide os romaneios efetivos por série.
 IF EXISTS(SELECT 1 FROM @lidos L JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=@empresa AND I.NO_SERIE=COALESCE(L.serie,L.epc)
  JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=I.EMPRESA AND C.FILIAL=I.FILIAL AND C.ORCAMENTO=I.ORCAMENTO
  WHERE C.INSTRUCAO=52 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E')
 OR EXISTS(SELECT 1 FROM @lidos L JOIN dbo.VDOrcamentoINumeroSerie N ON N.Empresa=@empresa AND N.NumeroSerie=COALESCE(L.serie,L.epc)
  JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=N.Empresa AND C.FILIAL=N.Filial AND C.ORCAMENTO=N.Orcamento
  WHERE C.INSTRUCAO=52 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E')
 THROW 51001,'Uma série desta conferência já possui entrada física em outro recebimento. Revise o histórico antes de integrar.',1;
 SELECT @histAvaria=Historico FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa AND TipoQuantidade=11 AND Direcao='E';
 IF EXISTS(SELECT 1 FROM @lidos WHERE avariada=1) AND NOT EXISTS(
 SELECT 1 FROM dbo.CEHISTQTDE WHERE EMPRESA=@empresa AND HIST_QTDE=@histAvaria AND ENTRADA_SAIDA='E')
 THROW 51001,'Configure o histórico de entrada em Semi Novos antes de integrar as unidades avariadas.',1;

 IF EXISTS(SELECT 1 FROM @itens i WHERE NOT EXISTS(
   SELECT 1 FROM dbo.CEESTOQUE e WHERE e.EMPRESA=@empresa AND e.FILIAL IN(@destino,@estoqueOrigem) AND e.ITEM=i.item
 )) THROW 51001,'Há um produto sem cadastro de estoque na filial de recebimento.',1;
 IF EXISTS(
   SELECT 1 FROM @itens i OUTER APPLY (
    SELECT SUM(CONVERT(decimal(20,6),m.QTDE_MOVIMENTO)*CASE h.ENTRADA_SAIDA WHEN 'E' THEN 1 ELSE -1 END) quantidade
    FROM dbo.CEMOVQTDE m JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
    WHERE m.EMPRESA=@empresa AND m.FILIAL=@estoqueOrigem AND m.ITEM=i.item AND m.TIPO_QTDE=8
      AND m.DOCUMENTO=CONVERT(varchar(10),@origem)
   ) r WHERE ISNULL(r.quantidade,0)<>i.quantidade
 ) THROW 51001,'O saldo em Comprado do romaneio original não corresponde à nota.',1;
 IF EXISTS(
   SELECT 1 FROM @itens i
   LEFT JOIN dbo.CEMOVQTDEITEM s WITH (UPDLOCK,HOLDLOCK)
    ON s.EMPRESA=@empresa AND s.FILIAL=@estoqueOrigem AND s.ITEM=i.item AND s.TIPO_QTDE=8
   WHERE ISNULL(s.QTDE_SALDO,0)<(SELECT COUNT(*)*1.0/i.volume FROM @lidos l WHERE l.item=i.item)
 ) THROW 51001,'Saldo atual em Comprado insuficiente para esta nota.',1;

 SET @numeracao=CASE WHEN EXISTS(SELECT 1 FROM dbo.SGPARAMETRO
   WHERE EMPRESA=@empresa AND FILIAL=@destino AND PARAMETRO=3
    AND LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%') THEN @destino ELSE 1 END;
 IF EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=2024 AND VALOR='S')
   THROW 51001,'A filial usa numeração de romaneio por instrução. Revise a parametrização no Decis.',1;
 SELECT @numero=CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%'
  THEN CONVERT(int,VALOR) END FROM dbo.SGPARAMETRO WITH (UPDLOCK,HOLDLOCK)
 WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 IF @numero IS NULL OR @numero<1 THROW 51001,'Numeração de romaneio indisponível.',1;
 WHILE EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WITH (UPDLOCK,HOLDLOCK)
    WHERE EMPRESA=@empresa AND FILIAL=@destino AND ORCAMENTO=@numero)
   SET @numero=@numero+1;
 IF @numero>=2147483646 THROW 51001,'Limite da numeração de romaneio atingido.',1;
 SELECT @sequencial=ISNULL(MAX(NOSEQUENCIAL),0)+1 FROM dbo.VDORCAMENTOC WITH (UPDLOCK,HOLDLOCK)
 WHERE EMPRESA=@empresa AND FILIAL=@destino AND INSTRUCAO=52;
 INSERT INTO dbo.VDORCAMENTOC
  (EMPRESA,FILIAL,ORCAMENTO,DATA_ORCAMENTO,DATA_ESTOQUE,INSTRUCAO,PESSOA,STATUS_ESTOQUE,SITUACAO,
   FilialEstoque,TIPO_FRETE,Vendedor,FORMA_PGTO,DataHoraInclusao,UsuarioInclusao,DATA_ALTERACAO,USUARIO_ALTERACAO,
   FLAG_BLOQUEADO,VALOR_TOTAL,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESCONTO_ITEM,VALOR_BASE_DESCONTO,
   VALOR_DESC_TOTAL,VALOR_DESCONTO_SERVICO,NOSEQUENCIAL,Revisao)
 SELECT @empresa,@destino,@numero,@dia,@dia,52,@pessoa,'E','E',@destino,@frete,@vendedor,@forma,@agora,@usuario,
   @agora,@usuario,0,(SELECT SUM(i.preco/i.volume) FROM @lidos l JOIN @itens i ON i.item=l.item),0,0,0,0,0,0,@sequencial,1;
 INSERT INTO dbo.VDORCAMENTOI
  (EMPRESA,FILIAL,ORCAMENTO,ITEM,SEQUENCIA,QUANTIDADE,NO_SERIE,DATA_ALTERACAO,USUARIO_ALTERACAO,PRECO_UNITARIO,
   VALORCUSTO,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESC_TOTAL,PERC_DESC_TOTAL,unidade,Descricao)
 SELECT @empresa,@destino,@numero,i.item,l.seq,1.0/i.volume,CASE WHEN l.avariada=1 THEN NULL ELSE COALESCE(l.serie,l.epc) END,@agora,@usuario,i.preco,i.custo,
   0,0,0,0,p.UNIDADE,LEFT(p.DESCRICAO,250)
 FROM @lidos l JOIN @itens i ON i.item=l.item JOIN dbo.CEITEM p ON p.EMPRESA=@empresa AND p.ITEM=i.item;
 INSERT INTO dbo.VDORCAMENTOOBS(EMPRESA,FILIAL,ORCAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,OBSERVACAO,Comentario)
 VALUES(@empresa,@destino,@numero,@agora,@usuario,N'Selecionado Através da Conferência da(s) Notas Fiscais: '
   +CONVERT(varchar(12),@nota),N'Control S Hub | NF '+CONVERT(varchar(12),@nota)+N' série '+@serieNF
   +N' | Compra '+CONVERT(varchar(12),@origem));

 DECLARE @item int,@tipo int,@hist int,@sinal int,@seq int,@quantidade decimal(20,6),
         @saldo float,@antes float,@depois float,@filialMov int,@leituraSeq int;
 DECLARE @movimentosCompras TABLE(leitura int,filial int,tipo int,data_movimento date,sequencia int,quantidade decimal(20,6),historico int);
 DECLARE movimentos CURSOR LOCAL FAST_FORWARD FOR
   SELECT l.item,t.tipo,t.historico,t.sinal,1.0/i.volume,CASE WHEN t.tipo=8 THEN @estoqueOrigem ELSE @destino END,l.seq
   FROM @lidos l JOIN @itens i ON i.item=l.item CROSS APPLY(
    SELECT tipo,historico,sinal FROM @tipos WHERE l.avariada=0 OR tipo=8
    UNION ALL SELECT 11,@histAvaria,1 WHERE l.avariada=1
   ) t ORDER BY l.item,t.tipo,l.seq;
 OPEN movimentos;
 FETCH NEXT FROM movimentos INTO @item,@tipo,@hist,@sinal,@quantidade,@filialMov,@leituraSeq;
 WHILE @@FETCH_STATUS=0
 BEGIN
   SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WITH (UPDLOCK,HOLDLOCK)
    WHERE EMPRESA=@empresa AND FILIAL=@filialMov AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
   SET @saldo=ISNULL((SELECT TOP (1) QTDE_SALDO FROM dbo.CEMOVQTDE
    WHERE EMPRESA=@empresa AND FILIAL=@filialMov AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA<=@dia
    ORDER BY DATA DESC,SEQUENCIA DESC),0);
   SET @antes=ISNULL(dbo.BUSCASALDO(@empresa,@filialMov,@item,@tipo,@agora),0);
   INSERT INTO dbo.CEMOVQTDE
    (EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO)
   VALUES(@empresa,@filialMov,@item,@tipo,@dia,@seq,@hist,@quantidade,@saldo+@sinal*@quantidade,@agora,@usuario,CONVERT(varchar(10),@numero));
   INSERT INTO @movimentosCompras(leitura,filial,tipo,data_movimento,sequencia,quantidade,historico) VALUES(@leituraSeq,@filialMov,@tipo,@dia,@seq,@quantidade,@hist);
   SET @depois=ISNULL(dbo.BUSCASALDO(@empresa,@filialMov,@item,@tipo,@agora),0);
   IF ABS(@depois-@antes-@sinal*@quantidade)>0.000001 THROW 51001,'O saldo do lançamento de compras não conferiu.',1;
   FETCH NEXT FROM movimentos INTO @item,@tipo,@hist,@sinal,@quantidade,@filialMov,@leituraSeq;
 END;
 CLOSE movimentos;
 DEALLOCATE movimentos;

 UPDATE dbo.SGPARAMETRO SET VALOR=CONVERT(varchar(20),@numero+1),DATAHORAALTERACAO=@agora,USUARIOALTERACAO=@usuario
 WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 INSERT INTO dbo.CSH_EntradaComprasParcelas
  (Empresa,Filial,Fornecedor,Nota,Serie,FilialEstoque,Origem,Romaneio,ChaveOperacao,Usuario,DataHora)
 VALUES(@empresa,@filial,@pessoa,@nota,@serieNF,@destino,@origem,@numero,@chave,@usuario,@agora);
 INSERT INTO dbo.CSH_EntradaComprasParcelaItens(Empresa,ChaveOperacao,Sequencia,Item,Quantidade,Avariada)
 SELECT @empresa,@chave,l.seq,l.item,1.0/i.volume,l.avariada FROM @lidos l JOIN @itens i ON i.item=l.item;
 IF NOT EXISTS(SELECT 1 FROM @itens i OUTER APPLY(
  SELECT SUM(d.Quantidade) quantidade FROM dbo.CSH_EntradaComprasParcelas r
  JOIN dbo.CSH_EntradaComprasParcelaItens d ON d.Empresa=r.Empresa AND d.ChaveOperacao=r.ChaveOperacao
  WHERE r.Empresa=@empresa AND r.Filial=@filial AND r.Fornecedor=@pessoa AND r.Nota=@nota AND r.Serie=@serieNF AND d.Item=i.item
 ) r WHERE ABS(ISNULL(r.quantidade,0)-i.quantidade)>0.000001)
 BEGIN
  UPDATE dbo.VDNOTAC SET DataHoraConferencia=COALESCE(DataHoraConferencia,@agora),UsuarioConferencia=CASE WHEN DataHoraConferencia IS NULL THEN @usuario ELSE UsuarioConferencia END
  WHERE EMPRESA=@empresa AND FILIAL=@filial AND PESSOA=@pessoa AND NOTA_FISCAL=@nota AND SERIE=@serieNF AND ENTRADA_SAIDA='E' AND ROMANEIO=@origem AND ((@conferenciaAnterior IS NULL AND DataHoraConferencia IS NULL) OR DataHoraConferencia=@conferenciaAnterior);
  IF @@ROWCOUNT<>1 THROW 51001,'A conferência da nota mudou durante a integração.',1;
  INSERT INTO dbo.CSH_EntradaCompras(Empresa,Filial,Fornecedor,Nota,Serie,FilialEstoque,Origem,Romaneio,ChaveOperacao,Usuario,DataHora)
  VALUES(@empresa,@filial,@pessoa,@nota,@serieNF,@destino,@origem,@numero,@chave,@usuario,@agora);
 END;
 SELECT @numero AS romaneio,@destino AS filial,@origem AS origem,52 AS instrucao;
 SELECT l.epc,m.filial,m.tipo,CONVERT(varchar(10),m.data_movimento,23) data_movimento,m.sequencia,m.quantidade,m.historico
 FROM @movimentosCompras m JOIN @lidos l ON l.seq=m.leitura WHERE m.tipo=11;
`;
