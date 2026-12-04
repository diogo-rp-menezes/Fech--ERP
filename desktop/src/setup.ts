import type {} from './types.js';
const form=document.querySelector<HTMLFormElement>('form')!,input=document.querySelector<HTMLInputElement>('#server')!,button=document.querySelector<HTMLButtonElement>('#connect')!,status=document.querySelector<HTMLElement>('#status')!;
void window.fechoSetup.state().then(state=>{
  input.value=state.origin??'';
  document.querySelector('#version')!.textContent='Versão '+state.version;
  status.textContent=state.notice;
  if(state.developmentHttpAllowed)document.querySelector('#development')!.removeAttribute('hidden');
}).catch(()=>{status.textContent='Não foi possível carregar a configuração. Reinicie o aplicativo.';});
form.addEventListener('submit',async event=>{
  event.preventDefault();button.disabled=true;status.textContent='Verificando o servidor da loja…';
  try{
    const result=await window.fechoSetup.connect(input.value);
    status.textContent=result.ok?'Conexão confirmada. Abrindo o Fechô…':result.error;
  }catch{status.textContent='A conexão não foi concluída. Confira o endereço e tente novamente.';}
  finally{button.disabled=false;}
});
document.querySelector('#quit')!.addEventListener('click',()=>void window.fechoSetup.quit());
