/* global indexedDB, BroadcastChannel, localStorage, console */
// Gravação no navegador (IndexedDB): uma chave para o desenho, com as imagens, e outra para a biblioteca.
const abrir = () =>
  new Promise((ok, erro) => {
    const r = indexedDB.open("lousa-especialista", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("dados");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });

let bd;
const operar = async (modo, fazer) => {
  const db = await (bd ??= abrir().catch((e) => { bd = null; throw e; }));
  return new Promise((ok, erro) => {
    const t = db.transaction("dados", modo);
    const pedido = fazer(t.objectStore("dados"));
    t.oncomplete = () => ok(pedido.result);
    t.onerror = t.onabort = () => erro(t.error);
  });
};

export const ler = (chave) => operar("readonly", (s) => s.get(chave));
export const gravar = (chave, valor) => operar("readwrite", (s) => s.put(valor, chave));

// Cópia imediata do último instante, sem as imagens. Vale até a próxima gravação completa.
const EMERGENCIA = "lousa-especialista-emergencia";
export const guardarEmergencia = (d) => {
  try { if (d) localStorage.setItem(EMERGENCIA, JSON.stringify(d)); else localStorage.removeItem(EMERGENCIA); } catch (e) { console.warn(e); }
};
export const comEmergencia = (d) => {
  try {
    const e = JSON.parse(localStorage.getItem(EMERGENCIA));
    return e && e.gravadoEm > (d?.gravadoEm ?? 0) ? { ...d, ...e } : d;
  } catch { return d; }
};

// Duas janelas abertas: quem grava avisa a outra.
const canal = new BroadcastChannel("lousa-especialista");
export const avisarJanelas = () => canal.postMessage("gravou");
export const ouvirJanelas = (fazer) => { canal.addEventListener("message", fazer); return () => canal.removeEventListener("message", fazer); };
