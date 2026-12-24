/* global indexedDB */
// Gravação no navegador (IndexedDB), uma chave só. Leva as imagens junto.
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
