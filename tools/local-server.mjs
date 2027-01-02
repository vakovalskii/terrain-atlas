import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

// PORT=0 lets the kernel choose and reserve a port in one step.
// Read the address from this child only, never from an existing map.
export async function startLocalServer(){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const child=spawn(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
   ['serve.py','--port','0','--print-url'],{cwd:root,stdio:['ignore','pipe','inherit']});
 const lines=createInterface({input:child.stdout});
 const stop=()=>{if(child.exitCode===null&&!child.signalCode)child.kill()};
 process.once('exit',stop);
 child.once('close',()=>process.off('exit',stop));
 let timer;
 try{
   const url=await new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(new Error('Нет ответа от serve.py за 15 секунд')),15000);
     child.once('error',reject);
     child.once('exit',code=>reject(new Error('serve.py завершился с кодом '+code)));
     lines.once('line',resolve);
   });
   if(!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/.test(url))throw new Error('Не удалось получить локальный адрес от serve.py');
   const response=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(5000)});
   if(!response.ok||response.headers.get('X-Local-Map')!=='terrain-atlas'||child.exitCode!==null||child.signalCode)
     throw new Error('Локальная карта не запустилась');
   return {url,stop};
 }catch(error){stop();throw error}
 finally{clearTimeout(timer);lines.close()}
}
