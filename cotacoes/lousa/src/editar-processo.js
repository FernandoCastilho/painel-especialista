/* global document */
export function editarCampos(valores, salvar) {
  const modal = document.createElement("dialog");
  modal.id = "processoEditar";
  modal.setAttribute("aria-labelledby", "nomeEditorProcesso");
  modal.innerHTML = `<form>
    <h2 id="nomeEditorProcesso">Editar etapa</h2>
    <label>Título<input name="titulo" required></label>
    <label>Detalhe curto<input name="detalhe" maxlength="90" placeholder="O que acontece aqui?"></label>
    <label>Texto do selo<input name="seloLivre" maxlength="40" placeholder="Por exemplo, Em análise"></label>
    <footer><button type="button">Cancelar</button><button type="submit">Salvar</button></footer>
  </form>`;
  const form = modal.querySelector("form");
  for (const input of form.querySelectorAll("input")) input.value = valores[input.name] ?? "";
  form.querySelector("button").onclick = () => modal.close();
  form.onsubmit = ev => {
    ev.preventDefault();
    const ler = nome => form.elements[nome].value.trim();
    if (!ler("titulo")) return form.elements.titulo.focus();
    salvar({ titulo: ler("titulo"), detalhe: ler("detalhe"), seloLivre: ler("seloLivre") });
    modal.close();
  };
  modal.onkeydown = ev => ev.stopPropagation();
  modal.onclose = () => modal.remove();
  document.body.append(modal);
  modal.showModal();
  form.elements.titulo.select();
}
