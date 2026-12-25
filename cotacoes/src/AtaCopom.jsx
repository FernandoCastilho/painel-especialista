import { useState } from 'react'
import Help from './Help.jsx'
import { ATA_COPOM as ata } from './ataCopom.js'
import './AtaCopom.css'

// Card do Panorama, abaixo do fluxo cambial: decisão da última ata do Copom,
// leitura executiva curta e análise completa ao tocar em "Ver análise".
// Dado editorial conferido na fonte oficial (ataCopom.js), com fonte e data na tela.
export default function AtaCopom() {
  const [aberta, setAberta] = useState(false)
  return (
    <section className="ata-card" aria-label="Ata do Copom">
      <header className="ata-topo">
        <div>
          <div className="ata-titulo">
            <h2>Ata do Copom</h2>
            <Help label="O que é: ata do Copom" wide>Documento oficial do Banco Central com a decisão de juros e a leitura do Comitê sobre inflação, atividade e próximos passos. Sai dias depois da reunião.</Help>
          </div>
          <p>{ata.reuniao}ª reunião · {ata.reuniaoDatas}</p>
        </div>
        <span className="ata-selo">divulgada em {ata.divulgadaEm}</span>
      </header>
      <div className="ata-decisao">
        <span>Decisão</span>
        <strong>{ata.decisao}</strong>
        <small>{ata.detalheDecisao} · próxima reunião {ata.proximaReuniao}</small>
      </div>
      <div className="ata-leitura">
        {ata.leitura.map((item) => (
          <div key={item.titulo}>
            <h3>{item.titulo}</h3>
            <p>{item.texto}</p>
          </div>
        ))}
      </div>
      <dl className="ata-projecoes">
        {ata.projecoes.map((item) => (
          <div key={item.rotulo}><dt>{item.rotulo}</dt><dd>{item.valor}</dd></div>
        ))}
      </dl>
      <button type="button" className="ata-botao" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        {aberta ? 'Fechar análise' : 'Ver análise'}
      </button>
      {aberta && (
        <div className="ata-analise">
          <h3>Análise executiva</h3>
          {ata.analise.map((item) => (
            <div key={item.titulo}>
              <h4>{item.titulo}</h4>
              <p>{item.texto}</p>
            </div>
          ))}
        </div>
      )}
      <p className="ata-fonte">{ata.fonte}.</p>
    </section>
  )
}

// Linha curta para a aba Cenários, junto do Focus: a decisão vigente e a próxima reunião.
export function AtaCopomLinha() {
  return (
    <p className="ata-linha">
      <strong>Ata do Copom:</strong> {ata.decisao} ({ata.reuniao}ª reunião, ata de {ata.divulgadaEm}) · próxima reunião {ata.proximaReuniao}. <span>Banco Central do Brasil.</span>
    </p>
  )
}
