// ================= histórico importado da planilha (compacto) =================
let MEMO = { v: -1 },
  LC = { v: -1, l: [], ix: {} };
const normTxt = s =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
function ccDestino(raw) {
  const m = cfg().mapaCC || {},
    t = m[normTxt(raw)];
  if (t && t.startsWith('corp:')) return { obraId: '', cc: t.slice(5) };
  const o = t && get('obras', t);
  return o ? { obraId: o.id, cc: o.cc } : { obraId: '', cc: String(raw || '').trim() || 'Sem centro de custo' };
}
// linha do histórico: [hash, data, destinatário, descrição, cc original, valor, forma, fonte, dados bancários, aba]
function LANC() {
  if (LC.v === VER) return LC.l;
  const out = all('lancamentos').slice(),
    ix = {};
  for (const h of all('histpag'))
    (h.rows || []).forEach((r, i) => {
      const d = ccDestino(r[4]);
      out.push({
        id: 'h-' + h.id + '-' + i,
        hist: 1,
        tipo: 'pagar',
        obraId: d.obraId,
        cc: d.cc,
        ccOrig: r[4],
        descricao: r[3] || '(sem descrição)',
        fornecedor: r[2],
        valor: +r[5] || 0,
        venc: r[1],
        valorPago: +r[5] || 0,
        dataPag: r[1],
        forma: r[6],
        fonte: r[7],
        dadosBanc: r[8],
        aba: r[9],
        origem: 'planilha',
        hh: r[0],
        ...hpDados(r[0])
      });
    });
  out.forEach(l => (ix[l.id] = l));
  LC = { v: VER, l: out, ix };
  return out;
}
const getL = id => {
  LANC();
  return LC.ix[id];
};
const stPlan = l => (l.cancelado ? 'CANCELADO' : !aberto(l) ? 'PAGO' : l.aprovadoPor || l.liberado ? 'LIBERADO' : 'PENDENTE');
