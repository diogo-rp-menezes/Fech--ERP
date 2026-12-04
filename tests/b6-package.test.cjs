const {test}=require('node:test'),assert=require('node:assert/strict');
const {app}=require('./harness.cjs');

const brl=value=>value.toFixed(2).replace('.',',');
function parseCsvLine(line){
 const cells=[];let cell='',quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'&&quoted&&line[i+1]==='"'){cell+='"';i++}
  else if(ch==='"')quoted=!quoted;
  else if(ch===';'&&!quoted){cells.push(cell);cell=''}else cell+=ch;
 }
 cells.push(cell);return cells;
}
function crc32(buffer){
 let crc=0xffffffff;
 for(const byte of buffer){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return(crc^0xffffffff)>>>0;
}
function readStoredZip(buffer,expectedCount){
 let end=buffer.length-22;
 while(end>=0&&buffer.readUInt32LE(end)!==0x06054b50)end--;
 assert(end>=0,'fim do diretório ZIP ausente');
 const count=buffer.readUInt16LE(end+10),directoryOffset=buffer.readUInt32LE(end+16),files={};let cursor=directoryOffset;
 assert.equal(count,expectedCount,'quantidade de membros inesperada');
 for(let i=0;i<count;i++){
  assert.equal(buffer.readUInt32LE(cursor),0x02014b50,'entrada central inválida');
  const method=buffer.readUInt16LE(cursor+10),crc=buffer.readUInt32LE(cursor+16),compressed=buffer.readUInt32LE(cursor+20),uncompressed=buffer.readUInt32LE(cursor+24);
  const nameLength=buffer.readUInt16LE(cursor+28),extraLength=buffer.readUInt16LE(cursor+30),commentLength=buffer.readUInt16LE(cursor+32),localOffset=buffer.readUInt32LE(cursor+42);
  const name=buffer.toString('utf8',cursor+46,cursor+46+nameLength);assert.equal(Object.hasOwn(files,name),false,`membro duplicado: ${name}`);assert.equal(method,0,`${name}: método deve ser STORE`);assert.equal(compressed,uncompressed,`${name}: tamanho inconsistente`);
  assert.equal(buffer.readUInt32LE(localOffset),0x04034b50,`${name}: cabeçalho local inválido`);
  const localNameLength=buffer.readUInt16LE(localOffset+26),localExtraLength=buffer.readUInt16LE(localOffset+28),dataStart=localOffset+30+localNameLength+localExtraLength;
  assert.equal(buffer.readUInt16LE(localOffset+8),method,`${name}: método local diverge`);
  assert.equal(buffer.readUInt32LE(localOffset+14),crc,`${name}: CRC local diverge`);
  assert.equal(buffer.readUInt32LE(localOffset+18),compressed,`${name}: tamanho comprimido local diverge`);
  assert.equal(buffer.readUInt32LE(localOffset+22),uncompressed,`${name}: tamanho original local diverge`);
  assert.equal(buffer.toString('utf8',localOffset+30,localOffset+30+localNameLength),name,`${name}: nome local diverge`);
  const data=buffer.subarray(dataStart,dataStart+uncompressed);assert.equal(data.length,uncompressed,`${name}: conteúdo truncado`);assert.equal(crc32(data),crc,`${name}: CRC inválido`);
  files[name]=data.toString('utf8');cursor+=46+nameLength+extraLength+commentLength;
 }
 const directorySize=buffer.readUInt32LE(end+12);
 assert.equal(cursor,directoryOffset+directorySize,'tamanho do diretório central inconsistente');
 assert.equal(cursor,end,'diretório central não termina no registro final');
 return files;
}

test('B6 gera ZIP do build atual com índice, CRC e apoio ao DAS coerentes com Tributos',async()=>{
 const a=app();
 try{
  const month=a.w.eval("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})()"),pack=a.w.PK.build(month),tax=a.w.xTax();
  assert.equal(pack.m,month);assert.equal(pack.D,pack.C);
  const byName=Object.fromEntries(pack.files.map(file=>[file.name,file.text]));
  const expected=['LEIA-ME.txt','plano_contas.csv','diario.csv','balancete.csv','dre_contabil.csv','nfce_cenario.csv','vendas_sem_nfce_cenario.csv','servicos_encaminhamento_cenario.csv','decisoes_compras_cenario.csv','dre_gerencial.csv','apoio_das.csv','segregacao_das.csv','origens_faturamento.csv','conferencias.csv','indice.csv'];
  assert.deepEqual(Object.keys(byName).sort(),expected.sort());
  const das=byName['apoio_das.csv'].replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(parseCsvLine);
  assert.equal(das[1][0],month);
  assert.equal(das[1][5],brl(tax.das));assert.equal(das[1][6],brl(tax.liq));assert.equal(das[1][7],brl(tax.eco));
  const index=byName['indice.csv'].replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(parseCsvLine);
  assert.equal(index.length,expected.length);
  const zip=await a.w.PK.zip(pack.files),bytes=Buffer.from(await zip.arrayBuffer());
  const archived=readStoredZip(bytes,expected.length);
  assert.deepEqual(Object.keys(archived).sort(),expected.sort());
  assert.equal(archived['indice.csv'],byName['indice.csv']);
  assert.equal(archived['apoio_das.csv'],byName['apoio_das.csv']);
 }finally{a.close()}
});
