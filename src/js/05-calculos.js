// ================= cálculos de negócio =================
const obraNome = id => (id ? get('obras', id)?.nome || 'Obra removida' : 'Corporativo');
const encerrada = id => !!(id && D.obras[id] && D.obras[id].status === 'Encerrada');
const funcNome = id => get('funcionarios', id)?.nome || '—';
const ativosLocal = id => (id === 'deposito' || !id ? 'Depósito central' : obraNome(id));
const allCC = () =>
  [
    ...all('obras')
      .sort(by(o => o.cc || ''))
      .map(o => o.cc),
    ...cfg().ccCorp
  ].filter(Boolean);
function latestBy(arr, key, dateKey) {
  const m = {};
  for (const x of arr) {
    const k = x[key];
    if (!m[k] || (x[dateKey] || '') > (m[k][dateKey] || '')) m[k] = x;
  }
  return Object.values(m);
}
function conf(f) {
  // conformidade do funcionário
  const c = cfg();
  const epis = latestBy(
    all('epis').filter(e => e.funcId === f.id),
    'tipo',
    'entrega'
  ).map(e => ({ ...e, d: diff(e.troca) }));
  const trs = latestBy(
    all('treinamentos').filter(t => t.funcId === f.id),
    'tipo',
    'data'
  ).map(t => ({ ...t, d: diff(t.validade) }));
  const asos = all('asos')
    .filter(a => a.funcId === f.id && a.tipo !== 'Demissional')
    .sort(by(a => a.data, -1));
  const aso = asos[0];
  const asoD = aso ? diff(aso.validade) : null;
  const req = c.matriz[f.funcao] || [];
  const falta = req.filter(r => !trs.some(t => t.tipo === r && t.d >= 0));
  const ck = [
    ['ck_exame', 'Exame admissional'],
    ['ck_contrato', 'Contrato assinado'],
    ['ck_epi', 'EPI inicial entregue'],
    ['ck_integ', 'Integração NR-18']
  ]
    .filter(([k]) => !f[k])
    .map(x => x[1]);
  const mot = [];
  if (!aso) mot.push('Sem ASO');
  else if (asoD < 0) mot.push('ASO vencido');
  else if (aso.resultado === 'Inapto') mot.push('ASO inapto');
  falta.forEach(t => mot.push(`Treinamento ${t} pendente ou vencido`));
  epis.filter(e => e.d < 0).forEach(e => mot.push(`EPI ${e.tipo} vencido`));
  if (!epis.length) mot.push('Nenhuma entrega de EPI registrada');
  return { epis, trs, aso, asoD, falta, ck, mot, liberado: !mot.length && f.status === 'Ativo' };
}
function stL(l) {
  if (l.cancelado) return 'Cancelado';
  const pago = +l.valorPago || 0;
  if (pago >= +l.valor - 0.005) return l.tipo === 'receber' ? 'Recebido' : 'Pago';
  if (pago > 0) return l.tipo === 'receber' ? 'Recebido parcial' : 'Pago parcial';
  return diff(l.venc) < 0 ? 'Vencido' : l.tipo === 'receber' ? 'A receber' : 'A vencer';
}
const stLvl = s => ({ Pago: 'g', Recebido: 'g', Vencido: 'r', 'Pago parcial': 'y', 'Recebido parcial': 'y', Cancelado: 'n' })[s] || '';
const precisaAprov = l =>
  l.tipo === 'pagar' && !l.cancelado && !l.hist && +l.valor > cfg().alcada && !l.aprovadoPor && (+l.valorPago || 0) < +l.valor - 0.005;
const aberto = l => !l.cancelado && (+l.valorPago || 0) < +l.valor - 0.005;
const arquivado = l => {
  const n = +cfg().diasArquivo;
  return n > 0 && l.tipo === 'pagar' && !l.hist && aberto(l) && diff(l.venc) != null && diff(l.venc) < -n;
};
function orcItens(obraId) {
  return get('orcamentos', obraId)?.itens || [];
}
function etapaPrev(e) {
  const a = pd(e.inicio),
    b = pd(e.fim),
    t = pd(today());
  if (!a || !b) return 0;
  if (t <= a) return 0;
  if (t >= b) return 100;
  return ((t - a) / (b - a)) * 100;
}
function ind(o) {
  const mk = 'i' + o.id;
  if (MEMO.v === VER && MEMO[mk]) return MEMO[mk];
  if (MEMO.v !== VER) MEMO = { v: VER };
  const et = all('etapas').filter(e => e.obraId === o.id);
  const pw = sum(et, e => e.peso) || 1;
  const fis = sum(et, e => (+e.peso || 0) * (+e.avanco || 0)) / pw;
  const prev = sum(et, e => (+e.peso || 0) * etapaPrev(e)) / pw;
  const orcPlan = sum(orcItens(o.id), i => i.total);
  const orcado = orcPlan || sum(et, e => e.orcado) || +o.valor || 0;
  const lan = LANC().filter(l => l.obraId === o.id && l.tipo === 'pagar' && !l.cancelado);
  const real = sum(lan, l => custoL(l));
  const fin = pct(real, orcado);
  const med = all('medicoes').filter(m => m.obraId === o.id && m.status !== 'Glosada');
  const medido = sum(med, m => m.valor - (+m.glosa || 0));
  const prazo = diff(o.fim);
  let sem = 'g';
  if ((prazo != null && prazo < 0 && o.status !== 'Concluída') || fis < prev - 15 || fin > fis + 15) sem = 'r';
  else if (fis < prev - 5 || fin > fis + 5 || (prazo != null && prazo <= cfg().diasPrazoObra)) sem = 'y';
  return (MEMO[mk] = { et, fis, prev, orcado, real, fin, medido, prazo, sem });
}
function gastoEtapa(e) {
  return sum(
    all('lancamentos').filter(l => l.etapaId === e.id && l.tipo === 'pagar' && !l.cancelado),
    l => l.valor
  );
}
