// Confere se o JavaScript do index.html não tem erro de sintaxe. Uso: node testes/sintaxe.mjs index.html
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const html = readFileSync(process.argv[2] || 'index.html', 'utf8');
const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
const arq = join(mkdtempSync(join(tmpdir(), 'og-')), 'app.js');
writeFileSync(arq, js);
execFileSync(process.execPath, ['--check', arq], { stdio: 'inherit' });
console.log('Sintaxe ok');
