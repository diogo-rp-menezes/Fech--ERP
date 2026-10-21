const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync('src/money.js','utf8'),context);
const M=context.window.Money,plain=x=>Array.from(x);
assert.equal(M.cents(1.005),101);assert.equal(M.cents(-1.005),-101);
assert.equal(M.round(1.005),1.01);assert.equal(M.round(-1.005),-1.01);
assert.equal(M.round(.1+.2),.30);assert.equal(M.sum([.1,.2]),.30);
assert.equal(M.sum([1.005,-1.005]),0);assert.equal(M.sum([.005,.005]),.02);
assert.equal(M.cents(1e-7),0);assert.equal(M.cents(-1e-7),0);
assert.equal(M.cents(5e-3),1);assert.equal(M.cents(1e6),100000000);
assert.deepEqual(plain(M.allocate(10,[1,1,1])),[334,333,333]);
assert.deepEqual(plain(M.allocate(-10,[1,1,1])),[-334,-333,-333]);
assert.deepEqual(plain(M.allocate(.01,[0,1,1])),[0,1,0]);
assert.deepEqual(plain(M.allocate(.03,[.1,.2])),[1,2]);
assert.deepEqual(plain(M.allocate(.03,[3,2,2])),[3,0,0],'ADR-08: resto integral no maior item');
assert.deepEqual(plain(M.allocateCapped(.02,[.01,.01,.01],[1,1,1])),[1,1,0],'limite por item preserva bruto e pagamentos');
assert.throws(()=>M.allocateCapped(.04,[1,1,1],[1,1,1]));
assert.deepEqual(plain(M.allocate(.01,[1e308,1e308])),[1,0]);
assert.deepEqual(plain(M.allocate(0,[0,0])),[0,0]);
assert.equal(M.round(-0),0);assert.equal(M.sum([]),0);
for(const n of [NaN,Infinity,-Infinity,undefined,null,'1',{},1n])assert.throws(()=>M.cents(n));
assert.throws(()=>M.cents(Number.MAX_SAFE_INTEGER));
assert.throws(()=>M.sum([Number.MAX_SAFE_INTEGER/100,1]));
assert(Number.isSafeInteger(M.cents(Number.MAX_SAFE_INTEGER/100)));
assert.throws(()=>M.allocate(1,[]));assert.throws(()=>M.allocate(1,[0,0]));
assert.throws(()=>M.sum(new Array(1)));assert.throws(()=>M.allocate(1,new Array(2)));
for(const weights of [[-1,1],[NaN,1],[Infinity,1],['1',1],null])assert.throws(()=>M.allocate(1,weights));
// Preserve centavos and exclude zero weights across small signed totals.
for(let c=-1001;c<=1001;c++){
 const out=plain(M.allocate(c/100,[0,.3,.7,1,2]));
 assert.equal(out[0],0);assert(out.every(Number.isSafeInteger));
 assert.equal(out.reduce((a,b)=>a+b,0),c);
 assert.deepEqual(out,plain(M.allocate(c/100,[0,.3,.7,1,2])));
}
console.log('Money: arredondamento simétrico, soma, limites, inválidos e 2003 rateios conservando centavos: OK');
