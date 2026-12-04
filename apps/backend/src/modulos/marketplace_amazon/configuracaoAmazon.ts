import { banco } from '../../banco/conexao.js';
import { ambiente } from '../../configuracao/ambiente.js';
import { z } from 'zod';
import { ImapFlow } from 'imapflow';

export const formularioAmazon = z.object({
  email: z.string().email().max(254),
  host: z.string().trim().min(1).max(254),
  porta: z.number().int().min(1).max(65535),
  pasta: z.string().trim().min(1).max(254),
  senha: z.string().max(500).optional(),
  cpfhub: z.string().max(500).optional(),
  simulacao: z.boolean()
}).strict();

export async function lerConfiguracaoAmazon(empresa: number) {
  return (await banco.query(`SELECT email,host,porta,pasta,simulacao,alterado_em,
    senha_criptografada IS NOT NULL AS senha_configurada,
    cpfhub_criptografada IS NOT NULL AS cpfhub_configurada
    FROM marketplace_amazon_configuracao WHERE empresa_id=$1`, [empresa])).rows[0];
}

export async function salvarConfiguracaoAmazon(empresa: number, usuario: number, entrada: z.infer<typeof formularioAmazon>) {
  await banco.query(`INSERT INTO marketplace_amazon_configuracao(empresa_id,email,host,porta,pasta,senha_criptografada,cpfhub_criptografada,simulacao,alterado_por)
    VALUES($1,$2,$3,$4,$5,CASE WHEN NULLIF($6,'') IS NOT NULL THEN PGP_SYM_ENCRYPT($6,$8) END,
      CASE WHEN NULLIF($7,'') IS NOT NULL THEN PGP_SYM_ENCRYPT($7,$8) END,$9,$10)
    ON CONFLICT(empresa_id) DO UPDATE SET email=EXCLUDED.email,host=EXCLUDED.host,porta=EXCLUDED.porta,pasta=EXCLUDED.pasta,
      senha_criptografada=COALESCE(EXCLUDED.senha_criptografada,marketplace_amazon_configuracao.senha_criptografada),
      cpfhub_criptografada=COALESCE(EXCLUDED.cpfhub_criptografada,marketplace_amazon_configuracao.cpfhub_criptografada),
      simulacao=EXCLUDED.simulacao,alterado_por=$10,alterado_em=NOW()`,
    [empresa,entrada.email,entrada.host,entrada.porta,entrada.pasta,entrada.senha ?? '',entrada.cpfhub ?? '',ambiente.segredoJwt,entrada.simulacao,usuario]);
  return lerConfiguracaoAmazon(empresa);
}

export async function credenciaisAmazon(empresa: number) {
  const config = (await banco.query(`SELECT email,host,porta,pasta,simulacao,
    PGP_SYM_DECRYPT(senha_criptografada,$2) AS senha,
    PGP_SYM_DECRYPT(cpfhub_criptografada,$2) AS cpfhub
    FROM marketplace_amazon_configuracao WHERE empresa_id=$1`, [empresa,ambiente.segredoJwt])).rows[0];
  if (!config) throw new Error('Configure a integração Amazon no Business Intelligence');
  return config;
}

export async function testarConfiguracaoAmazon(empresa: number) {
  const config = await credenciaisAmazon(empresa);
  if (!config.senha) throw new Error('Salve a senha do e-mail antes de testar');
  const cliente = new ImapFlow({ host:config.host,port:config.porta,secure:true,
    auth:{user:config.email,pass:config.senha},logger:false,connectionTimeout:15000,socketTimeout:20000 });
  try {
    await cliente.connect();
    const pastas = await cliente.list();
    if (!pastas.some(pasta => pasta.path === config.pasta)) throw new Error('Pasta de destino não encontrada: '+config.pasta);
    const entrada = await cliente.status('INBOX',{messages:true});
    if (!entrada) throw new Error('A caixa de Entrada não respondeu à consulta IMAP');
    return { conectado:true,pasta:config.pasta,mensagens_entrada:entrada.messages };
  } finally { await cliente.logout().catch(()=>{}); }
}
