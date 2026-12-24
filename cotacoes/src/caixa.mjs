// Valores em R$ mil. Mês 0 = janeiro, 5 = junho, 6 = após a projeção.
export const meses = ['Jan','Fev','Mar','Abr','Mai','Jun'];
export const exemplo = {
  recebimentos: [800,700,900,1200,1400,1500],
  pagamentos: [950,900,1000,1000,1050,1100],
  caixa: 500, margem: 20,
  adverso: {valor:150, origem:2, destino:3},
  estresse: {valor:300, origem:2, destino:3}
};
export const maximo = 99999999.99;

// Cada unidade de entrada equivale a 0,01 mil (R$ 10) ou 0,01 ponto percentual.
function unidades(valor, limite=maximo) {
  const n=Math.round(valor*100);
  if (!Number.isFinite(valor) || valor<0 || valor>limite || n/100!==valor) {
    throw new RangeError('Informe um valor não negativo, com até duas casas decimais, dentro do limite.');
  }
  return n;
}
export function projetar({recebimentos,pagamentos,caixa,margem}, atraso={valor:0,origem:2,destino:3}) {
  const [entradas,saidas]=[recebimentos,pagamentos].map(serie=>{
    if (!Array.isArray(serie) || serie.length!==meses.length) throw new RangeError('Informe seis meses.');
    return Array.from(serie,valor=>unidades(valor));
  });
  const caixaEmCentavos=unidades(caixa)*1000;
  const percentual=unidades(margem,100);
  const {origem,destino,valor}=atraso;
  if(!Number.isInteger(origem)||origem<0||origem>=meses.length||
     !Number.isInteger(destino)||destino<=origem||destino>meses.length) {
    throw new RangeError('O recebimento deve ser transferido para um período posterior.');
  }
  const solicitado=unidades(valor);
  const aplicado=Math.min(solicitado,entradas[origem]);
  entradas[origem]-=aplicado;
  if(destino<meses.length) entradas[destino]+=aplicado;
  const liquido=entradas.map((entrada,i)=>entrada-saidas[i]);
  let saldo=0;
  const acumulado=liquido.map(v=>saldo+=v);
  const menor=Math.min(0,...acumulado);
  const deficit=-menor || 0;
  const mesesCriticos=meses.map((_,i)=>i).filter(i=>deficit>0 && acumulado[i]===menor);
  // Arredondar a reserva só uma vez, ao centavo de real mais próximo.
  const reservaCentavos=Math.floor((deficit*percentual+5)/10);
  const minimoCentavos=deficit*1000+reservaCentavos;
  const diferenca=caixaEmCentavos-minimoCentavos;
  const emMil=v=>v/100;
  return {
    recebimentos:entradas.map(emMil),pagamentos:saidas.map(emMil),
    liquido:liquido.map(emMil),acumulado:acumulado.map(emMil),
    aplicado:emMil(aplicado),limitado:aplicado<solicitado,
    fora:destino===meses.length?emMil(aplicado):0,
    mesesCriticos,mesCritico:mesesCriticos[0]??null,
    deficit:emMil(deficit),reserva:reservaCentavos/100000,minimo:minimoCentavos/100000,
    diferenca:diferenca/100000,falta:Math.max(0,-diferenca)/100000,sobra:Math.max(0,diferenca)/100000
  };
}
export function simular(entrada=exemplo) {
  return {base:projetar(entrada),adverso:projetar(entrada,entrada.adverso),estresse:projetar(entrada,entrada.estresse)};
}
