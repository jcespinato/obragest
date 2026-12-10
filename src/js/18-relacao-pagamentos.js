// ================= RELAÇÃO DE PAGAMENTOS (layout da planilha) =================
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function relacaoHTML() {
  const mes = UI.q.relMes || today().slice(0, 7),
    fs = UI.q.relSt || '',
    ff = UI.q.relFonte || '',
    qq = (UI.q.rel || '').toLowerCase();
  const base = LANC().filter(l => l.tipo === 'pagar' && !l.cancelado && fo(l) && (l.venc || '').startsWith(mes));
  const L = base.filter(
    l =>
      ccOk('relCC', l) &&
      (!fs || stPlan(l) === fs) &&
      (!ff || (l.fonte || '').trim() === ff) &&
      (!qq || (l.fornecedor + ' ' + l.descricao + ' ' + (l.dadosBanc || '')).toLowerCase().includes(qq))
  );
  const dias = {};
  L.forEach(l => (dias[l.venc] = dias[l.venc] || []).push(l));
  const fontes = [...new Set(base.map(l => (l.fonte || '').trim()).filter(Boolean))].sort();
  const tot = st =>
    sum(
      L.filter(l => stPlan(l) === st),
      l => l.valor
    );
  const porCC = {};
  L.forEach(l => (porCC[l.cc] = (porCC[l.cc] || 0) + (+l.valor || 0)));
  const topCC = Object.entries(porCC).sort((a, b) => b[1] - a[1]);
  const mx = topCC[0] ? topCC[0][1] : 1;
  const sel = (k, opts, lab) =>
    `<select class="inp wauto" data-ch="relF" data-k="${k}"><option value="">${esc(lab)}</option>${opts.map(o => `<option${o === UI.q[k] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const d0 = pd(mes + '-01');
  const ml = d0.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return `<div class="row mb12"><button class="btn s sm" data-act="relNav" data-n="-1" aria-label="Mês anterior">←</button><input type="month" class="inp wauto" value="${esc(mes)}" data-ch="relMes"><button class="btn s sm" data-act="relNav" data-n="1" aria-label="Próximo mês">→</button>${ccSel('relCC', base)}${sel('relSt', ['PENDENTE', 'LIBERADO', 'PAGO'], 'Todos os status')}${sel('relFonte', fontes, 'Todas as fontes')}<input type="search" id="qRel" data-q="rel" placeholder="Destinatário, descrição ou PIX" value="${esc(UI.q.rel || '')}"></div>
  <div class="kpis">${kpi('Total de ' + ml, brl(sum(L, l => l.valor)), L.length + ' pagamentos')}${kpi('Pago', brl(tot('PAGO')), '')}${kpi('Liberado', brl(tot('LIBERADO')), 'aguardando pagamento', tot('LIBERADO') ? 'y' : '')}${kpi('Pendente', brl(tot('PENDENTE')), 'aguardando liberação', tot('PENDENTE') ? 'r' : '')}${(() => {
    const pj = L.flatMap(l => (l.pagamentos || []).filter(p => (p.data || '').startsWith(mes)));
    const j = sum(pj, p => p.juros);
    return j ? kpi('Juros e multas pagos', brl(j), pj.filter(p => p.juros).length + ' pagamentos com juros', 'y') : '';
  })()}</div>
  <div class="row mb12">${can('fin.solicitar') ? `<button class="btn" data-act="novoLanc" data-t="pagar" data-dt="${mes === today().slice(0, 7) ? today() : mes + '-01'}">Novo pagamento</button>` : ''}<button class="btn s" data-act="relExpMes">Exportar mês no formato da planilha</button></div>
  ${
    Object.keys(dias).length
      ? Object.keys(dias)
          .sort()
          .map(dt => {
            const ls = dias[dt];
            return `<div class="card" style="margin-bottom:12px;padding:0;overflow:hidden"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px;background:var(--pri2)"><b>${fd(dt)} · ${DIAS[pd(dt).getDay()]}</b><span>VALOR TOTAL <b style="white-space:nowrap">${brl(sum(ls, l => l.valor))}</b></span></div><div style="padding:0 8px">${tbl(
              [
                ['Nº', l => num(ls.indexOf(l) + 1), 'n'],
                ['Destinatário', l => `<a href="#" data-act="verLanc" data-id="${esc(l.id)}"><b>${esc(l.fornecedor || '—')}</b></a>`],
                ['Descrição de compra', l => esc(l.descricao) + '<br>' + docPills(l)],
                ['Centro de custo', l => esc(l.cc || '')],
                [
                  'Valor',
                  l =>
                    brl(l.valor) +
                    (aberto(l) && +l.valorPago ? `<br><span class="sm mut">saldo ${brl(saldoL(l))}</span>` : '') +
                    (+l.jurosTotal ? `<br><span class="sm r">pago ${brl(pagoFinal(l))} c/ juros</span>` : ''),
                  'n'
                ],
                [
                  'Status',
                  l => {
                    const s = stPlan(l);
                    return (
                      pill(s, s === 'PAGO' ? 'g' : s === 'LIBERADO' ? '' : 'y') +
                      (s === 'PENDENTE' && diff(l.venc) < 0 ? ' ' + (arquivado(l) ? pill('a avaliar', 'n') : pill('atrasado', 'r')) : '')
                    );
                  }
                ],
                ['Forma', l => esc(l.forma || '')],
                ['Fonte', l => esc(l.fonte || '')],
                ['Dados bancários', l => `<span class="sm">${esc(l.dadosBanc && l.dadosBanc !== '*' ? l.dadosBanc : '')}</span>`],
                ['Docs', l => docPills(l)],
                [
                  '',
                  l =>
                    !aberto(l) || l.hist
                      ? ''
                      : l.aprovadoPor
                        ? can('fin.edit')
                          ? `<button class="btn sm" data-act="baixa" data-id="${esc(l.id)}">Pagar</button>`
                          : ''
                        : can('fin.aprovar')
                          ? `<button class="btn o sm" data-act="aprovLanc" data-id="${esc(l.id)}">Liberar</button>`
                          : ''
                ]
              ],
              ls
            )}</div></div>`;
          })
          .join('')
      : '<div class="empty">Nenhum pagamento neste mês.' +
        (all('histpag').length ? '' : ' Use a aba “Importar planilha” para trazer a Relação de pagamentos.') +
        '</div>'
  }
  ${topCC.length > 1 ? `<div class="card"><h2>Por centro de custo em ${esc(ml)}</h2>${topCC.map(([c, v]) => `<div class="bars" style="margin-bottom:8px"><span><b>${esc(c)}</b><em style="white-space:nowrap">${brl(v)}</em></span>${bar(pct(v, mx), 'f')}</div>`).join('')}</div>` : ''}`;
}
A.relMes = (d, t) => {
  UI.q.relMes = t.value;
  render();
};
A.relF = (d, t) => {
  UI.q[d.k] = t.value;
  render();
};
A.relNav = d => {
  UI.q.relMes = addM((UI.q.relMes || today().slice(0, 7)) + '-01', +d.n).slice(0, 7);
  render();
};
A.relExpMes = async () => {
  const mes = UI.q.relMes || today().slice(0, 7);
  const L = LANC()
    .filter(l => l.tipo === 'pagar' && !l.cancelado && fo(l) && (l.venc || '').startsWith(mes))
    .sort(by(l => l.venc));
  if (!L.length) {
    toast('Nenhum pagamento no mês');
    return;
  }
  const aoa = [
    [
      '',
      'DESTINATARIO',
      'DESCRIÇÃO DE COMPRA',
      'CENTRO DE CUSTO',
      'VALOR',
      'STATUS',
      'FORMA DE PAGAMENTO',
      'FONTE PAGADORA',
      'DADOS BANCÁRIOS',
      'JUROS/MULTA',
      'DESCONTO',
      'VALOR FINAL PAGO'
    ]
  ];
  const dias = {};
  L.forEach(l => (dias[l.venc] = dias[l.venc] || []).push(l));
  for (const dt of Object.keys(dias).sort()) {
    const ls = dias[dt];
    aoa.push(['', fd(dt).replace(/\//g, '.'), '', '', '', '', '', 'VALOR TOTAL >', sum(ls, l => l.valor)]);
    ls.forEach((l, i) =>
      aoa.push([
        i + 1,
        l.fornecedor || '',
        l.descricao,
        l.cc || '',
        +l.valor,
        stPlan(l),
        (l.forma || '').toUpperCase(),
        l.fonte || '',
        l.dadosBanc || '',
        +l.jurosTotal || 0,
        +l.descontoTotal || 0,
        pagoFinal(l)
      ])
    );
  }
  try {
    await lib(XLSX_URL);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 5 }, { wch: 34 }, { wch: 38 }, { wch: 22 }, { wch: 13 }, { wch: 11 }, { wch: 12 }, { wch: 14 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, mes);
    await salvarArquivo(
      `relacao-de-pagamentos-${mes}.xlsx`,
      new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }),
      () => aoa.map(r => r.join('\t')).join('\n')
    );
  } catch (e) {
    toast('Não foi possível gerar o arquivo');
  }
};
