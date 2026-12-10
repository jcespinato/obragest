// ================= LEITURA DA NOTA SEM INTELIGÊNCIA ARTIFICIAL (funciona no navegador, fora do Claude) =================
// XML → parseNFe (completo). PDF do DANFE → texto pelo pdf.js e lerDanfeTexto. Foto ou PDF escaneado → código de barras
// ou QR Code (chave de acesso) pelo leitor do navegador ou ZXing, e o texto pelo Tesseract (OCR), lido com lerDanfeTexto.
// Nenhum arquivo sai do navegador: as bibliotecas vêm de CDN público e rodam aqui.
const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
  OCR_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const moneyBR = s =>
  +String(s || '')
    .replace(/\./g, '')
    .replace(',', '.') || 0;
const RE_MONEY = /\d{1,3}(?:\.\d{3})*,\d{2}\b/;
// a chave de acesso: 44 números, quase sempre em grupos de 4; só vale com o dígito verificador certo
function chaveDeTexto(txt) {
  const t = String(txt || '');
  const q = t.match(/(?:chNFe=|[?&]p=)(\d{44})/i);
  if (q && chaveOk(q[1])) return q[1];
  for (const m of t.matchAll(/\d(?:[ .\-]?\d){43,60}/g)) {
    const d = soDig(m[0]);
    for (let i = 0; i + 44 <= d.length; i++) {
      const c = d.slice(i, i + 44);
      if (chaveInfo(c) && chaveOk(c)) return c;
    }
  }
  return '';
}
// CST da nota: "000" = origem 0 + CST 00; "0102" ou "102" = CSOSN do Simples
const CSOSN = ['101', '102', '103', '201', '202', '203', '300', '400', '500', '900'],
  CST_ICMS = ['00', '02', '10', '15', '20', '30', '40', '41', '50', '51', '53', '60', '61', '70', '90'];
function cstDanfe(s) {
  const d = soDig(s);
  if (d.length === 4) return { orig: d[0], cst: d.slice(1) };
  if (d.length === 3) {
    if (CSOSN.includes(d)) return { orig: '0', cst: d };
    if (CST_ICMS.includes(d.slice(1))) return { orig: d[0], cst: d.slice(1) };
    return { orig: '0', cst: d };
  }
  if (d.length === 2) return { orig: '0', cst: d };
  return { orig: '0', cst: '' };
}
// valor logo depois do rótulo (ex.: "VALOR TOTAL DA NOTA 1.234,56")
const valorRotulo = (t, re) => {
  const m = t.match(new RegExp('(?:' + re.source + ')\\s*[:R$\\s]*(' + RE_MONEY.source + ')', 'i'));
  return m ? moneyBR(m[1]) : 0;
};
const dataBR = s => {
  const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
// cabeçalhos e rodapés que aparecem antes de um item (tabela, fim da página anterior, outra página): o texto do item começa depois do último
const RE_CORTE =
  /(DADOS DOS? PRODUTOS?\s*\/?\s*(?:SERVI[ÇC]OS?)?|AL[ÍI]Q(?:UOTAS?)?\.?\s*(?:%|IPI|ICMS)?|V(?:ALOR)?\.?\s*(?:DO\s+)?IPI|V(?:ALOR)?\.?\s*TOTAL|VALOR DOS TRIBUTOS|O\/CSOSN|CSOSN|\bCST\b|RESERVADO AO FISCO|DADOS ADICIONAIS|FOLHA\s+\d+\s*\/\s*\d+|P[ÁA]GINA\s+\d+\s+DE\s+\d+)\.?/gi;
const RE_NUM = /^-?\d[\d.]*(?:,\d+)?%?$/;
const numTok = x => RE_NUM.test(x) || x === '-';
// separa código e descrição do texto que vem antes do NCM; "Lote:… Val:…" de alguns fornecedores fica fora da descrição
function codDesc(pre, codigoNoFim) {
  const hd = [...pre.matchAll(RE_CORTE)].pop();
  if (hd) pre = pre.slice(hd.index + hd[0].length);
  let cols = pre
    .split(/[\t\n]/)
    .map(x => x.trim())
    .filter(Boolean);
  // sobra de números da linha anterior (com vírgula ou %): fora; um número inteiro sozinho pode ser o código do produto
  while (cols.length && cols[0].split(' ').every(x => numTok(x) && /[,%-]/.test(x))) cols.shift();
  let codigo = '';
  if (codigoNoFim && cols.length > 1 && /^[\w.\-/]{1,20}$/.test(cols[cols.length - 1]) && /\d/.test(cols[cols.length - 1]))
    codigo = cols.pop();
  else if (cols.length > 1 && !/\s/.test(cols[0])) codigo = cols.shift();
  else if (cols.length) {
    const tk = cols[0].split(' ');
    if (tk.length > 1 && /\d/.test(tk[0]) && tk[0].length <= 20) {
      codigo = tk.shift();
      cols[0] = tk.join(' ');
    }
  }
  const descricao = cols
    .join(' ')
    .replace(/\s+(Lote|Lt\.?|Fab|Val)\s*:.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { codigo: codigo.slice(0, 60), descricao };
}
// quantidade, valor unitário e total: acha o total que fecha com quantidade × unitário (alguns DANFEs têm a coluna desconto no meio)
function valoresItem(nums) {
  const v = nums.map(moneyBR);
  if (v.length < 2) return null;
  const q = v[0],
    vu = v[1],
    pr = q * vu,
    tol = Math.max(0.02, pr * 0.0005);
  for (let k = 2; k < v.length; k++) {
    if (Math.abs(v[k] - pr) <= tol) return { qtd: q, vUnit: vu, total: v[k], desc: 0 };
    if (k >= 3 && v[k - 1] > 0 && Math.abs(v[k] + v[k - 1] - pr) <= tol)
      return { qtd: q, vUnit: vu, total: r2(v[k] + v[k - 1]), desc: v[k - 1] };
  }
  return { qtd: q, vUnit: vu, total: r2(pr), desc: 0, conferir: 1 };
}
// lê o texto de um DANFE (NF-e) e devolve o mesmo formato da leitura do XML; o que não achar fica vazio para a pessoa preencher
function lerDanfeTexto(txt) {
  // as colunas do PDF chegam separadas por tabulação (um trecho por coluna) e as linhas por quebra; a foto lida chega com espaços e quebras
  const t = String(txt || '')
    .replace(/ /g, ' ')
    .replace(/\r/g, '')
    .replace(/ +/g, ' ')
    .replace(/ ?\t ?/g, '\t')
    .replace(/\t+/g, '\t');
  const T = t.replace(/\s+/g, ' ');
  const chave = chaveDeTexto(T),
    ci = chave ? chaveInfo(chave) : null;
  // emitente: o canhoto diz "RECEBEMOS DE <EMITENTE> OS PRODUTOS"
  const rec = T.match(/RECEBEMOS DE\s+(.+?)\s+OS (?:PRODUTOS|SERVI)/i);
  const iDest = T.search(/DESTINAT[ÁA]R/i),
    emitT = iDest > 0 ? T.slice(0, iDest) : T;
  const cnpjs = [...emitT.matchAll(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g)].map(m => soDig(m[0])).filter(docOk);
  const cnpj = ci ? ci.cnpj : cnpjs[0] || '';
  const nfM = T.match(/N[º°o.]?\s*:?\s*(\d{3}\.\d{3}\.\d{3}|\d{1,9})\s+S[ÉE]RIE\s*:?\s*(\d{1,3})/i);
  const emis = T.match(/DATA\s+D[AE]\s+EMISS[ÃA]O\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i) || T.match(/EMISS[ÃA]O\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i);
  const ent = T.match(/DATA\s+D[AE]\s+(?:SA[ÍI]DA|ENTRADA)[^0-9]{0,20}(\d{2}\/\d{2}\/\d{4})/i);
  // inscrição estadual do emitente: o primeiro número com cara de IE depois do rótulo, antes do destinatário
  let ie = '';
  const iIe = emitT.search(/INSCRI[ÇC][ÃA]O ESTADUAL/i);
  if (iIe >= 0)
    for (const m of emitT.slice(iIe).matchAll(/\b\d[\d.\-/]{6,17}\d\b/g)) {
      const d = soDig(m[0]);
      if (
        /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(m[0]) ||
        /^\d{2}\.?\d{3}-\d{3}$/.test(m[0]) ||
        d.length < 8 ||
        d.length > 14 ||
        d === cnpj
      )
        continue;
      if (/\d{2}\/\d{2}\/\d{4}/.test(m[0]) || d.length === 15) continue;
      ie = d;
      break;
    }
  // itens: a parte dos produtos vai do primeiro cabeçalho até o fim (as outras páginas repetem o cabeçalho e continuam a lista)
  const ini = t.search(/DADOS DOS? PRODUTOS?|DESCRI[ÇC][ÃA]O DOS? PRODUTOS?/i);
  const P = t.slice(ini >= 0 ? ini : 0);
  const itens = [];
  // 1) tabela: NCM, CST e CFOP (em qualquer ordem entre os dois), unidade e os números da linha
  const RE_IT = /(\d{8})\s+(\d{2,4})\s+(\d{2,4})\s+([A-Za-zÀ-ú]{1,6}\d{0,2})((?:[ \t]+-?\d[\d.]*(?:,\d+)?%?){2,12})/g;
  let ult = 0;
  for (const m of P.matchAll(RE_IT)) {
    let [, ncm, a, b, un, ns] = m;
    const cfopEh = x => x.length === 4 && /^[1-7]\d{3}$/.test(x);
    if (!cfopEh(b) && !cfopEh(a)) continue;
    let cst = a,
      cfop = b;
    if (!cfopEh(b) || (cfopEh(a) && a[0] !== '0' && b[0] === '0')) [cst, cfop] = [b, a];
    const cd = codDesc(P.slice(ult, m.index));
    ult = m.index + m[0].length;
    const val = valoresItem(ns.trim().split(/[ \t]+/));
    if (!cd.descricao || !val) continue;
    const c = cstDanfe(cst);
    itens.push({ ...cd, ncm, cst: c.cst, orig: c.orig, cfop, unid: un.toUpperCase(), ...val });
  }
  // 2) rotulado (cada dado com o nome na frente): "NCM: …", "CST: …", "CFOP: 5.656"
  const RE_NCM = /NCM\s*:\s*(\d{8})/gi,
    blocos = [...P.matchAll(RE_NCM)];
  let antes = blocos.length ? P.slice(0, blocos[0].index) : '';
  blocos.forEach((m, k) => {
    const fim = k + 1 < blocos.length ? blocos[k + 1].index : P.length,
      w = P.slice(m.index + m[0].length, fim);
    const cst = (w.match(/CST\s*:\s*(\d{2,4})/i) || [])[1] || '',
      cf = w.match(/CFOP\s*:\s*(\d)\.?(\d{3})/i);
    // os valores ficam entre o NCM e os impostos; tira os pares "NOME: valor" (CST, CFOP…)
    const corte = w.search(/\b(ICMS|IBS|CBS|IPI|cClassTrib|IS|BC|PIS|COFINS)\b\s*[:\/]/i);
    const vt = (corte >= 0 ? w.slice(0, corte) : w).replace(/\b[A-Za-zÀ-ú]+\s*:\s*[\d.,]*/g, ' ');
    const tk = vt.split(/\s+/).filter(Boolean);
    const un = tk.find(x => /^[A-Za-zÀ-ú]{1,6}\d{0,2}$/.test(x)) || 'UN',
      ns = tk.filter(x => RE_NUM.test(x));
    // descrição e código: o texto antes do NCM, depois dos impostos do item anterior
    const cd = codDesc(antes.replace(/^[\s\S]*(?:\b[A-Za-zÀ-ú]+\s*:\s*[\d.,]*[ \t/]*)+\n?/, ''), true);
    // o que sobra depois dos impostos deste bloco é a descrição do próximo
    const lbl = [...w.matchAll(/\b[A-Za-zÀ-ú]+\s*:[ \t]*[\d.,]*/g)].pop();
    antes = lbl ? w.slice(lbl.index + lbl[0].length) : '';
    const val = valoresItem(ns);
    if (!cd.descricao || !val || !cf) return;
    const c = cstDanfe(cst);
    itens.push({ ...cd, ncm: m[1], cst: c.cst, orig: c.orig, cfop: cf[1] + cf[2], unid: un.toUpperCase(), ...val });
  });
  // parcelas da fatura: "001 10/01/2027 R$ 1.000,00" (ano com 2 ou 4 números)
  const iFat = T.search(/FATURA|DUPLICATA|PARCELAS/i);
  const dups =
    iFat < 0
      ? []
      : [
          ...T.slice(iFat, iFat + 700).matchAll(
            /(?:\b\d{1,10}\s+)?(\d{2}\/\d{2}\/(?:\d{4}|\d{2}))\s+(?:\d{1,10}\s+)?(?:R\$\s*)?(\d[\d.]*,\d{2})\b/g
          )
        ].map(m => ({
          venc: dataBR(m[1].replace(/\/(\d{2})$/, '/20$1')),
          valor: moneyBR(m[2])
        }));
  // totais: nem sempre o valor vem logo depois do rótulo (a linha de rótulos e a de valores ficam separadas);
  // o total só é aceito se fechar com os itens lidos
  const cand = [];
  for (const re of [/VALOR TOTAL\s*:\s*R\$\s*(\d[\d.]*,\d{2})/gi, /TOTAL DA NOTA\s*:\s*(?:R\$\s*)?(\d[\d.]*,\d{2})/gi])
    for (const m of T.matchAll(re)) cand.push(moneyBR(m[1]));
  for (const m of T.matchAll(/VALOR TOTAL DA NOTA|V\.\s*TOTAL DA NOTA|VALOR A PAGAR/gi))
    for (const n of T.slice(m.index, m.index + 400).matchAll(/\d[\d.]*,\d{2}\b/g)) cand.push(moneyBR(n[0]));
  const frete = valorRotulo(T, /VALOR DO FRETE/),
    seg = valorRotulo(T, /VALOR DO SEGURO/),
    outro = valorRotulo(T, /OUTRAS DESPESAS(?: ACESS[ÓO]RIAS)?/);
  const base = r2(sum(itens, i => i.total) - sum(itens, i => i.desc || 0));
  let vNF = 0,
    adic = { vFrete: 0, vSeg: 0, vOutro: 0 };
  if (itens.length)
    for (const ex of [
      { vFrete: frete, vSeg: seg, vOutro: outro },
      { vFrete: frete, vSeg: 0, vOutro: 0 },
      { vFrete: 0, vSeg: 0, vOutro: 0 }
    ]) {
      const tot = r2(base + ex.vFrete + ex.vSeg + ex.vOutro);
      if (cand.some(c => Math.abs(c - tot) < 0.02)) {
        vNF = tot;
        adic = ex;
        break;
      }
    }
  const lido = cand.length ? cand[0] : 0;
  return {
    fornecedor: rec ? rec[1].replace(/\s+/g, ' ').trim().slice(0, 120) : '',
    cnpj,
    ie,
    uf: ci ? ci.uf : '',
    nf: ci ? ci.nf : nfM ? String(+soDig(nfM[1])) : '',
    serie: ci ? ci.serie : nfM ? String(+nfM[2]) : '',
    chave,
    modelo: ci && ['55', '65'].includes(ci.modelo) ? ci.modelo : '',
    data: emis ? dataBR(emis[1]) : '',
    dtEnt: ent ? dataBR(ent[1]) : '',
    vNF,
    vNFLido: vNF ? 0 : lido,
    ...adic,
    itens,
    conferir: itens.filter(i => i.conferir).length,
    dups: dups.filter(d => d.venc && d.valor > 0)
  };
}

// ----- código de barras / QR Code da imagem: o leitor do navegador (Chrome no Android, Mac) ou o ZXing -----
async function codigoDaImagem(img) {
  const achou = txt => chaveDeTexto(txt);
  if (typeof BarcodeDetector !== 'undefined') {
    try {
      const bd = new BarcodeDetector({ formats: ['code_128', 'qr_code', 'itf', 'pdf417'] });
      for (const b of await bd.detect(img)) {
        const c = achou(b.rawValue);
        if (c) return c;
      }
    } catch (e) {}
  }
  try {
    await lib(ZXING_URL);
    const Z = window.ZXing,
      h = new Map();
    h.set(Z.DecodeHintType.TRY_HARDER, true);
    h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.ITF]);
    const cv = img instanceof HTMLCanvasElement ? img : paraCanvas(img);
    const r = new Z.MultiFormatReader();
    r.setHints(h);
    const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)));
    return achou(r.decode(bmp).getText());
  } catch (e) {
    return '';
  }
}
function paraCanvas(img, maxL = 2400) {
  const w = img.naturalWidth || img.width,
    h = img.naturalHeight || img.height,
    k = Math.min(1, maxL / Math.max(w, h));
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
const imagemDe = f =>
  new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('Não consegui abrir a imagem.'));
    im.src = URL.createObjectURL(f);
  });
// ----- texto da imagem (OCR) pelo Tesseract, em português -----
async function textoDaImagem(cv, st) {
  await lib(OCR_URL);
  const w = await Tesseract.createWorker('por', 1, {
    logger: m => m && m.status === 'recognizing text' && st('Lendo o texto da imagem… ' + Math.round((m.progress || 0) * 100) + '%')
  });
  try {
    const r = await w.recognize(cv);
    return (r && r.data && r.data.text) || '';
  } finally {
    w.terminate();
  }
}

// lê a nota do arquivo escolhido: devolve o que achou e um resumo do que faltou (nunca usa inteligência artificial)
async function lerNotaLocal(f, st) {
  const nome = f.name.toLowerCase();
  let texto = '',
    cv = null,
    origem = 'pdf';
  if (nome.endsWith('.pdf') || f.type === 'application/pdf') {
    st('Abrindo o PDF…');
    try {
      await lib(PDF_URL);
      await lib(PDFW_URL);
    } catch (e) {
      throw new Error('Não consegui abrir o leitor de PDF (sem internet?). Envie o XML ou preencha à mão.');
    }
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise;
    for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
      const pg = await pdf.getPage(i);
      const tc = await pg.getTextContent();
      // cada trecho de texto do PDF vira uma coluna (tabulação) e as quebras de linha ficam: separa código, descrição e itens
      texto += tc.items.map(t => t.str + (t.hasEOL ? '\n' : '\t')).join('') + '\n';
    }
    if (texto.replace(/\s/g, '').length < 200) {
      // PDF escaneado: vira imagem
      const pg = await pdf.getPage(1),
        vp = pg.getViewport({ scale: 2.5 });
      cv = document.createElement('canvas');
      cv.width = vp.width;
      cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      texto = '';
      origem = 'foto';
    }
  } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|bmp)$/.test(nome)) {
    st('Abrindo a foto…');
    cv = paraCanvas(await imagemDe(f));
    origem = 'foto';
  } else throw new Error('Formato não reconhecido. Use o XML, o PDF ou uma foto (JPG/PNG) da nota.');
  let chave = '',
    aviso = [];
  if (cv) {
    st('Procurando o código de barras da chave de acesso…');
    chave = await codigoDaImagem(cv);
    st('Lendo o texto da foto… na primeira vez pode levar até um minuto.');
    try {
      texto = await textoDaImagem(cv, st);
    } catch (e) {
      aviso.push('não consegui ler o texto da foto (sem internet para o leitor de texto?)');
    }
  }
  const r = lerDanfeTexto(texto);
  if (chave && chave !== r.chave) {
    const ci = chaveInfo(chave);
    Object.assign(r, {
      chave,
      cnpj: ci.cnpj,
      uf: ci.uf,
      nf: ci.nf,
      serie: ci.serie,
      modelo: ['55', '65'].includes(ci.modelo) ? ci.modelo : r.modelo
    });
  }
  const f0 = r.cnpj && fornPorCnpj(r.cnpj);
  if (f0 && !r.fornecedor) r.fornecedor = f0.nome;
  if (!r.chave) aviso.push('não achei a chave de acesso');
  if (!r.itens.length) aviso.push('não achei os itens (digite ou cole da planilha)');
  if (r.itens.length && !r.vNF && r.vNFLido)
    aviso.push(
      `o total da nota no PDF (${brl(r.vNFLido)}) não fecha com os itens lidos (${brl(sum(r.itens, i => i.total - (i.desc || 0)))}): confira frete, descontos, IPI e ICMS ST`
    );
  if (r.conferir) aviso.push(`${r.conferir} item(ns) em que quantidade × valor não fecha com o total: confira`);
  // o total só serve de conferência quando fecha com os itens lidos (lerDanfeTexto já confere); assim nunca trava o salvar por erro de leitura
  if (!r.itens.length) r.vNF = 0;
  r.origem = origem;
  r.obsLeitura =
    (origem === 'foto' ? 'Leitura da foto feita no próprio navegador: ' : 'Leitura do PDF feita no próprio navegador: ') +
    (r.itens.length ? `${r.itens.length} item(ns)` + (r.vNF ? `, total ${brl(r.vNF)} conferido com a nota` : '') : 'sem itens') +
    (r.chave ? ', chave de acesso encontrada' : '') +
    (aviso.length ? '. Atenção: ' + aviso.join('; ') + '.' : '.') +
    ' Confira tudo antes de salvar. O XML da nota é sempre a forma mais completa.';
  return r;
}
