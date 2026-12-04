import {useState} from 'react';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
export function ProdutosConferencia({codigos}:{codigos:(number|string)[]}){
 const [aberto,A]=useState(false),[dados,D]=useState<Record<string,any>[]>([]),[erro,E]=useState(''),[busy,B]=useState(false);
 return <><button type="button" className="ghost" disabled={busy||!codigos.length} onClick={async()=>{A(true);B(true);E('');try{D(await requisitarWms<Record<string,any>[]>('produtos-conferencia?codigos='+encodeURIComponent([...new Set(codigos)].join(','))));}catch(e){E((e as Error).message);}finally{B(false);}}}>Ver produtos</button>{aberto&&<ModalWms titulo="Produtos · Código, descrição, modelo e EAN" fechar={()=>A(false)}>{busy?<p>Buscando produtos…</p>:erro?<p role="alert">{erro}</p>:<div style={{overflowX:'auto'}}><table><thead><tr><th>Código</th><th>Descrição</th><th>Modelo</th><th>EAN</th></tr></thead><tbody>{dados.map(i=><tr key={i.codigo}><td>{i.codigo}</td><td>{i.descricao}</td><td>{i.modelo||'Não informado'}</td><td>{i.ean||'Não informado'}</td></tr>)}</tbody></table></div>}</ModalWms>}</>;
}
