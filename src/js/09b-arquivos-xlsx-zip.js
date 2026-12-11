// ================= ARQUIVOS .ZIP E .XLSX SEM BIBLIOTECA EXTERNA =================
// Gerados no próprio navegador, sem carregar nada de fora (não dependem da internet nem do SheetJS).
// zipArquivos([{ nome, dados }]) → Blob .zip (arquivos guardados sem compressão; nomes em UTF-8).
// xlsxPlanilha([{ nome, colunas: [{ t, tipo, w }], linhas: [[...]] }]) → Blob .xlsx, com a primeira linha
// fixa e em negrito. Tipos de coluna: 'texto', 'data' ('AAAA-MM-DD'), 'moeda' e 'num'. Texto nunca vira fórmula.
const CRC_TAB = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TAB[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipArquivos(arqs) {
  const enc = new TextEncoder(),
    partes = [],
    central = [],
    agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1),
    dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  let pos = 0;
  for (const a of arqs) {
    const nome = enc.encode(a.nome),
      dados = typeof a.dados === 'string' ? enc.encode(a.dados) : new Uint8Array(a.dados),
      crc = crc32(dados);
    const cab = (tam, assinatura) => {
      const v = new DataView(new ArrayBuffer(tam));
      v.setUint32(0, assinatura, true);
      return v;
    };
    const lh = cab(30, 0x04034b50);
    [
      [4, 20],
      [6, 0x0800],
      [8, 0],
      [10, hora],
      [12, dia],
      [26, nome.length],
      [28, 0]
    ].forEach(([o, x]) => lh.setUint16(o, x, true));
    [
      [14, crc],
      [18, dados.length],
      [22, dados.length]
    ].forEach(([o, x]) => lh.setUint32(o, x, true));
    const ch = cab(46, 0x02014b50);
    [
      [4, 20],
      [6, 20],
      [8, 0x0800],
      [10, 0],
      [12, hora],
      [14, dia],
      [28, nome.length],
      [30, 0],
      [32, 0],
      [34, 0],
      [36, 0]
    ].forEach(([o, x]) => ch.setUint16(o, x, true));
    [
      [16, crc],
      [20, dados.length],
      [24, dados.length],
      [38, 0],
      [42, pos]
    ].forEach(([o, x]) => ch.setUint32(o, x, true));
    partes.push(lh, nome, dados);
    central.push(ch, nome);
    pos += 30 + nome.length + dados.length;
  }
  const tamCentral = central.reduce((s, x) => s + x.byteLength, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arqs.length, true);
  fim.setUint16(10, arqs.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, pos, true);
  return new Blob([...partes, ...central, fim], { type: 'application/zip' });
}
// texto seguro para XML: escapa e tira caracteres que o XML não aceita
const xmlTxt = v =>
  String(v ?? '')
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const xlsxCol = n => (n >= 26 ? xlsxCol(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
// data 'AAAA-MM-DD' → número de série do Excel (dias desde 30/12/1899); null se não for data
function xlsxSerial(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return isNaN(t) ? null : Math.round((t - Date.UTC(1899, 11, 30)) / 864e5);
}
const XLSX_EST = { texto: 0, data: 1, moeda: 2, num: 0, titulo: 3, total: 4 };
function xlsxCelula(ref, v, tipo, negrito) {
  if (v === null || v === undefined || v === '') return '';
  if (tipo === 'data') {
    const s = xlsxSerial(v);
    if (s !== null) return `<c r="${ref}" s="1"><v>${s}</v></c>`;
  } else if ((tipo === 'moeda' || tipo === 'num') && typeof v === 'number' && isFinite(v)) {
    return `<c r="${ref}" s="${tipo === 'moeda' ? (negrito ? XLSX_EST.total : XLSX_EST.moeda) : 0}"><v>${v}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"${negrito ? ` s="${XLSX_EST.titulo}"` : ''}><is><t xml:space="preserve">${xmlTxt(v)}</t></is></c>`;
}
function xlsxAba(a) {
  const cols = a.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 14}" customWidth="1"/>`).join('');
  const linhas = [
    `<row r="1">${a.colunas.map((c, i) => xlsxCelula(xlsxCol(i) + 1, c.t, 'texto', 1)).join('')}</row>`,
    ...a.linhas.map(
      (l, r) =>
        `<row r="${r + 2}">${a.colunas.map((c, i) => xlsxCelula(xlsxCol(i) + (r + 2), l[i], c.tipo, a.negrito && a.negrito(l))).join('')}</row>`
    )
  ].join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${linhas}</sheetData></worksheet>`
  );
}
function xlsxPlanilha(abas) {
  const nomes = abas.map((a, i) =>
    String(a.nome || 'Aba ' + (i + 1))
      .replace(/[\[\]:*?/\\]/g, ' ')
      .slice(0, 31)
  );
  const ct =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    abas
      .map(
        (a, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';
  const rels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const wb =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<bookViews><workbookView/></bookViews><sheets>${nomes.map((n, i) => `<sheet name="${xmlTxt(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const wbRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    abas
      .map(
        (a, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const estilos =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF8"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const blob = zipArquivos([
    { nome: '[Content_Types].xml', dados: ct },
    { nome: '_rels/.rels', dados: rels },
    { nome: 'xl/workbook.xml', dados: wb },
    { nome: 'xl/_rels/workbook.xml.rels', dados: wbRels },
    { nome: 'xl/styles.xml', dados: estilos },
    ...abas.map((a, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: xlsxAba(a) }))
  ]);
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
