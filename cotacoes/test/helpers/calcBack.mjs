import { createElement } from 'react'

// As calculadoras importam o ícone de voltar (CalcBack.jsx); nos testes de tela ele vira um componente vazio.
// DateBR troca o campo nativo; nos testes ele continua entregando e recebendo a data ISO.
function DateBR({ id, value = '', onChange, min, max, required, readOnly, disabled, name, ...aria }) {
  return createElement('input', {
    id, name, type: 'date', value, min, max, required, readOnly, disabled,
    ...aria,
    onChange: (event) => onChange?.(event?.target?.value ?? event),
  })
}
export const withCalcBack = (req) => (name) => (
  name === './CalcBack.jsx' ? { __esModule: true, default: () => null }
    : name === './DateBR.jsx' ? { __esModule: true, default: DateBR }
      : req(name)
)
