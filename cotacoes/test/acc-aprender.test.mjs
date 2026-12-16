// Teste do item 9/S9 (Passo 3): o quadro de etapas do ACC, montado de verdade.
//
// Substitui a verificação por regex do `acc.test.mjs:52` — que só provava que o texto
// `c.fluxo && <LearnFlow/` estava escrito no arquivo — por um teste que monta o
// `Aprender` com `view='acc'` e confere o que aparece na tela: o quadro de etapas
// (concessão, caminho normal, desvio e custos) com os passos do ACC.
//
// Validado em 15/12/2026, com a prova do vermelho (quadro removido = teste falha).
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderJsx } from './helpers/renderJsx.mjs'

// Dublês: o painel e o aviso viram caixas simples (o teste não é sobre eles);
// o mapa do conhecimento e o diagrama de ICMS não são renderizados com view='acc',
// mas o `Aprender.jsx` importa os dois — sem o dublê, a montagem nem começaria.
const panelStub = ({ title, children }) => React.createElement('section', null, React.createElement('h3', null, title), children)
const helpStub = ({ children }) => React.createElement('span', null, children)
const avisoStub = ({ title, children }) => React.createElement('section', null, React.createElement('h3', null, title), children)

test('ACC: o quadro de etapas aparece na tela ao abrir o conceito', async (t) => {
  const h = await renderJsx(t, {
    entry: 'Aprender.jsx',
    deps: { './educacao.js': await import('../src/educacao.js') },
    stubs: {
      './Aprender.css': {},
      './KnowledgeMap.jsx': () => null,
      './IcmsStDiagram.jsx': () => null,
      './TerminalDesk.jsx': { Panel: panelStub },
      './Help.jsx': helpStub,
      './Avisos.jsx': { Aviso: avisoStub },
    },
    props: { view: 'acc', goto: () => {} },
    // Concept e LearnFlow são peças internas do Aprender.jsx: abrir as duas para ler a tela.
    unwrap: (el) => ['Concept', 'LearnFlow'].includes(el.type.name),
  })
  // O quadro de etapas do ACC, com o título e os quatro blocos dele.
  assert.match(h.text(), /O ACC em um quadro/)
  assert.match(h.text(), /Caminho normal: os dólares entram/)
  assert.match(h.text(), /Embarque/)
  assert.match(h.text(), /Devolução/)
  assert.match(h.text(), /O que pode pesar na conta/)
})
