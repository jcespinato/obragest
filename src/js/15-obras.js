// ================= OBRAS =================
const FOBRA = [
  ['nome', 'Nome da obra', 'text', 0, '*w'],
  ['orgao', 'Órgão licitante', 'text', 0, '*'],
  ['processo', 'Nº do processo / edital'],
  ['modalidade', 'Modalidade', 'sel', MODAL],
  ['contrato', 'Nº do contrato'],
  ['objeto', 'Objeto', 'area'],
  ['valor', 'Valor contratado (R$)', 'money', 0, '*'],
  ['status', 'Status', 'sel', ['Em andamento', 'Paralisada', 'Concluída']],
  ['inicio', 'Início (ordem de serviço)', 'date', 0, '*'],
  ['fim', 'Fim do prazo contratual', 'date', 0, '*'],
  ['endereco', 'Endereço', 'text', 0, 'w'],
  ['engenheiro', 'Engenheiro responsável']
];
A.novaObra = () =>
  openForm({
    title: 'Nova obra / licitação',
    sub: 'O centro de custo da obra é criado automaticamente.',
    fields: FOBRA,
    obj: { status: 'Em andamento', modalidade: 'Concorrência', inicio: today() },
    onSave: async o => {
      if (o.fim < o.inicio) throw 'O fim do prazo não pode ser antes do início.';
      const n = all('obras').length + 1;
      o.cc = `OB-${pad(n, 3)} · ${o.nome.slice(0, 36)}`;
      await put('obras', o);
      location.hash = 'obra-' + o.id;
    }
  });
A.editObra = d => openForm({ title: 'Editar obra', fields: FOBRA, obj: get('obras', d.id), onSave: o => put('obras', o) });
VIEWS.obras = () => {
  if (!can('v:obras')) return noAccess();
  const q = (UI.q.obras || '').toLowerCase();
  const os = all('obras')
    .filter(o => fo({ obraId: o.id }) && (!q || (o.nome + o.orgao + o.processo).toLowerCase().includes(q)))
    .sort(by(o => (o.status === 'Encerrada' ? '2' : o.status === 'Concluída' ? '1' : '0') + o.nome));
  const T = can('v:arq')
    ? tabs('obras', [
        ['lista', 'Obras'],
        ['arq', 'Arquivo de todas as obras']
      ])
    : null;
  if (T && T.cur === 'arq')
    return (
      head(
        'Obras',
        `${num(all('documentos').length)} documentos guardados. Os de cada obra também ficam na aba “Arquivo da obra”, dentro dela.`
      ) +
      T.html +
      arquivoHTML()
    );
  return (
    head(
      'Obras',
      `${all('obras').length} obras cadastradas`,
      `<input type="search" id="qObras" data-q="obras" placeholder="Buscar obra, órgão ou processo" value="${esc(UI.q.obras || '')}">${can('obras.edit') ? '<button class="btn" data-act="novaObra">Nova obra</button>' : ''}`
    ) +
    (T ? T.html : '') +
    tbl(
      [
        ['', o => dot(ind(o).sem)],
        ['Obra', o => `<a href="#obra-${esc(o.id)}"><b>${esc(o.nome)}</b></a><br><span class="sm mut">${esc(o.cc || '')}</span>`],
        ['Órgão / processo', o => `${esc(o.orgao)}<br><span class="sm mut">${esc(o.modalidade || '')} ${esc(o.processo || '')}</span>`],
        ['Contrato', o => brl(o.valor), 'n'],
        [
          'Físico',
          o => {
            const k = ind(o);
            return `${num(k.fis, 0)}% ${bar(k.fis)}`;
          }
        ],
        [
          'Financeiro',
          o => {
            const k = ind(o);
            return `${num(k.fin, 0)}% ${bar(k.fin, 'f')}`;
          }
        ],
        [
          'Prazo',
          o => {
            const d = diff(o.fim),
              f = o.status === 'Concluída' || o.status === 'Encerrada';
            return pill(
              f ? o.status : d == null ? '—' : d < 0 ? 'Vencido' : d + ' dias',
              o.status === 'Encerrada' ? 'r' : f ? 'n' : lvl(d, cfg().diasPrazoObra)
            );
          }
        ]
      ],
      os,
      'Nenhuma obra encontrada.'
    )
  );
};
VIEWS.obra = id => {
  const o = get('obras', id);
  if (!o) return `<div class="empty">Obra não encontrada. <a href="#obras">Voltar para obras</a></div>`;
  const k = ind(o);
  const T = tabs('obra', [
    ['resumo', 'Resumo'],
    ['crono', 'Cronograma'],
    ['orc', 'Planilha orçamentária'],
    ['diario', 'Diário de obra (RDO)'],
    ['med', 'Medições'],
    ['docs', 'Arquivo da obra'],
    ['equipe', 'Equipe'],
    ['gastos', 'Compras e gastos'],
    ['compras', 'Pedidos de compra'],
    ['ativos', 'Ferramentas']
  ]);
  return (
    `<p class="sm"><a href="#obras">← Obras</a></p>` +
    head(
      o.nome,
      `${esc(o.orgao)} · ${esc(o.modalidade || '')} ${esc(o.processo || '')} · ${esc(o.cc || '')}`,
      `${pill(o.status, o.status === 'Em andamento' ? 'g' : o.status === 'Encerrada' ? 'r' : 'n')}${can('obras.edit') && o.status !== 'Encerrada' ? `<button class="btn s sm" data-act="editObra" data-id="${esc(o.id)}">Editar dados do edital</button><button class="btn d sm" data-act="encerrarObra" data-id="${esc(o.id)}">Encerrar obra</button>` : ''}${btnApagar('obras', o.id, 'Apagar obra', 1)}${can('obras.edit') && o.status === 'Encerrada' ? `<button class="btn s sm" data-act="reabrirObra" data-id="${esc(o.id)}">Reabrir obra</button>` : ''}`
    ) +
    (o.status === 'Encerrada'
      ? `<div class="tip" style="background:var(--rb)"><span><b style="color:var(--r)">Obra encerrada em ${fd(o.encerrada && o.encerrada.data)}</b> · ${esc((o.encerrada && o.encerrada.motivo) || '')} · por ${esc(quem(o.encerrada && o.encerrada.por))}. Somente consulta e histórico${o.encerrada && o.encerrada.obs ? ': ' + esc(o.encerrada.obs) : ''}.</span></div>`
      : '') +
    `<div class="kpis">${kpi('Valor contratado', brlk(o.valor), 'Prazo até ' + fd(o.fim))}${kpi('Avanço físico', num(k.fis, 0) + '%', 'previsto hoje ' + num(k.prev, 0) + '%', k.fis < k.prev - 15 ? 'r' : k.fis < k.prev - 5 ? 'y' : '')}${kpi('Custo real × orçado', num(k.fin, 0) + '%', brlk(k.real) + ' de ' + brlk(k.orcado), k.fin > k.fis + 15 ? 'r' : k.fin > k.fis + 5 ? 'y' : '')}${kpi('Medido', num(pct(k.medido, o.valor), 0) + '%', brlk(k.medido) + ' faturados')}${kpi('Prazo restante', k.prazo == null ? '—' : k.prazo < 0 ? 'Vencido' : k.prazo + ' d', k.prazo != null && k.prazo < 0 ? 'aditivo necessário' : '', lvl(k.prazo, cfg().diasPrazoObra) === 'g' ? '' : lvl(k.prazo, cfg().diasPrazoObra))}</div>` +
    T.html +
    OBRA_TABS[T.cur](o, k)
  );
};
const podeObra = (p, o) => can(p) && o.status !== 'Encerrada';
const OBRA_TABS = {
  resumo: (o, k) => {
    const al = ALS.filter(a => a.obraId === o.id);
    return `<div class="grid2"><div class="card"><h2>Etapas: previsto × realizado</h2>${tbl(
      [
        ['Etapa', e => esc(e.nome)],
        ['Físico', e => `${num(e.avanco, 0)}% <span class="mut sm">/ prev. ${num(etapaPrev(e), 0)}%</span>${bar(e.avanco)}`],
        [
          'Custo',
          e => {
            const g = gastoEtapa(e);
            return `<span class="${+e.orcado && g > +e.orcado ? 'r' : ''}">${brlk(g)}</span><span class="mut sm"> / ${brlk(e.orcado)}</span>`;
          },
          'n'
        ]
      ],
      k.et.sort(by(e => +e.ordem || 0)),
      'Cadastre as etapas na aba Cronograma.'
    )}</div>
  <div class="card"><h2>Pendências desta obra</h2>${alList(al, 10)}</div></div>
  <div class="card mt16"><h2>Dados do edital</h2><p><b>Objeto:</b> ${esc(o.objeto || '—')}</p><p class="mut">Contrato ${esc(o.contrato || '—')} · Início ${fd(o.inicio)} · Fim ${fd(o.fim)} · ${esc(o.endereco || '')} · Engenheiro: ${esc(o.engenheiro || '—')}</p></div>`;
  },
  crono: (o, k) => {
    const ets = k.et.sort(by(e => +e.ordem || 0)),
      a = pd(o.inicio),
      b = pd(o.fim),
      span = b && a ? b - a : 1,
      pos = s => clamp(((pd(s) - a) / span) * 100);
    const tp = pos(today()),
      pw = sum(ets, e => e.peso);
    return `<div class="row mb12">${podeObra('obras.etapas', o) ? `<button class="btn" data-act="novaEtapa" data-o="${esc(o.id)}">Nova etapa</button>` : ''}<span class="sm ${Math.abs(pw - 100) > 0.5 && ets.length ? 'r' : 'mut'}">Soma dos pesos: ${num(pw, 1)}% do valor contratual${Math.abs(pw - 100) > 0.5 && ets.length ? ' — ajuste para 100%' : ''}</span></div>
  ${
    ets.length
      ? `<div class="card"><div class="gantt">${ets
          .map(e => {
            const l = pos(e.inicio),
              w = Math.max(1.5, pos(e.fim) - l);
            return `<div class="gr"><span><b>${esc(e.nome)}</b><br><span class="sm mut">${fd(e.inicio)} → ${fd(e.fim)}</span></span><div class="gt"><div class="p" style="left:${l}%;width:${w}%"><i style="width:${clamp(+e.avanco)}%"></i></div><span class="hj" style="left:${tp}%" title="Hoje"></span></div></div>`;
          })
          .join('')}</div><p class="sm mut">Barra preenchida = avanço físico informado. Linha laranja = hoje.</p></div>`
      : ''
  }
  <div class="mt16">${tbl(
    [
      ['#', e => esc(e.ordem)],
      ['Etapa', e => esc(e.nome)],
      ['Período', e => `${fd(e.inicio)} → ${fd(e.fim)}`],
      ['Peso', e => num(e.peso, 1) + '%', 'n'],
      ['Valor da etapa', e => brl((o.valor * (+e.peso || 0)) / 100), 'n'],
      ['Orçado (custo)', e => brl(e.orcado), 'n'],
      [
        'Avanço',
        e => {
          const pv = etapaPrev(e),
            dv = (+e.avanco || 0) - pv;
          return `${num(e.avanco, 0)}% ${pill((dv >= 0 ? '+' : '') + num(dv, 0) + ' pp', dv < -15 ? 'r' : dv < -5 ? 'y' : 'g')}`;
        }
      ],
      [
        '',
        e =>
          (podeObra('obras.etapas', o) ? `<button class="btn s sm" data-act="editEtapa" data-id="${esc(e.id)}">Atualizar</button>` : '') +
          (podeApagar() ? ' ' + btnApagar('etapas', e.id, 'Apagar', 1) : '')
      ]
    ],
    ets,
    'Nenhuma etapa cadastrada.'
  )}</div>`;
  },
  orc: o => {
    const doc = get('orcamentos', o.id),
      it = (doc?.itens || []).slice().sort(by(i => +i.total, -1)),
      tot = sum(it, i => i.total);
    let ac = 0;
    const abc = it.map(i => {
      ac += +i.total;
      const p = pct(ac, tot);
      return { ...i, p, cl: p - pct(i.total, tot) < 80 ? 'A' : p - pct(i.total, tot) < 95 ? 'B' : 'C' };
    });
    const cnt = c => abc.filter(i => i.cl === c);
    return `<div class="row mb12">${podeObra('obras.edit', o) || podeObra('obras.etapas', o) ? `<label class="btn">Importar planilha (Excel ou CSV)<input type="file" accept=".xlsx,.xls,.csv" hidden data-ch="impOrc" data-o="${esc(o.id)}"></label>` : ''}${it.length ? `<button class="btn s" data-act="expOrc" data-o="${esc(o.id)}">Exportar</button>` : ''}<span class="sm mut">Colunas reconhecidas: Código, Descrição, Unidade, Quantidade, Preço unitário, Etapa.</span></div>
  ${
    it.length
      ? `<div class="kpis">${kpi('Total orçado (custo)', brlk(tot), it.length + ' itens')}${['A', 'B', 'C']
          .map(c =>
            kpi(
              'Curva ' + c,
              cnt(c).length + ' itens',
              num(
                pct(
                  sum(cnt(c), i => i.total),
                  tot
                ),
                0
              ) + '% do custo',
              c === 'A' ? 'y' : ''
            )
          )
          .join('')}</div>
  <div class="card"><h2>Curva ABC do orçamento</h2><p class="sm mut">Itens da classe A concentram ~80% do custo: é onde a cotação e o acompanhamento devem ser mais rigorosos.</p>${tbl(
    [
      ['Classe', i => pill(i.cl, i.cl === 'A' ? 'r' : i.cl === 'B' ? 'y' : 'n')],
      ['Código', i => esc(i.codigo)],
      ['Descrição', i => esc(i.descricao)],
      ['Etapa', i => esc(i.etapa || '')],
      ['Qtd.', i => num(i.qtd, 2) + ' ' + esc(i.unid || ''), 'n'],
      ['Preço unit.', i => brl(i.pu), 'n'],
      ['Total', i => brl(i.total), 'n'],
      ['% acum.', i => num(i.p, 1) + '%', 'n']
    ],
    abc
  )}</div>
  <p class="sm mut">Versões: ${(doc.versoes || []).map(v => `v${v.v} em ${fd(v.data)} (${esc(v.arquivo)}, ${v.n} itens)`).join(' · ')}</p>`
      : '<div class="empty">Nenhuma planilha importada. A planilha orçamentária vira a base de comparação com o gasto real.</div>'
  }`;
  },
  diario: o => {
    const ds = all('diario')
      .filter(d => d.obraId === o.id)
      .sort(by(d => d.data, -1));
    return (
      `<div class="row mb12">${podeObra('obras.diario', o) ? `<button class="btn" data-act="novoDiario" data-o="${esc(o.id)}">Registrar dia</button>` : ''}</div>` +
      tbl(
        [
          ['Data', d => `<b>${fd(d.data)}</b>`],
          ['Clima', d => esc(d.clima)],
          ['Efetivo', d => num(d.efetivo) + ' pessoas', 'n'],
          ['Atividades', d => esc(d.atividades).slice(0, 140)],
          ['Ocorrências', d => esc(d.ocorrencias || '—')],
          [
            '',
            d =>
              `<button class="btn s sm" data-act="verRDO" data-id="${esc(d.id)}">Ver RDO</button>` +
              (podeExcluirRDO(d) ? ` <button class="btn d sm" data-act="delRDO" data-id="${esc(d.id)}">Excluir</button>` : '')
          ]
        ],
        ds,
        'Nenhum registro no diário de obra.'
      )
    );
  },
  med: (o, k) => {
    const ms = all('medicoes')
      .filter(m => m.obraId === o.id)
      .sort(by(m => +m.numero));
    return (
      `<div class="row mb12">${podeObra('obras.etapas', o) ? `<button class="btn" data-act="novaMed" data-o="${esc(o.id)}">Gerar medição</button>` : ''}<span class="sm mut">Avanço físico atual ${num(k.fis, 1)}% · já medido ${num(
        sum(
          ms.filter(m => m.status !== 'Glosada'),
          m => m.pct
        ),
        1
      )}%</span></div>` +
      tbl(
        [
          ['Nº', m => esc(m.numero)],
          ['Período', m => `${fd(m.ini)} → ${fd(m.fim)}`],
          ['% medido', m => num(m.pct, 2) + '%', 'n'],
          ['Valor', m => brl(m.valor), 'n'],
          ['Glosa', m => (m.glosa ? brl(m.glosa) : '—'), 'n'],
          ['Status', m => pill(m.status, m.status === 'Aprovada' ? 'g' : m.status === 'Glosada' ? 'r' : 'y')],
          [
            '',
            m =>
              (podeObra('obras.etapas', o) || podeObra('fin.edit', o)
                ? `<button class="btn s sm" data-act="statusMed" data-id="${esc(m.id)}">Atualizar</button>`
                : '') + (podeApagar() ? ' ' + btnApagar('medicoes', m.id, 'Apagar', 1) : '')
          ]
        ],
        ms,
        'Nenhuma medição gerada.'
      )
    );
  },
  docs: o => arquivoHTML(o.id),
  docsAntigo: o => {
    const ds = all('documentos')
      .filter(d => d.obraId === o.id)
      .sort(by(d => d.tipo + d.nome + pad(+d.versao || 1, 3)));
    return (
      `<div class="row mb12">${can('obras.edit') || can('obras.etapas') ? `<button class="btn" data-act="novoDoc" data-o="${esc(o.id)}">Adicionar documento</button>` : ''}</div>` +
      tbl(
        [
          ['Tipo', d => esc(d.tipo)],
          ['Documento', d => `<b>${esc(d.nome)}</b> ${anexo(d.arquivo)}`],
          ['Versão', d => 'v' + esc(d.versao || 1)],
          ['Validade', d => (d.validade ? `${fd(d.validade)} ${pill(dl(diff(d.validade)), lvl(diff(d.validade), 30))}` : '—')],
          ['Enviado', d => fd(d.criado)],
          [
            '',
            d =>
              can('obras.edit') || can('obras.etapas')
                ? `<button class="btn s sm" data-act="novaVersao" data-id="${esc(d.id)}">Nova versão</button>`
                : ''
          ]
        ],
        ds,
        'Nenhum documento. Guarde aqui edital, contrato, ordem de serviço, ARTs/RRTs, licenças e alvarás.'
      )
    );
  },
  equipe: o => tabelaFunc(all('funcionarios').filter(f => f.obraId === o.id && f.status !== 'Desligado')),
  compras: o => tabelaPedidos(all('pedidos').filter(p => p.obraId === o.id)),
  fin: o =>
    tabelaLanc(
      LANC()
        .filter(l => l.obraId === o.id)
        .sort(by(l => l.venc, -1))
    ),
  ativos: o => tabelaAtivos(all('ativos').filter(a => a.local === o.id))
};
const FETAPA = [
  ['ordem', 'Ordem', 'num'],
  ['nome', 'Etapa', 'text', 0, '*'],
  ['inicio', 'Início previsto', 'date', 0, '*'],
  ['fim', 'Fim previsto', 'date', 0, '*'],
  ['peso', 'Peso no valor contratual (%)', 'num', 0, '*'],
  ['orcado', 'Custo orçado da etapa (R$)', 'money'],
  ['avanco', 'Avanço físico realizado (%)', 'num']
];
A.novaEtapa = d =>
  openForm({
    title: 'Nova etapa',
    fields: FETAPA,
    obj: { obraId: d.o, ordem: all('etapas').filter(e => e.obraId === d.o).length + 1, avanco: 0 },
    onSave: o => {
      if (o.fim < o.inicio) throw 'Fim antes do início.';
      return put('etapas', o);
    }
  });
A.editEtapa = d =>
  openForm({
    title: 'Atualizar etapa',
    sub: 'Informe o percentual de avanço físico medido em campo.',
    fields: FETAPA,
    obj: get('etapas', d.id),
    onSave: o => {
      o.avanco = clamp(+o.avanco || 0);
      return put('etapas', o, 'Atualizou avanço');
    }
  });
A.impOrc = async (d, t) => {
  const f = t.files[0];
  if (!f) return;
  try {
    await lib(XLSX_URL);
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const hi = rows.findIndex(r => r.some(c => /descri/.test(norm(c))));
    if (hi < 0) throw new Error('Não encontrei a coluna “Descrição”.');
    const H = rows[hi].map(norm),
      col = re => H.findIndex(h => re.test(h));
    const c = {
      cod: col(/^(cod|item)/),
      desc: col(/descri/),
      un: col(/^un/),
      q: col(/^(quant|qtd|qtde)/),
      pu: col(/(unit|p\.? ?u)/),
      tot: col(/^(total|valor total|preco total)/),
      et: col(/etapa|grupo/)
    };
    const nn = v =>
      typeof v === 'number'
        ? v
        : +String(v)
            .replace(/[R$\s]/g, '')
            .replace(/\.(?=\d{3}(\D|$))/g, '')
            .replace(',', '.') || 0;
    const itens = rows
      .slice(hi + 1)
      .filter(r => r[c.desc] && (nn(r[c.q]) || nn(r[c.tot])))
      .map(r => {
        const q = nn(r[c.q]),
          pu = c.pu >= 0 ? nn(r[c.pu]) : 0;
        return {
          codigo: c.cod >= 0 ? String(r[c.cod]) : '',
          descricao: String(r[c.desc]),
          unid: c.un >= 0 ? String(r[c.un]) : '',
          qtd: q,
          pu,
          total: c.tot >= 0 && nn(r[c.tot]) ? nn(r[c.tot]) : q * pu,
          etapa: c.et >= 0 ? String(r[c.et]) : ''
        };
      });
    if (!itens.length) throw new Error('Nenhum item com quantidade encontrado.');
    const prev = clone(get('orcamentos', d.o) || { versoes: [] });
    const v = (prev.versoes || []).length + 1;
    await put(
      'orcamentos',
      {
        id: d.o,
        obraId: d.o,
        itens,
        versoes: [...(prev.versoes || []), { v, data: today(), arquivo: f.name, n: itens.length, uid: me.id }]
      },
      'Importou planilha orçamentária v' + v
    );
    toast(`${itens.length} itens importados (versão ${v})`);
  } catch (e) {
    toast('Importação falhou: ' + e.message);
  }
  t.value = '';
};
A.expOrc = d =>
  exportar(
    'orcamento-' + obraNome(d.o).slice(0, 30),
    orcItens(d.o).map(i => ({
      Código: i.codigo,
      Descrição: i.descricao,
      Unidade: i.unid,
      Quantidade: i.qtd,
      'Preço unitário': i.pu,
      Total: i.total,
      Etapa: i.etapa
    }))
  );
const FDIARIO = [
  ['data', 'Data', 'date', 0, '*'],
  [
    'clima',
    'Condições climáticas',
    'sel',
    ['Ensolarado', 'Nublado', 'Chuva leve', 'Chuva forte — paralisação parcial', 'Chuva forte — sem trabalho']
  ],
  ['efetivo', 'Efetivo presente (pessoas)', 'num', 0, '*'],
  ['horas', 'Horas trabalhadas (total da equipe)', 'num'],
  ['atividades', 'Tarefas executadas', 'area', 0, '*'],
  ['materiais', 'Materiais recebidos / consumidos', 'area'],
  ['ocorrencias', 'Ocorrências', 'area'],
  ['assinado', 'Responsável confirma as informações deste RDO', 'bool']
];
function rdoEqNomes(r) {
  return [
    ...(r.equipeNomes || []),
    ...String(r.equipeOutros || '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
  ];
}
const eqTxt = r => {
  const n = rdoEqNomes(r);
  return n.length ? n.map(x => '- ' + x).join('\n') : '—';
};
function rdoFotosHTML(r) {
  const f = r.fotos || [];
  return f.length
    ? `<h3 style="font-size:16px;margin-top:12px">Fotos dos serviços (${f.length})</h3><div class="rdoFotos">${f.map(x => `<figure class="rdoF"><a href="/_blob/${encodeURIComponent(x.id)}" target="_blank" rel="noopener"><img src="/_blob/${encodeURIComponent(x.id)}" alt="${esc(x.legenda || x.nome)}" loading="lazy"></a><figcaption>${esc(x.legenda || '')}</figcaption></figure>`).join('')}</div>`
    : '';
}
function rdoForm(title, obj) {
  const ob = obj.obraId,
    ja = obj.equipe || [];
  const F = all('funcionarios')
    .filter(f => (f.status !== 'Desligado' && f.obraId === ob) || ja.includes(f.id))
    .sort(by(f => f.nome));
  const sel = new Set(obj.id ? ja : F.filter(f => f.status === 'Ativo').map(f => f.id));
  let fotos = (obj.fotos || []).map(x => ({ ...x }));
  const extra = `<div class="fld w mt14">Funcionários que trabalharam no dia *<div class="rdoEq">${F.map(f => `<label class="fld chk"><input type="checkbox" name="eq" value="${esc(f.id)}"${sel.has(f.id) ? ' checked' : ''}> <span>${esc(f.nome)}<br><span class="sm mut">${esc(f.funcao || '')}</span></span></label>`).join('') || '<span class="sm mut">Nenhum funcionário cadastrado nesta obra.</span>'}</div><textarea name="eqOutros" placeholder="Outros que trabalharam (terceirizados, diaristas): um nome por linha">${esc(obj.equipeOutros || '')}</textarea></div>
  <div class="fld w mt14">Fotos dos serviços, com legenda${assets ? `<input type="file" accept="image/*" multiple id="rdoFotoIn">` : '<span class="sm mut">Seu acesso não permite enviar fotos aqui.</span>'}<div class="rdoFotos" id="rdoFotos"></div></div>`;
  openForm({
    title,
    fields: FDIARIO,
    obj,
    extra,
    after: fm => {
      const box = fm.querySelector('#rdoFotos'),
        inp = fm.querySelector('#rdoFotoIn');
      const draw = () => {
        box.innerHTML = fotos
          .map(
            (x, i) =>
              `<div class="rdoF"><img src="${esc(x.url || '/_blob/' + encodeURIComponent(x.id))}" alt=""><input class="inp" data-i="${i}" placeholder="Legenda: serviço e local" value="${esc(x.legenda || '')}"><button type="button" class="btn d sm" data-rm="${i}">Remover foto</button></div>`
          )
          .join('');
      };
      box.addEventListener('input', e => {
        const i = e.target.dataset.i;
        if (i != null) fotos[+i].legenda = e.target.value;
      });
      box.addEventListener('click', e => {
        const i = e.target.dataset.rm;
        if (i != null) {
          fotos.splice(+i, 1);
          draw();
        }
      });
      if (inp)
        inp.onchange = () => {
          for (const f of inp.files) fotos.push({ file: f, nome: f.name, url: URL.createObjectURL(f), legenda: '' });
          inp.value = '';
          draw();
        };
      const ef = fm.elements.efetivo,
        cnt = () => {
          ef.value =
            fm.querySelectorAll('input[name=eq]:checked').length + fm.elements.eqOutros.value.split('\n').filter(s => s.trim()).length;
        };
      fm.addEventListener('change', e => {
        if (e.target.name === 'eq') cnt();
      });
      fm.elements.eqOutros.addEventListener('input', cnt);
      if (!obj.id) cnt();
      draw();
    },
    onSave: async (o, fm) => {
      const eq = [...fm.querySelectorAll('input[name=eq]:checked')].map(x => x.value),
        outros = fm.elements.eqOutros.value.trim();
      if (!eq.length && !outros) throw 'Marque ou escreva o nome de quem trabalhou no dia.';
      if (fotos.some(x => !String(x.legenda || '').trim())) throw 'Escreva a legenda de cada foto.';
      const bt = fm.querySelector('#fok'),
        out = [];
      for (let i = 0; i < fotos.length; i++) {
        const x = fotos[i];
        if (x.file) {
          bt.textContent = `Enviando foto ${i + 1}/${fotos.length}…`;
          const up = await assets.upload(x.file);
          x.id = up.id;
          delete x.file;
        }
        out.push({ id: x.id, nome: x.nome, legenda: x.legenda.trim() });
      }
      o.equipe = eq;
      o.equipeNomes = eq.map(funcNome);
      o.equipeOutros = outros;
      o.fotos = out;
      if (o.assinado) o.assinadoPor = o.assinadoPor || me.id;
      return put('diario', o);
    }
  });
}
A.novoDiario = d => rdoForm('Diário de obra — RDO', { obraId: d.o, data: today(), clima: 'Ensolarado' });
A.verRDO = d => {
  const r = get('diario', d.id),
    o = get('obras', r.obraId) || {};
  const txt = `RELATÓRIO DIÁRIO DE OBRA (RDO)\nObra: ${o.nome}\nContratante: ${o.orgao} — ${o.processo || ''}\nData: ${fd(r.data)}   Clima: ${r.clima}\nEfetivo: ${r.efetivo} pessoas   Horas: ${r.horas || '—'}\n\nEquipe presente:\n${eqTxt(r)}\n\nTarefas executadas:\n${r.atividades}\n\nMateriais recebidos/consumidos:\n${r.materiais || '—'}\n\nOcorrências:\n${r.ocorrencias || '—'}${(r.fotos || []).length ? '\n\nFotos dos serviços:\n' + r.fotos.map((f, i) => i + 1 + '. ' + f.legenda).join('\n') : ''}\n\n${r.assinado ? 'Assinado digitalmente por ' + quem(r.assinadoPor) + ' em ' + fd(r.upd) : 'Não assinado'}`;
  modal(
    `<h3>RDO de ${fd(r.data)}</h3><pre style="white-space:pre-wrap;background:var(--bg);padding:14px;border-radius:10px;font-size:14px">${esc(txt)}</pre>${rdoFotosHTML(r)}<div class="acts"><button class="btn s" data-act="close">Fechar</button>${podeExcluirRDO(r) ? `<button class="btn d" data-act="delRDO" data-id="${esc(r.id)}">Excluir RDO</button>` : ''}${can('obras.diario') ? `<button class="btn s" data-act="editDiario" data-id="${esc(r.id)}">Editar</button>` : ''}<button class="btn" id="cpR">Copiar texto</button></div>`
  );
  $('#cpR').onclick = () =>
    navigator.clipboard.writeText(txt).then(
      () => toast('RDO copiado'),
      () => toast('Não foi possível copiar')
    );
};
A.editDiario = d => rdoForm('Editar RDO', clone(get('diario', d.id)));
// excluir RDO: só o administrador e a Direção (can('admin')), com aviso claro de que não tem volta; obra encerrada fica só para consulta
const podeExcluirRDO = r => !!r && can('admin') && !encerrada(r.obraId);
A.delRDO = d => {
  const r = get('diario', d.id);
  if (!r) return;
  if (!podeExcluirRDO(r)) {
    toast(
      encerrada(r.obraId) ? 'A obra está encerrada: o RDO fica só para consulta.' : 'Só o administrador e a Direção podem excluir RDO.'
    );
    return;
  }
  const o = get('obras', r.obraId) || {};
  modal(`<h3 class="r">Excluir o RDO de ${fd(r.data)}?</h3>
  <div class="card rdoDel"><p><b>Atenção: você está EXCLUINDO o Relatório Diário de Obra (RDO)</b> de <b>${fd(r.data)}</b> da obra <b>${esc(o.nome || '')}</b>.</p>
  <p><b>Esta ação é definitiva e NÃO tem como voltar atrás.</b> O RDO não vai para a lixeira e não pode ser restaurado: a equipe do dia, as atividades, os materiais, as ocorrências e as fotos deste RDO deixam de existir no sistema.</p>
  <p class="sm">Fica registrado na auditoria quem excluiu, quando e o motivo.</p></div>
  <label class="fld w mt12">Motivo da exclusão *<textarea id="rdoDelMot" placeholder="Ex.: RDO lançado em duplicidade no mesmo dia"></textarea></label>
  <label class="fld chk w mt10"><input type="checkbox" id="rdoDelOk"> Tenho certeza: quero excluir este RDO para sempre.</label>
  <p class="err" id="rdoDelErr"></p>
  <div class="acts"><button class="btn s" data-act="close">Cancelar</button><button class="btn d" id="rdoDelGo" disabled>Excluir RDO definitivamente</button></div>`);
  const ok = $('#rdoDelOk'),
    mot = $('#rdoDelMot'),
    go = $('#rdoDelGo');
  const libera = () => (go.disabled = !(ok.checked && mot.value.trim().length >= 5));
  ok.onchange = libera;
  mot.oninput = libera;
  go.onclick = async () => {
    if (!podeExcluirRDO(r) || !ok.checked || mot.value.trim().length < 5) return;
    go.disabled = true;
    go.textContent = 'Excluindo…';
    try {
      await delDefinitivo('diario', r.id, 'Excluiu RDO definitivamente', `${fd(r.data)} · ${o.nome || ''} · motivo: ${mot.value.trim()}`);
      closeModal();
      toast('RDO excluído definitivamente');
    } catch (e) {
      $('#rdoDelErr').textContent = 'Não foi possível excluir: ' + ((e && e.message) || e);
      go.disabled = false;
      go.textContent = 'Excluir RDO definitivamente';
    }
  };
};
A.novaMed = d => {
  const o = get('obras', d.o),
    k = ind(o),
    ms = all('medicoes').filter(m => m.obraId === o.id),
    ja = sum(
      ms.filter(m => m.status !== 'Glosada'),
      m => m.pct
    ),
    p = Math.max(0, k.fis - ja);
  const ult = ms.sort(by(m => m.fim, -1))[0];
  openForm({
    title: 'Gerar medição',
    sub: `Sugestão pelo avanço físico: ${num(k.fis, 2)}% executado − ${num(ja, 2)}% já medido = ${num(p, 2)}%. Ao salvar, a medição entra em Contas a receber.`,
    fields: [
      ['numero', 'Nº da medição', 'num', 0, '*'],
      ['ini', 'Início do período', 'date', 0, '*'],
      ['fim', 'Fim do período', 'date', 0, '*'],
      ['pct', '% do contrato a medir', 'num', 0, '*'],
      ['receb', 'Recebimento previsto', 'date', 0, '*']
    ],
    obj: { numero: ms.length + 1, ini: ult ? addD(ult.fim, 1) : o.inicio, fim: today(), pct: +p.toFixed(2), receb: addD(today(), 30) },
    onSave: async m => {
      m.obraId = o.id;
      m.valor = +((o.valor * m.pct) / 100).toFixed(2);
      m.status = 'Enviada à fiscalização';
      const l = await put('lancamentos', {
        tipo: 'receber',
        obraId: o.id,
        cc: o.cc,
        descricao: `Medição nº ${m.numero} — ${o.nome}`,
        fornecedor: o.orgao,
        valor: m.valor,
        venc: m.receb,
        valorPago: 0,
        origem: 'medicao'
      });
      m.lancId = l.id;
      await put('medicoes', m);
    }
  });
};
A.statusMed = d =>
  openForm({
    title: 'Atualizar medição',
    fields: [
      ['status', 'Status', 'sel', ['Enviada à fiscalização', 'Aprovada', 'Aprovada com glosa', 'Glosada']],
      ['glosa', 'Valor glosado (R$)', 'money'],
      ['obs', 'Observação da fiscalização', 'area']
    ],
    obj: get('medicoes', d.id),
    onSave: async m => {
      await put('medicoes', m, 'Medição: ' + m.status);
      const l = m.lancId && get('lancamentos', m.lancId);
      if (l) {
        const n = clone(l);
        n.valor = m.status === 'Glosada' ? 0 : +(m.valor - (+m.glosa || 0)).toFixed(2);
        n.cancelado = m.status === 'Glosada';
        await put('lancamentos', n, 'Ajustou pela medição');
      }
    }
  });
const FDOC = [
  [
    'tipo',
    'Tipo',
    'sel',
    [
      'Edital',
      'Contrato',
      'Ordem de serviço',
      'ART/RRT',
      'Licença',
      'Alvará',
      'Planilha orçamentária',
      'Aditivo',
      'Garantia contratual',
      'Outro'
    ]
  ],
  ['nome', 'Nome do documento', 'text', 0, '*'],
  ['validade', 'Validade (se houver)', 'date'],
  ['arquivo', 'Arquivo', 'anexo'],
  ['obs', 'Observação', 'area']
];
A.novoDoc = d =>
  openForm({
    title: 'Adicionar documento',
    fields: FDOC,
    obj: { obraId: d.o, tipo: 'Edital', versao: 1 },
    onSave: o => put('documentos', o)
  });
A.novaVersao = d => {
  const old = get('documentos', d.id);
  openForm({
    title: 'Nova versão — ' + old.nome,
    sub: 'A versão anterior fica no histórico.',
    fields: FDOC,
    obj: { ...clone(old), id: undefined, versao: (+old.versao || 1) + 1, arquivo: null },
    onSave: o => {
      delete o.id;
      return put('documentos', o, 'Nova versão v' + o.versao);
    }
  });
};

A.irAvaliar = () => {
  UI.tab.financeiro = 'avaliar';
  LS.set('og.tab', UI.tab);
  location.hash = 'financeiro';
  render();
};
A.abrirLanc = d => {
  const l = get('lancamentos', d.id);
  if (!l) {
    location.hash = 'financeiro';
    return;
  }
  if (l.tipo === 'receber') {
    UI.tab.financeiro = 'receber';
    UI.q.finSt = 'abertos';
    UI.q.fin = '';
  } else if (arquivado(l)) UI.tab.financeiro = 'avaliar';
  else {
    UI.tab.financeiro = 'relacao';
    UI.q.relMes = (l.venc || today()).slice(0, 7);
    UI.q.relCC = '';
    UI.q.relSt = '';
    UI.q.relFonte = '';
    UI.q.rel = '';
  }
  LS.set('og.tab', UI.tab);
  UI.hl = l.id;
  UI.hlGo = 1;
  if (location.hash === '#financeiro') render();
  else location.hash = 'financeiro';
};
function marcarLanc(v) {
  if (v !== 'financeiro') {
    UI.hl = null;
    return;
  }
  if (!UI.hl) return;
  const sel = '#view [data-act="verLanc"][data-id="' + CSS.escape(UI.hl) + '"]',
    a = document.querySelector(sel);
  if (!a) return;
  a.closest('tr').classList.add('hl');
  if (UI.hlGo) {
    UI.hlGo = 0;
    setTimeout(() => {
      const x = document.querySelector(sel);
      if (x) x.closest('tr').scrollIntoView({ block: 'center' });
    }, 0);
  }
}
A.irImport = () => {
  UI.tab.financeiro = 'imp';
  LS.set('og.tab', UI.tab);
  location.hash = 'financeiro';
  render();
};
