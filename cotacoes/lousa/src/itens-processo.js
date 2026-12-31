export const papel = e => e?.customData?.processo;

export const SELOS = {
  digital: { nome: "Digital", dica: "robô ou sistema executa", n: 1, cor: "#1f8a4c", letra: "#ffffff", fundo: "#e4f5eaff", borda: "#1f8a4cff" },
  assistida: { nome: "Assistida", dica: "manual, com apoio do sistema", n: 2, cor: "#f2b705", letra: "#1b2540", fundo: "#fff5d1ff", borda: "#b98900ff" },
  onerosa: { nome: "Onerosa", dica: "manual, com digitação ou conferência", n: 3, cor: "#d9480f", letra: "#ffffff", fundo: "#fde6dbff", borda: "#d9480fff" },
  cliente: { nome: "Cliente participa", cor: "#0131ff", letra: "#ffffff" },
  gargalo: { nome: "Gargalo manual", cor: "#12151f" },
};

// Na cópia de um processo inteiro os ids mudam e a chave continua sendo a da etapa.
export const etapaDoCartao = (cartao, etapas) =>
  etapas.find(e => e.id === papel(cartao).etapa && e.frameId === cartao.frameId) ??
  etapas.find(e => e.frameId === cartao.frameId && papel(e)?.chave === papel(cartao).chave);
