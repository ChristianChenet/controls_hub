import {banco} from '../../banco/conexao.js';
type Registro=Record<string,any>;
const titulos:Record<string,string>={
  IMPRESSAO_PREPARADA:'Impressão de separação preparada',IMPRESSAO_CANCELADA:'Impressão de separação cancelada',
  SEPARACAO_INICIADA:'Separação iniciada pelo Hub',SEPARACAO_REIMPRESSA:'Separação reimpressa',
  SEPARACAO_RETIRADA:'Pedido retirado da separação',SEPARADORES_ALTERADOS:'Separadores / previsão de coleta alterados',
  SEPARACAO_NAO_CONCLUIDA:'Separação não concluída',
  CONFERENCIA_PARCIAL_OUTRA_FILIAL:'Conferência parcial · Entrega por outra filial',
  CONFERENCIA_SAIDA_FINALIZADA:'Conferência de saída finalizada'
};
const dia=(v:unknown)=>v?String(v).slice(0,10).split('-').reverse().join('/'):'Não informada';
export async function historicoSeparacaoWorkflow(empresa:number,pedido:number,lote:number|null){
  const {rows}=await banco.query(`SELECT E.*,COALESCE(E.dados->>'usuario_nome',U.nome) AS usuario,
    COALESCE(NULLIF(E.dados->>'aplicado_em','')::TIMESTAMPTZ,E.criado_em) AS ocorreu_em,
    I.status AS status_impressao
    FROM logistica_separacao_eventos E JOIN usuarios U ON U.id=E.usuario_id
    LEFT JOIN logistica_separacao_impressoes I ON I.id=E.impressao_id AND I.empresa_id=E.empresa_id
    WHERE E.empresa_id=$1 AND E.pedido_sequencial=$2 AND ($3::INT IS NULL OR $3=ANY(E.lotes)) ORDER BY E.id`,[empresa,pedido,lote]);
  return rows.map(e=>{
    const d=e.dados??{},obs:string[]=[];
    if(e.lotes?.length)obs.push('Lotes participantes: '+e.lotes.join(' · '));
    if(e.impressao_id)obs.push('Documento SEP-'+String(e.impressao_id).padStart(8,'0'));
    if(d.separadores)obs.push('Separadores: '+(d.separadores.join(' · ')||'Não informados'));
    if('previsao_coleta' in d)obs.push('Previsão de coleta: '+dia(d.previsao_coleta));
    if(d.antes)obs.push('Antes: '+(d.antes.separadores?.join(' · ')||'Sem separadores')+' · Coleta: '+dia(d.antes.previsao_coleta));
    if(d.observacao)obs.push(d.observacao);
    if(d.erro)obs.push(d.erro);
    if(e.evento==='IMPRESSAO_PREPARADA')obs.push('Documento preparado; esta ação não altera a etapa do pedido.');
    const produtos=new Map<number,Registro>();
    if(['SEPARACAO_INICIADA','SEPARACAO_RETIRADA'].includes(e.evento))for(const i of d.itens??[]){
      if(lote!==null&&Number(i.lote)!==lote)continue;
      const codigo=Number(i.codigo),p=produtos.get(codigo);
      if(p)p.quantidade=Number((p.quantidade+Number(i.quantidade)).toFixed(6));
      else produtos.set(codigo,{codigo,descricao:i.descricao,quantidade:Number(i.quantidade)});
    }
    return {descricao:titulos[e.evento]??e.evento,ocorreu_em:e.ocorreu_em,usuario:e.usuario,
      origem:e.operacao_id?'CONTROL S HUB / DECIS':'CONTROL S HUB',escopo:'PEDIDO',
      observacao:obs.join('\n'),produtos:[...produtos.values()],operacao_separacao:e.operacao_id};
  });
}
