const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs');
function app(file='Fecho_ERP_v10_17.html'){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(fs.readFileSync(file,'utf8'),{runScripts:'dangerously',url:'http://localhost/',virtualConsole:vc,beforeParse(w){
  w.setInterval=()=>0;w.setTimeout=()=>0;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Blob=Blob;w.URL.createObjectURL=()=> 'blob:teste';w.URL.revokeObjectURL=()=>{};
 }});
 const w=dom.window;
 return{w,errors,run:code=>w.eval(code),close:()=>w.close()};
}
module.exports={app};
