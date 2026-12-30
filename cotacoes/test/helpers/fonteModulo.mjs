// Junta o arquivo principal e as peças extraídas na Fase 2, para os testes
// que ainda conferem o texto do código continuarem achando as mesmas regras.
import { readFileSync } from 'node:fs'

const FAMILIAS = {
  'HistoryChart.jsx': ['HistoryChart.jsx', 'HistoryPlot.jsx'],
  'Resumo.jsx': ['Resumo.jsx', 'ResumoCambio.jsx', 'ResumoGrafico.jsx', 'ResumoPainel.jsx', 'resumoFormat.jsx'],
  'KnowledgeMap.jsx': ['KnowledgeMap.jsx', 'KnowledgeMapGraph.jsx', 'KnowledgeMapMenu.jsx', 'knowledgeMapHooks.js', 'knowledgeMapBase.js'],
  'FinameMateriais.jsx': ['FinameMateriais.jsx', 'FinameMateriaisGrade.jsx', 'FinameMateriaisRegras.jsx', 'FinameMateriaisParcelas.jsx', 'FinameMateriaisResultado.jsx', 'finameMateriaisTela.js'],
}

export function fonteModulo(nome) {
  const arquivos = FAMILIAS[nome] ?? [nome]
  return arquivos.map((arquivo) => readFileSync(new URL('../../src/' + arquivo, import.meta.url), 'utf8')).join('\n')
}

// Versão para testes que compilam o arquivo como um módulo só: junta imports e tira reexports internos.
export function fonteUnica(nome) {
  const internos = new Set((FAMILIAS[nome] ?? [nome]).map((arquivo) => './' + arquivo))
  const porModulo = new Map()
  const corpo = []
  for (const linha of fonteModulo(nome).split('\n')) {
    if (/^export \{[^}]+\} from ['"]\.\//.test(linha)) continue
    const imp = linha.match(/^import\s+(.+?)\s+from\s+['"]([^'"]+)['"]\s*$/)
    if (imp) {
      const [, spec, mod] = imp
      if (internos.has(mod)) continue
      const atual = porModulo.get(mod) ?? { def: null, names: new Set(), ns: null, side: false }
      if (spec.startsWith('* as ')) atual.ns = spec
      else if (spec.startsWith('{')) {
        for (const parte of spec.slice(1, -1).split(',')) {
          const nomeParte = parte.trim()
          if (nomeParte) atual.names.add(nomeParte)
        }
      } else if (spec.includes('{')) {
        const [def, resto] = spec.split('{')
        atual.def = def.replace(/,\s*$/, '').trim()
        for (const parte of resto.replace('}', '').split(',')) {
          const nomeParte = parte.trim()
          if (nomeParte) atual.names.add(nomeParte)
        }
      } else atual.def = spec.trim()
      porModulo.set(mod, atual)
      continue
    }
    if (/^import\s+['"]/.test(linha)) {
      if (!porModulo.has(linha)) porModulo.set(linha, { side: true, linha })
      continue
    }
    corpo.push(linha)
  }
  const imports = []
  for (const [mod, info] of porModulo) {
    if (info.side) { imports.push(info.linha); continue }
    if (info.ns) { imports.push(`import ${info.ns} from '${mod}'`); continue }
    const names = [...info.names]
    if (info.def && names.length) imports.push(`import ${info.def}, { ${names.join(', ')} } from '${mod}'`)
    else if (info.def) imports.push(`import ${info.def} from '${mod}'`)
    else if (names.length) imports.push(`import { ${names.join(', ')} } from '${mod}'`)
  }
  const juntos = [...imports, ...corpo].join('\n').replace(/export default function /g, 'function ')
  const principal = nome.replace(/\.jsx$/, '')
  return `${juntos}\nexport default ${principal}\n`
}

export async function fonteModuloAsync(nome) {
  return fonteModulo(nome)
}
