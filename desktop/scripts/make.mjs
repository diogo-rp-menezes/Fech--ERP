import {api} from '@electron-forge/core';
import {mkdtemp,cp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
// Squirrel's bundled resource editor cannot edit Setup.exe under a Unicode path.
// Build in a unique ASCII staging directory, then publish generated artifacts.
const root=fileURLToPath(new URL('../',import.meta.url));
const staging=await mkdtemp(join(tmpdir(),'fecho-make-'));
if(!/^[\x20-\x7e]+$/.test(staging))throw Error('Defina TEMP para um diretório ASCII antes de gerar o instalador Squirrel.');
const destination=resolve(root,'out/make');
try{
  await api.make({dir:root,outDir:staging,arch:'x64',interactive:true});
  if(relative(root,destination)!==join('out','make'))throw Error('Destino inválido para os artefatos.');
  await rm(destination,{recursive:true,force:true});
  await mkdir(destination,{recursive:true});
  await cp(join(staging,'make'),destination,{recursive:true});
  console.log('Distribuição gerada em '+destination);
}finally{
  if(relative(tmpdir(),staging).startsWith('fecho-make-')&&!relative(tmpdir(),staging).includes('..'))await rm(staging,{recursive:true,force:true});
}
