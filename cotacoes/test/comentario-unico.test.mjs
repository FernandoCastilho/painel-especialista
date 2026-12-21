import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module'; const { normalizarCorpo } = createRequire(import.meta.url)('../scripts/comentario-unico.cjs');
test('execu',()=>{assert.equal(normalizarCorpo('a\nExecu:1'),normalizarCorpo('a\nExecu:2'));});
