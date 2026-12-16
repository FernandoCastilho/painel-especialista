import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Processos independentes para as suítes que usam scripts clássicos do navegador.
for (const arquivo of ['run', 'paridade', 'envio']) {
  test('Capital de Giro integrado · ' + arquivo, () => {
    const caminho = fileURLToPath(new URL('../giro/tests/' + arquivo + '.cjs', import.meta.url))
    execFileSync(process.execPath, [caminho], { stdio: 'inherit' })
  })
}
