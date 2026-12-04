/* A1 · cadastro do estabelecimento. CNPJ numérico e alfanumérico (RFB, ASCII − 48).
 * Manual oficial: https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf
 * Exemplo oficial: 12.ABC.345/01DE-35. Não consulta situação cadastral.
 */
(()=>{
const UFS=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const cleanCnpj=value=>String(value??'').trim().toUpperCase().replace(/[.\/\-\s]/g,'');
function cnpjValid(value){
 const raw=String(value??'').trim().toUpperCase();
 if(!/^[A-Z0-9.\/\-\s]+$/.test(raw))return false;
 const s=cleanCnpj(raw);
 if(!/^[A-Z0-9]{12}\d{2}$/.test(s)||/^(\d)\1{13}$/.test(s))return false;
 if(/^\d{14}$/.test(s))return cnpjOk(s);
 const digit=base=>{let sum=0,weight=2;for(let i=base.length-1;i>=0;i--){sum+=(base.charCodeAt(i)-48)*weight;weight=weight==9?2:weight+1}const rem=sum%11;return rem<2?0:11-rem};
 const first=digit(s.slice(0,12));return first==Number(s[12])&&digit(s.slice(0,12)+first)==Number(s[13]);
}
const formatCnpj=value=>cleanCnpj(value).replace(/^(.{2})(.{3})(.{3})(.{4})(\d{2})$/,'$1.$2.$3/$4-$5');
let draft=null;
const invalid=(field,message)=>Object.assign(Error(message),{field});
function normalize(input){
 const n=String(input.n??'').trim(),uf=String(input.uf??'').trim().toUpperCase(),ie=String(input.ie??'').trim().toUpperCase(),mun=String(input.mun??'').trim();
 if(n.length<2||n.length>120)throw invalid('n','Razão social: informe de 2 a 120 caracteres');
 if(!cnpjValid(input.cnpj))throw invalid('cnpj','CNPJ inválido: confira os 14 caracteres e os dígitos verificadores');
 if(!UFS.includes(uf))throw invalid('uf','UF inválida');
 if(ie!='ISENTO'&&(!/^[0-9.\/ -]{1,20}$/.test(ie)||!/[0-9]/.test(ie)))throw invalid('ie','Inscrição estadual: informe o número ou ISENTO (até 20 caracteres)');
 if(!/^\d{7}$/.test(mun))throw invalid('mun','Código do município: informe os 7 dígitos do IBGE');
 return{n,cnpj:formatCnpj(input.cnpj),uf,ie,mun};
}
function commit(input,state=S){
 if(state.role!='Gerente')throw Error('Somente o perfil Gerente pode alterar a empresa');
 const value=normalize(input);Object.assign(state.emp,value);return value;
}
const fields=()=>[['Estabelecimento',[['n','Razão social','t'],['cnpj','CNPJ (numérico ou alfanumérico)','t'],['uf','UF','s',UFS],['ie','Inscrição estadual ou ISENTO','t'],['mun','Código IBGE do município (7 dígitos)','t']]]];
function edit(){
 if(S.role!='Gerente'){toast('Somente o perfil Gerente pode alterar a empresa',1);return false}
 modal('<section id="company-form"><h3>Editar empresa · Filial 01</h3>'+XF(fields(),S.emp)+'<p><small>A validade do CNPJ é conferida por dígito verificador. A situação cadastral, a inscrição estadual e a existência do código IBGE não são consultadas.</small></p><p id="company-form-error" role="alert" hidden></p><button class="btn" onclick="EMP.save()">Salvar empresa</button> <button class="btn s" onclick="closeM()">Cancelar</button></section>');
 draft={node:document.getElementById('company-form'),signature:JSON.stringify(S.emp)};return true;
}
function formError(e){
 const root=draft?.node;
 if(root?.isConnected&&document.getElementById('mod').style.display==='flex'){
  const message=root.querySelector('#company-form-error');message.hidden=false;message.textContent=e.message;
  const field=e.field&&root.querySelector('#x_'+e.field);
  if(field){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','company-form-error');field.focus()}
  else{message.tabIndex=-1;message.focus()}
 }
 toast(e.message,1);return false;
}
function save(){
 let before;
 try{
  if(!draft||draft.node!==document.getElementById('company-form')||document.getElementById('mod').style.display!=='flex')throw Error('Reabra o formulário da empresa antes de salvar.');
  if(S.role!=='Gerente')throw Error('Somente o perfil Gerente pode alterar a empresa');
  if(draft.signature!==JSON.stringify(S.emp))throw Error('O cadastro da empresa mudou. Reabra o formulário para preservar os dados recentes.');
  for(const field of draft.node.querySelectorAll('[aria-invalid]')){field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby')}
  before=JSON.parse(JSON.stringify({emp:S.emp,AUD:S.AUD}));commit(XG(fields()));log('Cadastro da empresa atualizado');closeM();toast('Empresa salva');render();if(S.view==='empresa')document.querySelector('#main button[onclick="EMP.edit()"]')?.focus({preventScroll:true});return true;
 }catch(e){if(before)Object.assign(S,before);return formError(e)}
}
const modal0=window.modal;window.modal=function(...args){draft=null;return modal0.apply(this,args)};
const close0=window.closeM;window.closeM=function(...args){draft=null;return close0.apply(this,args)};
for(const name of ['demoLoad','demoReset']){const prior=window[name];window[name]=function(...args){
 let loadable=name==='demoReset';
 if(name==='demoLoad')try{const data=JSON.parse(args[0]);loadable=!!data&&Array.isArray(data.SL)&&Array.isArray(data.PC)&&!!data.X}catch(_){}
 const result=prior.apply(this,args);if(loadable&&result!==false)draft=null;return result;
}};
window.EMP={cnpjValid,normalize,commit,edit,save,formatCnpj};
V.empresa=()=>S.role!='Gerente'?'<div class="card"><p>Acesso restrito ao perfil Gerente.</p></div>':`<h2>Empresa e Filial</h2><div class="card"><h3>${esc(S.emp.n)}</h3><table><tr><th>Campo</th><th>Cadastro atual</th></tr>${[['CNPJ',S.emp.cnpj],['UF',S.emp.uf],['Inscrição estadual',S.emp.ie],['Município (IBGE)',S.emp.mun],['Filial','01 · estabelecimento único nesta demonstração']].map(([label,value])=>`<tr><td>${label}</td><td>${esc(value||'—')}</td></tr>`).join('')}</table><p><button class="btn" onclick="EMP.edit()">Editar empresa</button></p><small>Dados fictícios. O cadastro alimenta cupom, cabeçalhos e arquivos de apoio ao contador. CNPJ validado localmente; não há consulta à Receita Federal, à SEFAZ ou ao IBGE.</small></div>`;
const index=NAV.findIndex(n=>n[2]=='Cadastros');NAV.splice(index<0?NAV.length:index,0,['empresa','Empresa e Filial','Cadastros']);
if(!ROLE.Gerente.includes('empresa'))ROLE.Gerente.push('empresa');
})();
