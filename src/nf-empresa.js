/* Guarda do emissor N1: a chave de demonstração implementada é numérica e do DF. */
(()=>{
const previousRun=window.nfRun,previousEnsure=window.nfEnsure;
function reason(){
 if(!EMP.cnpjValid(S.emp.cnpj))return 'CNPJ do emitente inválido';
 if(/[A-Z]/i.test(S.emp.cnpj))return 'Emissor N1: chave com CNPJ alfanumérico ainda não implementada. Cadastro preservado; emissão bloqueada nesta demonstração';
 if(S.emp.uf!='DF'||!/^53\d{5}$/.test(S.emp.mun))return 'Emissor N1 demonstrado apenas para o DF (código IBGE iniciado em 53)';
 return '';
}
function reject(r,msg){r.st='Rejeitada';r.msg=msg;delete r.xml;delete r.chave;delete r.ck;delete r.chvSt;return r}
window.nfRun=function(r){const msg=reason();if(msg){reject(r,msg);toast(msg,1);return}return previousRun(r)};
window.nfEnsure=function(r){if(!r)return{st:'Rejeitada',msg:'Documento não encontrado'};if(r.st=='Rejeitada')return r;const msg=reason();return msg?reject(r,msg):previousEnsure(r)};
})();
