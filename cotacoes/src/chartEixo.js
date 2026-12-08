// Eixos dos gráficos: marcas em números redondos e rótulo de data num formato só.
// Só desenho: não altera pontos, valores nem cálculos financeiros.

const MULTIPLOS = [1, 2, 2.5, 5]
const FOLGA = 1e-9

// Casas decimais necessárias para escrever um passo redondo (0,5 → 1; 0,25 → 2; 2,5 → 1; 20 → 0).
const casasDoPasso = (multiplo, expoente) => Math.max(0, -expoente + (multiplo === 2.5 ? 1 : 0))

function marcasCom(lo, hi, multiplo, expoente) {
  const passo = multiplo * 10 ** expoente
  const casas = casasDoPasso(multiplo, expoente)
  const de = Math.floor(lo / passo + FOLGA)
  const ate = Math.ceil(hi / passo - FOLGA)
  return { passo, casas, de, ate, total: ate - de + 1 }
}

// Marcas do eixo vertical em números redondos (passos 1, 2, 2,5 ou 5 × 10ⁿ), cobrindo [lo, hi].
// O domínio é estendido até a marca redonda vizinha e o eixo fica com 4 a 6 marcas.
// Devolve { ticks, lo, hi, passo, casas }; `casas` é o número de casas decimais que o rótulo precisa.
export function marcasRedondas(lo, hi, { min = 4, max = 6 } = {}) {
  let a = Number.isFinite(lo) ? lo : Number.isFinite(hi) ? hi : 0
  let b = Number.isFinite(hi) ? hi : a
  if (a > b) [a, b] = [b, a]
  // série constante (ou faixa nula): abre uma faixa pequena em volta do valor, proporcional ao tamanho dele
  if (!(b - a > Math.max(Math.abs(a), Math.abs(b)) * 1e-12)) {
    const meia = a === 0 ? 1 : Math.abs(a) * 0.01
    b = a + meia
    a -= meia
  }
  const bruto = (b - a) / (max - 1)
  let expoente = Math.floor(Math.log10(bruto)) - 1
  let m = null
  // o menor passo redondo que cabe em até `max` marcas
  for (let guarda = 0; guarda < 40 && !m; guarda++, expoente++) {
    for (const multiplo of MULTIPLOS) {
      const tentativa = marcasCom(a, b, multiplo, expoente)
      if (tentativa.total > max) continue
      // o passo 2,5 pede uma casa a mais no rótulo (5,575): só entra quando o passo 5 deixaria marcas de menos
      const cinco = multiplo === 2.5 ? marcasCom(a, b, 5, expoente) : null
      m = cinco && cinco.total >= min ? cinco : tentativa
      break
    }
  }
  let { de, ate } = m
  // faixa que coube em menos marcas que o mínimo: estende uma marca por vez, alternando os lados (sem cruzar o zero à toa)
  let paraCima = true
  while (ate - de + 1 < min) {
    if (de === 0 || (paraCima && ate !== 0)) ate++
    else de--
    paraCima = !paraCima
  }
  const ticks = []
  for (let i = de; i <= ate; i++) ticks.push(Number((i * m.passo).toFixed(Math.min(100, m.casas + 2))))
  return { ticks, lo: ticks[0], hi: ticks[ticks.length - 1], passo: m.passo, casas: m.casas }
}

const DIA = 864e5
const partes = (t, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone }).formatToParts(new Date(t)).map((p) => [p.type, p.value]))
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// Rótulo de data do eixo horizontal, num formato só para todos os gráficos de linha:
// intradiário em horas ("14:30"); trecho de até ~3 meses em "dd/mm"; maior em "mmm/aa" ("nov/26");
// acima de 3 anos, só o ano ("2024"). Assim nunca aparece data sem ano num trecho de mais de 3 meses.
// `de` e `ate` são o início e o fim do trecho mostrado; `timeZone` segue o fuso que o gráfico já usa.
export function rotuloData(t, { de = t, ate = t, intradiario = false, timeZone } = {}) {
  if (!Number.isFinite(t)) return ''
  if (intradiario) return new Date(t).toLocaleTimeString('pt-BR', { timeZone: timeZone ?? 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  const p = partes(t, timeZone), trecho = Math.abs(ate - de)
  if (trecho > 3 * 365 * DIA) return p.year
  if (trecho > 92 * DIA) return `${MESES[Number(p.month) - 1]}/${p.year.slice(-2)}`
  return `${p.day}/${p.month}`
}

// Eixo de horas do intradiário: marcas em horários redondos de Brasília (15 min, 30 min, 1 h, 2 h...),
// com o menor passo que deixa pelo menos `minPx` entre um rótulo e outro (sem encavalar). Só desenho.
const PASSOS_HORA = [5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].map((m) => m * 60000)
const desvioBrasilia = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / 60000) * 60000
}
export function marcasHora(t0, t1, largura, minPx = 56) {
  if (!(t1 > t0) || !(largura > 0)) return [t0]
  const passo = PASSOS_HORA.find((p) => (largura * p) / (t1 - t0) >= minPx) ?? PASSOS_HORA[PASSOS_HORA.length - 1]
  const off = desvioBrasilia(t0)
  const ticks = []
  for (let t = Math.ceil((t0 + off) / passo) * passo - off; t <= t1; t += passo) ticks.push(t)
  return ticks.length ? ticks : [t0]
}
