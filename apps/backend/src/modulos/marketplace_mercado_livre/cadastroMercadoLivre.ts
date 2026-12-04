import sql from 'mssql';
import { reduzirRespostaCnpj } from '../marketplace_amazon/regrasCadastroCnpj.js';
import { aplicarCadastroCnpj } from '../marketplace_amazon/cadastroCnpjCompleto.js';
import { banco } from '../../banco/conexao.js';
import { eventoMercadoLivre } from './repositorioMercadoLivre.js';
import { documentoValido, normalizarNome } from '../marketplace_amazon/regrasAmazon.js';
import { requisicao, parametrosPedido } from '../marketplace_amazon/decisAmazon.js';
import { credenciaisAmazon } from '../marketplace_amazon/configuracaoAmazon.js';
import { consultarJson } from '../marketplace_amazon/consultasAmazon.js';
import { atualizarEnderecosMercadoLivre } from './enderecosCadastroMercadoLivre.js';

export async function atualizarCadastroMercadoLivre(pool: sql.ConnectionPool, pedido: Record<string, any>, empresa: number, mensagem: string, somenteCnpj=false) {
  let falhou = false;
  let clienteJuridico=false;
  const registrarErro = async (etapa: string, erro: unknown) => {
    falhou = true;
    await eventoMercadoLivre(mensagem, etapa, 'ERRO', erro instanceof Error ? erro.message : 'Falha na consulta');
  };
  try {
    const dados = await requisicao(pool, parametrosPedido(pedido)).query(`
      SELECT p.NOME,f.CPF,j.CNPJ,CASE WHEN f.PESSOA IS NULL THEN 0 ELSE 1 END AS fisica,
        CASE WHEN j.PESSOA IS NULL THEN 0 ELSE 1 END AS juridica
      FROM dbo.CGPESSOA p LEFT JOIN dbo.CGFISICA f ON f.PESSOA=p.PESSOA
      LEFT JOIN dbo.CGJURIDICA j ON j.PESSOA=p.PESSOA WHERE p.PESSOA=@pessoa;
      SELECT TOP(1) PEDIDO FROM dbo.VDPVENDAC WHERE PESSOA=@pessoa AND DATA_EMISSAO<DATEADD(DAY,-30,GETDATE())
        AND NOT(EMPRESA=@EMPRESA AND FILIAL=@FILIAL AND COLECAO=@COLECAO AND PEDIDO=@PEDIDO);`);
    const conjuntos = dados.recordsets as Record<string, any>[][];
    const pessoa = conjuntos[0][0];
    clienteJuridico=pessoa?.juridica===1;
    if(somenteCnpj && (!clienteJuridico || pessoa.fisica===1))return true;
    const recorrente = conjuntos[1].length > 0;
    if (recorrente) {
      await eventoMercadoLivre(mensagem, 'CADASTRO', 'IGNORADO', 'Consulta dispensada. Cliente já possui outro pedido há mais de 30 dias.');
    } else {
      if (!pessoa || pessoa.fisica + pessoa.juridica !== 1) throw new Error('Documento ausente ou pessoa cadastrada como CPF e CNPJ');
      const tipo = pessoa.fisica ? 'CPF' : 'CNPJ';
      const documento = String(pessoa.fisica ? pessoa.CPF : pessoa.CNPJ).replace(/\D/g, '');
      if (!documentoValido(documento)) throw new Error('CPF/CNPJ inválido');
      let cache = (await banco.query('SELECT * FROM marketplace_amazon_documentos WHERE empresa_id=$1 AND tipo=$2 AND documento=$3', [empresa, tipo, documento])).rows[0];
      let reutilizouCache = cache?.estado === 'SUCESSO';
      let reservouNovaTentativa = false;
      if(tipo==='CNPJ'&&cache?.estado==='SUCESSO'&&cache.dados?._versao_cadastro!==2){
        const reserva=await banco.query(`UPDATE marketplace_amazon_documentos SET estado='RESERVADO',erro=NULL,criado_em=NOW() WHERE empresa_id=$1 AND tipo='CNPJ' AND documento=$2 AND estado='SUCESSO' RETURNING documento`,[empresa,documento]);
        if(!reserva.rowCount)throw new Error('CNPJ em atualização por outra execução');cache=null;reutilizouCache=false;reservouNovaTentativa=true;
      }
      if (cache?.estado === 'ERRO' && cache.consultado_em && Date.now() - new Date(cache.consultado_em).getTime() >= 60000) {
        const novaTentativa = await banco.query(`UPDATE marketplace_amazon_documentos SET estado='RESERVADO',erro=NULL,criado_em=NOW()
          WHERE empresa_id=$1 AND tipo=$2 AND documento=$3 AND estado='ERRO' AND consultado_em<NOW()-INTERVAL '1 minute'
          RETURNING documento`, [empresa, tipo, documento]);
        if (novaTentativa.rowCount) {
          cache = null;
          reservouNovaTentativa = true;
        }
        else throw new Error('Documento em consulta por outra execução');
      }
      if (!cache) {
        if (!reservouNovaTentativa) {
          const reserva = await banco.query(`INSERT INTO marketplace_amazon_documentos(empresa_id,tipo,documento,estado)
            VALUES($1,$2,$3,'RESERVADO') ON CONFLICT DO NOTHING RETURNING documento`, [empresa, tipo, documento]);
          if (!reserva.rowCount) throw new Error('Documento reservado por outra execução');
        }
        try {
          const config = tipo === 'CPF' ? await credenciaisAmazon(empresa) : null;
          if (tipo === 'CPF' && !config?.cpfhub) throw new Error('Configure a chave CPFHub em Business Intelligence → Configurações → Integração Amazon');
          if (tipo === 'CPF') {
            // A execução possui lock por empresa; consultas sequenciais ficam abaixo de 30/min.
            const ultima = (await banco.query(`SELECT MAX(consultado_em) AS ultima
              FROM marketplace_amazon_documentos WHERE tipo='CPF'`)).rows[0]?.ultima;
            const espera = ultima ? 2100 - (Date.now() - new Date(ultima).getTime()) : 0;
            if (espera > 0) await new Promise(resolve => setTimeout(resolve, espera));
          }
          if (tipo === 'CNPJ') {
            const ultima = await banco.query(`SELECT MAX(criado_em) AS ultima FROM marketplace_amazon_documentos
              WHERE tipo='CNPJ' AND documento<>$1`, [documento]);
            if (ultima.rows[0].ultima && Date.now() - new Date(ultima.rows[0].ultima).getTime() < 21000) {
              const espera = 21000 - (Date.now() - new Date(ultima.rows[0].ultima).getTime());
              await new Promise(resolve => setTimeout(resolve, espera));
            }
          }
          const resposta = tipo === 'CPF'
            ? await consultarJson('https://api.cpfhub.io/cpf/' + documento, { 'x-api-key': config!.cpfhub })
            : await consultarJson('https://publica.cnpj.ws/cnpj/' + documento);
          if (tipo === 'CPF' && (resposta.success !== true || resposta.data?.cpf?.replace(/\D/g, '') !== documento)) throw new Error('CPFHub retornou documento divergente ou success false');
          if (tipo === 'CNPJ' && resposta.estabelecimento?.cnpj?.replace(/\D/g, '') !== documento) throw new Error('CNPJ.ws retornou documento divergente');
          cache = { estado: 'SUCESSO', dados: tipo === 'CPF' ? resposta.data : reduzirRespostaCnpj(resposta,documento) };
          await banco.query(`UPDATE marketplace_amazon_documentos SET estado='SUCESSO',dados=$4,consultado_em=NOW()
            WHERE empresa_id=$1 AND tipo=$2 AND documento=$3`, [empresa, tipo, documento, JSON.stringify(cache.dados)]);
        } catch (erro) {
          await banco.query(`UPDATE marketplace_amazon_documentos SET estado='ERRO',erro=$4,consultado_em=NOW()
            WHERE empresa_id=$1 AND tipo=$2 AND documento=$3`, [empresa, tipo, documento, erro instanceof Error ? erro.message : 'Falha de consulta']);
          throw erro;
        }
      }
      if (cache.estado !== 'SUCESSO') throw new Error('Consulta anterior indisponível: ' + cache.estado);
      await eventoMercadoLivre(mensagem, 'CADASTRO', 'SUCESSO', reutilizouCache
        ? 'Consulta cadastral reutilizada do cache, sem nova chamada à API.'
        : 'Consulta cadastral concluída na API.', { tipo, origem: reutilizouCache ? 'CACHE' : 'API' });
      const nome = String(tipo === 'CPF' ? cache.dados.name ?? '' : cache.dados.razao_social ?? '').trim().replace(/\s+/g, ' ');
      if (!nome || nome.length > 60 || !/^[\u0020-\u00FF]+$/.test(nome)) throw new Error('Nome retornado não cabe em CGPESSOA.NOME char(60)');
      if (normalizarNome(nome) === normalizarNome(pessoa.NOME ?? '')) {
        await eventoMercadoLivre(mensagem, 'CADASTRO', 'SUCESSO', 'Nome conferido. Cadastro já corresponde ao documento, sem alteração.');
      } else {
        const transacaoNome = new sql.Transaction(pool);
        await transacaoNome.begin();
        try {
          const instante = new Intl.DateTimeFormat('pt-BR', {timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'medium'}).format(new Date());
          const observacao = '-------------\r\nCadastro atualizado em '+instante+' por Integração Automática\r\nNome anterior: '+String(pessoa.NOME ?? '').trim()+'\r\nNome consultado: '+nome+'\r\n-----\r\n';
          const condicaoPedido = Object.keys(parametrosPedido(pedido)).map(campo=>'['+campo+']=@'+campo).join(' AND ');
          await requisicao(transacaoNome, {...parametrosPedido(pedido),observacao}).query(`
            UPDATE dbo.VDPVENDAOBS SET COMENTARIO=@observacao+COALESCE(CONVERT(VARCHAR(MAX),COMENTARIO),''),
              USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicaoPedido};
            IF @@ROWCOUNT=0 INSERT INTO dbo.VDPVENDAOBS(EMPRESA,FILIAL,COLECAO,PESSOA,PEDIDO,COMENTARIO,USUARIO_ALTERACAO,DATA_ALTERACAO)
              VALUES(@EMPRESA,@FILIAL,@COLECAO,@PESSOA,@PEDIDO,@observacao,9996,GETDATE());`);
          const alteracao = await requisicao(transacaoNome, { pessoa: pedido.PESSOA, anterior: pessoa.NOME, nome, documento }).query(`
          UPDATE p SET NOME=@nome,DATA_ALTERACAO=GETDATE(),USUARIO_ALTERACAO=9996 FROM dbo.CGPESSOA p
          WHERE p.PESSOA=@pessoa AND COALESCE(p.NOME,'')=COALESCE(@anterior,'')
          AND (EXISTS(SELECT 1 FROM dbo.CGFISICA f WHERE f.PESSOA=p.PESSOA AND REPLACE(REPLACE(REPLACE(f.CPF,'.',''),'-',''),' ','')=@documento)
          OR EXISTS(SELECT 1 FROM dbo.CGJURIDICA j WHERE j.PESSOA=p.PESSOA AND REPLACE(REPLACE(REPLACE(REPLACE(j.CNPJ,'.',''),'-',''),'/',''),' ','')=@documento));`);
          if (alteracao.rowsAffected[0] !== 1) throw new Error('Cadastro mudou durante a consulta');
          await transacaoNome.commit();
        } catch(erro) {
          await transacaoNome.rollback().catch(()=>{});
          throw erro;
        }
        await eventoMercadoLivre(mensagem, 'CADASTRO', 'SUCESSO', 'Nome atualizado', { tabela: 'CGPESSOA', pessoa: pedido.PESSOA, anterior: pessoa.NOME, novo: nome });
      }
      if(tipo==='CNPJ')await aplicarCadastroCnpj(pool,pedido,documento,cache.dados,(resultado,descricao,dados)=>eventoMercadoLivre(mensagem,'CNPJ_CADASTRO',resultado,descricao,dados));
      if (tipo === 'CPF') {
        const nascimento = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cache.dados.birthDate ?? '');
        if (cache.dados.birthDate && !nascimento) throw new Error('Data de nascimento em formato inválido');
        const iso = nascimento ? nascimento[3] + '-' + nascimento[2] + '-' + nascimento[1] : null;
        const data = iso ? new Date(iso + 'T00:00:00Z') : null;
        if (data && (data.toISOString().slice(0,10) !== iso || data.getTime() > Date.now())) throw new Error('Data de nascimento inválida');
        if (data) {
          const antes = (await requisicao(pool, { pessoa: pedido.PESSOA }).query('SELECT DATA_NASCIMENTO FROM dbo.CGFISICA WHERE PESSOA=@pessoa')).recordset[0];
          const alteracaoNascimento = await requisicao(pool, { pessoa: pedido.PESSOA, data, documento }).query(`
            UPDATE dbo.CGFISICA SET DATA_NASCIMENTO=@data,USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE()
            WHERE PESSOA=@pessoa AND REPLACE(REPLACE(REPLACE(CPF,'.',''),'-',''),' ','')=@documento
            AND (DATA_NASCIMENTO IS NULL OR CONVERT(DATE,DATA_NASCIMENTO)<>CONVERT(DATE,@data))`);
          if (alteracaoNascimento.rowsAffected[0]) {
            await eventoMercadoLivre(mensagem, 'CADASTRO', 'SUCESSO', 'Data de nascimento atualizada', { tabela: 'CGFISICA', anterior: antes, novo: { DATA_NASCIMENTO: iso } });
          } else {
            await eventoMercadoLivre(mensagem, 'CADASTRO', 'SUCESSO', 'Data de nascimento conferida, sem alteração.');
          }
        }
      }
    }
  } catch (erro) { await registrarErro('CADASTRO', erro); }

  if(clienteJuridico||somenteCnpj)return !falhou; // Endereço de entrega PJ preservado por solicitação.
  const enderecosOk = await atualizarEnderecosMercadoLivre(pool, pedido, mensagem);
  return !falhou && enderecosOk;
}

