/* Roteiro local: três histórias com orçamento estimado, sem ensaio visual presumido. */
window.DemoGuide=(()=>{
const steps=[
 ['salao','Trocar o turno sem fechar comandas',45,'Use F8, conte a gaveta, revise e confirme a passagem. Abra o caixa do próximo operador, conte o fundo e confirme as comandas herdadas.'],
 ['salao','Concluir atendimento e receber uma conta',45,'Acompanhe o pedido até a entrega. No PDV, receba dinheiro e PIX/cartão, confira troco e gorjeta opcional. A venda fica vinculada ao turno; o documento é somente local e serviço em item tem tratamento separado.'],
 ['fiscal','Conferir documento local, XML e DANFE',30,'Verifique chave, total e rótulos de simulação. Serviço não gera NFS-e. Assinatura e SEFAZ continuam no alvo de produção.'],
 ['conf','Conferir o caixa do turno',30,'Compare o fechamento original, as evidências e os ajustes. Qualquer diferença exige justificativa; conferir não reescreve a venda ou a gaveta.'],
 ['conc','Tratar a divergência de conciliação',45,'Abra um divergente, justifique a resolução e confira bruto, tarifa cobrada e líquido antes da liquidação local. Sem conexão com adquirente real.'],
 ['forn','Importar o XML de uma compra',45,'Use o XML de exemplo. Confira destino, conversão, estoque, custo médio e conta a pagar antes e depois da confirmação.'],
 ['trib','Explicar a estimativa de DAS',45,'Mostre origem da referência de receita e do mês, mercadorias estimadas e serviços fora do cálculo. Valores são premissas gerenciais, não apuração legal.'],
 ['saude','Conferir evidência e registrar decisão',45,'Na fila da compra, confira produto, origem e antes/depois. Informe motivo e declaração antes de aplicar ou rejeitar. NCM/CEST da entrada não autorizam copiar CFOP/CSOSN para a saída; a decisão não é homologação fiscal.'],
 ['simdas','Comparar hoje e cenário',45,'Compare hipóteses de cadastro e faturamento. Potencial permanece separado de valor a validar; simular não aplica classificação ao cadastro.'],
 ['cont','Conferir e baixar o pacote do contador',45,'Abra a prévia, confira competência, DRE, diário, balancete, DAS e decisões de compra/serviço. Inspecione um arquivo, volte e baixe o conteúdo conferido. Exportar não emite documento nem fecha período.'],
 ['dono','Explicar resultado e próxima ação',30,'Confira a origem diária e o relatório da mesma base. No Radar, abra fontes e volte à fila. O fechamento gerencial conserva pendências e ressalvas de serviço; não certifica encerramento fiscal.'],
 ['hist','Mostrar o histórico sintético carregado',30,'Confira quantidade e datas dos registros do cenário. Totais sintéticos não representam vendas, notas individuais nem lançamentos históricos reais.'],
 ['alvo','Encerrar com o estado atual e o alvo',30,'Separe o que funciona localmente de integrações, homologação e validação profissional futuras.']
];
const stories=[
 {id:'atendimento',title:'Atendimento completo',steps:[0,1,2,3,4],result:'Pedido entregue, venda única, troco somente na espécie e passagem preservando comandas.'},
 {id:'fiscal',title:'Fiscal e contador',steps:[5,6,7,8,9],result:'Compra conferida, decisão rastreável, cenário separado e pacote com bases e limites explícitos.'},
 {id:'dono',title:'Gestão do dono',steps:[10,11,12],result:'Resultado explicável, prioridade com origem e diferença entre realizado, hipótese e alvo.'}
];
function open(index){
 if(S.role!=='Gerente'||!Number.isInteger(index)||!steps[index])return false;
 const s=steps[index];if(go(s[0])===false)return false;
 if(index===0)return(S.cur?closeCaixa('turno'):openCaixa())!==false;
 if(s[0]==='cont')return PK.open()!==false;
 return true;
}
function row(i){const s=steps[i];return '<div class="row" style="align-items:flex-start;border-top:1px solid var(--bd);padding:9px 0"><span><b>'+(i+1)+'. '+esc(s[1])+'</b> <small>· '+s[2]+' s</small><br><small>'+esc(s[3])+'</small></span><button class="btn sm s" '+(S.role==='Gerente'?'':'disabled')+' onclick="DemoGuide.open('+i+')" aria-label="Abrir passo '+(i+1)+'">Abrir</button></div>'}
function html(){
 const seconds=steps.reduce((n,s)=>n+s[2],0);
 return '<div class="card"><h3>Roteiro sugerido · três histórias · 13 passos</h3><p><small>Orçamento estimado de '+seconds+' segundos (cerca de 9 minutos), sem tempo de ensaio medido. Use Gerente, dados fictícios e um cenário salvo. Recomece pelo Modo Demonstração para repetir cada história.</small></p>'+stories.map(s=>'<section aria-labelledby="demo-story-'+s.id+'"><h3 id="demo-story-'+s.id+'">'+esc(s.title)+'</h3><p>'+esc(s.result)+' · '+s.steps.reduce((n,i)=>n+steps[i][2],0)+' s estimados.</p>'+s.steps.map(row).join('')+'</section>').join('')+'</div>';
}
return{steps,stories,open,html};
})();
