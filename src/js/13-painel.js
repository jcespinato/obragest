// ================= PAINEL =================
VIEWS.painel = () => {
  const obras = all('obras').filter(o => o.status !== 'Concluída' && o.status !== 'Encerrada' && fo({ obraId: o.id }));
  if (!all('obras').length) return vazioInicial();
  const al = myAlerts(),
    crit = al.filter(a => a.nivel === 'r').length;
  const ks = obras.map(o => ({ o, k: ind(o) }));
  const orc = sum(ks, x => x.k.orcado),
    real = sum(ks, x => x.k.real),
    contr = sum(obras, o => o.valor);
  const pag7 = all('lancamentos').filter(
    l => l.tipo === 'pagar' && aberto(l) && fo(l) && diff(l.venc) <= 7 && !arquivado(l) && podeVerL(l)
  );
  const irreg = all('funcionarios').filter(f => f.status === 'Ativo' && fo(f) && !conf(f).liberado).length;
  const t = crit
    ? `${crit} ${crit > 1 ? 'pendências críticas pedem' : 'pendência crítica pede'} ação hoje`
    : al.length
      ? 'Nada crítico hoje — ' + al.length + ' itens para acompanhar'
      : 'Tudo em dia nas obras';
  return (
    head(
      t,
      `${esc(rolesLabel())} · ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`,
      can('obras.edit') ? `<button class="btn" data-act="novaObra">Nova obra</button>` : ''
    ) +
    `<div class="kpis">${kpi('Obras em andamento', num(obras.length), brlk(contr) + ' contratados')}${kpi('Custo real × orçado', num(pct(real, orc), 0) + '%', `${brlk(real)} de ${brlk(orc)}`, pct(real, orc) > 100 ? 'r' : '')}${kpi('A pagar em 7 dias', brlk(sum(pag7, l => l.valor - (+l.valorPago || 0))), pag7.length + ' títulos', pag7.some(l => diff(l.venc) < 0) ? 'r' : pag7.length ? 'y' : '')}${kpi('Funcionários irregulares', num(irreg), 'ASO, EPI ou treinamento', irreg ? 'r' : '')}${kpi('Pendências', num(al.length), crit + ' críticas', crit ? 'r' : al.length ? 'y' : '')}</div>
  ${urgentesHTML()}<div class="grid2">${obrasGastosHTML()}
  ${atencaoHTML(al)}</div>
  ${can('v:fin') ? `<div class="card mt16"><h2>Fluxo de caixa</h2>${fluxoHTML(6)}</div>` : ''}`
  );
};
// ===== Painel: contas a pagar somadas por tipo (descrição) e por mês =====
const PAG_MODS = ['Financeiro', 'Financeiro · Aprovação', 'Financeiro · Autorização'];
const mesNome = m => {
  if (!/^\d{4}-\d{2}$/.test(m)) return 'Sem data';
  const [y, mm] = m.split('-');
  const s = new Date(+y, +mm - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1) + '/' + y;
};
function gruposPagar() {
  const hoje = today(),
    G = {};
  all('lancamentos')
    .filter(l => l.tipo === 'pagar' && aberto(l) && fo(l) && !arquivado(l))
    .forEach(l => {
      const k =
        normTxt(l.descricao)
          .replace(/[^a-z0-9 ]/g, '')
          .replace(/\s+/g, ' ')
          .trim() || 'sem descricao';
      const g = (G[k] = G[k] || { k, nomes: {}, meses: {}, total: 0, n: 0, atraso: 0, aprov: 0, aprovV: 0 });
      g.nomes[l.descricao || '(sem descrição)'] = (g.nomes[l.descricao || '(sem descrição)'] || 0) + 1;
      const m = /^\d{4}-\d{2}/.test(l.venc || '') ? l.venc.slice(0, 7) : 'sem data',
        x = (g.meses[m] = g.meses[m] || { m, total: 0, n: 0, atraso: 0, aprovV: 0 }),
        s = saldoL(l);
      x.total += s;
      x.n++;
      g.total += s;
      g.n++;
      if (l.venc && l.venc < hoje) {
        x.atraso += s;
        g.atraso += s;
      }
      if (precisaAprov(l)) {
        g.aprov++;
        g.aprovV += s;
        x.aprovV += s;
      }
    });
  const cur = hoje.slice(0, 7),
    ord = m => (m === cur ? '0' : m < cur ? '1' + (9999 - +m.slice(0, 4)) + (99 - +m.slice(5, 7)) : '2' + m);
  return Object.values(G)
    .map(g => ({
      ...g,
      nome: Object.entries(g.nomes).sort((a, b) => b[1] - a[1])[0][0],
      meses: Object.values(g.meses).sort(by(x => ord(x.m)))
    }))
    .sort(by(g => -g.total));
}
function grupoHTML(g) {
  const cur = today().slice(0, 7);
  return `<div class="pg"><button type="button" class="pgh" data-act="painelGrupo" data-q="${esc(g.nome)}" title="Ver as contas no Financeiro"><b>${esc(g.nome)}</b><span>${brl(g.total)}</span></button>
  ${g.meses
    .map(x => {
      const st = x.m === 'sem data' ? '' : x.m < cur ? 'atrasado' : x.m === cur ? 'mês atual' : 'a vencer';
      const lv = x.m < cur ? 'r' : x.atraso > 0.005 ? 'y' : '';
      return `<div class="pgm ${lv}"><span>${esc(mesNome(x.m))}${st ? ` <em>${st}</em>` : ''}<small>${x.n} conta${x.n > 1 ? 's' : ''}${x.m === cur && x.atraso > 0.005 ? ` · ${brl(x.atraso)} já vencido` : ''}${x.aprovV > 0.005 ? `<br>${x.total - x.aprovV > 0.005 ? brl(x.total - x.aprovV) + ' liberado · ' : ''}<span class="pga">${brl(x.aprovV)} aguardando liberação</span>` : ''}</small></span><b>${brl(x.total)}</b></div>`;
    })
    .join('')}
  </div>`;
}
function atencaoHTML(al) {
  const C = pendCompras();
  if (!can('v:fin')) return C ? comprasPainelHTML(C, al) : `<div class="card"><h2>O que precisa de atenção</h2>${alList(al, 8)}</div>`;
  const G = gruposPagar(),
    tot = sum(G, g => g.total),
    atr = sum(G, g => g.atraso),
    outros = al.filter(a => !(a.lid && PAG_MODS.includes(a.mod)));
  const antigos = all('lancamentos').filter(l => l.tipo === 'pagar' && aberto(l) && fo(l) && arquivado(l));
  return `<div class="card"><h2>O que precisa de atenção</h2>
  <p class="sm" style="margin:0 0 10px">Contas a pagar em aberto, <b>somadas por tipo e por mês</b>: <b>${brl(tot)}</b>${atr > 0.005 ? ` · <b class="r">${brl(atr)} em atraso</b>` : ''}. Entram <b>todas</b> as contas em aberto, liberadas ou ainda aguardando liberação. Toque num tipo para ver as contas.</p>
  ${G.length ? G.slice(0, 8).map(grupoHTML).join('') + (G.length > 8 ? `<details class="pgmais"><summary>Ver mais ${G.length - 8} tipo(s) · ${brl(sum(G.slice(8), g => g.total))}</summary>${G.slice(8).map(grupoHTML).join('')}</details>` : '') : '<div class="empty">Nenhuma conta a pagar em aberto.</div>'}
  ${antigos.length ? `<p class="sm mut" style="margin-top:8px">Fora desta soma: ${antigos.length} conta(s) vencidas há mais de ${cfg().diasArquivo || 90} dias (${brl(sum(antigos, saldoL))}), guardadas em <a href="#" data-act="irAvaliar">A avaliar</a>.</p>` : ''}
  ${C ? comprasResumoHTML(C) : ''}
  ${
    outros.filter(x => !(C && COMPRAS_MODS.includes(x.mod))).length
      ? `<h3 style="font-size:15px;margin:16px 0 4px">Outros avisos</h3>${alList(
          outros.filter(x => !(C && COMPRAS_MODS.includes(x.mod))),
          6
        )}`
      : ''
  }</div>`;
}
// resumo de compras numa linha (Direção e Financeiro), com atalho para as Pendências
function comprasResumoHTML(C) {
  const atr = C.P.filter(C.atrasado).length,
    it = [`${num(C.P.length)} pedido(s) em aberto${atr ? ` (<b class="r">${atr} atrasado(s)</b>)` : ''}`];
  if (C.semNF.length) it.push(`<b class="r">${C.semNF.length} sem nota fiscal</b>`);
  if (C.semC.length) it.push(`${C.semC.length} pagas sem comprovante`);
  if (C.aut.length) it.push(`${C.aut.length} esperando o Financeiro`);
  if (C.esperaNF.length) it.push(`${C.esperaNF.length} esperando a nota fiscal`);
  return `<h3 style="font-size:15px;margin:16px 0 4px">Compras</h3><p class="sm" style="margin:0">${it.join(' · ')}. <a href="#pendencias">Ver em Pendências</a></p>`;
}
// painel de quem é de Compras (sem acesso ao Financeiro): pendências de compras no mesmo formato das contas
function comprasPainelHTML(C, al) {
  const outros = al.filter(a => !COMPRAS_MODS.includes(a.mod)),
    atr = C.P.filter(C.atrasado);
  const linha = (k, nome, sub, valor, lv) =>
    `<div class="pg"><button type="button" class="pgh" data-act="painelPend" data-k="${esc(k)}" title="Ver em Pendências"><b>${esc(nome)}</b><span${lv ? ` class="${lv}"` : ''}>${valor}</span></button><div class="pgm"><small>${sub}</small></div></div>`;
  const docs = [
    C.semNF.length
      ? linha(
          'pc:semnf',
          'Compras sem nota fiscal',
          `${C.semNF.length} compra(s) desde ${fd(C.desde)}`,
          brl(sum(C.semNF, l => +l.valor)),
          'r'
        )
      : '',
    C.semC.length
      ? linha(
          'pc:semc',
          'Compras pagas sem comprovante',
          `${C.semC.length} compra(s) desde ${fd(C.desde)}`,
          brl(sum(C.semC, l => +l.valor)),
          ''
        )
      : '',
    C.aut.length
      ? linha('pc:aut', 'Compras a prazo esperando o Financeiro', `${C.aut.length} compra(s)`, brl(sum(C.aut, l => +l.valor)), '')
      : '',
    C.esperaNF.length
      ? (pagas =>
          linha(
            'pc:esperanf',
            'Compras esperando a nota fiscal',
            `${C.esperaNF.length} compra(s)${pagas ? ` · <span class="r">${pagas} já paga(s)</span>` : ''}`,
            brl(sum(C.esperaNF, x => +x.n.total || 0)),
            pagas ? 'r' : ''
          ))(C.esperaNF.filter(x => x.pago).length)
      : '',
    C.notas.length ? linha('pc:notas', 'Notas com dados incompletos', `${C.notas.length} nota(s)`, num(C.notas.length), '') : ''
  ].join('');
  const ped = C.grupos
    .slice(0, 8)
    .map(g =>
      linha(
        'pc:m:' + g.k,
        g.nome,
        `${g.itens.length} pedido(s)${g.atr ? ` · <span class="r">${g.atr} atrasado(s)</span>` : ''}${g.apr ? ` · ${g.apr} aguardando aprovação` : ''} · ${esc([...new Set(g.itens.map(p => obraNome(p.obraId)))].slice(0, 3).join(', '))}`,
        g.total ? brl(g.total) : num(g.itens.length) + ' ped.',
        g.atr ? 'r' : ''
      )
    )
    .join('');
  return `<div class="card"><h2>O que precisa de atenção</h2>
  <p class="sm" style="margin:0 0 10px"><b>${num(C.P.length)}</b> pedido(s) de compra em aberto${atr.length ? ` · <b class="r">${atr.length} atrasado(s)</b>` : ''}. Toque num grupo para ver os itens em Pendências.</p>
  ${docs}${ped || '<div class="empty">Nenhum pedido de material em aberto.</div>'}${C.grupos.length > 8 ? `<p class="sm mut"><a href="#pendencias">Ver os outros ${C.grupos.length - 8} materiais</a></p>` : ''}
  ${outros.length ? `<h3 style="font-size:15px;margin:16px 0 4px">Outros avisos</h3>${alList(outros, 6)}` : ''}</div>`;
}
A.painelPend = d => {
  UI.pendOpen = UI.pendOpen || {};
  UI.pendOpen[d.k] = true;
  location.hash = 'pendencias';
};
A.painelGrupo = d => {
  UI.q.fin = d.q;
  UI.q.finSt = 'abertos';
  UI.tab.financeiro = 'pagar';
  LS.set('og.tab', UI.tab);
  if (location.hash === '#financeiro') render();
  else location.hash = 'financeiro';
};
function vazioInicial() {
  return (
    head(
      'Bem-vindo ao ObraGest',
      'Comece cadastrando a primeira obra. Tudo no sistema — funcionários, compras, pagamentos e ferramentas — se liga a ela.'
    ) +
    `<div class="grid2"><div class="card"><h2>Primeiros passos</h2><ol style="padding-left:20px;line-height:1.9;margin:0"><li>Cadastre a obra com os dados do edital</li><li>Importe a planilha orçamentária (Excel)</li><li>Monte o cronograma de etapas</li><li>Cadastre a equipe, os EPIs e os ASOs</li><li>Lance compras e pagamentos pela obra</li></ol><div class="row mt16">${can('obras.edit') ? `<button class="btn" data-act="novaObra">Cadastrar primeira obra</button>` : '<span class="mut sm">Peça à Diretoria para cadastrar a primeira obra.</span>'}</div></div>
  <div class="card"><h2>Já tem a Relação de pagamentos?</h2><p class="mut">Importe a planilha de pagamentos: os centros de custo viram obras e todo o histórico financeiro entra no sistema.</p>${can('fin.edit') || can('config') ? '<button class="btn o" data-act="irImport">Importar planilha de pagamentos</button>' : '<span class="mut sm">Peça ao Financeiro para importar.</span>'}</div></div>`
  );
}
function fluxoHTML(n) {
  const meses = [];
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - (n - 1));
  for (let i = 0; i < n; i++) {
    meses.push(ymd(d).slice(0, 7));
    d.setMonth(d.getMonth() + 1);
  }
  const L = LANC().filter(l => !l.cancelado && fo(l));
  const MV = { receber: [], pagar: [] };
  L.forEach(l => movsL(l).forEach(([d, v]) => MV[l.tipo] && MV[l.tipo].push([d || '', v])));
  const rows = meses.map(m => {
    const ent = sum(
        MV.receber.filter(x => x[0].startsWith(m)),
        x => x[1]
      ),
      sai = sum(
        MV.pagar.filter(x => x[0].startsWith(m)),
        x => x[1]
      );
    return { m, ent, sai, saldo: ent - sai };
  });
  const atras = L.filter(l => aberto(l) && (l.venc || '') < meses[0]);
  const mx = Math.max(1, ...rows.map(r => Math.max(r.ent, r.sai)));
  const ml = m => {
    const [y, mm] = m.split('-');
    return new Date(+y, +mm - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
  };
  let acc = 0;
  return (
    tbl(
      [
        ['Mês', r => esc(ml(r.m))],
        [
          'Entradas (medições)',
          r =>
            `<div class="bars"><span>${brl(r.ent)}</span><div class="bar" style="--x:0"><i style="width:${pct(r.ent, mx)}%;background:var(--g)"></i></div></div>`
        ],
        ['Saídas (pagamentos)', r => `<div class="bars"><span>${brl(r.sai)}</span>${bar(pct(r.sai, mx), 'f')}</div>`],
        ['Saldo do mês', r => `<b class="${r.saldo < 0 ? 'r' : 'g'}">${brl(r.saldo)}</b>`, 'n'],
        [
          'Acumulado',
          r => {
            acc += r.saldo;
            return `<span class="${acc < 0 ? 'r' : ''}">${brl(acc)}</span>`;
          },
          'n'
        ]
      ],
      rows
    ) +
    (atras.length
      ? `<p class="sm r">Há ${atras.length} títulos em aberto de meses anteriores (${brl(sum(atras, l => (l.tipo === 'pagar' ? -1 : 1) * saldoL(l)))} líquido).</p>`
      : '') +
    `<p class="sm mut">Pagamentos já feitos contam na data em que foram pagos (com juros); o que está em aberto conta no vencimento.</p>`
  );
}

// ===== Painel: obras ativas e quanto já foi gasto em cada uma =====
// o avanço físico só aparece quando a obra tem planejamento e cronograma lançados (com avanço real); sem isso, um aviso
function obrasGastosHTML() {
  const ativas = all('obras')
    .filter(o => (o.status || 'Em andamento') === 'Em andamento' && fo({ obraId: o.id }))
    .sort(by(o => o.nome));
  const lin = ativas.map(o => {
    const k = ind(o),
      ls = LANC().filter(l => l.obraId === o.id && l.tipo === 'pagar' && !l.cancelado && podeVerL(l));
    const gasto = sum(ls, custoL),
      pago = sum(ls, pagoDe),
      apagar = sum(ls.filter(aberto), saldoL);
    const R = all('diario').filter(r => r.obraId === o.id && !r.auto),
      ult = R.map(r => r.data)
        .sort()
        .pop();
    return { o, k, gasto, pago, apagar, rdo: { hoje: R.some(r => r.data === today()), ult } };
  });
  const tot = sum(lin, x => x.gasto);
  const prazoLv = p => (p == null ? 'n' : p < 0 ? 'r' : p <= cfg().diasPrazoObra ? 'y' : 'g');
  return `<div class="card"><h2>Obras ativas: valores gastos</h2>${
    lin.length
      ? `<p class="sm" style="margin:0 0 10px">${lin.length} obra(s) em andamento · <b>${brl(tot)}</b> ${verTudoFin() ? 'gastos no total' : 'em materiais'} (pago e a pagar).</p>` +
        lin
          .map(
            ({ o, k, gasto, pago, apagar, rdo }) =>
              `<div class="al" style="cursor:pointer" data-act="go" data-h="obra-${esc(o.id)}">${dot(prazoLv(k.prazo))}<div class="t"><b>${esc(o.nome)}</b><small>${esc(o.orgao || '')}${o.orgao ? ' · ' : ''}${k.prazo == null ? 'sem prazo' : k.prazo < 0 ? 'prazo vencido' : k.prazo + ' dias de prazo'}</small>
              <div class="obgasto"><span>${verTudoFin() ? 'Total gasto' : 'Gasto em materiais'}</span><b>${brl(gasto)}</b></div>
              <small class="obrdo">${rdo.hoje ? pill('RDO de hoje ✓', 'g') : rdo.ult ? pill('RDO de hoje pendente', 'y') + ` <span class="mut">último ${fd(rdo.ult)}</span>` : '<span class="mut">sem RDO registrado</span>'}</small>
              <small>pago ${brl(pago)}${apagar > 0.005 ? ` · a pagar ${brl(apagar)}` : ''}${k.orcado ? ` · orçamento ${brlk(k.orcado)} (${num(pct(gasto, k.orcado), 0)}% usado)` : ''}</small>
              ${
                k.fis > 0
                  ? `<div class="bars" style="margin-top:8px"><span>Físico ${num(k.fis, 0)}% <em class="mut">previsto ${num(k.prev, 0)}%</em></span>${bar(k.fis)}</div>`
                  : '<small class="obfis">Avanço físico: é necessário criar o planejamento e o cronograma da obra.</small>'
              }</div></div>`
          )
          .join('')
      : '<div class="empty">Nenhuma obra em andamento.</div>'
  }</div>`;
}

// ===== Painel: compras urgentes sem cotação dos últimos 7 dias =====
function urgentesHTML() {
  if (!(can('v:compras') || can('v:fin'))) return '';
  const U = all('pedidos')
    .filter(p => p.semCotacao && p.aprovadoEm && diff(p.aprovadoEm) >= -7 && p.status !== 'Cancelado' && fo(p))
    .sort(by(p => p.aprovadoEm, -1));
  if (!U.length) return '';
  return `<div class="card mb16 urgcard"><h2>Compras urgentes sem cotação (últimos 7 dias)</h2><p class="sm" style="margin:0 0 8px">${U.length} compra(s) · <b>${brl(sum(U, p => +p.total || 0))}</b>. Feitas sem cotação por urgência: confira o motivo de cada uma.</p>${tbl(
    [
      ['Data', p => `<b>${fd(p.aprovadoEm)}</b>`],
      [
        'Item',
        p =>
          `<a href="#" data-act="verPed" data-id="${esc(p.id)}"><b>${esc(p.item)}</b></a><br><span class="sm mut">${esc(obraNome(p.obraId))}</span>`
      ],
      ['Fornecedor', p => esc(p.fornecedor || '—')],
      ['Quem comprou', p => esc(quem(p.aprovadoPor))],
      ['Motivo', p => esc(p.motivoUrgencia || '—')],
      ['Valor', p => brl(p.total), 'n']
    ],
    U
  )}</div>`;
}
