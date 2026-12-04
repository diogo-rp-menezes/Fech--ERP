/* D7: ajustes de toque, telas estreitas e atalhos seguros durante digitação. */
(()=>{
 document.head.insertAdjacentHTML('beforeend',`<style id="fecho-responsive">
@media(max-width:820px){
 #mb:has(.xf){width:min(900px,96vw)!important}
 main{padding:10px}
 nav a{padding:12px 14px}
 .row{flex-wrap:wrap}
 table{display:block;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain}
 table th,table td{white-space:nowrap}
}
@media(max-width:600px){
 header{gap:6px;padding:8px}
 header>span:not(#net):not(:first-of-type):not(#profile-label){display:none}
 header button,header select{min-height:40px;padding:7px}
 footer{overflow-x:auto;flex-wrap:nowrap;white-space:nowrap;gap:12px;padding:8px}
 .card{padding:10px}
 .g4{grid-template-columns:repeat(2,minmax(0,1fr))}
 .kpi b{font-size:17px}
 #mod{padding:6px}
 #mod>div{max-width:100%;max-height:96%;padding:12px}
}
@media(hover:none){
 button,.btn,.chip,nav a,.mesa{touch-action:manipulation}
 main button,.ph button{min-height:40px}
 .btn.sm{padding:8px 10px}
 .chip{padding:8px 12px}
}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid var(--in);outline-offset:2px}
</style>`);
 document.addEventListener('keydown',e=>{
  if(!['F2','F4','F8'].includes(e.key))return;
  const tag=document.activeElement?.tagName;
  if(['INPUT','SELECT','TEXTAREA'].includes(tag)){e.preventDefault();e.stopImmediatePropagation()}
 },true);
})();
