// Teste a montagem de cotacoes/lousa em um servidor estático local, sem painel ou serviços externos.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { chromium } = require('playwright')

const cena = page => page.evaluate(() => window.lousaAPI.getSceneElements().map(e => ({
  id:e.id, tipo:e.customData?.processo?.tipo, texto:e.originalText, papel:e.customData?.processo, x:e.x, y:e.y, w:e.width, h:e.height,
  container:e.containerId, pontos:e.points, frame:e.frameId,
})))
async function conferir(browser, origem, out, {width,height,tema,toque}) {
  const context = await browser.newContext({viewport:{width,height}, hasTouch:toque, isMobile:toque, locale:'pt-BR'})
  const page = await context.newPage(), erros = [], externos = []
  page.setDefaultTimeout(5500)
  const nome = width + '-' + tema
  const foto = etapa => page.screenshot({path:path.join(out,'processo-'+nome+'-'+etapa+'.png')})
  const clicar = alvo => toque ? alvo.tap() : alvo.click()
  const arrastar = async (x,y,alvoX,alvoY) => {
    if (toque) {
      const cdp=await context.newCDPSession(page)
      for(let i=0;i<=12;i++) {
        const ponto={x:x+(alvoX-x)*i/12, y:y+(alvoY-y)*i/12}
        await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[ponto]})
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await cdp.detach()
    } else {
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(alvoX,alvoY,{steps:12})
      await page.mouse.up()
    }
    await page.waitForTimeout(100)
  }
  const acao = nome => page.locator('#processoBarra [data-acao="'+nome+'"]')
  const desvio = () => page.evaluate(() => {
    const {width,height,scrollX,scrollY,zoom} = window.lousaAPI.getAppState()
    return [width / 2 / zoom.value - scrollX, height / 2 / zoom.value - scrollY]
  })
  page.on('pageerror', e => erros.push(e.message))
  await context.route('**/*', route => {
    const url = route.request().url()
    if (/^https?:/.test(url) && new URL(url).origin !== new URL(origem).origin) {
      externos.push(url); return route.abort()
    }
    return route.continue()
  })
  try {
    await page.goto(origem+'/lousa/index.html')
    await page.locator('canvas.interactive').waitFor()
    await page.waitForFunction(() => window.lousaAPI?.getAppState().width > 0)
    await page.evaluate(t => {document.documentElement.dataset.theme=t},tema)
    await page.waitForTimeout(550)
    assert.equal(await page.locator('.barra-comando-botao').count(),0)
    await page.evaluate(() => window.lousaAPI.updateScene({appState:{scrollX:-2580,scrollY:1450}}))
    const centro = await desvio()
    const inserir = page.getByTestId('toolbar-processo')
    if (await inserir.isVisible()) await clicar(inserir)
    else {
      await clicar(page.locator('.App-toolbar__extra-tools-trigger:visible').first())
      await clicar(page.getByTestId('toolbar-processo-menu'))
    }
    await acao('apresentar').waitFor()
    await page.waitForTimeout(200)
    const antes = await cena(page)
    for(const [tipo,n] of Object.entries({etapa:3,fase:3,raia:3,seta:2,quadro:1})) assert.equal(antes.filter(e=>e.tipo===tipo).length,n,tipo)
    const q = antes.find(e=>e.tipo==='quadro')
    assert.ok(Math.abs(q.x+q.w/2-centro[0]) < 1 && Math.abs(q.y+q.h/2-centro[1]) < 1,'bloco centralizado na posição da Lousa')
    await foto('inicial')
    console.log(nome,'Inserção OK')
    const fora = await page.locator('#processoBarra button:visible').evaluateAll(bs=>bs.filter(b=>{
      const r=b.getBoundingClientRect()
      return r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1
    }).map(b=>b.textContent))
    assert.deepEqual(fora,[],'ações cabem na tela')
    const etapas = antes.filter(e=>e.tipo==='etapa').sort((a,b)=>a.x-b.x)
    const primeira=etapas[0]
    const [a,b,c] = await page.evaluate(lista=>{
      const s=window.lousaAPI.getAppState(),z=s.zoom.value
      return lista.map(e=>({
        x:(e.x+e.w/2+s.scrollX)*z+s.offsetLeft, y:(e.y+e.h/2+s.scrollY)*z+s.offsetTop,
        selo:(e.y+19+s.scrollY)*z+s.offsetTop, fim:(e.y+e.h+s.scrollY)*z+s.offsetTop,
      }))
    },etapas)
    const barra=await page.locator('#processoBarra').boundingBox()
    assert.ok(Math.max(a.fim,b.fim,c.fim)<=barra.y,'a barra não cobre nenhuma etapa ao abrir')
    const selos = async () => {
      const itens=await cena(page)
      return etapas.map(etapa=>itens.find(e=>e.id===etapa.id).papel.seloLivre)
    }
    const [s1,s2,s3]=await selos()
    await arrastar(a.x,a.selo,b.x,b.y)
    assert.deepEqual(await selos(),[s2,s1,s3],'arrastar o selo livre troca os textos sem perder nenhum')
    await arrastar(b.x,b.selo,a.x,a.y)
    assert.deepEqual(await selos(),[s1,s2,s3],'arrastar de volta restaura os selos')
    console.log(nome,'Selos e posição da barra OK')
    const ponto = await page.evaluate(e => {
      const s = window.lousaAPI.getAppState()
      return [(e.x + e.w / 2 + s.scrollX) * s.zoom.value + s.offsetLeft, (e.y + e.h / 2 + s.scrollY) * s.zoom.value + s.offsetTop]
    },primeira)
    if (toque) await page.touchscreen.tap(...ponto)
    else await page.mouse.click(...ponto)
    await page.waitForFunction(id=>window.lousaAPI.getAppState().selectedElementIds[id],primeira.id)
    await clicar(acao('editar'))
    const form = page.locator('#processoEditar')
    const coresDoEditor = await form.evaluate(dialogo => {
      const referencia = document.createElement('span')
      referencia.style.backgroundColor = 'var(--bg)'
      referencia.style.color = 'var(--ink)'
      dialogo.append(referencia)
      const esperado = getComputedStyle(referencia)
      const estilo = getComputedStyle(dialogo)
      const cores = [estilo.backgroundColor === esperado.backgroundColor, estilo.color === esperado.color]
      referencia.remove()
      return cores
    })
    const campos = {titulo:'Analisar pedido',detalhe:'Verificar o valor',seloLivre:'Revisão PJ'}
    for (const [k,v] of Object.entries(campos)) await form.locator('[name="'+k+'"]').fill(v)
    await foto('editar')
    await clicar(form.getByRole('button',{name:/Salvar|Aplicar|Concluir|Pronto/}))
    await form.waitFor({state:'hidden'})
    const conferirCampos = async () => {
      const itens=await cena(page), etapa=itens.find(e=>e.id===primeira.id)
      assert.equal(etapa.papel.seloLivre,campos.seloLivre)
      assert.equal(etapa.papel.detalhe,campos.detalhe)
      assert.equal(itens.find(e=>e.container===etapa.id)?.texto,campos.titulo)
    }
    await conferirCampos()
    console.log(nome,'Edição OK')
    // Simula uma geometria personalizada pela pessoa para provar que o alinhamento não normaliza tamanhos.
    await page.evaluate(id=>{
      const api=window.lousaAPI, e=api.getSceneElements().find(e=>e.id===id)
      api.motor().cena.mutateElement(e,{x:e.x+8,y:e.y+5,width:e.width+13,height:e.height+3})
      api.motor().setas(e)
    },primeira.id)
    const geometry = lista => lista.filter(e=>['etapa','fase','quadro','raia'].includes(e.tipo)).map(e=>[e.id,e.w,e.h])
    const manual=await cena(page)
    await clicar(acao('organizar'))
    const alinhado = await cena(page)
    assert.deepEqual(geometry(alinhado),geometry(manual),'reorganizar preserva tamanhos')
    assert.notEqual(alinhado.find(e=>e.id===primeira.id).y,manual.find(e=>e.id===primeira.id).y,'reorganizar alinha a etapa')
    await conferirCampos()
    console.log(nome,'Reorganizar OK')
    await clicar(acao('apresentar'))
    const ap = page.locator('.ap-processo'), voltar = ap.getByRole('button',{name:'Anterior'}), avancar = ap.getByRole('button',{name:'Próximo'})
    const passo = async n => {
      const legenda = ['Responsável','Etapa','Ligação'][(n-1)%3]
      assert.equal(await ap.locator('.ap-nav span').textContent(),n+' de 8')
      assert.equal(await ap.locator('.ap-legenda span').first().innerText().then(v=>v.toLocaleLowerCase('pt-BR')),legenda.toLocaleLowerCase('pt-BR'))
      assert.equal(await ap.locator('.ap-ator').count(), Math.ceil(n/3))
      assert.equal(await ap.locator('.ap-etapa').count(), Math.floor((n+1)/3))
      assert.equal(await ap.locator('polyline').count(), Math.floor(n/3))
      assert.equal(await avancar.isDisabled(),n===8)
      assert.equal(await voltar.isDisabled(),n===1)
    }
    await passo(1)
    await page.waitForTimeout(1250)
    await passo(1)
    await page.keyboard.press('ArrowRight'); await passo(2)
    await page.keyboard.press('ArrowLeft'); await passo(1)
    await clicar(avancar); await passo(2)
    await clicar(voltar); await passo(1)
    for(let i=2;i<=8;i++) {
      await clicar(avancar); await passo(i)
      if(i===3) {
        const estilo=await ap.locator('polyline').first().evaluate(e=>[getComputedStyle(e).strokeDasharray,getComputedStyle(e).animationName])
        assert.ok(estilo.every(x=>x!=='none'),'seta pontilhada animada')
      }
    }
    await page.waitForTimeout(400)
    await foto('apresentar')
    assert.ok((await ap.locator('.ap-desenho').textContent()).includes(campos.seloLivre))
    await page.keyboard.press('ArrowRight'); await passo(8)
    await clicar(ap.getByRole('button',{name:'Sair'}))
    await ap.waitFor({state:'hidden'})
    assert.deepEqual(await cena(page),alinhado,'apresentação não muda a cena')
    console.log(nome,'Apresentação OK')
    await page.waitForTimeout(400)
    await page.reload()
    await page.waitForFunction(id=>window.lousaAPI?.getSceneElements().some(e=>e.id===id),primeira.id)
    await conferirCampos()
    await acao('maior').waitFor()
    const antesEscala = await cena(page)
    const proporcao = async k => {
      const nova = await cena(page)
      for (const e of antesEscala.filter(e=>['etapa','quadro','raia','fase'].includes(e.tipo))) {
        const scaled = nova.find(v=>v.id===e.id)
        assert.ok(Math.abs(scaled.w / e.w - k) < 0.001 && Math.abs(scaled.h / e.h - k) < 0.001,'proporção de '+e.tipo)
      }
    }
    await clicar(acao('maior')); await proporcao(1.15)
    await clicar(acao('menor')); await proporcao(1)
    await page.evaluate(id=>window.lousaAPI.updateScene({appState:{selectedElementIds:{[id]:true}}}),q.id)
    const alcas=page.locator('[title="Arraste para redimensionar todo o processo"]')
    await alcas.first().waitFor()
    const caixa=await alcas.first().boundingBox()
    const tx=caixa.x+caixa.width/2, ty=caixa.y+caixa.height/2
    await arrastar(tx,ty,tx+45,ty+38)
    await page.waitForTimeout(120)
    const k=(await cena(page)).find(e=>e.id===q.id).w / antesEscala.find(e=>e.id===q.id).w
    assert.ok(k<0.98 && k>0.4,'arrastar a alça reduz o processo: '+k)
    await proporcao(k)
    await conferirCampos()
    console.log(nome,'Redimensionar por botões e alça OK')
    if (!toque) {
      for (const height of [666,684,701]) {
        await page.setViewportSize({width:980,height})
        await page.waitForTimeout(200)
        const trocas = await page.evaluate(async () => {
          let n=0
          const o = new MutationObserver(m=>{n+=m.length})
          o.observe(document.querySelector('.lousa'),{attributes:true,attributeFilter:['class']})
          await new Promise(ok=>setTimeout(ok,400))
          o.disconnect()
          return n
        })
        assert.ok(trocas<4,'Faixa estável em 980x'+height+' ('+trocas+' trocas)')
      }
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      console.log(nome,'Faixa estável em três alturas')
    }
    const selecionar = id => page.evaluate(id =>
      window.lousaAPI.updateScene({appState:{selectedElementIds:id ? {[id]:true} : {}}}),id)
    const botaoSelo = selo => page.locator('#processoBarra [data-selo="'+selo+'"]')
    for (const [i,selo] of ['digital','assistida','onerosa'].entries()) {
      await selecionar(etapas[i].id)
      await clicar(botaoSelo(selo))
    }
    await selecionar(primeira.id)
    await clicar(botaoSelo('cliente'))
    await clicar(botaoSelo('gargalo'))
    await selecionar(null)
    await clicar(acao('etapa'))
    await clicar(form.getByRole('button',{name:'Salvar'}))
    await form.waitFor({state:'hidden'})
    await page.evaluate(([primeira,ultima]) => {
      const api = window.lousaAPI
      const itens = api.getSceneElementsIncludingDeleted()
      const a = itens.find(e=>e.id===primeira), b = itens.find(e=>e.id===ultima)
      const modelo = itens.find(e=>e.customData?.processo?.tipo==='seta')
      const retorno = {
        ...modelo, id:'seta-retorno-teste', index:null, x:b.x, y:b.y, boundElements:null,
        width:Math.abs(a.x-b.x), height:Math.abs(a.y-b.y), points:[[0,0],[a.x-b.x,a.y-b.y]],
        startBinding:{...modelo.startBinding,elementId:b.id}, endBinding:{...modelo.endBinding,elementId:a.id},
      }
      api.updateScene({elements:[...itens,retorno]})
    },[primeira.id,etapas[2].id])
    const comRetorno = await cena(page)
    assert.equal(comRetorno.filter(e=>e.tipo==='seta').length,3,'retorno da última à primeira')
    assert.equal(comRetorno.filter(e=>e.tipo==='etapa').length,4,'etapa nova sem ligações')
    await clicar(acao('apresentar'))
    await clicar(avancar)
    assert.equal(await ap.locator('.ap-legenda strong').innerText(),campos.titulo,'cadeia mais à esquerda começa mesmo com retorno')
    assert.deepEqual(await ap.locator('.ap-etapa .ap-selo-fixo').allTextContents(),['1','Cliente participa'])
    assert.ok(await ap.locator('.ap-cartao').getByText('Descreva o ponto de atenção').isVisible())
    await clicar(voltar)
    assert.equal(await ap.locator('.ap-cartao').count(),0,'ao voltar um passo, o cartão sai junto da etapa')
    await clicar(avancar)
    while (!await avancar.isDisabled()) await clicar(avancar)
    assert.equal(await ap.locator('.ap-etapa').count(),4)
    assert.equal(await ap.locator('polyline').count(),3,'retorno é apresentado uma vez')
    assert.match(await ap.locator('.ap-legenda strong').innerText(),/Nova etapa/)
    assert.deepEqual(await ap.locator('.ap-etapa .ap-selo-fixo').allTextContents(),['1','Cliente participa','2','3'])
    await foto('apresentar-retorno')
    await clicar(ap.getByRole('button',{name:'Sair'}))
    await ap.waitFor({state:'hidden'})
    assert.deepEqual(await cena(page),comRetorno,'apresentação com retorno e cartões preserva a cena')
    assert.deepEqual(coresDoEditor,[true,true],'editor acompanha as cores do tema')
    assert.deepEqual(erros,[])
    assert.deepEqual(externos,[])
    console.log(nome,'OK: inserir, editar, alinhar, oito passos manuais, setas animadas, reabrir sem perder os campos')
  } catch (err) {
    await foto('falha').catch(()=>{})
    console.error(nome, err.message, err.stack?.split('\n').filter(l=>l.includes('smoke-processo')).join(' '), erros.slice(0,5))
    throw err
  } finally { await context.close() }
}
async function conferirProcesso(browser, origem, out) {
  fs.mkdirSync(out, {recursive:true})
  for (const perfil of [{width:1366,height:768,tema:'light',toque:false},{width:390,height:844,tema:'dark',toque:true}]) {
    await conferir(browser, origem, out, perfil)
  }
}
module.exports = conferirProcesso
if (require.main === module) {
  ;(async () => {
    const browser = await chromium.launch(require('./smoke-launch.cjs')())
    try {
      await conferirProcesso(browser, process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8831',
        process.env.LOUSA_QA_OUTPUT || path.join(require('node:os').tmpdir(), 'lousa'))
    } finally { await browser.close() }
  })().catch(err => { console.error(err); process.exitCode = 1 })
}
