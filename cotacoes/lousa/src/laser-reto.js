/* global addEventListener, document, setTimeout, window */
// Laser com linhas retas: Shift faz um traço na horizontal ou na vertical; Control (ou Cmd) faz um retângulo.
// Com os dois, um quadrado. O editor chama `laserReto.mover` a cada movimento do laser. Tudo some sozinho, como o laser.
{
  const NS = "http://www.w3.org/2000/svg", SOME = 1000;
  const api = () => window.lousaAPI;
  let ultimo = null, ancora = null, traco = null, folha = null;

  const tela = () => {
    const casa = document.querySelector(".lousa");
    if (folha?.parentNode !== casa) {
      folha = document.createElementNS(NS, "svg");
      folha.id = "laserReto"; folha.setAttribute("aria-hidden", "true");
      folha.style.cssText = "position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:3";
      casa.append(folha);
    }
    return folha;
  };
  const soltar = () => {
    if (traco) {
      const t = traco;
      t.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: SOME, fill: "forwards" });
      setTimeout(() => t.remove(), SOME);
    }
    traco = ancora = null;
  };
  const desenhar = (ate, linha, caixa) => {
    const s = api().getAppState(), X = (x) => (x + s.scrollX) * s.zoom.value, Y = (y) => (y + s.scrollY) * s.zoom.value;
    let dx = ate.x - ancora.x, dy = ate.y - ancora.y;
    if (linha && caixa) { const l = Math.max(Math.abs(dx), Math.abs(dy)); dx = l * (Math.sign(dx) || 1); dy = l * (Math.sign(dy) || 1); }
    else if (linha) Math.abs(dx) >= Math.abs(dy) ? (dy = 0) : (dx = 0);
    const x1 = X(ancora.x), y1 = Y(ancora.y), x2 = X(ancora.x + dx), y2 = Y(ancora.y + dy);
    if (!traco) {
      traco = document.createElementNS(NS, "path");
      for (const [k, v] of Object.entries({ fill: "none", stroke: "red", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "miter" })) traco.setAttribute(k, v);
      tela().append(traco);
    }
    traco.setAttribute("d", caixa ? `M${x1} ${y1}H${x2}V${y2}H${x1}Z` : `M${x1} ${y1}L${x2} ${y2}`);
  };

  window.laserReto = {
    // Devolve true quando desenhou reto e o laser comum deve ficar parado.
    mover(ev, ponto, trilhas) {
      const linha = ev.shiftKey, caixa = ev.ctrlKey || ev.metaKey;
      if (!linha && !caixa) {
        const vinha = !!ancora;
        if (vinha) { soltar(); trilhas.endPath(); trilhas.startPath(ponto.x, ponto.y); }
        ultimo = { x: ponto.x, y: ponto.y };
        return vinha;
      }
      ancora ??= ultimo ?? { x: ponto.x, y: ponto.y };
      desenhar(ponto, linha, caixa);
      return true;
    },
  };

  const noLaser = () => api()?.getAppState().activeTool.type === "laser";
  addEventListener("pointerdown", (ev) => {
    soltar(); ultimo = null;
    if (!noLaser() || !ev.target.closest?.("canvas")) return;
    const s = api().getAppState(), z = s.zoom.value;
    ultimo = { x: (ev.clientX - s.offsetLeft) / z - s.scrollX, y: (ev.clientY - s.offsetTop) / z - s.scrollY };
  }, true);
  for (const t of ["pointerup", "pointercancel", "blur"]) addEventListener(t, soltar, true);
  // No Mac, Control com clique vale como botão direito: com o laser na mão, o menu não abre.
  addEventListener("contextmenu", (ev) => {
    if (ev.ctrlKey && noLaser() && ev.target.closest?.(".lousa")) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
}
