/* D5: roteiro com ações verificáveis, duração estimada e limites explícitos. */
window.DemoGuide=(()=>{
const steps=[
 ['salao','Trocar o turno sem fechar comandas',45,'Use F8, conte a gaveta e confirme. O próximo operador assume com as comandas ainda abertas.'],
 ['salao','Fechar uma conta com pagamento misto',45,'Receba dinheiro e PIX/cartão, confira troco e serviço opcional. Um cupom e uma NFC-e N1 são gerados.'],
 ['fiscal','Conferir NFC-e, XML e DANFE',30,'Verifique chave, total e rótulos de simulação. Assinatura e SEFAZ ainda são roadmap.'],
 ['conf','Conferir o caixa do turno',30,'Compare valores e justifique qualquer diferença antes de concluir.'],
 ['conc','Tratar a divergência de conciliação',45,'Abra um divergente, justifique a resolução e confira a tarifa cobrada na liquidação.'],
 ['forn','Importar o XML de uma compra',45,'Use o XML de exemplo. Confira estoque, custo médio e conta a pagar antes e depois da confirmação.'],
 ['trib','Explicar o DAS com segregação',45,'Mostre origem do RBT12 e do mês, ICMS-ST e monofásico. Valores são estimativas gerenciais.'],
 ['saude','Corrigir uma pendência fiscal',45,'Provoque cerveja sem ST no Modo Demonstração e confira a economia potencial ao corrigir.'],
 ['simdas','Simular cadastro e faturamento',45,'Compare hoje e cenário, faixa e sublimite. A simulação não altera o cadastro.'],
 ['cont','Conferir e baixar o pacote do contador',45,'Abra o ZIP, veja as duas bases de DRE, o diário, o balancete e o apoio ao DAS.'],
 ['dono','Mostrar o fechamento do dia',30,'Leia as pendências cruzadas. O fechamento fica bloqueado enquanto houver inconsistência.'],
 ['hist','Mostrar a história de 60 dias',30,'Explique os totais sintéticos: não representam notas individuais nem lançamentos históricos reais.'],
 ['alvo','Encerrar com o estado atual e o roadmap',30,'Separe o que funciona localmente de integrações, homologação e validação profissional futuras.']
];
function open(index){const s=steps[index];if(!s)return;go(s[0]);if(index==0){S.cur?closeCaixa('turno'):openCaixa()}else if(s[0]=='cont')PK.open()}
function html(){return`<div class="card"><h3>Roteiro sugerido · 13 passos · cerca de 9 minutos</h3><p><small>Tempos estimados. Execute com o perfil Gerente e salve o cenário antes de começar. Recomece pelo Modo Demonstração para repetir a apresentação.</small></p>${steps.map((s,i)=>`<div class="row" style="align-items:flex-start;border-top:1px solid var(--bd);padding:9px 0"><span><b>${i+1}. ${esc(s[1])}</b> <small>· ${s[2]} s</small><br><small>${esc(s[3])}</small></span><button class="btn sm s" onclick="DemoGuide.open(${i})" aria-label="Abrir passo ${i+1}">Abrir</button></div>`).join('')}</div>`}
return{steps,open,html};
})();
