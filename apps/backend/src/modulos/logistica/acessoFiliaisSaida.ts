import {banco} from '../../banco/conexao.js';
import {locaisUsuario} from './balancoWms.js';

export async function filiaisPermitidasSaida(empresa:number,usuario:number){
 const u=(await banco.query(`SELECT 1 FROM usuarios u JOIN usuarios_empresas e ON e.usuario_id=u.id AND e.empresa_id=$1 AND e.ativo WHERE u.id=$2 AND u.ativo AND NOT u.excluido`,[empresa,usuario])).rowCount;
 if(!u)throw Object.assign(new Error('Usuário sem acesso à empresa desta conferência.'),{statusCode:403});
 const locais=await locaisUsuario(empresa,usuario);
 // @FILIAL é uma autorização de saída; não representa um barracão físico.
 const autorizadas=(await banco.query(`SELECT f.codigo,f.descricao FROM logistica_usuario_locais_wms a JOIN logistica_filiais_decis f ON f.empresa_id=a.empresa_id AND f.codigo::text=a.filial AND f.ativo WHERE a.empresa_id=$1 AND a.usuario_id=$2 AND a.barracao='@FILIAL'`,[empresa,usuario])).rows;
 const filiais=new Map<number,{codigo:number;descricao:string}>();
 for(const l of locais){const codigo=Number(l.filial);if(Number.isSafeInteger(codigo)&&codigo>0)filiais.set(codigo,{codigo,descricao:String(l.nome_filial||'Filial '+codigo)});}
 for(const f of autorizadas)filiais.set(Number(f.codigo),{codigo:Number(f.codigo),descricao:f.descricao});
 return [...filiais.values()].sort((a,b)=>a.codigo-b.codigo);
}
export async function exigirFilialSaida(empresa:number,usuario:number,filial:number){
 const filiais=await filiaisPermitidasSaida(empresa,usuario);
 if(!filiais.some(f=>Number(f.codigo)===Number(filial)))throw Object.assign(new Error('Esta filial não está permitida no seu cadastro do Hub. Revise Configurações → Usuários → Filiais e barracões e selecione uma filial autorizada.'),{statusCode:403});
 return filiais;
}

/** Saldo direto primeiro; a preferência não permite retirar uma quantidade indisponível. */
export function escolherFilialSaldoSaida(saldos:{filial:string|number;tipo:number;quantidade:number}[],selecionada:number,quantidade:number){
 const elegiveis=saldos.filter(s=>s.tipo===9&&s.quantidade+0.000001>=quantidade);
 const preferida=elegiveis.find(s=>Number(s.filial)===selecionada);
 if(preferida)return Number(preferida.filial);
 if(elegiveis.length===1)return Number(elegiveis[0].filial);
 if(elegiveis.length>1)throw new Error('A série possui saldo em mais de uma filial e não há saldo na filial selecionada. Selecione a filial correta antes de conferir.');
 return null;
}
