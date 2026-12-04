const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs');
function app(file=process.env.FECHO_HTML||'Fecho_ERP_v10_17.html'){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(fs.readFileSync(file,'utf8'),{runScripts:'dangerously',url:'http://localhost/',virtualConsole:vc,beforeParse(w){
  // Cenário determinístico: às 17h o happy hour real alterava os preços-base
  // de dezenas de regressões. Os testes de horário podem usar S.HHclock/Date próprios.
  const NativeDate=w.Date,now=NativeDate.parse('2026-10-29T15:00:00Z');
  function ScenarioDate(...args){if(!new.target)return new NativeDate(now).toString();return Reflect.construct(NativeDate,args.length?args:[now],new.target)}
  Object.setPrototypeOf(ScenarioDate,NativeDate);ScenarioDate.prototype=NativeDate.prototype;ScenarioDate.now=()=>now;w.Date=ScenarioDate;
  w.setInterval=()=>0;w.setTimeout=()=>0;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Blob=Blob;w.URL.createObjectURL=()=> 'blob:teste';w.URL.revokeObjectURL=()=>{};
 }});
 const w=dom.window;
 return{w,errors,run:code=>w.eval(code),close:()=>w.close()};
}
module.exports={app};
