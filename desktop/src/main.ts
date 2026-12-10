import {app,BrowserWindow,Menu,ipcMain,session,shell,type Session,type IpcMainInvokeEvent} from 'electron';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {dirname,join,resolve,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {serverOrigin,allowedServerRequest,safeDownloadName} from './policy.js';
import type {ConnectResult,SetupState} from './types.js';
import {trainingConfig,verifyTrainingHealth} from './training.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),setupURL=pathToFileURL(join(root,'ui/setup.html')).href;
const testing=!app.isPackaged&&process.env.FECHO_DESKTOP_TEST==='1';
const training=trainingConfig(process.env,app.isPackaged,resolve(root,'..'));
const developmentHttpAllowed=!!training||(!app.isPackaged&&process.env.FECHO_DESKTOP_ALLOW_LOOPBACK_HTTP==='1');
app.setName('Fechô ERP');app.setAppUserModelId('br.com.fecho.erp');
if(training)app.setPath('userData',training.profile);
else if(testing&&process.env.FECHO_DESKTOP_PROFILE)app.setPath('userData',resolve(process.env.FECHO_DESKTOP_PROFILE));
let origin:string|null=null,probeOrigin:string|null=null,notice='',connecting=false,quitting=false;
let serverWindow:BrowserWindow|null=null,setupWindow:BrowserWindow|null=null,serverSession:Session,probeSession:Session;
const configPath=()=>join(app.getPath('userData'),'connection.json');
const commonPreferences={nodeIntegration:false,nodeIntegrationInSubFrames:false,nodeIntegrationInWorker:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,devTools:!app.isPackaged};
async function reportLaunch(argv:string[],error?:unknown){
  const token=argv.find(a=>a.startsWith('--fecho-start-token='))?.slice('--fecho-start-token='.length),path=argv.find(a=>a.startsWith('--fecho-ready-file='))?.slice('--fecho-ready-file='.length);
  if(app.isPackaged||!token||!path||!/^[-a-f0-9]{36}$/.test(token)||basename(path)!=='desktop-ready-'+token+'.json')return;
  await writeFile(path,JSON.stringify({ready:!error,startupToken:token,pid:process.pid,...(error?{error:error instanceof Error?error.message:'Falha na inicialização'}:{})}),{flag:'wx',mode:0o600}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')process.stderr.write('Não foi possível confirmar a abertura do aplicativo.\n');});
}
function reveal(window:BrowserWindow){if(!testing){window.show();window.focus();}}
function trainingTitle(window:BrowserWindow){if(training){window.setTitle(training.title);window.on('page-title-updated',event=>{event.preventDefault();window.setTitle(training.title);});}}
function guardSetupFrame(event:IpcMainInvokeEvent){
  if(!setupWindow||event.sender!==setupWindow.webContents||event.senderFrame!==setupWindow.webContents.mainFrame||event.senderFrame.url!==setupURL)throw Error('Ação disponível somente na configuração local.');
}
function protectSession(ses:Session,allowed:()=>string|null){
  ses.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(details,callback)=>callback({cancel:!allowedServerRequest(details.url,allowed())}));
}
async function showSetup(message=''){
  notice=message;
  if(setupWindow&&!setupWindow.isDestroyed()){reveal(setupWindow);return;}
  setupWindow=new BrowserWindow({width:700,height:800,minWidth:420,minHeight:620,show:false,title:'Fechô · Conectar à loja',backgroundColor:'#f5f5ef',webPreferences:{...commonPreferences,partition:'fecho-setup',preload:join(root,'build/preload.cjs')}});
  trainingTitle(setupWindow);
  setupWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  setupWindow.webContents.on('will-navigate',(event,url)=>{if(url!==setupURL)event.preventDefault();});
  setupWindow.on('closed',()=>{setupWindow=null;});
  await setupWindow.loadURL(setupURL);reveal(setupWindow);
}
async function openServer(){
  if(!origin)throw Error('Configure o servidor da loja.');
  const previous=serverWindow;
  const window=new BrowserWindow({width:1440,height:960,minWidth:760,minHeight:600,show:false,title:'Fechô ERP',backgroundColor:'#f5f5ef',webPreferences:{...commonPreferences,session:serverSession}});
  serverWindow=window;
  trainingTitle(window);
  if(previous&&!previous.isDestroyed())previous.close();
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const restrict=(event:Electron.Event,url:string)=>{if(!allowedServerRequest(url,origin))event.preventDefault();};
  window.webContents.on('will-navigate',restrict);window.webContents.on('will-redirect',restrict);
  window.webContents.on('did-fail-load',(_event,code,_description,_url,isMainFrame)=>{
    if(isMainFrame&&code!==-3&&!quitting){window.hide();void showSetup('Não foi possível abrir o servidor. Confira a rede e o certificado antes de reconectar.');}
  });
  window.webContents.on('render-process-gone',()=>{if(!quitting)void showSetup('A janela foi interrompida. Reconecte para conferir a operação; os rascunhos deste aplicativo permanecem no perfil local.');});
  window.on('closed',()=>{if(serverWindow===window)serverWindow=null;});
  await window.loadURL(origin);reveal(window);
  if(setupWindow&&!setupWindow.isDestroyed())setupWindow.close();
}
async function connect(input:unknown):Promise<ConnectResult>{
  if(connecting)return {ok:false,error:'Uma verificação de conexão já está em andamento.'};
  connecting=true;
  try{
    const candidate=serverOrigin(input,developmentHttpAllowed);probeOrigin=candidate;
    if(training&&candidate!==training.origin)throw Error('O endereço não identifica este treinamento.');
    const response=await probeSession.fetch(candidate+'/health',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw Error('O servidor não respondeu como esperado.');
    const data=await response.json() as {status?:string;mode?:string;environment?:string};
    if(data.status!=='ok'||data.mode!=='local-authority')throw Error('O endereço não identifica um servidor local do Fechô disponível.');
    if(training)verifyTrainingHealth(data,training);
    else if(data.environment==='training')throw Error('O endereço é de treinamento. Use Iniciar treinamento Fecho.cmd.');
    await mkdir(app.getPath('userData'),{recursive:true});
    await writeFile(configPath()+'.partial',JSON.stringify({version:1,origin:candidate}),{mode:0o600});
    await rename(configPath()+'.partial',configPath());origin=candidate;
    await openServer();return {ok:true};
  }catch(error){
    const message=error instanceof Error?error.message:'';
    return {ok:false,error:/endereço|origem|HTTPS|conexão da loja|servidor não respondeu|não identifica|Informe/i.test(message)?message:'Não foi possível conectar. Confira o endereço, a rede local e a confiança do certificado.'};
  }finally{probeOrigin=null;connecting=false;}
}
async function start(){
  await app.whenReady();
  serverSession=session.fromPartition('persist:fecho-local');probeSession=session.fromPartition('fecho-probe');
  protectSession(serverSession,()=>origin);protectSession(probeSession,()=>probeOrigin);protectSession(session.fromPartition('fecho-setup'),()=>null);
  serverSession.on('will-download',(event,item)=>{
    const name=safeDownloadName(item.getFilename());
    if(!name||!item.getURLChain().every(url=>allowedServerRequest(url,origin))){event.preventDefault();return;}
    item.setSaveDialogOptions({title:'Salvar arquivo do Fechô',defaultPath:join(app.getPath('downloads'),name)});
    if(!testing&&name.toLowerCase().endsWith('.pdf')){
      item.once('done',(_doneEvent,state)=>{
        const savedPath=item.getSavePath();
        if(state==='completed'&&savedPath)void shell.openPath(savedPath);
      });
    }
  });
  ipcMain.handle('fecho:setup-state',(event):SetupState=>{guardSetupFrame(event);return {origin,version:app.getVersion(),notice,developmentHttpAllowed};});
  ipcMain.handle('fecho:setup-connect',(event,input:unknown)=>{guardSetupFrame(event);return connect(input);});
  ipcMain.handle('fecho:setup-quit',event=>{guardSetupFrame(event);app.quit();});
  app.on('web-contents-created',(_event,contents)=>contents.on('will-attach-webview',event=>event.preventDefault()));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'Fechô',submenu:[{label:'Conexão da loja…',accelerator:'CmdOrCtrl+,',click:()=>void showSetup()},{type:'separator'},{role:'quit',label:'Sair'}]},
    {label:'Editar',submenu:[{role:'undo',label:'Desfazer'},{role:'redo',label:'Refazer'},{type:'separator'},{role:'cut',label:'Recortar'},{role:'copy',label:'Copiar'},{role:'paste',label:'Colar'},{role:'selectAll',label:'Selecionar tudo'}]},
    {label:'Exibir',submenu:[{label:'Recarregar operação',accelerator:'CmdOrCtrl+R',click:()=>serverWindow?.webContents.reload()},{role:'resetZoom',label:'Tamanho original'},{role:'zoomIn',label:'Ampliar'},{role:'zoomOut',label:'Reduzir'},{role:'togglefullscreen',label:'Tela cheia'}]}
  ]));
  if(training){const result=await connect(training.origin);if(!result.ok)throw Error(result.error);return;}
  try{
    const saved=JSON.parse(await readFile(configPath(),'utf8')) as {version?:number;origin?:unknown};
    if(saved.version!==1)throw Error('Configuração de conexão incompatível.');
    const result=await connect(saved.origin);if(!result.ok)throw Error(result.error);
  }catch{await showSetup(origin?'O servidor salvo não está disponível. Confira a conexão e tente novamente.':'Informe o endereço do servidor da loja para começar.');}
}
const squirrel=createRequire(import.meta.url)('electron-squirrel-startup') as boolean;
if(squirrel)app.quit();
else if(!app.requestSingleInstanceLock())app.quit();
else if(training&&process.argv.includes('--fecho-training-stop')){void reportLaunch(process.argv).finally(()=>app.quit());}
else{
  app.on('second-instance',async(_event,argv)=>{try{if(training&&argv.includes('--fecho-training-stop')){await reportLaunch(argv);app.quit();return;}if(setupWindow)reveal(setupWindow);else if(serverWindow){if(argv.includes('--fecho-reload')&&origin){if(training){const result=await connect(training.origin);if(!result.ok)throw Error(result.error);}else await serverWindow.loadURL(origin);}reveal(serverWindow);}else throw Error('A janela do aplicativo ainda não está disponível.');await reportLaunch(argv);}catch(error){await reportLaunch(argv,error);}});
  app.on('before-quit',()=>{quitting=true;serverSession?.flushStorageData();});
  app.on('window-all-closed',()=>app.quit());
  void start().then(()=>reportLaunch(process.argv)).catch(async error=>{process.stderr.write(JSON.stringify({level:'error',component:'desktop',message:error instanceof Error?error.message:'Falha ao iniciar'})+'\n');await reportLaunch(process.argv,error);app.quit();});
}
