import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serverOrigin,allowedServerRequest,safeDownloadName} from '../src/policy.js';
test('origem exige HTTPS, sem credenciais nem caminhos',()=>{
  assert.equal(serverOrigin(' https://loja.local:8443/ '),'https://loja.local:8443');
  for(const value of ['http://loja.local','http://127.0.0.1','https://user:pass@loja.local','https://loja.local/a','https://loja.local/?x=1','https://loja.local/#a','file:///a','invalid'])assert.throws(()=>serverOrigin(value));
  assert.equal(serverOrigin('http://127.0.0.1:3000',true),'http://127.0.0.1:3000');
  assert.throws(()=>serverOrigin('http://192.168.1.10',true));
});
test('rede e websocket restritos à origem configurada',()=>{
  const origin='https://loja.local';
  for(const value of ['https://loja.local/v1/state','wss://loja.local/v1/events'])assert.equal(allowedServerRequest(value,origin),true);
  for(const value of ['https://loja.local.evil.com','https://loja.local:8443','http://loja.local','ws://loja.local','https://u:p@loja.local','file:///a','data:text/html,x'])assert.equal(allowedServerRequest(value,origin),false);
  assert.equal(allowedServerRequest(origin,null),false);
});
test('downloads permitem somente documentos e nomes seguros',()=>{
  assert.equal(safeDownloadName('../../vendas.csv'),'vendas.csv');
  assert.equal(safeDownloadName('doc?.xml'),'doc_.xml');
  for(const value of ['run.exe','nota.pdf.exe','CON.csv','LPT1.json','', 'a'.repeat(181)+'.csv'])assert.equal(safeDownloadName(value),null);
});
