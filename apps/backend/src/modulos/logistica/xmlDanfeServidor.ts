import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import type sql from 'mssql';
// Somente diretórios administrativos do Decis; nenhum caminho vem da requisição.
export async function pastasXmlDecis(pool:sql.ConnectionPool,empresa:number){
 const r=await pool.request().input('empresa',empresa).query("SET LOCK_TIMEOUT 1000;SELECT DISTINCT RTRIM(VALOR) caminho FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND PARAMETRO=5243 AND LEN(RTRIM(VALOR))>3 UNION SELECT DISTINCT RTRIM(VALOR) caminho FROM dbo.SGPARAMETRO2 WHERE EMPRESA=@empresa AND PARAMETRO=5243 AND LEN(RTRIM(VALOR))>3");
 return [...new Set<string>(r.recordset.map(r=>String(r.caminho).trim()).filter(p=>path.isAbsolute(p)))];
}
export async function buscarXmlNaPasta(raiz:string,chave:string,prazo=Date.now()+1500):Promise<string|null>{
 if(!/^\d{44}$/.test(chave))return null;
 const fila=[{dir:path.resolve(raiz),nivel:0}];let vistos=0;
 while(fila.length&&vistos++<180&&Date.now()<prazo){
  const {dir,nivel}=fila.shift()!;let entradas;
  try{entradas=await readdir(dir,{withFileTypes:true});}catch{continue;}
  for(const e of entradas){if(Date.now()>=prazo)return null;
   if(e.isFile()&&e.name.toLowerCase().endsWith('.xml')&&e.name.includes(chave)){
    try{const arquivo=path.join(dir,e.name),s=await stat(arquivo);if(s.size>0&&s.size<=8*1024*1024)return await readFile(arquivo,'utf8');}catch{/* O banco continua disponível como fallback. */}
   }
  }
  if(nivel<5)for(const e of entradas.filter(e=>e.isDirectory()).sort((a,b)=>b.name.localeCompare(a.name)).slice(0,100))fila.push({dir:path.join(dir,e.name),nivel:nivel+1});
 }
 return null;
}
export async function buscarXmlServidor(raizes:string[],chave:string,prazoLimite=Date.now()+1800){
 // A pasta indisponível não pode prender a impressão. A busca tardia não grava dados.
 let timer:ReturnType<typeof setTimeout>|undefined;
 if(Date.now()>=prazoLimite)return null;
 try{return await Promise.race([(async()=>{const prazo=Math.min(Date.now()+1800,prazoLimite);for(const r of raizes){const xml=await buscarXmlNaPasta(r,chave,prazo);if(xml)return xml;}return null;})(),new Promise<null>(r=>{timer=setTimeout(()=>r(null),Math.max(1,Math.min(1900,prazoLimite-Date.now())));})]);}
 finally{if(timer)clearTimeout(timer);}
}
