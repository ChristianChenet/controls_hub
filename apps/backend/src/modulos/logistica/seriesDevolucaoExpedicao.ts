type L=Record<string,any>;
// A origem contém pedido_sequencial. Nunca inclui 10800 (registro de contagem).
export function sqlSeriesDevolucao(origem:string,saida:string,auditoriaSerie=false,incluirNaoEfetivadas=false){const consulta=`
 SELECT C.PEDIDO AS pedido_sequencial,C.FILIAL AS filial,C.ORCAMENTO AS romaneio,C.INSTRUCAO AS instrucao,
 C.SITUACAO AS situacao,C.STATUS_ESTOQUE AS status_estoque,I.ITEM AS codigo,I.SEQUENCIA AS sequencia,
 CONVERT(VARCHAR(23),C.DataHoraInclusao,126) AS ocorreu_em,C.UsuarioInclusao AS usuario_decis,
 NULLIF(UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(S.serie,' ',''),CHAR(9),''),CHAR(10),''),CHAR(13),''),CHAR(160),'')),'') AS serie,ABS(S.quantidade) AS quantidade,
 O.lote
 INTO ${saida}
 FROM (SELECT DISTINCT pedido_sequencial FROM ${origem}) P
 INNER LOOP JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=@empresa_contexto AND C.PEDIDO=P.pedido_sequencial AND C.INSTRUCAO IN(2902,2908)
 JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.ORCAMENTO=C.ORCAMENTO
 CROSS APPLY(
  SELECT NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') AS serie,I.QUANTIDADE AS quantidade WHERE NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') IS NOT NULL
  UNION ALL SELECT NULLIF(LTRIM(RTRIM(N.NumeroSerie)),''),N.Quantidade FROM dbo.VDOrcamentoINumeroSerie N
   WHERE NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') IS NULL AND N.Empresa=I.EMPRESA AND N.Filial=I.FILIAL AND N.Orcamento=I.ORCAMENTO AND N.Item=I.ITEM AND N.Sequencia=I.SEQUENCIA
  UNION ALL SELECT CAST(NULL AS VARCHAR(100)),I.QUANTIDADE WHERE NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') IS NULL AND NOT EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie N WHERE N.Empresa=I.EMPRESA AND N.Filial=I.FILIAL AND N.Orcamento=I.ORCAMENTO AND N.Item=I.ITEM AND N.Sequencia=I.SEQUENCIA)
 ) S
 OUTER APPLY(SELECT CASE WHEN MIN(X.Documento)=MAX(X.Documento) THEN MIN(X.Documento) END AS lote FROM dbo.VDORCAMENTOIORIGEM X JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.Documento AND LI.Sequencia=X.SequenciaOrigem AND LI.Item=X.Item AND LI.PedidoSequencial=P.pedido_sequencial WHERE X.Empresa=C.EMPRESA AND X.Filial=C.FILIAL AND X.Orcamento=C.ORCAMENTO AND X.Item=I.ITEM AND X.TipoDocumentoOrigem='L') O
 WHERE ${incluirNaoEfetivadas?"C.SITUACAO IN('E','A') AND C.STATUS_ESTOQUE IN('E','A')":"C.SITUACAO='E' AND C.STATUS_ESTOQUE='E'"};
 CREATE INDEX IX_DEV_SERIES ON ${saida}(pedido_sequencial,codigo,serie);
 `;
 if(!auditoriaSerie)return consulta;
 return consulta
  .replace('CONVERT(VARCHAR(23),C.DataHoraInclusao,126) AS ocorreu_em,C.UsuarioInclusao AS usuario_decis,',
   'CONVERT(VARCHAR(23),COALESCE(S.registrado_em,C.DataHoraInclusao),126) AS ocorreu_em,COALESCE(S.registrado_por,C.UsuarioInclusao) AS usuario_decis,CASE WHEN S.registrado_em IS NULL OR S.registrado_por IS NULL THEN 1 ELSE 0 END AS usa_dados_romaneio,')
  .replace("AS serie,I.QUANTIDADE AS quantidade WHERE","AS serie,I.QUANTIDADE AS quantidade,I.DATA_ALTERACAO AS registrado_em,I.USUARIO_ALTERACAO AS registrado_por WHERE")
  .replace("''),N.Quantidade FROM dbo.VDOrcamentoINumeroSerie N","''),N.Quantidade,COALESCE(N.DataHoraInclusao,N.DataHoraAlteracao),COALESCE(N.UsuarioInclusao,N.UsuarioAlteracao) FROM dbo.VDOrcamentoINumeroSerie N")
  .replace('AS VARCHAR(100)),I.QUANTIDADE WHERE','AS VARCHAR(100)),I.QUANTIDADE,NULL,NULL WHERE')
  .replace("X.Orcamento=C.ORCAMENTO AND X.Item=I.ITEM","X.Orcamento=C.ORCAMENTO AND X.Sequencia=I.SEQUENCIA AND X.Item=I.ITEM");
}

export function conciliarSeriesDevolucao(movimentos:L[],nomes=new Map<number,string>(),produtos:L[]=[]){
 const unidades=new Map<string,L>();
 const rows=movimentos.filter(r=>!r.serie_ean&&r.situacao==='E'&&r.status_estoque==='E'&&[2902,2908].includes(Number(r.instrucao))).sort((a,b)=>String(a.ocorreu_em).localeCompare(String(b.ocorreu_em))||Number(a.romaneio)-Number(b.romaneio));
 for(const r of rows){
  const serie=String(r.serie??'').replace(/\s/g,'').toUpperCase();
  // Sem série, a identificação fica pendente de conferência; não casa unidades por quantidade.
  const key=[r.pedido_sequencial,r.codigo,serie||'SEM_SERIE:'+r.filial+':'+r.romaneio+':'+r.sequencia].join(':');
  let u=unidades.get(key);
  if(Number(r.instrucao)===2902){if(!u)u={codigo:r.codigo,serie:serie||null,lote:r.lote??null,descricao:produtos.find(p=>Number(p.codigo)===Number(r.codigo))?.descricao??String(r.codigo),quantidade:0,historico:[]};u.quantidade+=Number(r.quantidade);u.saida={...r,usuario:nomes.get(Number(r.usuario_decis))??'Responsável não identificado no Decis'};u.lote=r.lote??u.lote;unidades.set(key,u);}
  else if(u&&u.quantidade>0){u.quantidade=Math.max(0,u.quantidade-Number(r.quantidade));u.retorno={...r,usuario:nomes.get(Number(r.usuario_decis))??'Responsável não identificado no Decis'};}
  if(u)u.historico.push({...r,usuario:nomes.get(Number(r.usuario_decis))??'Responsável não identificado no Decis'});
 }
 const linhas=[...unidades.values()].map(u=>({...u,status:!u.serie?'IDENTIFICACAO_PENDENTE':u.quantidade>0?'AGUARDANDO_RETORNO':'RECEBIDO'}));
 return {linhas,pendentes:linhas.filter(u=>u.status==='AGUARDANDO_RETORNO'),recebidas:linhas.filter(u=>u.status==='RECEBIDO'),sem_identificacao:linhas.filter(u=>u.status==='IDENTIFICACAO_PENDENTE')};
}
