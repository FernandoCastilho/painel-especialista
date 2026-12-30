// Os quadros da Lousa, guardados só no navegador da pessoa (IndexedDB). Nada vai para servidor.
// "fichas": nome, datas, favorito, lixeira e miniatura. "cenas": o desenho, com as imagens.
/* global indexedDB, BroadcastChannel, localStorage, console */
const abrirBanco = () => new Promise((ok, no) => {
  const r = indexedDB.open("lousa-especialista-quadros", 1);
  r.onupgradeneeded = () => { for (const s of ["fichas", "cenas", "geral"]) r.result.createObjectStore(s); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
let banco;
const operar = async (lojas, modo, fazer) => {
  const db = await (banco ??= abrirBanco().catch((e) => { banco = null; throw e; }));
  return new Promise((ok, no) => {
    const t = db.transaction(lojas, modo), pedido = fazer(...lojas.map((l) => t.objectStore(l)));
    t.oncomplete = () => ok(pedido?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};
export const lerGeral = (k) => operar(["geral"], "readonly", (s) => s.get(k));
export const gravarGeral = (k, v) => operar(["geral"], "readwrite", (s) => s.put(v, k));

let fichas = {}; // id -> { id, nome, criadoEm, atualizadoEm, lixeira, favorito, miniatura }
const ouvintes = new Set(), canal = new BroadcastChannel("lousa-especialista-quadros");
export const ouvir = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
const avisar = (tipo, id, dado) => { for (const f of ouvintes) f(tipo, id, dado); };
const novoId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

export const lista = () => Object.values(fichas).sort((a, b) => b.atualizadoEm - a.atualizadoEm);
export const ficha = (id) => fichas[id];
// Todos os quadros com o desenho, para quem precisa ler tudo de uma vez ("Salvar todos os mapas").
export const comCenas = async () => Promise.all(lista().filter((f) => !f.lixeira).map(async (f) => ({ nome: f.nome, cena: await operar(["cenas"], "readonly", (s) => s.get(f.id)) })));

// Cópia imediata, sem imagens, para quando a página fecha antes de o banco terminar. Uma por quadro.
const EMERGENCIA = "lousa-especialista-quadros-emergencia:";
const emergencia = (id) => { try { return JSON.parse(localStorage.getItem(EMERGENCIA + id)); } catch { return null; } };
const semEmergencia = (id) => { try { localStorage.removeItem(EMERGENCIA + id); } catch { /* navegador sem armazenamento */ } };
export const guardarEmergencia = (id, cena) => { try { localStorage.setItem(EMERGENCIA + id, JSON.stringify({ em: Date.now(), cena: { ...cena, files: undefined } })); } catch (e) { console.warn(e); } };

const guardar = async (f, cena) => {
  await operar(["fichas", "cenas"], "readwrite", (fs, cs) => { if (cena) cs.put(cena, f.id); return fs.put(f, f.id); });
  fichas[f.id] = f;
  canal.postMessage(f.id);
  avisar("lista");
};
const mexer = async (id, campos, cena) => {
  const f = fichas[id] ?? { id, criadoEm: Date.now(), nome: "Quadro sem nome", lixeira: false };
  await guardar({ ...f, atualizadoEm: Date.now(), ...campos }, cena);
  return id;
};

export const criar = (nome, cena) => {
  const n = Object.values(fichas).filter((f) => /^Quadro \d+$/.test(f.nome)).map((f) => +f.nome.slice(7));
  return mexer(novoId(), { nome: nome || `Quadro ${Math.max(0, ...n) + 1}` }, { elements: [], appState: {}, files: {}, apagados: {}, ...cena });
};
export const renomear = (id, nome) => mexer(id, { nome });
export const paraLixeira = (id, lixeira) => mexer(id, { lixeira });
export const favoritar = (id, favorito) => guardar({ ...fichas[id], favorito }); // não conta como edição: a ordem da lista não muda
export const salvar = async (id, cena, miniatura) => {
  await mexer(id, miniatura === undefined ? {} : { miniatura }, cena);
  if (cena) semEmergencia(id); // gravar só a miniatura não salva o desenho
};
export const apagarDeVez = async (id) => {
  await operar(["fichas", "cenas"], "readwrite", (fs, cs) => { cs.delete(id); return fs.delete(id); });
  delete fichas[id];
  semEmergencia(id);
  canal.postMessage(id);
  avisar("lista");
};

// Se a página fechou antes de o banco gravar, a cópia de emergência entra no banco antes de ser usada.
export const abrir = async (id) => {
  let cena = await operar(["cenas"], "readonly", (s) => s.get(id));
  const e = emergencia(id), f = fichas[id];
  if (e && f && e.em > f.atualizadoEm) {
    cena = { ...cena, ...e.cena, files: cena?.files ?? {} };
    try { await guardar({ ...f, atualizadoEm: e.em }, cena); semEmergencia(id); } catch (x) { console.warn(x); } // a cópia fica para a próxima vez
  }
  return cena ?? { elements: [], appState: {}, files: {}, apagados: {} };
};

// Junta o mesmo quadro editado em duas janelas, elemento por elemento. Nada desenhado se perde.
export const mesclar = (a, b) => {
  const fora = { ...b.apagados };
  for (const [id, v] of Object.entries(a.apagados ?? {})) fora[id] = Math.max(v, fora[id] ?? 0);
  const todos = new Map();
  for (const e of [...a.elements, ...b.elements]) {
    const o = todos.get(e.id);
    if (!o || e.version > o.version || (e.version === o.version && e.versionNonce < o.versionNonce)) todos.set(e.id, e);
  }
  const elements = [...todos.values()].filter((e) => !(fora[e.id] >= e.version)).sort((x, y) => (x.index < y.index ? -1 : x.index > y.index ? 1 : 0));
  return { elements, apagados: fora, appState: a.appState, files: { ...b.files, ...a.files } };
};

/* ---------- O desenho único da Lousa anterior ---------- */
// Até dezembro de 2026 havia um desenho só, no banco "lousa-especialista". Na primeira abertura ele vira o quadro
// "Meu desenho", junto com a biblioteca. O banco antigo não é apagado: se for preciso voltar a versão, ele está lá.
const lerAnterior = () => new Promise((ok, no) => {
  const r = indexedDB.open("lousa-especialista", 1);
  r.onupgradeneeded = () => r.transaction.abort(); // não existia: não cria um banco vazio
  r.onerror = () => (r.error?.name === "AbortError" ? ok({}) : no(r.error));
  r.onsuccess = () => {
    const db = r.result, t = db.transaction("dados", "readonly"), s = t.objectStore("dados"), d = s.get("desenho"), b = s.get("biblioteca");
    t.oncomplete = () => { db.close(); ok({ desenho: d.result, biblioteca: b.result }); };
    t.onerror = t.onabort = () => { db.close(); no(t.error); };
  };
});
const trazerAnterior = async () => {
  if (await lerGeral("anterior")) return;
  let { desenho, biblioteca } = await lerAnterior();
  try { // último traço de quem fechou a página antes de o banco gravar
    const e = JSON.parse(localStorage.getItem("lousa-especialista-emergencia"));
    if (e && e.gravadoEm > (desenho?.gravadoEm ?? 0)) desenho = { ...desenho, ...e };
  } catch { /* sem cópia de emergência */ }
  const elements = (desenho?.elements ?? []).filter((e) => !e.isDeleted), id = "desenho-anterior", em = desenho?.gravadoEm ?? Date.now();
  // Tudo numa gravação só: ou entra o desenho com a marca de feito, ou nada muda e a próxima abertura tenta de novo.
  await operar(["fichas", "cenas", "geral"], "readwrite", (fs, cs, g) => {
    if (elements.length) {
      cs.put({ elements, appState: desenho.appState ?? {}, files: desenho.files ?? {}, apagados: {} }, id);
      fs.put({ id, nome: "Meu desenho", criadoEm: em, atualizadoEm: em, lixeira: false }, id);
    }
    if (biblioteca?.length) g.put(biblioteca, "biblioteca");
    return g.put(true, "anterior");
  });
};

export const iniciar = async () => {
  await trazerAnterior();
  for (const f of await operar(["fichas"], "readonly", (s) => s.getAll())) fichas[f.id] = f;
  for (const id of Object.keys(fichas)) if (emergencia(id)) await abrir(id); // recupera o que ficou sem gravar, em qualquer quadro
  canal.onmessage = async ({ data: id }) => { // outra janela gravou
    const f = await operar(["fichas"], "readonly", (s) => s.get(id));
    if (f) fichas[id] = f; else delete fichas[id];
    avisar("lista");
    const cena = f && (await operar(["cenas"], "readonly", (s) => s.get(id)));
    if (cena) avisar("cena", id, cena);
  };
};
