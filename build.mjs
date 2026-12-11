// Monta o index.html a partir de src/ (sem dependências: só Node.js). Uso: node build.mjs [saida.html] [--teste]
import { readFileSync, writeFileSync } from 'node:fs';
const src = new URL('./src/', import.meta.url);
const ler = p => readFileSync(new URL(p, src), 'utf8');
let html = ler('pagina.html');
html = html.replace(/^@@css (.+?)@@\n/gm, (_, f) => ler('css/' + f));
const modulos = ler('modulos.txt').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
let js = modulos.map(m => ler('js/' + m)).join('');
// --teste: versão só para os testes de cálculo, que expõe as funções em window.__OG (nunca publicar)
if (process.argv.includes('--teste')) js += '\nwindow.__OG={addD,addM,diff,today,r2,saldoL,aberto,custoL,catL,feriasInfo,minCot,msgCotacao,esc,brl,num,normTxt,buscaGeral,chaveOk,chaveInfo,cfopEntrada,cstSped,totaisNota,ratear,vOprItem,problemasNota,geraSped,leiauteDe,unidSped,numBR,codItemDe,latin1,impfLinhas,impfPrever,impfFerias,impfData,chavesPix,quemRecebeu,pixSugestoes,lerDanfeTexto,chaveDeTexto,cstDanfe,notaForm,crc32,zipArquivos,xlsxPlanilha,xlsxSerial,nomeArqSeguro};\n';
html = html.replace('@@js@@\n', () => js);
const saida = process.argv.slice(2).find(a => !a.startsWith('--')) || 'index.html';
writeFileSync(saida, html);
console.log(`${saida}: ${modulos.length} módulos, ${html.length} caracteres`);
