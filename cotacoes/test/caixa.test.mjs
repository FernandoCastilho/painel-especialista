import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exemplo,projetar,simular} from '../src/caixa.mjs';

const zeros=Array(6).fill(0);

test('Os três casos usam a mesma base e não somam atrasos',()=>{
  const results=Object.values(simular());
  assert.deepEqual(results[0].acumulado,[-150,-350,-450,-250,100,500]);
  assert.deepEqual(results.map(r=>[r.mesCritico,r.deficit,r.reserva,r.minimo,r.falta]),[
    [2,450,90,540,40],[2,600,120,720,220],[2,750,150,900,400]]);
  assert(results.every(r=>r.acumulado[5]===500));
});

test('Atraso limitado ao recebimento e fora do semestre',()=>{
  const after=projetar(exemplo,{valor:1500,origem:2,destino:6});
  assert.equal(after.limitado,true);
  assert.equal(after.fora,900);
  assert.equal(after.acumulado.at(-1),-400);
  assert.equal(exemplo.recebimentos[2],900);
});

test('Sem déficit e meses empatados',()=>{
  const flat=projetar({...exemplo,recebimentos:zeros,pagamentos:zeros});
  assert.equal(flat.minimo,0);
  assert.equal(flat.sobra,500);
  assert.equal(flat.mesCritico,null);
  const tie=projetar({...exemplo,recebimentos:zeros,pagamentos:[0,3,0,0,0,0]});
  assert.deepEqual(tie.mesesCriticos,[1,2,3,4,5]);
});

test('Precisão em centavos de real e margem entre 0 e 100%',()=>{
  const small=projetar({...exemplo,recebimentos:zeros,pagamentos:[0.01,0,0,0,0,0],margem:0.05});
  assert.equal(small.reserva,0.00001);
  assert.equal(projetar({...exemplo,margem:0}).minimo,450);
  assert.equal(projetar({...exemplo,margem:100}).minimo,900);
  assert.equal(projetar({...exemplo,caixa:540}).diferenca,0);
});

test('Entradas inválidas e meses fora de ordem',()=>{
  for(const bad of [{margem:100.01},{margem:-1},{caixa:-10},{pagamentos:[0,0]},{caixa:NaN}]){
    assert.throws(()=>projetar({...exemplo,...bad}),RangeError);
  }
  for(const destino of [-1,1,2,7]){
    assert.throws(()=>projetar(exemplo,{valor:100,origem:2,destino}),RangeError);
  }
});
