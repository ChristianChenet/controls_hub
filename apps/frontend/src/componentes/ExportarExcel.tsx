import {useState} from 'react';
import {Download} from 'lucide-react';
import {exportarExcel} from '../servicos/excel';
export function ExportarExcel({nome,linhas=[],colunas,carregar}:{nome:string;linhas?:Record<string,any>[];colunas:{chave:string;titulo:string}[];carregar?:()=>Promise<Record<string,any>[]>}){
 const [ocupado,O]=useState(false),[erro,E]=useState('');
 return <><button type="button" className="ghost" disabled={ocupado} onClick={async()=>{O(true);E('');try{await exportarExcel(nome,carregar?await carregar():linhas,colunas);}catch(e){E((e as Error).message);}finally{O(false);}}}><Download size={16}/>{ocupado?'Preparando Excel…':'Exportar Excel'}</button>{erro&&<small role="alert">{erro}</small>}</>;
}
