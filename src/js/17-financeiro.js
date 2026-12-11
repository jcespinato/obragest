// ================= FINANCEIRO =================
const FORMAS = ['PIX', 'DDA', 'Boleto', 'Assinatura', 'Conta e agência', 'Transferência', 'Cartão', 'Dinheiro', 'Cheque'];
const FRECEBER = [
  ['descricao', 'Descrição', 'text', 0, '*w'],
  ['obraId', 'Obra', 'sel', 'obra', 'bB'],
  ['fornecedor', 'Contratante (órgão)'],
  ['valor', 'Valor (R$)', 'money', 0, '*'],
  ['venc', 'Recebimento previsto', 'date', 0, '*'],
  ['nf', 'NF de serviço'],
  ['obs', 'Observação', 'area']
];
function ccSync(fm) {
  const ob = fm.elements.obraId,
    cc = fm.elements.cc;
  if (ob && cc)
    ob.addEventListener('change', () => {
      const o = get('obras', ob.value);
      if (o) cc.value = o.cc;
    });
}
A.aprovLanc = async d => {
  const l0 = get('lancamentos', d.id);
  if (!l0) return;
  // segurança: quem lançou não libera o próprio pagamento (quando há outra pessoa na Direção)
  if (segAutoBloq(l0.criadoPor)) {
    toast('Regra de segurança: quem lançou a conta não libera o próprio pagamento. Peça a outra pessoa da Direção.');
    return;
  }
  if (mode === 'db' && l0.criadoPor === me.id) audit('Liberou o próprio pagamento (única pessoa da Direção)', 'lancamentos', l0);
  const l = clone(l0);
  l.aprovadoPor = me.id;
  l.aprovadoEm = today();
  l.liberado = true;
  await put('lancamentos', l, 'Liberou pagamento');
  closeModal();
  toast('Pagamento liberado');
};
A.cancLanc = async d => {
  if (!(await ask('Cancelar este título? Ele deixa de contar no fluxo de caixa.', 'Cancelar título', 1))) return;
  const l = clone(get('lancamentos', d.id));
  l.cancelado = true;
  await put('lancamentos', l, 'Cancelou título');
  toast('Título cancelado');
};
VIEWS.financeiro = () => {
  if (!can('v:fin')) return noAccess();
  const L = LANC().filter(fo),
    P = L.filter(l => l.tipo === 'pagar'),
    R = L.filter(l => l.tipo === 'receber');
  const av = P.filter(arquivado).sort(by(l => l.venc)),
    nAv = +cfg().diasArquivo;
  const T = tabs('financeiro', [
    ['relacao', 'Relação de pagamentos'],
    ['pagar', 'Contas a pagar'],
    ['avaliar', 'A avaliar' + (av.length ? ' (' + av.length + ')' : '')],
    ['receber', 'Contas a receber'],
    ['fluxo', 'Fluxo de caixa'],
    ['cc', 'Centros de custo'],
    ['docs', 'Documentos'],
    ['ofx', 'Conciliação bancária'],
    ['rel', 'Relatórios'],
    ['imp', 'Importar planilha']
  ]);
  const ab = P.filter(aberto),
    venc = ab.filter(l => diff(l.venc) < 0 && !arquivado(l)),
    sem = ab.filter(l => diff(l.venc) >= 0 && diff(l.venc) <= 7),
    apr = P.filter(precisaAprov);
  let b = '';
  const f = UI.q.finSt || 'abertos',
    qq = normTxt(UI.q.fin || '');
  if (T.cur === 'pagar' || T.cur === 'receber') {
    const src = (T.cur === 'pagar' ? P : R)
      .filter(
        l =>
          (f === 'todos' || (f === 'abertos' ? aberto(l) : f === 'aprov' ? precisaAprov(l) : !aberto(l))) &&
          ccOk('finCC', l) &&
          (!qq || normTxt(l.descricao + ' ' + (l.fornecedor || '') + ' ' + (l.cc || '') + ' ' + (l.comprador || '')).includes(qq))
      )
      .sort(by(l => l.venc, f === 'pagos' || f === 'todos' ? -1 : 1));
    b =
      `<div class="row mb12"><select class="inp wauto" data-ch="finSt">${[
        ['abertos', 'Em aberto'],
        ['aprov', 'Aguardando aprovação'],
        ['pagos', 'Pagos / recebidos'],
        ['todos', 'Todos']
      ]
        .map(([a, c]) => `<option value="${a}"${a === f ? ' selected' : ''}>${c}</option>`)
        .join(
          ''
        )}</select><input type="search" id="qFin" data-q="fin" placeholder="Buscar descrição, fornecedor, CC" value="${esc(UI.q.fin || '')}">${ccSel('finCC', T.cur === 'pagar' ? P : R)}${can('fin.solicitar') ? `<button class="btn" data-act="novoLanc" data-t="${T.cur}">${T.cur === 'pagar' ? 'Novo lançamento' : 'Nova conta a receber'}</button>` : ''}</div><p class="sm mut">${src.length} títulos · ${brl(sum(src, l => l.valor))}</p>` +
      tabelaLanc(src);
  }
  if (T.cur === 'avaliar') {
    const avF = av.filter(l => ccOk('avCC', l));
    b =
      `<div class="row mb12">${ccSel('avCC', av)}</div><p class="sm mut">${nAv > 0 ? `Pagamentos vencidos há mais de ${nAv} dias e ainda sem baixa. Eles saíram das pendências e do alerta de atraso, mas ficam guardados aqui para avaliar: registre o pagamento se já foi pago, renegocie ou cancele. O prazo muda em Configurações.` : 'Desligado em Configurações: todos os vencidos continuam nas pendências.'}</p><p class="sm mut">${avF.length} títulos · ${brl(sum(avF, l => saldoL(l)))}</p>` +
      tabelaLanc(avF, 'av');
  }
  if (T.cur === 'relacao') b = relacaoHTML();
  if (T.cur === 'imp') b = importHTML();
  if (T.cur === 'docs') b = docsHTML();
  if (T.cur === 'fluxo') b = `<div class="card">${fluxoHTML(8)}</div>`;
  if (T.cur === 'cc') {
    const ccs = allCC()
      .map(cc => {
        const o = all('obras').find(x => x.cc === cc),
          ls = L.filter(l => l.cc === cc && l.tipo === 'pagar' && !l.cancelado);
        return { cc, o, orc: o ? ind(o).orcado : 0, real: sum(ls, l => l.valor), pago: sum(ls, l => l.valorPago), n: ls.length };
      })
      .filter(x => !UI.obra || (x.o && x.o.id === UI.obra));
    b = tbl(
      [
        ['Centro de custo', x => `<b>${esc(x.cc)}</b>`],
        ['Lançamentos', x => num(x.n), 'n'],
        ['Orçado', x => (x.o ? brl(x.orc) : '<span class="mut">corporativo</span>'), 'n'],
        ['Real lançado', x => brl(x.real), 'n'],
        ['Pago', x => brl(x.pago), 'n'],
        ['Real × orçado', x => (x.o ? `${num(pct(x.real, x.orc), 0)}% ${bar(pct(x.real, x.orc), 'f')}` : '—')]
      ],
      ccs
    );
  }
  if (T.cur === 'ofx')
    b = `<div class="card"><h2>Importar extrato bancário (OFX)</h2><p class="mut sm">O sistema procura títulos em aberto com o mesmo valor e vencimento próximo e sugere a baixa automática.</p>${can('fin.edit') ? `<label class="btn">Escolher arquivo OFX<input type="file" accept=".ofx,.txt" hidden data-ch="ofx"></label>` : '<p class="mut">Apenas o Financeiro concilia.</p>'}<div id="ofxRes" class="mt14"></div></div>`;
  if (T.cur === 'rel')
    b = `<div class="card"><h2>Exportar para Excel</h2><p class="mut sm">Mesmas colunas da planilha de hoje: obra, centro de custo, fornecedor, quem comprou, valor, vencimento, pago ou não.</p><div class="frm"><div class="grid"><label class="fld">Agrupar por<select id="relG">${['Lançamentos (detalhado)', 'Obra', 'Centro de custo', 'Fornecedor', 'Mês'].map(x => `<option>${x}</option>`).join('')}</select></label><label class="fld">Tipo<select id="relT"><option value="pagar">A pagar</option><option value="receber">A receber</option></select></label><label class="fld">Centro de custo / obra${ccSel('relCCx', L).replace('data-ch="ogF" data-k="relCCx"', 'id="relCCx"')}</label><label class="fld">De<input type="date" id="relA" value="${addM(today(), -3)}"></label><label class="fld">Até<input type="date" id="relB" value="${addM(today(), 3)}"></label></div></div><div class="acts"><button class="btn" data-act="relExp">Gerar Excel</button></div></div>${podeContador() ? `<div class="card"><h2>Exportar para o contador</h2><p class="mut sm">Planilha do mês com todos os pagamentos e recebimentos (folha, benefícios, impostos, compras, medições), com CPF/CNPJ, categoria, obra, nota e comprovante, para a contabilidade. Pode levar junto as notas e os comprovantes num arquivo .zip.</p><div class="acts"><button class="btn" data-act="contadorAbrir">Exportar para o contador</button></div></div>` : ''}`;
  return (
    autBanner() +
    head(
      'Financeiro',
      `${brl(sum(ab, l => l.valor - (+l.valorPago || 0)))} a pagar em aberto`,
      podeContador() ? '<button class="btn" data-act="contadorAbrir">Exportar para o contador</button>' : ''
    ) +
    `<div class="kpis">${kpi('Vencidos', brlk(sum(venc, l => l.valor)), venc.length + ' títulos', venc.length ? 'r' : '')}${av.length ? kpi('A avaliar', brlk(sum(av, l => saldoL(l))), av.length + ' vencidos há mais de ' + nAv + ' d') : ''}${kpi('Vencem em 7 dias', brlk(sum(sem, l => l.valor)), sem.length + ' títulos', sem.length ? 'y' : '')}${kpi('Aguardando liberação', num(apr.length), brlk(sum(apr, l => l.valor)), apr.length ? 'y' : '')}${kpi('A receber', brlk(sum(R.filter(aberto), l => l.valor - (+l.valorPago || 0))), R.filter(aberto).length + ' medições')}</div>` +
    T.html +
    b
  );
};
A.finSt = (d, t) => {
  UI.q.finSt = t.value;
  render();
};
A.relExp = () => {
  const g = $('#relG').value,
    t = $('#relT').value,
    a = $('#relA').value,
    b = $('#relB').value;
  const cx = $('#relCCx') ? $('#relCCx').value : '';
  const L = LANC().filter(
    l => l.tipo === t && !l.cancelado && fo(l) && (!a || l.venc >= a) && (!b || l.venc <= b) && (!cx || ccChave(l) === cx)
  );
  const det = l => ({
    Obra: obraNome(l.obraId),
    'Centro de custo': l.cc || '',
    Fornecedor: l.fornecedor || '',
    'Quem comprou': l.comprador || '',
    Descrição: l.descricao,
    Valor: +l.valor,
    Vencimento: fd(l.venc),
    'Juros/multa': +l.jurosTotal || 0,
    Desconto: +l.descontoTotal || 0,
    'Valor final pago': pagoFinal(l),
    Saldo: aberto(l) ? saldoL(l) : 0,
    Parcela: l.parcelas ? l.parcela + '/' + l.parcelas : '',
    'Fonte pagadora': l.fonte || '',
    'Data pagamento': l.dataPag ? fd(l.dataPag) : '',
    Status: stL(l),
    'Nota fiscal': l.nf || ''
  });
  if (g.startsWith('Lan')) return exportar('financeiro-' + t, L.sort(by(l => l.venc)).map(det));
  const key = {
    Obra: l => obraNome(l.obraId),
    'Centro de custo': l => l.cc || '—',
    Fornecedor: l => l.fornecedor || '—',
    Mês: l => (l.venc || '').slice(0, 7)
  }[g];
  const m = {};
  L.forEach(l => {
    const k = key(l);
    m[k] = m[k] || { [g]: k, Títulos: 0, Total: 0, Pago: 0, 'Em aberto': 0 };
    m[k].Títulos++;
    m[k].Total += +l.valor;
    m[k].Pago += +l.valorPago || 0;
    m[k]['Em aberto'] += aberto(l) ? l.valor - (+l.valorPago || 0) : 0;
  });
  exportar('financeiro-' + t + '-por-' + g.toLowerCase().replace(/ /g, '-'), Object.values(m));
};
let OFX = [];
A.ofx = async (d, t) => {
  const f = t.files[0];
  if (!f) return;
  const txt = await f.text();
  t.value = '';
  OFX = [...txt.matchAll(/<STMTTRN>([\s\S]*?)(<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)]
    .map(m => {
      const g = k => (m[1].match(new RegExp('<' + k + '>([^<\\r\\n]*)', 'i')) || [])[1]?.trim() || '';
      const dt = g('DTPOSTED');
      return {
        valor: +g('TRNAMT').replace(',', '.'),
        data: dt ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : '',
        memo: g('MEMO') || g('NAME'),
        id: g('FITID')
      };
    })
    .filter(x => x.valor);
  const ab = all('lancamentos').filter(aberto),
    usados = new Set();
  OFX.forEach(x => {
    const tipo = x.valor < 0 ? 'pagar' : 'receber',
      v = Math.abs(x.valor);
    const c = ab
      .filter(l => l.tipo === tipo && !usados.has(l.id) && Math.abs(l.valor - (+l.valorPago || 0) - v) < 0.01 && !precisaAprov(l))
      .sort(by(l => Math.abs(pd(l.venc) - pd(x.data))))[0];
    if (c && Math.abs(pd(c.venc) - pd(x.data)) <= 15 * 864e5) {
      x.lanc = c.id;
      usados.add(c.id);
    }
  });
  $('#ofxRes').innerHTML =
    `<p><b>${OFX.length}</b> transações · <b>${OFX.filter(x => x.lanc).length}</b> conciliadas automaticamente</p>` +
    tbl(
      [
        ['Data', x => fd(x.data)],
        ['Histórico do banco', x => esc(x.memo)],
        ['Valor', x => `<span class="${x.valor < 0 ? 'r' : 'g'}">${brl(x.valor)}</span>`, 'n'],
        [
          'Título encontrado',
          x => (x.lanc ? `${pill('✓', 'g')} ${esc(get('lancamentos', x.lanc).descricao)}` : '<span class="mut">sem correspondência</span>')
        ]
      ],
      OFX
    ) +
    (OFX.some(x => x.lanc)
      ? `<div class="acts"><button class="btn" data-act="ofxOk">Dar baixa nos ${OFX.filter(x => x.lanc).length} conciliados</button></div>`
      : '');
};
A.ofxOk = async () => {
  let n = 0;
  for (const x of OFX.filter(x => x.lanc)) {
    const l = clone(get('lancamentos', x.lanc));
    if (!l || !aberto(l)) continue;
    const sd = saldoL(l);
    l.pagamentos = [
      ...(l.pagamentos || []),
      {
        data: x.data,
        principal: sd,
        juros: 0,
        desconto: 0,
        valorFinal: sd,
        forma: l.forma,
        fonte: l.fonte,
        obs: 'Conciliação OFX: ' + (x.memo || ''),
        por: me.id
      }
    ];
    l.totalPago = r2(sum(l.pagamentos, p => p.valorFinal));
    l.valorPago = +l.valor;
    l.dataPag = x.data;
    l.baixaPor = me.id;
    l.baixaEm = today();
    l.conciliado = x.id || true;
    await put('lancamentos', l, 'Baixa por conciliação OFX');
    n++;
  }
  OFX = [];
  toast(n + ' títulos baixados pela conciliação');
  render();
};
