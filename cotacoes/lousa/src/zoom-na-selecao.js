/* global addEventListener, cancelAnimationFrame, clearTimeout, performance, requestAnimationFrame, setTimeout, window */
// Zoom com item selecionado: a seleção vai para o centro da tela. O editor chama `zoomNaSelecao` em todo zoom feito
// pela pessoa (botões, teclado, roda e pinça). Sem seleção, devolve nada e o zoom segue como sempre foi.
{
  const api = () => window.lousaAPI;
  let espera = 0, quadro = 0;

  // Centro da caixa que envolve os itens, já contando giro e o traçado de linhas e setas.
  const centro = (ids) => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const e of api()?.getSceneElements() ?? []) {
      if (!ids[e.id]) continue;
      const px = e.points?.map((p) => p[0]) ?? [0, e.width], py = e.points?.map((p) => p[1]) ?? [0, e.height];
      const a = [Math.min(...px), Math.max(...px)], b = [Math.min(...py), Math.max(...py)];
      const cx = e.x + (a[0] + a[1]) / 2, cy = e.y + (b[0] + b[1]) / 2, c = Math.abs(Math.cos(e.angle)), s = Math.abs(Math.sin(e.angle));
      const mw = ((a[1] - a[0]) * c + (b[1] - b[0]) * s) / 2, mh = ((a[1] - a[0]) * s + (b[1] - b[0]) * c) / 2;
      x1 = Math.min(x1, cx - mw); x2 = Math.max(x2, cx + mw); y1 = Math.min(y1, cy - mh); y2 = Math.max(y2, cy + mh);
    }
    return x1 <= x2 ? { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } : null;
  };
  const parar = () => { clearTimeout(espera); cancelAnimationFrame(quadro); };

  // Na roda e na pinça o item vai chegando aos poucos; quando a mão para, ele termina de centralizar.
  const terminar = () => {
    const s = api().getAppState(), c = centro(s.selectedElementIds);
    if (!c) return;
    const z = s.zoom.value, de = [s.scrollX, s.scrollY], ate = [s.width / 2 / z - c.x, s.height / 2 / z - c.y], t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 160)), f = 1 - (1 - k) ** 3;
      api().updateScene({ appState: { scrollX: de[0] + (ate[0] - de[0]) * f, scrollY: de[1] + (ate[1] - de[1]) * f }, captureUpdate: "NEVER" });
      if (k < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
  };

  window.zoomNaSelecao = ({ viewportX, viewportY, nextZoom }, s) => {
    const c = centro(s.selectedElementIds);
    if (!c) return null;
    parar();
    const mx = s.width / 2, my = s.height / 2, z = s.zoom.value;
    const direto = Math.abs(viewportX - s.offsetLeft - mx) < 1 && Math.abs(viewportY - s.offsetTop - my) < 1;
    const f = direto ? 1 : 0.35, px = (c.x + s.scrollX) * z, py = (c.y + s.scrollY) * z;
    if (!direto) espera = setTimeout(terminar, 140);
    return { scrollX: (px + (mx - px) * f) / nextZoom - c.x, scrollY: (py + (my - py) * f) / nextZoom - c.y };
  };
  addEventListener("pointerdown", parar, true);
  addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) parar(); }, { capture: true, passive: true });
}
