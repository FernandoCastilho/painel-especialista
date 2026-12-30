import { anosDe } from './focus-history-lib.mjs'
import { focusFor } from './macro-lib.mjs'
export async function collectFocus({fetchImpl=fetch,now=Date.now()}={}) {
 const since=new Date(now-21*864e5).toISOString().slice(0,10),rows=[];let date=''
 for(const [indicator,label] of Object.entries({Selic:'Selic',IPCA:'IPCA','PIB Total':'PIB','Câmbio':'Câmbio'})) {
  const filter=encodeURIComponent(`Indicador eq '${indicator}' and Data ge '${since}' and baseCalculo eq 0`)
  const url=`https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=100&$filter=${filter}&$orderby=Data%20desc&$format=json`
  const response=await fetchImpl(url,{signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw new Error(`Focus ${indicator}: HTTP ${response.status}`)
  const f=focusFor((await response.json())?.value)
  if(!f || !/^\d{4}-\d{2}-\d{2}$/.test(f.date) || Date.parse(f.date+'T12:00:00Z')>now || !Object.keys(f.values).length || Object.entries(f.values).some(([year,v])=>!/^\d{4}$/.test(year)||!Number.isFinite(v.median)) || anosDe(now).some(ano=>f.values[ano]?.median==null) || (date && f.date!==date))throw new Error('Focus incompleto ou datas de coleta divergentes')
  date=f.date;rows.push({label,indicator,values:f.values})
 }
 return {date,rows,...(await focusPublication(date,{fetchImpl}) ?? {})}
}
// Data de publicação do boletim, lida na página do próprio boletim no site do Banco Central (campo "data"), e o link dessa página.
// A coleta vai até a sexta; o boletim sai na segunda (ou depois, em feriado). Sem resposta válida devolve null: a tela mostra só a data da coleta, nunca uma data presumida.
export async function focusPublication(date,{fetchImpl=fetch}={}) {
 try {
  const id=date.split('-').reverse().join('')
  const response=await fetchImpl(`https://www.bcb.gov.br/api/servico/sitebcb/focus/principal?filtro=${encodeURIComponent(`IdentificadorUrl eq '${id}'`)}`,{signal:AbortSignal.timeout(20000)})
  if(!response.ok)return null
  const item=(await response.json())?.conteudo?.[0],at=Date.parse(item?.data)
  if(!item || String(item.DataReferencia).slice(0,10)!==date || !Number.isFinite(at))return null
  const release=new Date(at).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'})
  if(release<date || Date.parse(release)-Date.parse(date)>10*864e5)return null
  return {release,link:`https://www.bcb.gov.br/publicacoes/focus/${id}`}
 } catch { return null }
}
// Mesma semana e publicação já confirmada antes: mantém a data e o link quando o site do Banco Central não responde.
export const keepPublication=(focus,previous)=>focus && !focus.link && previous?.link && previous.date===focus.date ? {...focus,release:previous.release,link:previous.link} : focus
export function preserveFocus(out,previous,{checkedAt,error,skipped=false}={}) {
 out.focus=previous?.focus ?? null
 out.focusCheckedAt=skipped ? previous?.focusCheckedAt ?? null : checkedAt
 out.focusSchedule={cadence:'segunda 09:00 America/Sao_Paulo (repete terça 09:00)',skipped,error:error || null}
 if(previous?.stale?.focus)out.stale={...out.stale,focus:previous.stale.focus}
 if(error && out.focus)out.stale={...out.stale,focus:previous?.stale?.focus ?? previous?.focusCheckedAt ?? previous?.generatedAt ?? null}
 return out
}
// Data do boletim quando todos os indicadores vieram e são da mesma coleta; senão, null (o Banco Central às vezes atualiza um antes do outro).
export const focusCompleto=(datas,total)=>datas.length===total && datas.every(d=>d && d===datas[0]) ? datas[0] : null
// Data de coleta do boletim desta semana: a sexta-feira anterior à segunda (o Focus sai segunda às 8h25; terça, se segunda for feriado).
// Sexta de Natal ou Ano-Novo: a coleta fecha na quinta (24/12/2026 e 31/12/2026).
export function expectedFocusDate(now = Date.now()) {
 const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]))
 const day = new Date(`${p.year}-${p.month}-${p.day}T12:00:00Z`), dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)
 day.setUTCDate(day.getUTCDate() - ((dow + 6) % 7) - 3) // segunda desta semana − 3 dias = sexta anterior
 if (['12-25', '01-01'].includes(day.toISOString().slice(5, 10))) day.setUTCDate(day.getUTCDate() - 1) // sexta feriado: quinta
 return day.toISOString().slice(0, 10)
}

// Boletim da semana em atraso: o painel ainda mostra uma coleta anterior à esperada e o boletim já deveria ter saído
// (segunda e terça a partir das 09h00 de Brasília). Serve de rede de segurança: o GitHub nem sempre dispara a coleta semanal
// nem o vigia no horário (em 16/11/2026 nenhum dos dois rodou), então qualquer atualização automática que aconteça
// depois da divulgação busca o Focus, em vez de esperar o próximo disparo semanal.
export function focusDue(publishedDate, now = Date.now()) {
 const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]))
 if (['Mon', 'Tue'].includes(p.weekday) && Number(p.hour) * 60 + Number(p.minute) < 9 * 60) return false
 return !publishedDate || publishedDate < expectedFocusDate(now)
}

// Vigia do Focus (focus.yml): segunda (e terça, para segunda feriado), de 30 em 30 min. A tentativa 1 é a coleta semanal
// das 09:00 (pages.yml); o vigia faz as tentativas 2 a 10 (09:30 a 13:30) e só dispara a atualização se o boletim da semana
// ainda não estiver publicado no painel. A 10ª tentativa vale até 13h59: o GitHub costuma disparar com minutos de atraso.
export const FOCUS_TENTATIVAS = 10
export function focusWatchDecision(publishedDate, now = Date.now()) {
 const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]))
 const attempt = Math.floor((Number(p.hour) * 60 + Number(p.minute) - (9 * 60)) / 30) + 1
 const expected = expectedFocusDate(now)
 if (!['Mon', 'Tue'].includes(p.weekday)) return { run: false, attempt, expected, reason: 'fora de segunda e terça' }
 if (publishedDate && publishedDate >= expected) return { run: false, attempt, expected, reason: `boletim da semana já publicado (coleta até ${publishedDate})` }
 if (attempt < 2 || attempt > FOCUS_TENTATIVAS) return { run: false, attempt, expected, reason: `fora da janela (tentativas 2 a ${FOCUS_TENTATIVAS}, 09:30 a 13:30)` }
 return { run: true, attempt, expected, reason: `tentativa ${attempt} de ${FOCUS_TENTATIVAS}: publicado até ${publishedDate ?? '—'}, esperado ${expected}` }
}
