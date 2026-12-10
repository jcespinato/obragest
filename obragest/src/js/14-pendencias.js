// ================= PENDÊNCIAS =================
// Contas a pagar pendentes (atrasadas, vencendo, aguardando liberação ou autorização) agrupadas pelo tipo da despesa;
// cada grupo abre a lista com descrição, funcionário/fornecedor e centro de custo, e o valor leva ao item exato no Financeiro.
// Os demais avisos (RH, obras, almoxarifado…) ficam agrupados por área.
VIEWS.pendencias = () => {
  const todas = UI.q.pendTodas;
  const list = todas ? ALS.filter(fo) : myAlerts();
  const P = pendPagar(),
    G = gruposPend(P),
    C = pendCompras(),
    outros = list.filter(
      a => !(a.lid && PAG_MODS.includes(a.mod)) && !/^Financeiro · Autoriza/.test(a.mod) && !(C && COMPRAS_MODS.includes(a.mod))
    );
  const atr = P.filter(l => l.venc && diff(l.venc) < 0),
    lib = P.filter(precisaAprov),
    crit = outros.filter(a => a.nivel === 'r').length;
  const grp = {};
  outros.forEach(a => {
    const g = a.mod.split(' · ')[0];
    (grp[g] = grp[g] || []).push(a);
  });
  const areas = Object.entries(grp).sort(by(([g, l]) => (l.some(a => a.nivel === 'r') ? '0' : '1') + g));
  return (
    head(
      'Painel de pendências',
      `${can('v:fin') ? num(P.length) + ' conta(s) a pagar pendente(s) · ' : ''}${C ? num(C.P.length) + ' pedido(s) de compra em aberto · ' : ''}${num(outros.length)} outro(s) aviso(s)${crit ? ` · ${crit} crítico(s)` : ''}`,
      `<button class="btn s sm" data-act="pendAbrir" data-v="1">Abrir tudo</button><button class="btn s sm" data-act="pendAbrir" data-v="0">Fechar tudo</button><label class="fld chk" style="min-height:0"><input type="checkbox" data-ch="pendTodas"${todas ? ' checked' : ''}> Ver de todos os perfis</label>`
    ) +
    (can('v:fin')
      ? `<div class="kpis">${kpi('Contas a pagar pendentes', brlk(sum(P, saldoL)), num(P.length) + ' conta(s)', P.length ? 'y' : '')}${kpi('Atrasadas', brlk(sum(atr, saldoL)), num(atr.length) + ' conta(s)', atr.length ? 'r' : '')}${kpi('Aguardando liberação', num(lib.length), brlk(sum(lib, saldoL)), lib.length ? 'y' : '')}${kpi('Outros avisos', num(outros.length), crit + ' crítico(s)', crit ? 'r' : outros.length ? 'y' : '')}</div>
  <h2 class="pdt">Contas a pagar por tipo</h2><p class="sm mut" style="margin:-4px 0 10px">Toque num tipo para ver cada conta. Toque no valor para abrir a conta no Financeiro.</p>
  ${G.length ? G.map(pendGrupoHTML).join('') : '<div class="empty">Nenhuma conta a pagar pendente.</div>'}`
      : '') +
    pendComprasHTML(C, !can('v:fin')) +
    `<h2 class="pdt" style="margin-top:22px">Outros avisos</h2>${areas.length ? areas.map(([g, l]) => pendAreaHTML(g, l)).join('') : '<div class="empty">Nenhuma pendência. Tudo em dia.</div>'}` +
    `${pendArqHTML()}<p class="sm mut mt14">Os alertas são recalculados sempre que alguém altera um dado. Prazos usados: EPI ${cfg().diasEPI} d, treinamento ${cfg().diasTrein} d, ASO ${cfg().diasASO} d, boletos ${cfg().diasBoleto} d — ajuste em Configurações.</p>`
  );
};
// contas a pagar que pedem atenção: atrasadas, vencendo no prazo de aviso, aguardando liberação ou autorização
function pendPagar() {
  if (!can('v:fin')) return [];
  const lim = +cfg().diasBoleto || 7;
  return all('lancamentos').filter(
    l =>
      l.tipo === 'pagar' &&
      aberto(l) &&
      fo(l) &&
      !arquivado(l) &&
      podeVerL(l) &&
      ((l.venc && diff(l.venc) <= lim) || precisaAprov(l) || precisaAut(l))
  );
}
function gruposPend(P) {
  const G = {};
  P.forEach(l => {
    const k =
      normTxt(l.descricao)
        .replace(/[^a-z0-9 ]/g, '')
        .replace(/\s+/g, ' ')
        .trim() || 'sem descricao';
    const g = (G[k] = G[k] || { k, nomes: {}, itens: [] });
    g.nomes[l.descricao || '(sem descrição)'] = (g.nomes[l.descricao || '(sem descrição)'] || 0) + 1;
    g.itens.push(l);
  });
  return Object.values(G)
    .map(g => {
      const it = g.itens.sort(by(l => l.venc || '9999')),
        atr = it.filter(l => l.venc && diff(l.venc) < 0);
      return {
        ...g,
        itens: it,
        nome: Object.entries(g.nomes).sort((a, b) => b[1] - a[1])[0][0],
        total: sum(it, saldoL),
        atrV: sum(atr, saldoL),
        atrN: atr.length,
        lib: it.filter(precisaAprov).length,
        aut: it.filter(precisaAut).length,
        hoje: it.filter(l => l.venc && diff(l.venc) === 0).length
      };
    })
    .sort(by(g => (g.atrN ? '0' : '1') + String(1e12 - Math.round((g.atrN ? g.atrV : g.total) * 100)).padStart(14, '0')));
}
const pendSit = l => {
  const d = l.venc ? diff(l.venc) : null,
    lim = +cfg().diasBoleto || 7;
  return (
    (d == null
      ? pill('sem vencimento', 'n')
      : d < 0
        ? pill(`atrasada há ${-d} d`, 'r')
        : d === 0
          ? pill('vence hoje', 'r')
          : d <= lim
            ? pill(`vence em ${d} d`, 'y')
            : pill('vence ' + fd(l.venc), 'n')) +
    (precisaAprov(l) ? ' ' + pill('aguardando liberação', 'y') : '') +
    (precisaAut(l) ? ' ' + pill('autorizar compra', 'y') : '')
  );
};
function pendGrupoHTML(g) {
  const k = 'pg:' + g.k,
    ab = !!(UI.pendOpen || {})[k];
  return `<details class="pdg${g.atrN ? ' pdr' : ''}" data-pk="${esc(k)}"${ab ? ' open' : ''}><summary><span class="pdn"><b>${esc(g.nome)}</b><small>${g.itens.length} conta${g.itens.length > 1 ? 's' : ''}${g.atrN ? ` · <span class="r">${g.atrN} atrasada${g.atrN > 1 ? 's' : ''} (${brl(g.atrV)})</span>` : ''}${g.hoje ? ` · ${g.hoje} vence${g.hoje > 1 ? 'm' : ''} hoje` : ''}${g.lib ? ` · ${g.lib} aguardando liberação` : ''}${g.aut ? ` · ${g.aut} para autorizar` : ''}</small></span><span class="pdv">${brl(g.total)}</span></summary>
  ${tbl(
    [
      ['Vencimento', l => `<b>${fd(l.venc)}</b>`],
      ['Descrição', l => esc(l.descricao || '—') + (l.parcelas ? ` <span class="sm mut">${esc(l.parcela + '/' + l.parcelas)}</span>` : '')],
      ['Funcionário / fornecedor', l => `<b>${esc(l.fornecedor || '—')}</b>`],
      [
        'Centro de custo',
        l => `${esc(obraNome(l.obraId))}${l.cc && l.cc !== obraNome(l.obraId) ? `<br><span class="sm mut">${esc(l.cc)}</span>` : ''}`
      ],
      ['Situação', pendSit],
      [
        'Valor',
        l =>
          `<button type="button" class="pvl" data-act="abrirLanc" data-id="${esc(l.id)}" title="Abrir esta conta no Financeiro">${brl(saldoL(l))} <span aria-hidden="true">→</span></button>`,
        'n'
      ]
    ],
    g.itens
  )}</details>`;
}
function pendAreaHTML(g, l) {
  const k = 'pa:' + g,
    ab = !!(UI.pendOpen || {})[k],
    r = l.filter(a => a.nivel === 'r').length;
  return `<details class="pdg${r ? ' pdr' : ''}" data-pk="${esc(k)}"${ab ? ' open' : ''}><summary><span class="pdn"><b>${esc(g)}</b><small>${l.length} aviso${l.length > 1 ? 's' : ''}${r ? ` · <span class="r">${r} crítico${r > 1 ? 's' : ''}</span>` : ''} · ${esc(
    l
      .slice(0, 2)
      .map(a => a.txt)
      .join(' · ')
  ).slice(
    0,
    140
  )}${l.length > 2 ? '…' : ''}</small></span><span class="pdv">${num(l.length)}</span></summary><div class="pdl">${alList(l)}</div></details>`;
}
// lembra quais grupos estão abertos (a tela é redesenhada a cada alteração de dados)
document.addEventListener(
  'toggle',
  e => {
    const t = e.target;
    if (t && t.dataset && t.dataset.pk) {
      UI.pendOpen = UI.pendOpen || {};
      UI.pendOpen[t.dataset.pk] = t.open;
    }
  },
  true
);
A.pendAbrir = d => {
  UI.pendOpen = UI.pendOpen || {};
  document.querySelectorAll('#view details[data-pk]').forEach(x => {
    UI.pendOpen[x.dataset.pk] = d.v === '1';
  });
  render();
};
A.pendTodas = (d, t) => {
  UI.q.pendTodas = t.checked;
  render();
};
function pendArqHTML() {
  const n = +cfg().diasArquivo,
    av = n > 0 && can('v:fin') ? all('lancamentos').filter(l => arquivado(l) && fo(l)) : [];
  return av.length
    ? `<p class="sm mt14">${num(av.length)} pagamentos vencidos há mais de ${n} dias (${brl(sum(av, l => saldoL(l)))}) saíram das pendências e ficam guardados em <a href="#" data-act="irAvaliar">Financeiro → A avaliar</a>.</p>`
    : '';
}
