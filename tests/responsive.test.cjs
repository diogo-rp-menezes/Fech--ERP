const {test}=require('node:test'),assert=require('node:assert/strict'),{app}=require('./harness.cjs');

test('D7: layout responsivo, alvos de toque e foco de teclado entram no HTML final',()=>{
 const a=app();try{
  const css=a.w.document.getElementById('fecho-responsive')?.textContent||'';
  assert.match(css,/@media\(max-width:820px\)/);
  assert.match(css,/overflow-x:auto/);
  assert.match(css,/min-height:40px/);
  assert.match(css,/focus-visible/);
  assert.match(css,/not\(#profile-label\)/);
  assert.equal(a.w.document.querySelector('#role').getAttribute('aria-labelledby'),'profile-label');
  assert.equal(a.w.document.querySelector('#profile-label').textContent,'Perfil');
  assert.equal(a.errors.length,0);
 }finally{a.close()}
});

test('atalhos F2/F4/F8 não disparam quando o operador está digitando',()=>{
 const a=app();try{
  const input=a.w.document.createElement('input');a.w.document.body.append(input);input.focus();
  for(const key of ['F2','F4','F8']){
   const event=new a.w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
   input.dispatchEvent(event);assert.equal(event.defaultPrevented,true,key+' deve ser reservado enquanto há foco em campo');
  }
 }finally{a.close()}
});
