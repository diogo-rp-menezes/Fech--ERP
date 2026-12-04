import {contextBridge,ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('fechoSetup',Object.freeze({
  state:()=>ipcRenderer.invoke('fecho:setup-state'),
  connect:(origin:unknown)=>{
    if(typeof origin!=='string'||origin.length>2048)return Promise.resolve({ok:false,error:'Endereço inválido.'});
    return ipcRenderer.invoke('fecho:setup-connect',origin);
  },
  quit:()=>ipcRenderer.invoke('fecho:setup-quit')
}));
