type Dados=Record<string,any>;
const formatoDia=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
function dia(valor:unknown){
  const data=new Date(String(valor??''));if(!Number.isFinite(data.getTime()))return '';
  const partes=formatoDia.formatToParts(data),parte=(tipo:string)=>partes.find(p=>p.type===tipo)?.value;
  return `${parte('year')}-${parte('month')}-${parte('day')}`;
}
export function atendeFiltroAprovacao(card:Dados,status:string,inicio:string,fim:string) {
  if(status==='PENDENTES'&&!['REVISADO','EM_ANALISE'].includes(card.etapa))return false;
  if(status==='APROVADOS'&&(card.etapa!=='APROVADO'||!card.vigente))return false;
  if(status==='CANCELADOS'&&card.etapa!=='CANCELADO')return false;
  if(status==='REPROVADOS'&&card.etapa!=='NAO_APROVADO')return false;
  if(inicio&&fim&&inicio>fim)return false;
  const data=dia(card.etapa==='APROVADO'?card.aprovado_em:card.revisado_em);
  return (!inicio||Boolean(data&&data>=inicio))&&(!fim||Boolean(data&&data<=fim));
}
