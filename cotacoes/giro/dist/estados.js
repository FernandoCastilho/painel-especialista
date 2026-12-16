/* exported estados */
// Datas de referência, MM-DD. Confira transferências anuais, especialmente no Acre. ES: Nossa Senhora da Penha = Páscoa + 8 dias, tratada à parte.
// Base CC0-1.0 https://github.com/phsa7/feriados-municipais-br v0.6.0. GO: Lei estadual 20.756/2020, calendário das repartições, confirmar calendário bancário local.
// MT, PR, SC: sem datas fixas adicionais úteis identificadas. Calendários 2026: https://www.mtprev.mt.gov.br/documents/d/mt-prev/feriados2026 https://www.legislacao.pr.gov.br/legislacao/listarAtosAno.do?action=exibirImpressao&codAto=379324 https://leis.alesc.sc.gov.br/ato-normativo/53811/compilado
const estados={"AC": ["01-20", "01-23", "03-08", "06-15", "09-05", "11-17"], "AL": ["06-24", "06-29", "09-16"], "AM": ["09-05"], "AP": ["03-19", "05-15", "09-13"], "BA": ["07-02"], "CE": ["03-25"], "DF": ["11-30"], "ES": [], "GO": ["07-26", "10-24"], "MA": ["07-28"], "MG": ["04-21"], "MS": ["10-11"], "MT": [], "PA": ["08-15"], "PB": ["08-05"], "PE": ["03-06"], "PI": ["10-19"], "PR": [], "RJ": ["04-23"], "RN": ["10-03"], "RO": ["01-04"], "RR": ["10-05"], "RS": ["09-20"], "SC": [], "SE": ["07-08"], "SP": ["07-09"], "TO": ["08-15", "09-08", "10-05"]};
// AC 01-20 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AC 01-23 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AC 03-08 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AC 06-15 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AC 09-05 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AC 11-17 https://www.normasbrasil.com.br/norma/decreto-11610-2024-ac_471689.html
// AL 06-24 https://www.jfal.jus.br/noticias/6685/Portaria%20n.%20199-2025-feriados-2026.pdf
// AL 06-29 https://www.jfal.jus.br/noticias/6685/Portaria%20n.%20199-2025-feriados-2026.pdf
// AL 09-16 https://www.jfal.jus.br/noticias/6685/Portaria%20n.%20199-2025-feriados-2026.pdf
// AM 09-05 https://www.normasbrasil.com.br/norma/decreto-2016-am_316229.html
// AP 03-19 https://trf1.jus.br/sjap/conteudo/SEI_22055239_Portaria_SJAP_Diref_2.pdf
// AP 05-15 https://trf1.jus.br/sjap/conteudo/SEI_22055239_Portaria_SJAP_Diref_2.pdf
// AP 09-13 https://trf1.jus.br/sjap/conteudo/SEI_22055239_Portaria_SJAP_Diref_2.pdf
// BA 07-02 https://www.tjba.jus.br/primeiravice/wp-content/uploads/2018/02/constituicaoestadualbahia.pdf
// CE 03-25 https://portal.tjce.jus.br/uploads/2026/04/PORT-FERIADOS-E-PONTO-FACULTATIVO-2026-1776690769.pdf
// DF 11-30 https://www.agenciabrasilia.df.gov.br/w/definido-o-calendario-2026-de-feriados-e-pontos-facultativos-no-gdf
// MA 07-28 https://www.mpma.mp.br/28-de-julho-adesao-do-maranhao-a-independencia-do-brasil/
// MG 04-21 https://www8.tjmg.jus.br/institucional/at/pdf/pc17982026.pdf
// MS 10-11 https://agenciadenoticias.ms.gov.br/wp-content/uploads/2025/11/Lista-feriados.pdf
// PA 08-15 https://www.normasbrasil.com.br/norma/decreto-5122-2025-pa_488293.html
// PB 08-05 https://www.tjpb.jus.br/sites/default/files/legislacao/ATO_CONJUNTO_No_04_16102025.pdf
// PE 03-06 https://www.tre-pe.jus.br/institucional/feriados
// PI 10-19 https://www.tre-pi.jus.br/legislacao/portarias-normativas-tre-pi/portarias-2025/arquivos-2025/portaria-presidencia-tre-pi-no-479-2025
// RJ 04-23 https://www.normasbrasil.com.br/norma/lei-5645-2010-rj_158379.html
// RN 10-03 https://atos.tjrn.jus.br/files/original14120020240111659ff730308e7.pdf
// RO 01-04 https://rondonia.ro.gov.br/wp-content/uploads/2026/01/Decreto_N__31210_-1_260119_183002.pdf
// RR 10-05 https://sintse.tse.jus.br/documentos/2025/Jan/7/diario-da-justica-eletronico-tres-destaques/portaria-no-331-2024-dispoe-sobre-os-feriados-e-os-pontos-facultativos-do-exercicio-2025-no-ambito
// RS 09-20 https://www.trt4.jus.br/portais/documento-ato/1065334/Texto%20Compilado%20Portaria%208%20de%202025%20Calend%C3%A1rio%20Oficial.pdf
// SE 07-08 https://www.tre-se.jus.br/legislacao/compilada/portaria-conjunta/2024/portaria-conjunta-no-15-de-11-de-setembro-de-2024
// SP 07-09 https://www.al.sp.gov.br/repositorio/legislacao/lei/1997/compilacao-lei-9497-05.03.1997.html
// TO 08-15 https://trf1.jus.br/sjto/conteudo/impressos/1697-Portaria_SJTO_Diref_21993179.pdf
// TO 09-08 https://trf1.jus.br/sjto/conteudo/impressos/1697-Portaria_SJTO_Diref_21993179.pdf
// TO 10-05 https://trf1.jus.br/sjto/conteudo/impressos/1697-Portaria_SJTO_Diref_21993179.pdf
