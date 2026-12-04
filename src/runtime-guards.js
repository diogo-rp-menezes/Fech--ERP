/* Correções transversais dos achados de runtime, validação e acessibilidade. */
(()=>{
 const money=window.Money,focusable='button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
 function paymentError(){
  const names=['din','pix','cartao','fiado'],values={};
  for(const name of names){const raw=document.getElementById('m_'+name)?.value??'';const value=raw.trim()===''?0:Number(raw);if(!Number.isFinite(value)||value<0)return`Valor de ${name} inválido: pagamentos não podem ser negativos`;try{money.cents(value)}catch(e){return'Valor de pagamento excede o limite seguro'}values[name]=value}
  const command=typeof cmd==='function'?cmd():null,total=command&&typeof tot==='function'?tot(command):0;let paid;try{paid=money.cents(money.sum(Object.values(values)));if(paid<money.cents(total))return'';if(paid-money.cents(total)>money.cents(values.din))return'Troco só pode sair do dinheiro recebido'}catch(e){return'Valores do pagamento inválidos'}
  if(!S.on&&(values.pix>0||values.cartao>0))return'Offline: PIX e cartão indisponíveis. Use dinheiro ou fiado até a conexão voltar';
  if(values.fiado>0){const client=command&&typeof CL==='function'?CL(command.cl):null;if(!client)return'Informe o cliente na comanda para lançar fiado';if(client.d+values.fiado>client.l)return'Limite de fiado excedido: disponível '+R(client.l-client.d)}
  return null;
 }
 const pay0=window.pay;
 window.pay=function(...args){const error=paymentError();if(error){toast(error,1);return false}const state=JSON.stringify(S),markup=$('#mb').innerHTML,display=$('#mod').style.display,width=$('#mb').style.width;try{return pay0.apply(this,args)}catch(e){const restored=JSON.parse(state);for(const key of Object.keys(S))delete S[key];Object.assign(S,restored);$('#mb').innerHTML=markup;$('#mb').style.width=width;$('#mod').style.display=display;render();toast('Pagamento não concluído: '+(e?.message||'erro interno')+'. A operação foi desfeita.',1);return false}};

 const demoLoad0=window.demoLoad;
 function inertFiscalXML(value){if(typeof value!=='string'||value.length>2000000||/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(value))return false;const d=new DOMParser().parseFromString(value,'application/xml'),ns='http://www.portalfiscal.inf.br/nfe';if(d.querySelector('parsererror')||d.documentElement?.localName!=='NFe'||d.documentElement.namespaceURI!==ns)return false;return [...d.getElementsByTagName('*')].every(n=>n.namespaceURI===ns&&!/^(script|style|iframe|frame|object|embed|img|svg|html|link|meta|form|input)$/i.test(n.localName)&&[...n.attributes].every(a=>!/^on/i.test(a.localName)&&!/^\s*(javascript|data):/i.test(a.value)))}
 function hasMarkup(value,path=[]){if(typeof value==='string'){if(path.length===3&&path[0]==='NF'&&path[2]==='xml')return !inertFiscalXML(value);return /<\/?[a-z][^>]*>/i.test(value)}if(Array.isArray(value))return value.some((v,i)=>hasMarkup(v,[...path,i]));if(value&&typeof value==='object')return Object.entries(value).some(([k,v])=>hasMarkup(v,[...path,k]));return false}
 window.demoLoad=function(source,...args){try{const data=typeof source==='string'?JSON.parse(source):source;if(hasMarkup(data)){toast('Cenário recusado: contém marcação HTML em dado importado',1);return false}}catch(e){if(e instanceof SyntaxError)return demoLoad0.call(this,source,...args);throw e}return demoLoad0.call(this,source,...args)};

 const modal0=window.modal,close0=window.closeM;let returnFocus=null,priorInert=[];
 function setBackgroundInert(value){const nodes=[document.querySelector('header'),document.querySelector('.wrap'),document.querySelector('footer')].filter(Boolean);if(value){if(!priorInert.length)priorInert=nodes.map(n=>[n,n.inert]);nodes.forEach(n=>n.inert=true)}else{priorInert.forEach(([n,inert])=>n.inert=inert);priorInert=[]}}
 window.modal=function(html){if($('#mod').style.display!='flex')returnFocus=document.activeElement;const result=modal0.call(this,html),dialog=$('#mb');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('tabindex','-1');setBackgroundInert(true);enhance(dialog);const target=dialog.querySelector(focusable)||dialog;target.focus();return result};
 window.closeM=function(...args){const wasOpen=$('#mod').style.display=='flex',result=close0.apply(this,args),stillOpen=$('#mod').style.display=='flex';if(wasOpen&&!stillOpen){setBackgroundInert(false);const target=returnFocus?.isConnected?returnFocus:document.querySelector('#main h2')||$('#main');if(target&&!returnFocus?.isConnected&&!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');target?.focus();returnFocus=null}return result};
 function onKey(e){if($('#mod').style.display!='flex')return;const dialog=$('#mb');if(e.key==='Escape'){e.preventDefault();e.stopPropagation();window.closeM();return}if(e.key!=='Tab')return;const list=[...dialog.querySelectorAll(focusable)].filter(n=>!n.inert);if(!list.length){e.preventDefault();dialog.focus();return}const first=list[0],last=list.at(-1);if(e.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
 document.addEventListener('keydown',onKey,true);

 function enhance(root){
  if(!root)return;
  for(const input of root.querySelectorAll('input[onchange]')){
   const action=input.getAttribute('onchange');
   if(action==="tq('vd',this.value)"){input.id='sales-search';input.setAttribute('aria-label','Buscar vendas')}
   else if(action==='nfeFiles(this.files)'){input.id='purchase-xml-files';input.setAttribute('aria-label','Selecionar XML de NF-e de compra')}
  }
  for(const node of root.querySelectorAll('[onclick]')){if(/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(node.tagName)||node.hasAttribute('tabindex'))continue;node.setAttribute('tabindex','0');node.setAttribute('aria-keyshortcuts','Enter Space');if(node.tagName==='A'&&!node.hasAttribute('href'))node.setAttribute('role','button');else if(['DIV','SPAN','TD','TH'].includes(node.tagName))node.setAttribute('role','button')}
 }
 const render0=window.render;window.render=function(...args){
  const active=document.activeElement,view=S.view,focusContext=view==='vendas'&&$('#main').contains(active)&&(active.id||active.getAttribute('onclick'))?{id:active.id,action:active.getAttribute('onclick')}:null;
  const result=render0.apply(this,args);enhance($('#nav'));enhance($('#main'));if($('#mod').style.display=='flex')enhance($('#mb'));
  if(focusContext&&S.view===view&&$('#mod').style.display!=='flex'){
   const byId=focusContext.id&&document.getElementById(focusContext.id),byAction=focusContext.action&&[...$('#main').querySelectorAll('[onclick]')].find(n=>n.getAttribute('onclick')===focusContext.action),target=byId&&$('#main').contains(byId)?byId:byAction||document.getElementById('sales-search');
   target?.focus({preventScroll:true});
  }
  return result;
 };
 document.addEventListener('keydown',e=>{if(!['Enter',' '].includes(e.key))return;const node=e.target;if(!node.matches('[onclick][tabindex="0"]'))return;e.preventDefault();node.click()});
})();
