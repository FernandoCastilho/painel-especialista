// Catálogo único: rótulos curtos do terminal e rotas ocultas são intencionais.
export const APP_SECTIONS = [
  { id: 'resumo', label: 'Mercado hoje', terminalLabel: 'Mercado', compactLabel: 'Merc.', icon: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M14.5 9.5c-.4-1-1.3-1.5-2.5-1.5-1.4 0-2.5.7-2.5 1.8 0 2.4 5 1.2 5 3.6 0 1.1-1.1 1.8-2.5 1.8-1.3 0-2.2-.6-2.6-1.6', 'M12 6.5V8M12 16v1.5'] },
  { id: 'juros', label: 'Juros', icon: ['M5 20V11', 'M12 20V5', 'M19 20v-6'] },
  { id: 'cenarios', label: 'Cenários', compactLabel: 'Cen.', icon: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'] },
  { id: 'noticias', label: 'Notícias', icon: ['M6 3h9l4 4v14H6z', 'M14 3v5h5', 'M9 12h6M9 16h6'] },
  { id: 'bndes', label: 'BNDES', icon: ['M4 20h16', 'M6 20V10l6-5 6 5v10', 'M10 20v-5h4v5'] },
  { id: 'setores', label: 'Setores', icon: ['M3 20h18', 'M5 20V9l5 3V8l5 3V5l4 2v13'] },
  { id: 'bancos', label: 'Bancos', icon: ['M3 9l9-6 9 6H3z', 'M5 10v9M10 10v9M14 10v9M19 10v9', 'M3 21h18'] },
  { id: 'feriados', label: 'Feriados', icon: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4M16 3v4'] },
  { id: 'aprender', label: 'Aprender', icon: ['M3 9l9-5 9 5-9 5-9-5z', 'M7 11.5V16c0 1.2 2.2 2.5 5 2.5s5-1.3 5-2.5v-4.5', 'M21 9v6'] },
  { id: 'calculadora', label: 'Calculadoras', compactLabel: 'Calc.', icon: ['M6 3h12v18H6z', 'M9 7h6', 'M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01M9 18h.01M12 18h.01M15 18h.01'] },
  { id: 'podcast', label: 'Podcast', icon: ['M5 13v-2a7 7 0 0114 0v2', 'M5 12H3v7h4v-7H5z', 'M19 12h2v7h-4v-7h2z'] },
  { id: 'rpn', label: 'Calculadora RPN', mobileLabel: 'RPN', icon: ['M4 5h16v14H4z', 'M7 9h10', 'M7 14h3m-1.5-1.5v3M14 14h3'] },
  { id: 'novidades', label: 'Novidades da semana', icon: ['M4 6h16v15H4z', 'M4 10h16', 'M8 3v5m8-5v5', 'M8 14h8m-8 3h5'] },
  { id: 'apresentar', label: 'Apresentar', oculto: true, icon: ['M3 5h18v12H3z', 'M8 21h8', 'M12 17v4', 'M8 12l3-3 2 2 3-4'] }, // monta uma apresentação clara com os blocos do painel; fora do menu desde 18/11/2026 (pedido do Fernando), segue aberta pelo endereço #apresentar
  { id: 'config', label: 'Configurações', terminalLabel: 'Config', oculto: true, icon: ['M12 9a3 3 0 100 6 3 3 0 000-6z', 'M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z'] },
  { id: 'ma', label: 'M&A', icon: ['M3 5h7v6H3z', 'M14 13h7v6h-7z', 'M10 8h7v5', 'M14 10l3 3 3-3'] },
  { id: 'historias', label: 'Histórias', icon: ['M3 5c3-1 6 0 9 2v13c-3-2-6-3-9-2z', 'M21 5c-3-1-6 0-9 2v13c3-2 6-3 9-2z'] },
  { id: 'mapa', label: 'Mapa do site', icon: ['M12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z', 'M9.8 10.8L6.5 8M14.2 10.8L17.5 8M9.8 13.2L6.5 16M14.2 13.2L17.5 16', 'M3 5h4v4H3zM17 5h4v4h-4zM3 15h4v4H3zM17 15h4v4h-4z'] }, // mapa mental de todas as telas (27/11/2026)
  { id: 'lousa', label: 'Lousa Especialista', terminalLabel: 'Lousa', icon: ['M3 4h18v12H3z', 'M8 20l4-4 4 4', 'M7 12c2-5 4 2 6-2s3-1 4-2'] }, // quadro de desenho local, sem compartilhamento (23/12/2026)
]
