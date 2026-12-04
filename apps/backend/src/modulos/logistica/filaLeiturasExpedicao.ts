type Fila={ativas:number;espera:(()=>void)[];manutencao:(()=>void)[];timer:ReturnType<typeof setTimeout>|null};
const filas=new Map<number,Fila>();
function obter(empresa:number){const fila=filas.get(empresa)??{ativas:0,espera:[],manutencao:[],timer:null};filas.set(empresa,fila);return fila;}
function ociosa(empresa:number,fila:Fila){
 if(fila.ativas||fila.espera.length||fila.timer)return;
 if(!fila.manutencao.length){filas.delete(empresa);return;}
 fila.timer=setTimeout(()=>{fila.timer=null;if(!fila.ativas&&!fila.espera.length){const iniciar=fila.manutencao.shift();if(iniciar){fila.ativas++;iniciar();}}},1000);
}
function liberar(empresa:number,fila:Fila){const proxima=fila.espera.shift();if(proxima)proxima();else{fila.ativas--;ociosa(empresa,fila);}}
// Compartilhada pelos usuários: no máximo duas leituras do painel no Decis.
export async function comVagaLeituraExpedicao<T>(empresa:number,executar:()=>Promise<T>){
 const fila=obter(empresa);if(fila.timer){clearTimeout(fila.timer);fila.timer=null;}
 if(fila.ativas>=2)await new Promise<void>(resolve=>fila.espera.push(resolve));else fila.ativas++;
 try{return await executar();}finally{liberar(empresa,fila);}
}
// A comprovação histórica aguarda a fila das colunas terminar, sem disputar a primeira carga.
export async function comVagaManutencaoExpedicao<T>(empresa:number,executar:()=>Promise<T>){
 const fila=obter(empresa);
 await new Promise<void>(resolve=>{fila.manutencao.push(resolve);ociosa(empresa,fila);});
 try{return await executar();}finally{liberar(empresa,fila);}
}
