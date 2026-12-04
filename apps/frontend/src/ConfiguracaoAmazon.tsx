import { useEffect, useState, type FormEvent } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { lerConfiguracaoIntegracaoAmazon, salvarConfiguracaoIntegracaoAmazon, testarConfiguracaoIntegracaoAmazon } from './servicos/api';
import './amazon.css';

export function ConfiguracaoAmazon() {
  const [form, setForm] = useState({ email: 'marketplace@monvizo.com.br', host: 'zmail.esweb.com.br', porta: 993, pasta: 'Atualizados Decis', senha: '', cpfhub: '', simulacao: true });
  const [configurada, setConfigurada] = useState({ senha_configurada: false, cpfhub_configurada: false });
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  useEffect(() => {
    let ativo = true;
    lerConfiguracaoIntegracaoAmazon().then(config => {
      if (!ativo || !config) return;
      setForm({ email: config.email, host: config.host, porta: config.porta, pasta: config.pasta, simulacao: config.simulacao, senha: '', cpfhub: '' });
      setConfigurada({ senha_configurada: Boolean(config.senha_configurada), cpfhub_configurada: Boolean(config.cpfhub_configurada) });
    }).catch(falha => { if (ativo) setErro(falha.message); }).finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, []);
  async function salvar(evento: FormEvent) {
    evento.preventDefault(); setSalvando(true); setErro(''); setSucesso('');
    try {
      const config = await salvarConfiguracaoIntegracaoAmazon(form);
      setConfigurada({ senha_configurada: Boolean(config.senha_configurada), cpfhub_configurada: Boolean(config.cpfhub_configurada) });
      setForm(atual => ({ ...atual, senha: '', cpfhub: '' }));
      setSucesso('Configuração salva. O serviço utilizará estes dados na próxima execução manual.');
    } catch (falha) { setErro(falha instanceof Error ? falha.message : 'Falha ao salvar'); }
    finally { setSalvando(false); }
  }
  return <section className="amazonPainel">
    <header className="amazonCabecalho"><div><span className="amazonOrigem">Configurações</span><h2>Integração Amazon</h2><p>Conexão de e-mail e consulta cadastral</p></div><ShieldCheck size={28}/></header>
    <form className="amazonConfig" onSubmit={salvar} autoComplete="off">
      <fieldset disabled={carregando || salvando}>
        <legend>Caixa de e-mail</legend>
        <div className="amazonConfigGrid">
          <label>E-mail<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label>
          <label>Servidor IMAP<input required value={form.host} onChange={e => setForm({ ...form, host: e.target.value })}/></label>
          <label>Porta TLS<input type="number" required min={1} max={65535} value={form.porta} onChange={e => setForm({ ...form, porta: Number(e.target.value) })}/></label>
          <label>Pasta de destino<input required value={form.pasta} onChange={e => setForm({ ...form, pasta: e.target.value })}/></label>
          <label>Senha do e-mail<input type="password" autoComplete="new-password" value={form.senha} placeholder={configurada.senha_configurada ? 'Senha já configurada' : 'Informe a senha da caixa'} onChange={e => setForm({ ...form, senha: e.target.value })}/><small>Deixe em branco para manter a senha salva.</small></label>
          <label>Chave CPFHub<input type="password" autoComplete="new-password" value={form.cpfhub} placeholder={configurada.cpfhub_configurada ? 'Chave já configurada' : 'Informe a chave da API'} onChange={e => setForm({ ...form, cpfhub: e.target.value })}/><small>Deixe em branco para manter a chave salva.</small></label>
        </div>
        <label className="amazonConfigModo"><input type="checkbox" checked={form.simulacao} onChange={e => setForm({ ...form, simulacao: e.target.checked })}/> Modo simulação</label>
        <p className="amazonConfigAjuda">A simulação registra o que seria alterado. A execução real grava no DECIS e pode mover mensagens. O agendamento é controlado separadamente no n8n e permanece desabilitado durante a validação.</p>
        {erro && <p className="amazonErro" role="alert">{erro}</p>}
        {sucesso && <p role="status">{sucesso}</p>}
        <button className="amazonBotao" type="submit"><Save size={16}/>{salvando ? 'Salvando…' : 'Salvar configuração'}</button>
        <button className="amazonBotao" type="button" disabled={!configurada.senha_configurada} onClick={async()=>{
          setSalvando(true);setErro('');setSucesso('');
          try{const teste=await testarConfiguracaoIntegracaoAmazon();setSucesso('Conexão confirmada. Pasta '+teste.pasta+' encontrada. '+teste.mensagens_entrada+' mensagens na Entrada.');}
          catch(falha){setErro(falha instanceof Error?falha.message:'Falha na conexão');}
          finally{setSalvando(false);}
        }}>Testar conexão salva</button>
      </fieldset>
    </form>
  </section>;
}
