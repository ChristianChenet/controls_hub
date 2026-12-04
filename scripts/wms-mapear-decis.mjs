import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
  const tipos=(await banco.query('SELECT tipo_produto,COUNT(*)::INT AS quantidade FROM produtos WHERE excluido=FALSE GROUP BY tipo_produto ORDER BY tipo_produto')).rows;
  console.log(JSON.stringify({cadastro_central_por_tipo:tipos}));
  const cfg=(await banco.query('SELECT * FROM pim_conexoes_sqlserver WHERE ativo ORDER BY id LIMIT 1')).rows[0];
  if(!cfg)throw new Error('Nenhuma conexao SQL Server configurada.');
  const modulo=await import('mssql');const sql=modulo.default??modulo;
  const pool=await new sql.ConnectionPool({server:cfg.host,port:Number(cfg.porta||1433),database:cfg.banco,user:cfg.usuario,password:String(cfg.senha??''),
    options:{encrypt:Boolean(cfg.opcoes?.encrypt??false),trustServerCertificate:cfg.opcoes?.trustServerCertificate!==false},connectionTimeout:15000,requestTimeout:30000}).connect();
  try{
    const resultado=await pool.request().query(`SELECT TOP (1500) s.name AS esquema,t.name AS tabela,c.name AS coluna,ty.name AS tipo
      FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id JOIN sys.columns c ON c.object_id=t.object_id JOIN sys.types ty ON ty.user_type_id=c.user_type_id
      WHERE t.is_ms_shipped=0 AND (t.name IN ('CEITEM','CEESTOQUE','CEEndereco','CECelula','CEPrateleira','CECorredor','CGEMPRESA','CEArmazem','CEZona','CGFILIAL','CEMovimentacaoCelula','CEMOVQTDE','CEMOVQTDEITEM','CEItemFornecedor','CECODIGOBARRAS','CEItemArCondicionado')
        OR (t.name NOT LIKE '%BKP%' AND (t.name LIKE '%SERIE%' OR t.name LIKE '%BARRAC%' OR t.name LIKE '%EPC%' OR t.name LIKE '%RFID%')))
      ORDER BY s.name,t.name,c.column_id`);
    const tabelas=await pool.request().query(`SELECT t.name AS tabela FROM sys.tables t
      WHERE t.is_ms_shipped=0 AND t.name NOT LIKE '%BKP%' AND t.name NOT LIKE '%BACKUP%'
      AND (t.name LIKE 'CE%' OR t.name LIKE 'CGFIL%' OR t.name LIKE '%EPC%' OR t.name LIKE '%RFID%') ORDER BY t.name`);
    const diagnostico=await pool.request().query(`SELECT * FROM dbo.CETIPOQTDE;
      SELECT FlagSituacao,COUNT(*) AS quantidade FROM dbo.CECelula GROUP BY FlagSituacao;
      SELECT TOP(20) Armazem,Descricao,Filial,FlagSituacao FROM dbo.CEArmazem ORDER BY Armazem;
      SELECT TOP(20) c.CodigoReduzido,c.Armazem,c.Zona,c.Corredor,c.Prateleira,p.Descricao AS DescricaoPrateleira,c.Celula,c.Descricao,c.FlagSituacao FROM dbo.CECelula c LEFT JOIN dbo.CEPrateleira p ON p.Armazem=c.Armazem AND p.Zona=c.Zona AND p.Corredor=c.Corredor AND p.Prateleira=c.Prateleira ORDER BY c.CodigoReduzido;
      SELECT FlagSituacao,FlagOrigem,COUNT(*) AS quantidade,SUM(QuantidadeEntrada-QuantidadeSaida) AS saldo,COUNT(NULLIF(EPC,'')) AS com_epc FROM dbo.CEMovimentacaoCelula GROUP BY FlagSituacao,FlagOrigem;
      SELECT EMPRESA,COUNT(*) AS quantidade FROM dbo.CEITEM GROUP BY EMPRESA;
      SELECT TOP(15) Sequencia,CodigoReduzido,FlagSituacao,FlagOrigem,Item,NumeroSerie,EPC,QuantidadeEntrada,QuantidadeSaida FROM dbo.CEMovimentacaoCelula ORDER BY Sequencia DESC;
      SELECT FlagTipo,COUNT(*) AS quantidade FROM dbo.CECODIGOBARRAS GROUP BY FlagTipo;
      SELECT TOP(12) e.Empresa,e.Filial,e.Item,e.TIPO_QTDE,e.QTDE_SALDO FROM dbo.CEMOVQTDEITEM e WHERE e.QTDE_SALDO>0 ORDER BY e.Empresa,e.Filial,e.Item;`);
    const detalhe=await pool.request().query(`SELECT FILIAL,COUNT(*) AS itens,SUM(QTDE_SALDO) AS saldo FROM dbo.CEMOVQTDEITEM WHERE TIPO_QTDE=9 AND QTDE_SALDO>0 GROUP BY FILIAL;
      SELECT CASE WHEN DATAINATIVACAO IS NULL THEN 'ATIVO' ELSE 'INATIVO' END AS situacao,COUNT(*) AS itens FROM dbo.CEITEM GROUP BY CASE WHEN DATAINATIVACAO IS NULL THEN 'ATIVO' ELSE 'INATIVO' END;
      WITH amostra AS(SELECT FlagTipo,ITEM,CODIGOBARRAS,Referencia,ROW_NUMBER() OVER(PARTITION BY FlagTipo ORDER BY DataHoraInclusao DESC) AS rn FROM dbo.CECODIGOBARRAS) SELECT FlagTipo,ITEM,CODIGOBARRAS,Referencia FROM amostra WHERE rn<=3 ORDER BY FlagTipo;
      SELECT TOP(20) i.EMPRESA,i.ITEM,i.DESCRICAO,i.UNIDADE,i.DATAINATIVACAO FROM dbo.CEITEM i WHERE EXISTS(SELECT 1 FROM dbo.CEMOVQTDEITEM s WHERE s.EMPRESA=i.EMPRESA AND s.ITEM=i.ITEM AND s.TIPO_QTDE=9 AND s.QTDE_SALDO>0) ORDER BY i.ITEM;`);
    console.log(JSON.stringify({conexao_id:cfg.id,metadados:resultado.recordset,tabelas:tabelas.recordset,diagnostico:diagnostico.recordsets,detalhe:detalhe.recordsets},null,2));
  }finally{await pool.close();}
}catch(e){console.error('Falha no mapeamento:',e.code??e.message);process.exitCode=1;}finally{await banco.end();}
