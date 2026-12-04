export type MenuLogisticaMovel={id:string;grupo?:string};
export function configurarNavegacaoMobile<T extends MenuLogisticaMovel>(permitidos:T[],preferencia:unknown){
 const padrao=permitidos.filter(m=>m.grupo==='Estoque'&&!['logisticaSeparacao','logisticaExpedicao'].includes(m.id));
 const salvos=Array.isArray(preferencia)?preferencia.filter((v):v is string=>typeof v==='string'):padrao.map(m=>m.id);
 const visiveis=permitidos.filter(m=>salvos.includes(m.id));return visiveis.length?visiveis:padrao;
}
export function podeVerConfiguracoesLogistica(usuario:{administrador?:boolean;superadmin?:boolean;permissoes?:string[]}){return Boolean(usuario.administrador||usuario.superadmin||usuario.permissoes?.includes('LOGISTICA_CONFIGURAR'));}
