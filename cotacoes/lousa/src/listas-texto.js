// Regras das listas da Lousa, só com texto: entra texto e cursor, sai texto e cursor. A tela fica em listas.js.
// O marcador é texto de verdade ("• ", "1. "), então vai junto no arquivo, na imagem e ao copiar.
const PASSO = 4; // espaços por nível, os mesmos do recuo do editor
const PONTOS = ["•", "◦", "▪"];
const ITEM = /^( *)(?:([•◦▪])|(\d{1,3})\.) (.*)$/;

const ler = (linha) => {
  const m = ITEM.exec(linha);
  return m && { recuo: m[1].length, tipo: m[2] ? "pontos" : "numeros", numero: Number(m[3]), texto: m[4], inicio: linha.length - m[4].length };
};
const escrever = (i) => `${" ".repeat(i.recuo)}${i.tipo === "pontos" ? PONTOS[Math.floor(i.recuo / PASSO) % PONTOS.length] : `${i.numero}.`} ${i.texto}`;

// Acerta a sequência. Cada lista começa no número que já tinha (ou no de `comecos`); linha em branco não a interrompe, salvo se a próxima recomeça no 1.
const numerar = (texto, comecos) => {
  const achados = [];
  let niveis = new Map(), branco = false;
  const linhas = texto.split("\n").map((linha) => {
    const i = ler(linha);
    if (!i) {
      if (linha.trim() && !linha.startsWith(" ")) niveis = new Map();
      branco = !linha.trim();
      return linha;
    }
    for (const n of niveis.keys()) if (n > i.recuo || (n === i.recuo && i.tipo === "pontos")) niveis.delete(n);
    if (i.tipo === "pontos") { branco = false; return linha; }
    const novo = !niveis.has(i.recuo) || (branco && i.numero === 1);
    if (novo) { i.numero = comecos?.[achados.length] ?? i.numero; achados.push(i.numero); } else i.numero = niveis.get(i.recuo) + 1;
    niveis.set(i.recuo, i.numero);
    branco = false;
    return escrever(i);
  });
  return { texto: linhas.join("\n"), comecos: achados };
};

// Só renumera o que já estava em sequência antes da edição: "5." seguido de "7.", escrito de propósito, fica como está.
export const renumerar = (texto, antes) => {
  const velho = numerar(antes);
  if (velho.texto !== antes) return texto;
  const novo = numerar(texto);
  return novo.comecos.length === velho.comecos.length ? numerar(texto, velho.comecos).texto : novo.texto;
};

const linhaDe = (texto, pos) => texto.slice(0, pos).split("\n").length - 1;
// O marcador muda o começo da linha; o cursor guarda a distância até o fim dela.
const levar = (antes, depois, pos) => {
  const n = linhaDe(antes, pos), a = antes.split("\n"), d = depois.split("\n");
  const ate = (l) => l.slice(0, n).reduce((s, x) => s + x.length + 1, 0);
  return ate(d) + Math.max(0, d[n].length - (ate(a) + a[n].length - pos));
};
const fechar = (antes, linhas, ini, fim) => {
  const texto = renumerar(linhas.join("\n"), antes);
  return { texto, ini: levar(antes, texto, ini), fim: levar(antes, texto, fim) };
};
const faixa = (texto, ini, fim) => [linhaDe(texto, ini), linhaDe(texto, fim > ini && texto[fim - 1] === "\n" ? fim - 1 : fim)];

// Linhas em branco no meio da seleção não viram item; sozinha, a linha vazia vira.
const alvos = (linhas, de, ate) => linhas.map((l, n) => n >= de && n <= ate && (de === ate || !!l.trim()));

export const tipoEm = (texto, ini, fim = ini) => {
  const linhas = texto.split("\n"), quais = alvos(linhas, ...faixa(texto, ini, fim));
  const tipos = new Set(linhas.filter((_, n) => quais[n]).map((l) => ler(l)?.tipo ?? null));
  return tipos.size === 1 ? [...tipos][0] : null;
};

// Linha feita com Shift+Enter: recuada até o texto do item de cima.
const continua = (linhas, n) => {
  if (ler(linhas[n]) || !/^ {3}/.test(linhas[n])) return null;
  let k = n - 1;
  while (k >= 0 && !ler(linhas[k]) && /^ {3}/.test(linhas[k])) k--;
  const i = k >= 0 && ler(linhas[k]);
  return i && /^ */.exec(linhas[n])[0].length === i.inicio ? i : null;
};

export const alternar = (texto, ini, fim, tipo) => {
  const linhas = texto.split("\n"), tirar = tipoEm(texto, ini, fim) === tipo;
  let [de, ate] = faixa(texto, ini, fim);
  // Só o cursor num item de outro tipo: troca a lista inteira, não uma linha só.
  if (!tirar && de === ate && ler(linhas[de])) {
    const daLista = (l) => l !== undefined && (ler(l) || /^ +\S/.test(l));
    while (daLista(linhas[de - 1])) de--;
    while (daLista(linhas[ate + 1])) ate++;
  }
  const quais = alvos(linhas, de, ate).map((q, n) => q && (de === ate || !continua(linhas, n)));
  const conta = new Map();
  return fechar(texto, linhas.map((linha, n) => {
    if (!quais[n]) return linha;
    const i = ler(linha);
    if (tirar) return " ".repeat(i.recuo) + i.texto;
    const recuo = i?.recuo ?? /^ */.exec(linha)[0].length;
    for (const r of conta.keys()) if (r > recuo) conta.delete(r);
    conta.set(recuo, (conta.get(recuo) ?? 0) + 1);
    return escrever({ recuo, tipo, numero: conta.get(recuo), texto: i ? i.texto : linha.slice(recuo) });
  }), ini, fim);
};

// sentido: 1 aumenta o nível, -1 diminui. Devolve null se não há item na seleção ou se nada muda.
export const nivelar = (texto, ini, fim, sentido) => {
  const linhas = texto.split("\n"), [de, ate] = faixa(texto, ini, fim);
  const novas = linhas.map((linha, n) => {
    const i = n >= de && n <= ate && ler(linha);
    if (!i) return linha;
    const recuo = Math.max(0, i.recuo + sentido * PASSO);
    return recuo === i.recuo ? linha : escrever({ ...i, recuo, numero: 1 });
  });
  return novas.join("\n") === texto ? null : fechar(texto, novas, ini, fim);
};

export const temItem = (texto, ini, fim = ini) => {
  const [de, ate] = faixa(texto, ini, fim);
  return texto.split("\n").some((l, n) => n >= de && n <= ate && ler(l));
};

// Enter num item: abre o próximo. Num item vazio, sobe um nível ou sai da lista. `mesma`: Shift+Enter, outra linha no mesmo item.
export const enter = (texto, ini, fim, mesma) => {
  const linhas = texto.split("\n"), n = linhaDe(texto, ini), i = ler(linhas[n]) || (!mesma && linhas[n].trim() && continua(linhas, n));
  if (!i) return null;
  const comeco = linhas.slice(0, n).reduce((s, l) => s + l.length + 1, 0);
  if (ini - comeco < i.inicio) return null;
  if (!i.texto && ini === fim && !mesma) return i.recuo ? nivelar(texto, ini, fim, -1) : fechar(texto, linhas.map((l, k) => (k === n ? "" : l)), ini, ini);
  const novo = mesma ? " ".repeat(i.inicio) : escrever({ ...i, numero: i.numero + 1, texto: "" });
  const esquerda = texto.slice(0, ini), limpa = esquerda.replace(/ +$/, "");
  const cru = `${limpa.length > comeco + i.inicio ? limpa : esquerda}\n${novo}`;
  const depois = texto.slice(fim).replace(/^ +/, "");
  const pronto = renumerar(cru + depois, texto), pos = levar(cru + depois, pronto, cru.length);
  return { texto: pronto, ini: pos, fim: pos };
};

// Apagar logo depois do marcador tira o marcador inteiro, não um pedaço dele.
export const apagar = (texto, pos) => {
  const linhas = texto.split("\n"), n = linhaDe(texto, pos), i = ler(linhas[n]);
  const comeco = linhas.slice(0, n).reduce((s, l) => s + l.length + 1, 0);
  return i && pos - comeco === i.inicio ? fechar(texto, linhas.map((l, k) => (k === n ? i.texto : l)), pos, pos) : null;
};

// "- " ou "* " no começo da linha vira marcador.
export const atalho = (texto, pos) => {
  const linhas = texto.split("\n"), n = linhaDe(texto, pos), m = /^( *)[-*] $/.exec(texto.slice(0, pos).split("\n")[n]);
  return m && fechar(texto, linhas.map((l, k) => (k === n ? escrever({ recuo: m[1].length, tipo: "pontos", texto: l.slice(m[0].length) }) : l)), pos, pos);
};

export const comCursor = (antes, texto, ini, fim) => ({ texto, ini: levar(antes, texto, ini), fim: levar(antes, texto, fim) });
