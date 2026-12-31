// Trocas feitas no motor durante a montagem. Cada uma diz quantas vezes o trecho tem de aparecer:
// se a conta não bater, o motor mudou e a montagem para, em vez de publicar algo quebrado.
const MAPA = "M8 12h8M8 12c5 0 3-6 8-6M8 12c5 0 3 6 8 6M3 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M16.4 6a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M16.4 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M16.4 18a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0";
const PROCESSO = "M3 4h6v5H3zM15 15h6v5h-6zM9 6.5h5.5a2 2 0 0 1 2 2V15M14.5 13l2 2 2-2";
const OMEGA = "M4 20h5.2v-2.6a7 7 0 1 1 5.6 0V20H20";
const desenho = (jsx, d) => `${jsx}("svg",{viewBox:"0 0 24 24",width:"20",height:"20",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false",children:${jsx}("path",{d:"${d}"})})`;
const botao = (jsx, nome, id, chama, d) => `${jsx}("button",{type:"button",className:"ToolIcon ToolIcon_type_toggle ToolIcon_size_medium","data-testid":"${id}",title:"${nome}","aria-label":"${nome}","aria-haspopup":"dialog",onClick:ev=>window.${chama}?.menu(ev.currentTarget),children:${jsx}("div",{className:"ToolIcon__icon",children:${desenho(jsx, d)}})}),`;
const itemMenu = (jsx, menu, nome, id, chama, d) => `${jsx}(${menu}.Item,{onSelect:()=>setTimeout(()=>window.${chama}?.menu(null),0),icon:${desenho(jsx, d)},"data-testid":"${id}",children:"${nome}"}),`;
// Peça da barra criada pelo motor, pelo nome da ferramenta: vo("frame") etc.
const peca = (codigo, ferramenta) => codigo.match(new RegExp(`[,;](\\w+)=\\w+\\("${ferramenta}"\\)`))[1];

// Nome que o motor deu, neste pacote, a algo importado de outro.
const importado = (codigo, nome) => codigo.match(new RegExp(`[{,]${nome} as (\\w+)[,}]`))[1];

// [onde, trecho, troca, quantas vezes]
export const AJUSTES = [
  /* ---------- Os que a Lousa já tinha ---------- */
  ["excalidraw", /\w+\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),/g, "", 1], // sem endereço externo de reserva das fontes
  ["excalidraw", /children:"Generate"/g, 'children:"Gerar"', 2],
  ["excalidraw", /\+Arrow Key/g, "+Seta", 2],
  ["excalidraw", /`Wheel\+/g, "`Roda+", 1],
  // A paleta de comandos não é usada: na Ajuda, dá lugar à tela cheia; o aviso do Ctrl+P sai.
  ["excalidraw", /(,\w+\(\w+,\{)label:\w+\("commandPalette\.title"\),shortcuts:\w+\?\[[^\]]*\]:\[[^\]]*\]\}\)/g, '$1label:"Tela cheia",shortcuts:[/Mac/.test(navigator.platform)?"Option+Enter":"Alt+Enter"]})', 1],
  ["excalidraw", /this\.setToast\(\{message:\w+\("commandPalette\.shortcutHint",\{shortcut:\w+\("commandPalette"\)\}\)\}\),/g, "", 1],
  // Ajuda: sai o topo, que só tem links para sites de fora, e entra o botão Fechar. É ele que recebe o teclado e faz o Esc funcionar.
  ["excalidraw", /className:"HelpDialog",children:\[\w+\(\w+,\{\}\),/g, 'className:"HelpDialog",showCloseButton:!0,children:[', 1],
  ["excalidraw", /\.replace\(\/\\b\[a-z\]\\b\/,/g, ".replace(/^[a-z]$/,", 1], // senão vira "Barra de espaçO"
  // Nome dos botões para leitor de tela.
  ["excalidraw", /"data-testid":"main-menu-trigger"/g, '"data-testid":"main-menu-trigger","aria-label":"Menu da Lousa"', 1],
  ["excalidraw", /(\.TabTrigger,\{tab:\w+),(children:\w+\}\),\w+\(\w+)(?=\.TabTrigger)/g, '$1,"aria-label":"Buscar no desenho",$2', 1],
  ["excalidraw", /(\.TabTrigger,\{tab:\w+),(children:\w+\}\),\w+\(\w+\.Out)/g, '$1,"aria-label":"Biblioteca",$2', 1],

  /* ---------- Mapa mental ---------- */
  // Quem desenha o bloco do mapa é o mapa-na-lousa.js, no tema da tela.
  ["element", /(=\(\w+,(\w+)\)=>\{let \w+=)(\w+\((\w+)\)\?)\2\.imageCache\.get\(\4\.fileId\)\?\.image:null/g, "$1$3(window.mapaNaLousa?.imagem($4,$2.theme)??$2.imageCache.get($4.fileId))?.image:null", 1],
  ["element", /(\w+)\.fileId!==null\?(\w+)\.imageCache\.get\(\1\.fileId\):null/g, "$1.fileId!==null?window.mapaNaLousa?.imagem($1,$2.theme)??$2.imageCache.get($1.fileId):null", 1],
  // No mapa, "cortar imagem" vira "Editar mapa".
  ["excalidraw", /name:"cropEditor",label:"helpDialog\.cropStart"/g, 'name:"cropEditor",label:(els,st,ap)=>window.mapaNaLousa?.ehMapa(ap.scene.getSelectedElements(st)[0])?"Editar mapa":"helpDialog.cropStart"', 1],
  ["excalidraw", /(let (\w+)=\w+\.scene\.getSelectedElements\(\{selectedElementIds:\w+\.selectedElementIds,includeBoundTextElement:!0\}\)\[0\];)(return\{appState:\{\.\.\.\w+,isCropping:!1)/g, "$1if(window.mapaNaLousa?.ehMapa($2))return window.mapaNaLousa.abrir($2.id),!1;$3", 1],
  ["excalidraw", /PanelComponent:\(\{appState:(\w+),updateData:(\w+),app:(\w+)\}\)=>\{let (\w+)=(\w+\("helpDialog\.cropStart"\));return (\w+)\((\w+),\{type:"button",icon:(\w+),/g,
    (_, st, muda, ap, nome, texto, jsx, bot, icone) => `PanelComponent:({appState:${st},updateData:${muda},app:${ap}})=>{let ehMapa=window.mapaNaLousa?.ehMapa(${ap}.scene.getSelectedElements(${st})[0]),${nome}=ehMapa?"Editar mapa":${texto};return ${jsx}(${bot},{type:"button",icon:ehMapa?${desenho(jsx, MAPA)}:${icone},`, 1],
  ["excalidraw", /if\((\w+)\.length===1&&(\w+\(\1\[0\]\))\)return \w+\("hints\.enterCropEditor"/g, 'if($1.length===1&&window.mapaNaLousa?.ehMapa($1[0]))return"Clique duas vezes no mapa ou pressione Enter para editar";$&', 1],
  ["excalidraw", /(handleCanvasDoubleClick",.{0,900}?let (\w+)=this\.scene\.getSelectedElements\(this\.state\),\{x:(\w+),y:(\w+)\}=\w+\(\w+,this\.state\));(if\(\2\.length===1&&)/gs, "$1,noPonto=this.getElementAtPosition($3,$4);if(window.mapaNaLousa?.ehMapa(noPonto)){window.mapaNaLousa.abrir(noPonto.id);return}$5", 1],
  ["excalidraw", /getAppState:\(\)=>this\.state,(?=getFiles)/g, "getAppState:()=>this.state,pintaDeNovo:()=>this.scene.triggerUpdate(),", 1],

  /* ---------- Post-it e área com título ---------- */
  ["common", /"#ffdf6b"/g, '"#ffec99"', 1],
  ["common", /(\[\w+,(\w+)\.pink\[1\],\2\.green\[1\],\2\.blue\[1\],\2\.orange\[1\])\]/g, "$1,$2.violet[1]]", 1],
  ["common", /nameColorLightTheme:"#999999",nameColorDarkTheme:"#7a7a7a",nameFontSize:14/g, 'nameColorLightTheme:"#5c5b57",nameColorDarkTheme:"#b5afa2",nameFontSize:18', 1],
  ["common", /=\{height:20(,fontSize:12,fontFamily:"Helvetica, Arial, sans-serif",baselineFromBottom:14)/g, "={height:0$1", 1],
  ["common", /(=\w+\*2\+\w+\.height,\w+=)250,/g, "$1200,", 1],
  ["element", /(\w+=Date\.now\(\)\)=>\{)(if\(\w+\.width<\w+\|\|\w+\.height<\w+\)return null;let)/g, "$1return null;$2", 1], // sem data no rodapé
  ["element", /(\.baseFontSize\?\?\w+\.fontSize\),\w+=)Math\.min\(\w+,(\w+)\)/g, "$1$2", 1], // letra do tamanho escolhido; o post-it é que cresce
  ["element", /="Frame",/g, '="Área",', 1],
  // Fim do arrasto: o acerto de post-it e área entra no mesmo passo do desfazer.
  ["excalidraw", /(onPointerUpEmitter\.trigger\(this\.state\.activeTool,(\w+),\w+\),(\w+)\?\.type==="freedraw".{0,8000}?)(let \w+=\2\.hit\.element;)/gs, "$1window.postItArea?.soltou(this.state.activeTool,$2,$3,this.scene.getElementsIncludingDeleted(),l=>this.scene.replaceAllElements(l));$4", 1],
  // Post-it com as mesmas cores claras no tema escuro: na tela, no texto aberto e na imagem exportada.
  ["element", /(let \w+=\w+\((\w+)\);\w+\.fillStyle=)\w+\(\2\.backgroundColor,\w+\.theme===\w+\.DARK\)/g, "$1$2.backgroundColor", 1],
  ["element", /((\w+)\.fillStyle=\w+\((\w+)\.strokeColor,\w+\.theme===\w+\.DARK)(\),\2\.textAlign=\3\.textAlign)/g, "$1&&!($3.containerId&&$3.baseFontSize)$4", 1],
  ["excalidraw", /(\w+=\w+\((\w+)\),\w+=\w+\(\w+,)\w+\(\2\.backgroundColor,\w+\.theme===\w+\.DARK\)\)/g, "$1$2.backgroundColor)", 1],
  ["excalidraw", /(setAttribute\("fill",\w+\((\w+)\.strokeColor,\w+\.theme===\w+\.DARK)(\)\),\w+\.setAttribute\("text-anchor")/g, "$1&&!($2.containerId&&$2.baseFontSize)$3", 1],
  ["excalidraw", /(verticalAlign:\w+,color:\w+\((\w+)\.strokeColor,\w+\.theme===\w+\.DARK)(\),opacity:)/g, "$1&&!($2.containerId&&$2.baseFontSize)$3", 1],
  ["excalidraw", /(onChange:\w+=>\w+\(\{color:\w+\}\),elements:\w+,)appState:(\w+)(,updateData:\w+\}\)\]\}\)\}\}\))/g,
    (tudo, a, st, z, onde, codigo) => `${a}appState:${codigo.slice(0, onde).match(/.*[,\s](\w+)=\w+\(\w+,\w+,"(?:strokeColor|backgroundColor)"\)/s)[1]}.kind==="sticky"?{...${st},theme:"light"}:${st}${z}`, 2],

  /* ---------- Listas (src/listas.js): botões logo abaixo do alinhamento ---------- */
  ["excalidraw", /(\w+)\.textAlign&&\w+\("changeTextAlign"\)/g, "$&,$1.text&&window.listasNaLousa?.painel()", 2],

  /* ---------- Processo (processo.js) ---------- */
  // Negrito por texto: na letra, na medida e no SVG.
  ["common", /=\(\{fontSize:(\w+),fontFamily:(\w+)\}\)=>`/g, '=({fontSize:$1,fontFamily:$2,customData:dados})=>`${dados?.negrito?"bold ":""}', 1],
  ["element", /(\.join\(`\n`\),\w+=parseFloat\((\w+))\)/g, '$1.replace("bold ",""))', 1],
  ["excalidraw", /(\w+)\.setAttribute\("dominant-baseline","alphabetic"\)/g, (tudo, no, onde, codigo) => `${tudo},${codigo.slice(0, onde).match(/.*setAttribute\("fill",\w+\((\w+)\.strokeColor/s)[1]}.customData?.negrito&&${no}.setAttribute("font-weight","bold")`, 1],
  // Fase em forma de seta; selos, etiqueta do cartão e fundo do texto da seta, na tela, no PNG e no SVG.
  ["element", /(\w+)=(\w+)\.rectangle\(0,0,(\w+)\.width,\3\.height,(\w+\(\w+\(\3,\w+,\w+\),!1,\w+\))\)(?=;return \1\}case"diamond")/g, "$1=window.processoNaLousa?.forma($3,$2,$4)??$2.rectangle(0,0,$3.width,$3.height,$4)", 1],
  ["element", /try\{(\w+\((\w+),\w+,(\w+),\w+,(\w+),(\w+),(\w+),(\w+)\))\}finally\{\4\.restore\(\)\}\}/g,
    (_, desenha, e, mapa, ctx, estado, tela, extra, onde, codigo) => { const l = codigo.match(/(\w+)\.getBoundTextElementPosition\(/)[1], q = `${e},${mapa},${ctx},${tela},${extra},${estado}`; return `try{window.processoNaLousa?.pinta(${q},0,${l}),${desenha},window.processoNaLousa?.pinta(${q},1)}finally{${ctx}.restore()}}`; }, 1],
  ["excalidraw", /try\{(\w+\((\w+),(\w+),\w+,(\w+),\w+,\2\.x\+(\w+)\.offsetX,\2\.y\+\5\.offsetY,\5\));let (\w+)=(\w+\(\2,\3\));\6\?\.isDeleted===!1\?(\w+\(\6,[^)]*\)):/g,
    (_, faz, e, mapa, raiz, conf, txt, acha, fazTxt, onde, codigo) => `try{let sv=(q,k)=>window.processoNaLousa?.svg(q,${mapa},${raiz},q.x+${conf}.offsetX,q.y+${conf}.offsetY,${conf},k,${codigo.match(/(\w+)\.getBoundTextElementPosition\(/)[1]});sv(${e},0),${faz},sv(${e},1);let ${txt}=${acha};${txt}?.isDeleted===!1?(sv(${txt},0),${fazTxt}):`, 1],
  // Dois cliques no meio da seta do processo escrevem nela; a faixa de fundo, travada, não mostra o cadeado nem se solta da área.
  ["excalidraw", /else if\(this\.state\.selectedLinearElement&&\w+\((\w+)\[0\]\)(?=\)\{let \w+=\w+\.getSegmentMidpointHitCoords)/g, "$&&&!window.processoNaLousa?.ehLigacao($1[0])", 1],
  ["excalidraw", /(\w+)\?\.locked(?=\?this\.setState\(\{activeLockedId)/g, "$&&&!window.processoNaLousa?.faixa($1)", 1],
  ["element", /(for\(let (\w+) of \w+\)if\(!\w+\(\2,(\w+),\w+\)\)\2\.groupIds\.length===0)(&&\w+\.delete\(\2\))/g, "$1&&!window.processoNaLousa?.segura($2,$3)$4", 1],
  // Apagar, recortar e a borracha levam o par junto.
  ["excalidraw", /(=\((\w+),(\w+),\w+,\w+\)=>\{let )(\w+=\w+\(\2,\3\),.{0,120}?=(\w+)=>\3\.selectedElementIds\[\5\.id\])(?=\|\|!\w+&&\w+\(\5\))/gs, "$1pr=window.processoNaLousa?.apagar($2,$3.selectedElementIds),$4||pr?.[$5.id]", 1],
  ["excalidraw", /(name:"cut",label:"labels\.cut",.{0,120}?perform:\((\w+),(\w+),\w+,\w+\)=>\()(\w+\.perform)/gs, "$1$3=window.processoNaLousa?.recortar($2,$3)??$3,$4", 1],
  ["excalidraw", /"eraseElements",\(\)=>\{let \w+=!1;/g, "$&for(let k in window.processoNaLousa?.apagar(this.scene.getElementsIncludingDeleted(),Object.fromEntries([...this.elementsPendingErasure].map(k=>[k,!0])))??{})this.elementsPendingErasure.add(k);", 1],
  // Ponte com o motor: religar setas, medir textos e fechar um passo do desfazer.
  ["excalidraw", /registerAction:(\w+)=>\{this\.actionManager\.registerAction\(\1\)\},/g, (tudo, _, onde, codigo) => `${tudo}motor:()=>({cena:this.scene,fecha:()=>this.store.scheduleCapture(),setas:t=>${importado(codigo, "updateBoundElements")}(t,this.scene,{renderEnvironment:this.renderEnvironment}),texto:(t,n)=>${importado(codigo, "redrawTextBoundingBox")}(t,n,this.scene,this.renderEnvironment)}),`, 1],

  /* ---------- Botões novos: computador ---------- */
  ["excalidraw", /(\w+)\("stickynote"\)&&(\w+)\((\w+),(\{\.\.\.\w+\})\),(?=\1\("eraser"\))/g,
    (_, cabe, jsx, nota, props, onde, codigo) => `${cabe}("stickynote")&&${jsx}(${nota},${props}),${cabe}("stickynote")&&${jsx}(${peca(codigo, "frame")},${props}),${botao(jsx, "Mapa mental", "toolbar-mapa", "mapaNaLousa", MAPA)}${botao(jsx, "Processo", "toolbar-processo", "processoNaLousa", PROCESSO)}${botao(jsx, "Caracteres", "toolbar-caracteres", "caracteresNaLousa", OMEGA)}`, 1],

  /* ---------- Botões novos: celular ---------- */
  // Botões encostados, para o post-it caber ao lado do texto.
  ["excalidraw", /(\w+)=36,(\w+)=4,(\w+)=7,(\w+=\3\*\1\+\(\3-1\)\*\2)/g, "$1=36,$2=0,$3=7,$4", 1],
  ["excalidraw", /(\w+)=(\w+)>=(\w+)\+1\*(\w+),(\w+)=\2>=\3\+2\*\4,(\w+)=\2>=\3\+3\*\4,/g, "$1=$2>=$3+1*$4,cabePostit=$2>=$3+2*$4,$5=$2>=$3+3*$4,$6=$2>=$3+4*$4,", 1],
  ["excalidraw", /(\.filter\((\w+)=>!\(\w+&&\2==="text"\|\|)(\w+&&\2==="frame"\)\))/g, '$1cabePostit&&$2==="stickynote"||$3', 1],
  ["excalidraw", /(\w+&&(\w+)\(\w+,(\{\.\.\.\w+,hideShortcut:!0\})\),)(\w+&&\2\(\w+,\3\),\w+&&\2\(\w+,\3\),\w+\(\w+,\{open:)/g,
    (_, texto, jsx, props, resto, onde, codigo) => `${texto}cabePostit&&${jsx}(${peca(codigo, "stickynote")},${props}),${resto}`, 1],
  ["excalidraw", /(className:"App-toolbar__extra-tools-dropdown",align:"start",children:\[)(!\w+&&(\w+)\((\w+)\.Item,)/g,
    (_, abre, resto, jsx, menu) => abre + itemMenu(jsx, menu, "Mapa mental", "toolbar-mapa-menu", "mapaNaLousa", MAPA) + itemMenu(jsx, menu, "Processo", "toolbar-processo-menu", "processoNaLousa", PROCESSO) + itemMenu(jsx, menu, "Caracteres", "toolbar-caracteres-menu", "caracteresNaLousa", OMEGA) + resto, 1],
  ["excalidraw", /("toolBar\.image"\)\}\),)(\w+\(\w+\.Item,\{onSelect:\(\)=>\w+\.setActiveTool\(\{type:"stickynote"\}\))/g, "$1!cabePostit&&$2", 1],

  /* ---------- Barra: todos os ícones à vista; nos três pontinhos, só o que não coube e o Mermaid ---------- */
  ["excalidraw", /(\w+=(\w+)\("lasso"),\{shortcutType:"selection"\}\)/g, '$1),pecaForma=$2("autoshape"),pecaLaser=$2("laser"),pecaBalde=$2("bucketfill")', 1],
  // Quem sai primeiro da barra quando a janela aperta: número menor sai antes.
  ["excalidraw", /(text:4,stickynote:2,eraser:3)(\},\w+=Object\.keys)/g, "$1,lasso:-4,autoshape:-3,laser:-2,bucketfill:-1,image:1.5,frame:1.8$2", 1],
  ["excalidraw", /(\w+)\.preferredSelectionTool\.type==="lasso"\?(\w+)\((\w+),(\{\.\.\.\w+\})\):(\2\(\w+,\4\)),(?=(\w+)\("rectangle"\))/g,
    (_, st, jsx, laco, props, selecao, cabe, onde, codigo) => `${selecao},!${codigo.slice(0, onde).match(/.*[,)](\w+)\?\w+\(\w+,\{\.\.\.\w+,setAppState:\w+\}\):$/s)[1]}&&${cabe}("lasso")&&${jsx}(${laco},{...${props.slice(4, -1)},hideKeyBinding:!0}),`, 1],
  ["excalidraw", /(\w+)\("freedraw"\)&&\(\w+\?(\w+)\(\w+,(\{\.\.\.\w+)\}\):\2\(\w+,\3\}\)\),/g, '$&$1("autoshape")&&$2(pecaForma,$3,hideKeyBinding:!0}),', 1],
  ["excalidraw", /(\w+)\("stickynote"\)&&(\w+)\((\w+),(\{\.\.\.\w+\})\),(?=\2\("button",\{type:"button",className:"ToolIcon)/g,
    (_, cabe, jsx, area, props, onde, codigo) => `${cabe}("frame")&&${jsx}(${area},${props}),${cabe}("image")&&${jsx}(${peca(codigo, "image")},${props}),`, 1],
  ["excalidraw", /(\w+)\("eraser"\)&&(\w+)\(\w+,(\{\.\.\.\w+\})\),/g, '$1("bucketfill")&&$2(pecaBalde,$3),$&$1("laser")&&$2(pecaLaser,$3),', 1],
  ["excalidraw", /("App-toolbar__extra-tools-trigger--selected":!!\w+)(?:\|\|\w+){3}\|\|\w+&&\w+\|\|\w+\|\|\w+\|\|\w+&&!\w+\.props\.isCollaborating\}/g, "$1}", 1],
  ["excalidraw", /(children:(\w+)\?\w+\[\2\]\.icon:)(?:\w+\?\w+:){3}\w+&&\w+\?\w+:\w+&&!\w+\.props\.isCollaborating\?\w+:\w+\?\w+:\w+\?\w+:(\w+\})/g, "$1$3", 1],
  ["excalidraw", /\w+\.tools\?\.image!==!1&&\w+\(\w+\.Item,.{300,2400}?"toolBar\.lasso"\)\}\),\w+\("div",\{style:\{[^}]*\},children:"Gerar"\}\),(?=\w+\.props\.aiEnabled!==!1)/gs, "", 1],
  ["excalidraw", /"data-testid":"toolbar-embeddable"(?=,children:\w+\("toolBar\.mermaidTo)/g, '"data-testid":"toolbar-mermaid"', 2],

  /* ---------- Sem a dica "Para mover a tela"; zoom no item selecionado; laser reto ---------- */
  ["excalidraw", /(if\(!\w+\.length&&!\w+\)return )\w+\("hints\.canvasPanning",\{[^}]*\}\)/g, "$1null", 1],
  ["excalidraw", /(=\((\w+),(\w+)\)=>\{let (\w+)=(\w+)\(\3\),\w+=\(\3\.scrollX-\4\.scrollX\)\*\3\.zoom\.value,\w+=\(\3\.scrollY-\4\.scrollY\)\*\3\.zoom\.value,\w+=\5\(\{\.\.\.\3,\.\.\.[\w$]+\(\2,\3\))(\}\))/g, "$1,...window.zoomNaSelecao?.($2,$3)$6", 1],
  ["excalidraw", /(this\.handleEraser\((\w+),\w+\);return\}if\(this\.state\.activeTool\.type==="laser"&&)(this\.laserTrails)\.addPointToPath\((\w+)\.x,\4\.y\)/g, "$1!window.laserReto?.mover($2,$4,$3)&&$3.addPointToPath($4.x,$4.y)", 1],

  /* ---------- Cores (src/cores.js) ---------- */
  // Cor exata não é invertida no tema escuro; a automática fica branca.
  ["common", /(=\((\w+),(\w+)=!0\)=>\{)if\(!\3\)return \2;(?=let \w+=\w+\?\.get\(\2\))/g, '$1if(!$3||window.lousaCores.exata($2))return $2;if($2===window.lousaCores.AUTO)return"#ffffff";', 1],
  // À vista no preenchimento e no balde: branco, azul e laranja.
  ["common", /,(\w+)=\[(\w+)\.transparent,\2\.red\[(\w+)\],\2\.green\[\3\],\2\.blue\[\3\],\2\.yellow\[\3\]\],(\w+)=\[\2\.white,\2\.red\[\3\],\2\.green\[\3\],\2\.blue\[\3\],\2\.yellow\[\3\]\]/g, ',$1=["transparent","#ffffffff","#0131ffff","#ff6200ff"],$4=$1.slice(1)', 1],
  // Painel do preenchimento: a roda no lugar das cores e dos tons de fábrica.
  ["excalidraw", /(color:(\w+),onChange:(\w+),type:(\w+),elements:\w+,palette:(\w+),updateData:\w+,children:\w+,showTitle:\w+,[^}]*?excludedColors:(\w+),[^}]*\},\w+\)=>\{)(let .{0,3000}?&&(\w+)\("div",\{className:"color-picker__title",children:\w+\}\),)(.{0,400}?)(\w+\("div",\{children:\[\8\(\w+,\{children:\w+\("colorPicker\.colors"\).{0,300}?)(\w+\("div",\{children:\[\8\(\w+,\{children:\w+\("colorPicker\.shades"\))/gs,
    (tudo, abre, cor, escolhe, tipo, paleta, fora, miolo, jsx, usadas, cores, tons, onde, codigo) => `${abre}let cor=${tipo}==="elementBackground";cor&&(${paleta}=window.lousaCores.paleta);${miolo}cor&&window.lousaCores.painel({jsx:${jsx},jsxs:${cores.match(/^\w+/)[0]}},{cor:${cor},aoEscolher:${escolhe},arrasta:${codigo.slice(onde + tudo.length, onde + tudo.length + 400).match(/,(\w+)&&\w+\(\w+,\{tip:\w+\("colorPicker\.topPicksTip"/)[1]},fora:${fora}}),${usadas}!cor&&${cores}!cor&&${tons}`, 1],
  ["excalidraw", /(\{color:)(\w+\|\|"")(,label:\w+,onChange:(\w+)=>\{(\w+)\()\4(\)\},colorPickerType:(\w+),)/g, '$1window.lousaCores.mostra($2)$3$7==="elementBackground"?window.lousaCores.digitada($4):$4$6', 1],
  ["excalidraw", /(colorPickerType:(\w+)\}\)=>\{let \w+=\w+\(\{className:"excalidraw-eye-dropper-backdrop".{0,1200}?=(\w+)=>)(\w+\.theme===\w+\.DARK\?)/gs, '$1$2==="elementBackground"?window.lousaCores.digitada($3):$4', 1],
  // Pintou: o texto de dentro e o próximo post-it acompanham, para continuar legíveis.
  ["excalidraw", /(name:"changeBackgroundColor".{0,120}?perform:\((\w+),(\w+),.{0,900}?return\{elements:)(\w+)(,appState:\{\.\.\.\3,\.\.\.\w+,\.\.\.\w+\((\w+),(\w+)\))(\},)/gs,
    (tudo, a, antes, st, depois, meio, chaves, cor, fim) => `${a}window.lousaCores.acertaTexto(${antes},${depois},${tudo.match(/\?(\w+)\(\w+,\{backgroundColor:/)[1]})${meio},...window.lousaCores.letraDaNota(${chaves}.appStateKeys,${cor},${st}.currentItemStickynoteStrokeColor)${fim}`, 1],
  // Texto novo, digitado ou colado: preto no claro, branco no escuro, e legível por cima de forma pintada.
  ["excalidraw", /(\{x:(\w+),y:(\w+),strokeColor:)(this\.app\.state\.currentItemStrokeColor)(?=,backgroundColor)/g, "$1window.lousaCores.textoNovo($4,null,$2,$3)", 1],
  ["excalidraw", /(startTextEditing",\(\{sceneX:(\w+),sceneY:(\w+).{0,3500}?strokeColor:(\w+)&&\w+\((\w+)\)\?\5\.strokeColor:)(this\.app\.state\.currentItemStrokeColor)/gs, "$1window.lousaCores.textoNovo($6,$4&&$5,$2,$3)", 1],

  /* ---------- Caixa de texto: puxar o lado quebra a linha ---------- */
  ["element", /(=\(\[\w+(?:,\w+){5}\],\w+,\w+,\w+,\w+=\{\},\w+=4,\w+=\w+)(\)=>\{.{0,1500}?)(Math\.abs\(\w+\)>\w+)(&&\((\w+)\.w\|\|)/gs, "$1,lados=!1$2(lados||$3)$4", 1],
  ["element", /else (\w+)\((\w+)\)&&\((\w+)=\{\.\.\.\3,rotation:!0\}\);(let \w+=\w+\(\2\)\?\w+\+8:.{0,120}?\?0:void 0)\)/gs, 'else $1($2)?$3={...$3,rotation:!0}:$2.type==="text"&&($3={...$3,e:!1,w:!1});$4,$2.type==="text")', 1],
  // Digitando, a linha quebra sozinha.
  ["excalidraw", /(getTextViewportOffsets\(\w+\((\w+),\w+\)\),\w+=)(this\.getMaxTextWidth\(\w+\))(;this\.app\.scene\.replaceAllElements)/g, "$1Math.min($3,Math.max(480,$2.fontSize*24))$4", 1],
];

const feitas = AJUSTES.map(() => 0);
export const ajustar = (codigo, id) => {
  const pacote = id.replaceAll("\\", "/").match(/@excalidraw\/(excalidraw|element|common)\/dist\/prod\//)?.[1];
  if (!pacote || id.includes("/locales/")) return codigo;
  AJUSTES.forEach(([onde, trecho, troca], i) => {
    if (onde !== pacote) return;
    feitas[i] += codigo.match(trecho)?.length ?? 0;
    codigo = codigo.replace(trecho, troca);
  });
  return codigo;
};
export const perdidos = () => AJUSTES.flatMap(([, trecho, , vezes], i) => (feitas[i] === vezes ? [] : [`${trecho} (achou ${feitas[i]}, esperava ${vezes})`]));
