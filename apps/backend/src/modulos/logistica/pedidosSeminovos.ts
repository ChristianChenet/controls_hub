import sql from 'mssql';
// Localiza a série em qualquer filial; mantém as chaves completas entre cabeçalho, itens e observações.
export async function pedidosPorSerie(pool:sql.ConnectionPool,empresa:number,item:string,serie:string|null){
 if(!serie?.trim())return [];
 const pedidos=(await pool.request().input('empresa',sql.Int,empresa).input('item',sql.Int,Number(item)).input('serie',sql.VarChar(100),serie.trim()).query(`
   SELECT TOP(30) p.FILIAL AS filial,p.COLECAO AS colecao,p.PEDIDO AS pedido,p.PEDIDOSEQUENCIAL AS pedido_sequencial,p.PESSOA AS cliente_codigo,p.STATUS AS situacao,p.DATA_EMISSAO AS data_emissao,p.VENDEDOR AS vendedor,
   CONVERT(VARCHAR(MAX),o.OBSERVACAO) AS observacao,CONVERT(VARCHAR(MAX),o.COMENTARIO) AS comentario
   FROM dbo.VDPVENDAC p LEFT JOIN dbo.VDPVENDAOBS o ON o.EMPRESA=p.EMPRESA AND o.FILIAL=p.FILIAL AND o.COLECAO=p.COLECAO AND o.PESSOA=p.PESSOA AND o.PEDIDO=p.PEDIDO
   WHERE p.EMPRESA=@empresa AND EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO WHERE c.EMPRESA=p.EMPRESA AND c.PESSOA=p.PESSOA AND c.PEDIDO=p.PEDIDOSEQUENCIAL AND i.ITEM=@item AND (LTRIM(RTRIM(i.NO_SERIE)) = @serie OR EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie ns WHERE ns.Empresa=i.EMPRESA AND ns.Filial=i.FILIAL AND ns.Orcamento=i.ORCAMENTO AND ns.Item=i.ITEM AND ns.Sequencia=i.SEQUENCIA AND LTRIM(RTRIM(ns.NumeroSerie)) = @serie)))
   ORDER BY p.DATA_EMISSAO DESC,p.PEDIDO DESC;`)).recordset;
 // Legacy ERP memo fields can contain NUL padding. PostgreSQL jsonb rejects it.
 // Preserve accents, line breaks and all other content; do not rewrite the ERP.
 return pedidos.map(p=>Object.fromEntries(Object.entries(p).map(([chave,valor])=>[chave,typeof valor==='string'?valor.replace(/\u0000/g,''):valor]))); 
}
