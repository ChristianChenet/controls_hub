import sql from 'mssql';
import {ConflitoIdentificacao} from './errosIdentificacao.js';
import type {MovimentoSeminovos} from './estoqueSeminovosDecis.js';

export type EventoDevolucao = {
  filial:number; filial_estoque?:number; romaneio:number; pedido:number|null; pessoa:number|null; instrucao:number;
  quantidade:number; efetivado:boolean; pedido_exibicao?:number|null;
};

export function selecionarSaidaDevolucao(eventos:EventoDevolucao[],quantidade:number,filialPreferida?:number){
  const abertas=new Map<string,{saida:EventoDevolucao;restante:number}[]>();
  let historico=false, pendente=false;
  for(const evento of eventos){
    if(evento.quantidade<=0)continue;
    if(!evento.pedido||!evento.pessoa){
      if(evento.instrucao===2908)pendente=true;
      continue;
    }
    const chave=evento.pedido+':'+evento.pessoa;
    const lista=abertas.get(chave)??[];
    if(evento.instrucao===2902){
      historico=true;
      if(evento.efetivado)lista.push({saida:evento,restante:evento.quantidade});
    }else if(!evento.efetivado){
      pendente=true;
    }else{
      let restante=evento.quantidade;
      for(const aberta of lista){
        const utilizada=Math.min(restante,aberta.restante);
        aberta.restante-=utilizada;
        restante-=utilizada;
      }
    }
    abertas.set(chave,lista);
  }
  let saldo=[...abertas.values()].flat().filter(x=>x.restante>0.000001);
  if(saldo.length>1&&filialPreferida){const preferidas=saldo.filter(s=>Number(s.saida.filial_estoque??s.saida.filial)===filialPreferida);if(preferidas.length===1)saldo=preferidas;}
  if(pendente||saldo.length>1||(saldo.length===1&&saldo[0].restante<quantidade)){
    return {saida:null,motivo:'O histórico da série tem uma devolução em andamento ou saídas ambíguas. Confira o pedido no Decis.'};
  }
  if(saldo.length===1)return {saida:saldo[0].saida,motivo:null};
  return {saida:null,motivo:historico?'A série tem histórico de venda, mas nenhuma saída pendente de devolução. Confira o saldo antes de apontar.':null};
}

export async function consultarSaidaDevolucao(pool:sql.ConnectionPool|sql.Transaction,empresa:number,item:string,serie:string,quantidade:number,filialPreferida?:number){
  const r=await pool.request().input('empresa',sql.Int,empresa).input('item',sql.Int,Number(item))
    .input('serie',sql.VarChar(100),serie).query(`
    ;WITH itens AS(
      SELECT c.EMPRESA,c.FILIAL,c.ORCAMENTO,c.INSTRUCAO,c.PEDIDO,c.PESSOA,c.SITUACAO,c.STATUS_ESTOQUE,
        ISNULL(c.FilialEstoque,c.FILIAL) filial_estoque,
        COALESCE(c.DataHoraInclusao,c.DATA_ESTOQUE,c.DATA_ORCAMENTO) data_evento,
        SUM(CASE WHEN RTRIM(LTRIM(i.NO_SERIE))=@serie THEN ABS(i.QUANTIDADE) ELSE ISNULL(n.quantidade,0) END) quantidade
      FROM dbo.VDORCAMENTOI i JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=i.EMPRESA AND c.FILIAL=i.FILIAL AND c.ORCAMENTO=i.ORCAMENTO
      OUTER APPLY(
        SELECT SUM(ABS(s.Quantidade)) quantidade FROM dbo.VDOrcamentoINumeroSerie s
        WHERE s.Empresa=i.EMPRESA AND s.Filial=i.FILIAL AND s.Orcamento=i.ORCAMENTO AND s.Item=i.ITEM
          AND s.Sequencia=i.SEQUENCIA AND RTRIM(LTRIM(s.NumeroSerie))=@serie
      ) n
      WHERE i.EMPRESA=@empresa AND i.ITEM=@item AND ISNULL(c.SITUACAO,'')<>'C' AND c.INSTRUCAO IN(2902,2908)
        AND (RTRIM(LTRIM(i.NO_SERIE))=@serie OR n.quantidade>0)
      GROUP BY c.EMPRESA,c.FILIAL,c.ORCAMENTO,c.INSTRUCAO,c.PEDIDO,c.PESSOA,c.SITUACAO,c.STATUS_ESTOQUE,
        ISNULL(c.FilialEstoque,c.FILIAL),COALESCE(c.DataHoraInclusao,c.DATA_ESTOQUE,c.DATA_ORCAMENTO)
    )
    SELECT i.FILIAL filial,i.filial_estoque,i.ORCAMENTO romaneio,i.PEDIDO pedido,i.PESSOA pessoa,i.INSTRUCAO instrucao,i.quantidade,p.numero pedido_exibicao,
      CAST(CASE WHEN i.SITUACAO='E' AND i.STATUS_ESTOQUE='E' AND m.saldo*i.sentido>0 THEN 1 ELSE 0 END AS BIT) efetivado
    FROM (SELECT itens.*,CASE WHEN INSTRUCAO=2902 THEN -1 ELSE 1 END sentido FROM itens) i
    OUTER APPLY(SELECT SUM(CASE h.ENTRADA_SAIDA WHEN 'E' THEN m.QTDE_MOVIMENTO WHEN 'S' THEN -m.QTDE_MOVIMENTO ELSE 0 END) saldo
      FROM dbo.CEMOVQTDE m JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
      WHERE m.EMPRESA=i.EMPRESA AND m.FILIAL=i.filial_estoque AND m.DOCUMENTO=CONVERT(VARCHAR(10),i.ORCAMENTO)
        AND m.ITEM=@item AND m.TIPO_QTDE=9 AND m.DATA<=GETDATE()) m
    OUTER APPLY(SELECT CASE WHEN COUNT(DISTINCT v.PEDIDO)=1 THEN MAX(v.PEDIDO) END numero FROM dbo.VDPVENDAC v
      WHERE v.EMPRESA=i.EMPRESA AND v.PEDIDOSEQUENCIAL=i.PEDIDO AND v.PESSOA=i.PESSOA) p
    ORDER BY i.data_evento,i.ORCAMENTO,i.FILIAL;
  `);
  return selecionarSaidaDevolucao(r.recordset as EventoDevolucao[],quantidade,filialPreferida);
}

export async function registrarDevolucaoSeminovos(t:sql.Transaction,d:MovimentoSeminovos,saida:EventoDevolucao,quantidade:number) {
  const r=await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('item',sql.Int,Number(d.produto))
    .input('filial',sql.Int,Number(d.filialDestino)).input('filialSaida',sql.Int,saida.filial).input('saida',sql.Int,saida.romaneio)
    .input('pedido',sql.Int,saida.pedido).input('pessoa',sql.Int,saida.pessoa).input('usuario',sql.Int,d.usuario)
    .input('serie',sql.VarChar(100),d.serie??d.epc).input('epc',sql.VarChar(100),d.epc).input('chave',sql.UniqueIdentifier,d.chave)
    .input('quantidade',sql.Decimal(28,6),quantidade).query(`
    SET NOCOUNT ON; SET XACT_ABORT ON; SET LOCK_TIMEOUT 10000;
    IF NOT EXISTS(SELECT 1 FROM dbo.VDINSTRUCAO WHERE EMPRESA=@empresa AND INSTRUCAO=2908 AND ENTRADA_SAIDA='E'
       AND FLAG_ESTOQUE_FINAL=1 AND ISNULL(FLAG_FISCAL,0)=0 AND ISNULL(FLAG_FINANCEIRO,0)=0
       AND ISNULL(FLAG_ESTOQUE_FINANCEIRO,0)=0 AND ISNULL(FLAG_ATUALIZA_CUSTO,0)=0)
      THROW 51001,'Instrução 2908 incompatível com a devolução de estoque pelo Hub.',1;
    DECLARE @tipos TABLE(tipo INT PRIMARY KEY,hist INT NOT NULL);
    INSERT INTO @tipos(tipo,hist) SELECT v.TIPOQUANTIDADE,v.HISTORICO FROM dbo.VDINSTRUCAO_MOVIMENTACAO v
    JOIN dbo.CEHISTQTDE h ON h.EMPRESA=v.EMPRESA AND h.HIST_QTDE=v.HISTORICO AND h.ENTRADA_SAIDA='E'
    WHERE v.EMPRESA=@empresa AND v.INSTRUCAO=2908 AND v.TIPOQUANTIDADE IN(1,9);
    IF (SELECT COUNT(*) FROM @tipos)<>2 OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=2908)<>2
      THROW 51001,'Configure os movimentos Físico e Disponível da instrução 2908.',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.CEESTOQUE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item)
      THROW 51001,'Produto sem cadastro de estoque na filial de recebimento.',1;
    DECLARE @numero INT,@filialNumeracao INT,@agora DATETIME=GETDATE(),@dia DATETIME=CONVERT(DATE,GETDATE()),
      @vendedor INT,@forma INT,@custo FLOAT;
    SELECT @vendedor=c.Vendedor,@forma=c.FORMA_PGTO,@custo=ISNULL(i.VALORCUSTO,0)
    FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO
    WHERE c.EMPRESA=@empresa AND c.FILIAL=@filialSaida AND c.ORCAMENTO=@saida AND c.PEDIDO=@pedido AND c.PESSOA=@pessoa
      AND i.ITEM=@item AND (RTRIM(LTRIM(i.NO_SERIE))=@serie OR EXISTS(
        SELECT 1 FROM dbo.VDOrcamentoINumeroSerie s WHERE s.Empresa=i.EMPRESA AND s.Filial=i.FILIAL AND s.Orcamento=i.ORCAMENTO
          AND s.Item=i.ITEM AND s.Sequencia=i.SEQUENCIA AND RTRIM(LTRIM(s.NumeroSerie))=@serie));
    IF @@ROWCOUNT<>1 OR @custo IS NULL THROW 51001,'Item da saída ambíguo ou sem vínculo com a série.',1;
    SET @filialNumeracao=CASE WHEN EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filial AND PARAMETRO=3
      AND LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%') THEN @filial ELSE 1 END;
    IF EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=2024 AND VALOR='S')
      THROW 51001,'Numeração de romaneio por instrução exige configuração específica.',1;
    SELECT @numero=CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%' THEN CONVERT(INT,VALOR) END
    FROM dbo.SGPARAMETRO WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=3;
    IF @numero IS NULL OR @numero<1 THROW 51001,'Numeração de romaneio indisponível.',1;
    WHILE EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@numero)
      SET @numero=@numero+1;
    IF @numero>=2147483646 THROW 51001,'Limite de numeração de romaneio atingido.',1;
    INSERT INTO dbo.VDORCAMENTOC(EMPRESA,FILIAL,ORCAMENTO,DATA_ORCAMENTO,DATA_ESTOQUE,INSTRUCAO,PESSOA,STATUS_ESTOQUE,SITUACAO,
      FilialEstoque,PEDIDO,Vendedor,FORMA_PGTO,DataHoraInclusao,UsuarioInclusao,DATA_ALTERACAO,USUARIO_ALTERACAO,FLAG_BLOQUEADO,
      VALOR_TOTAL,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESCONTO_ITEM,VALOR_BASE_DESCONTO,VALOR_DESC_TOTAL,VALOR_DESCONTO_SERVICO,NOSEQUENCIAL,Revisao)
    VALUES(@empresa,@filial,@numero,@dia,@dia,2908,@pessoa,'E','E',@filial,@pedido,@vendedor,@forma,@agora,@usuario,@agora,@usuario,0,@custo*@quantidade,
      0,0,0,0,0,0,1,1);
    INSERT INTO dbo.VDORCAMENTOI(EMPRESA,FILIAL,ORCAMENTO,ITEM,SEQUENCIA,QUANTIDADE,NO_SERIE,DATA_ALTERACAO,USUARIO_ALTERACAO,
      PRECO_UNITARIO,VALORCUSTO,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESC_TOTAL,PERC_DESC_TOTAL,unidade,Descricao)
    SELECT @empresa,@filial,@numero,ITEM,1,@quantidade,@serie,@agora,@usuario,@custo,@custo,0,0,0,0,UNIDADE,LEFT(DESCRICAO,250)
    FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item;
    IF @@ROWCOUNT<>1 THROW 51001,'Item da devolução não foi gravado.',1;
    INSERT INTO dbo.VDOrcamentoINumeroSerie(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaNumeroSerie,NumeroSerie,
      Quantidade,QuantidadeMovimentada,UsuarioInclusao,DataHoraInclusao)
    VALUES(@empresa,@filial,@numero,@item,1,1,@serie,@quantidade,@quantidade,@usuario,@agora);
    INSERT INTO dbo.VDORCAMENTOOBS(EMPRESA,FILIAL,ORCAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,OBSERVACAO,Comentario)
    VALUES(@empresa,@filial,@numero,@agora,@usuario,N'Devolução recebida para Semi Novos pelo Control S Hub.',
      N'Saída '+CONVERT(VARCHAR(20),@saida)+N' / filial '+CONVERT(VARCHAR(20),@filialSaida)+N' | EPC '+@epc
        +N' | Operação '+CONVERT(VARCHAR(36),@chave));
    DECLARE @tipo INT=1,@hist INT,@seq INT,@saldo FLOAT,@antes FLOAT,@depois FLOAT;
    DECLARE @mov TABLE(filial INT,tipo INT,delta DECIMAL(28,6),antes FLOAT,depois FLOAT,documento VARCHAR(10),instrucao INT);
    WHILE @tipo<=9 BEGIN
      SELECT @hist=hist FROM @tipos WHERE tipo=@tipo;
      SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
      SET @saldo=ISNULL((SELECT TOP(1) QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item
        AND TIPO_QTDE=@tipo AND DATA<=@dia ORDER BY DATA DESC,SEQUENCIA DESC),0);
      SET @antes=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,GETDATE()),0);
      INSERT INTO dbo.CEMOVQTDE(EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO)
      VALUES(@empresa,@filial,@item,@tipo,@dia,@seq,@hist,@quantidade,@saldo+@quantidade,@agora,@usuario,CONVERT(VARCHAR(10),@numero));
      SET @depois=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,GETDATE()),0);
      IF ABS(@depois-@antes-@quantidade)>0.000001 THROW 51001,'O saldo da devolução não conferiu.',1;
      INSERT INTO @mov VALUES(@filial,@tipo,@quantidade,@antes,@depois,CONVERT(VARCHAR(10),@numero),2908);
      SET @tipo=@tipo+8;
    END;
    UPDATE dbo.SGPARAMETRO SET VALOR=CONVERT(VARCHAR(20),@numero+1),DATAHORAALTERACAO=@agora,USUARIOALTERACAO=@usuario
    WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=3;
    SELECT * FROM @mov ORDER BY tipo DESC;
    SELECT @numero numero,@filial filial,@pedido pedido,@saida romaneio_saida,@filialSaida filial_saida,2908 instrucao;
  `);
  const sets=r.recordsets as sql.IRecordSet<any>[];
  if(!sets[1]?.[0]||sets[0]?.length!==2)throw new ConflitoIdentificacao('O Decis não confirmou o romaneio de devolução.');
  return {documento:{...sets[1][0],pedido_exibicao:saida.pedido_exibicao??saida.pedido},movimentos:sets[0]};
}
