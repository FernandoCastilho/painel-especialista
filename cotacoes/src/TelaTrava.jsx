// Tela de trava do painel ("Fredix está fora do ar").
// Estilos inline de propósito: a tela precisa existir mesmo que o CSS do app
// não carregue, e não depende de nenhum arquivo de estilo.
import { MENSAGEM_PADRAO_TRAVA } from './travaPainel.js'

const FUNDO = '#0a1428'
const CARTAO_FUNDO = '#0f1e3d'
const CARTAO_BORDA = '#2563eb'
const AMARELO = '#facc15'

export default function TelaTrava({ mensagem = MENSAGEM_PADRAO_TRAVA }) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: FUNDO,
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: CARTAO_FUNDO,
          border: `2px solid ${CARTAO_BORDA}`,
          borderRadius: '16px',
          padding: '48px 64px',
          textAlign: 'center',
          maxWidth: '720px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <svg width="96" height="96" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ display: 'block', margin: '0 auto 24px' }}>
          <path d="M12 3 22 20H2L12 3Z" stroke={AMARELO} strokeWidth="2" strokeLinejoin="round" />
          <line x1="12" y1="10" x2="12" y2="14.5" stroke={AMARELO} strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="17.5" r="1.2" fill={AMARELO} />
        </svg>
        <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '32px', lineHeight: 1.25 }}>{mensagem}</div>
      </div>
    </div>
  )
}
