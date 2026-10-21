/* A6 · fronteira monetária: entrada em reais, cálculo interno em centavos inteiros.
 * Number é interpretado pela representação decimal de toString(); a conversão
 * exata com BigInt evita corrigir casos como 1.005 por um epsilon arbitrário.
 */
(()=>{
const MAX=BigInt(Number.MAX_SAFE_INTEGER);
function decimal(value){
 if(typeof value!='number'||!Number.isFinite(value))throw TypeError('Valor monetário deve ser um number finito');
 const [mantissa,exp='0']=Math.abs(value).toString().toLowerCase().split('e'),parts=mantissa.split('.');
 return{digits:BigInt(parts.join('')),power:Number(exp)-(parts[1]?.length||0)};
}
function safe(value){if(value>MAX||value< -MAX)throw RangeError('Valor em centavos excede o limite seguro');return Number(value)}
function cents(value){
 const parsed=decimal(value),power=parsed.power+2;
 let result;
 if(power>=0)result=parsed.digits*10n**BigInt(power);
 else{const divisor=10n**BigInt(-power),whole=parsed.digits/divisor,remainder=parsed.digits%divisor;result=whole+(remainder*2n>=divisor?1n:0n)}
 if(value<0)result= -result;
 return safe(result);
}
function round(value){return cents(value)/100}
function sum(values){
 if(!Array.isArray(values))throw TypeError('Informe uma lista de valores monetários');
 return safe(Array.from(values).reduce((total,value)=>total+BigInt(cents(value)),0n))/100;
}
// Retorna CENTAVOS inteiros. ADR-08: parcelas truncadas e resto no maior peso.
function allocate(total,weights,capacities){
 const amount=cents(total);
 if(!Array.isArray(weights)||!weights.length)throw TypeError('Informe ao menos um peso para rateio');
 const parsed=Array.from(weights).map(weight=>{const value=decimal(weight);if(weight<0)throw RangeError('Pesos do rateio não podem ser negativos');return value});
 const scale=parsed.reduce((min,value)=>Math.min(min,value.power),Infinity),integerWeights=parsed.map(value=>value.digits*10n**BigInt(value.power-scale)),weightSum=integerWeights.reduce((a,b)=>a+b,0n);
 if(!weightSum){if(amount)throw RangeError('O total dos pesos deve ser maior que zero');return weights.map(()=>0)}
 const magnitude=BigInt(Math.abs(amount)),rows=integerWeights.map((weight,index)=>{const numerator=magnitude*weight;return{index,part:numerator/weightSum,remainder:numerator%weightSum}});
 if(capacities!==undefined){
  if(!Array.isArray(capacities)||capacities.length!=rows.length||Array.from(capacities).some(c=>!Number.isSafeInteger(c)||c<0))throw RangeError('Capacidades devem ser centavos inteiros não negativos');
  if(capacities.reduce((s,c)=>s+BigInt(c),0n)<magnitude)throw RangeError('Rateio excede as capacidades disponíveis');
  rows.forEach((r,i)=>r.part=r.part>BigInt(capacities[i])?BigInt(capacities[i]):r.part);
 }
 let remaining=magnitude-rows.reduce((value,row)=>value+row.part,0n);
 const ranked=rows.slice().sort((a,b)=>integerWeights[a.index]>integerWeights[b.index]?-1:integerWeights[a.index]<integerWeights[b.index]?1:a.index-b.index);
 for(const row of ranked){const room=capacities===undefined?remaining:BigInt(capacities[row.index])-row.part,extra=room<remaining?room:remaining;row.part+=extra;remaining-=extra;if(!remaining)break}
 return rows.map(row=>safe(amount<0?-row.part:row.part));
}
window.Money=Object.freeze({cents,round,sum,allocate,allocateCapped:(total,weights,capacities)=>allocate(total,weights,capacities)});
})();
