// ================= PENDÊNCIAS DE COMPRAS =================
// Mesmo formato das contas a pagar: grupos que abrem, cada linha com obra, quem pediu e situação, e um botão que leva
// ao item exato em Compras. Grupos: pedidos por material, compras sem nota fiscal, pagas sem comprovante,
// compras a prazo esperando o Financeiro e notas com dados incompletos.
const COMPRAS_MODS = ['Compras', 'Compras · Aprovação', 'Compras · Nota'];
const PED_ABERTOS = ['Solicitado', 'Em cotação', 'Aprovado', 'Comprado', 'Em transporte'];
const pedMaterial = p => {
  const w = normTxt(p.item)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(x => x.length > 2 && !/^\d/.test(x));
  return w[0] || 'outros';
};
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
function pendCompras() {
  if (!can('v:compras')) return null;
  const P = all('pedidos').filter(p => PED_ABERTOS.includes(p.status) && fo(p) && noEscopo(p.obraId));
  const G = {};
  P.forEach(p => {
    const k = pedMaterial(p);
    (G[k] = G[k] || []).push(p);
  });
  const atrasado = p => p.dataNec && diff(p.dataNec) < 0,
    aprovar = p => p.status === 'Em cotação' && p.escolhida != null && !p.aprovadoPor;
  const grupos = Object.entries(G)
    .map(([k, it]) => {
      it = it.sort(by(p => p.dataNec || '9999'));
      const orig =
        it
          .map(p =>
            String(p.item || '')
              .split(/\s+/)
              .find(x => normTxt(x).replace(/[^a-z0-9]/g, '') === k)
          )
          .find(Boolean) || k;
      return {
        k,
        nome: capital(orig.toLowerCase()),
        itens: it,
        atr: it.filter(atrasado).length,
        apr: it.filter(aprovar).length,
        total: sum(it, p => +p.total || 0)
      };
    })
    .sort(by(g => (g.atr ? '0' : '1') + String(9999 - g.itens.length).padStart(4, '0') + g.k));
  const desde = addD(today(), -(+cfg().diasArquivo || 90));
  const L = LANC().filter(
    l => l.tipo === 'pagar' && !l.cancelado && fo(l) && catL(l) === 'material' && podeVerL(l) && (l.dataPag || l.venc || '') >= desde
  );
  // compra lançada sem nota tem lista própria (esperaNF): não repete em "sem nota fiscal"
  const semNF = L.filter(l => !temNF(l) && !(notaDeL(l) || {}).semNota).sort(by(l => l.dataPag || l.venc, -1)),
    semC = L.filter(l => (!aberto(l) || +l.valorPago > 0) && !temComprov(l)).sort(by(l => l.dataPag || l.venc, -1));
  const aut = all('lancamentos')
    .filter(l => precisaAut(l) && fo(l) && podeVerL(l))
    .sort(by(l => l.venc));
  const notas = all('notas')
    .filter(n => n.status === 'A classificar' && fo(n))
    .sort(by(n => n.data, -1));
  // notas dos últimos meses que ainda não têm tudo o que o SPED pede (itens, NCM, CFOP, CST, chave, fornecedor)
  const esperaNF = all('notas')
    .filter(n => n.semNota && fo(n) && n.status !== 'Devolvida pelo Financeiro')
    .map(n => ({ n, ls: pagsDaNota(n).filter(l => !l.cancelado) }))
    .map(x => ({ ...x, pago: x.ls.length > 0 && x.ls.every(l => !aberto(l)) }))
    .sort(by(x => (x.pago ? '0' : '1') + x.n.data));
  const sped = all('notas')
    .filter(n => !n.semNota && fo(n) && (n.dtEnt || n.data || '') >= desde)
    .map(n => ({ n, P: problemasDaNota(n) }))
    .filter(x => x.P.length)
    .sort(by(x => x.n.dtEnt || x.n.data, -1));
  return { P, grupos, semNF, semC, aut, notas, sped, esperaNF, desde, atrasado, aprovar };
}
const pedSit = (p, C) => {
  const d = p.dataNec ? diff(p.dataNec) : null,
    ent = ['Comprado', 'Em transporte'].includes(p.status);
  return (
    pill(p.status, ent ? 'g' : 'n') +
    ' ' +
    (d == null
      ? ''
      : d < 0
        ? pill(ent ? `entrega atrasada ${-d} d` : `atrasado ${-d} d`, 'r')
        : d === 0
          ? pill('para hoje', 'r')
          : d <= cfg().diasCompra
            ? pill(`em ${d} d`, 'y')
            : '') +
    (C.aprovar(p) ? ' ' + pill('aguardando aprovação', 'y') : '')
  );
};
function pcDetalhe(k, titulo, sub, valor, critico, corpo) {
  const ab = !!(UI.pendOpen || {})[k];
  return `<details class="pdg${critico ? ' pdr' : ''}" data-pk="${esc(k)}"${ab ? ' open' : ''}><summary><span class="pdn"><b>${esc(titulo)}</b><small>${sub}</small></span><span class="pdv">${valor}</span></summary>${corpo}</details>`;
}
const pcLancTbl = (ls, quando) =>
  tbl(
    [
      ['Data', l => `<b>${fd(quando(l))}</b>`],
      ['Descrição', l => esc(l.descricao || '—')],
      ['Fornecedor', l => `<b>${esc(l.fornecedor || '—')}</b>`],
      [
        'Centro de custo',
        l => esc(obraNome(l.obraId)) + (l.cc && l.cc !== obraNome(l.obraId) ? `<br><span class="sm mut">${esc(l.cc)}</span>` : '')
      ],
      ['Documentos', l => docPills(l)],
      [
        'Valor',
        l =>
          `<button type="button" class="pvl" data-act="pendLanc" data-id="${esc(l.id)}" title="Abrir esta compra">${brl(l.valor)} <span aria-hidden="true">→</span></button>`,
        'n'
      ]
    ],
    ls.slice(0, 200)
  ) + (ls.length > 200 ? `<p class="sm mut" style="padding:0 16px">e mais ${ls.length - 200} em Compras › Compras e pagamentos.</p>` : '');
function pendComprasHTML(C, comKpi) {
  if (!C) return '';
  const k = (x, y) => `<span class="r">${x}</span>`;
  const blocos = [];
  if (C.aut.length)
    blocos.push(
      pcDetalhe(
        'pc:aut',
        'Compras a prazo esperando o Financeiro',
        `${C.aut.length} compra(s) · o Financeiro precisa autorizar para virar conta a pagar`,
        brl(sum(C.aut, l => +l.valor)),
        false,
        pcLancTbl(C.aut, l => l.venc)
      )
    );
  if (C.esperaNF.length) {
    const pagas = C.esperaNF.filter(x => x.pago).length;
    blocos.push(
      pcDetalhe(
        'pc:esperanf',
        'Compras esperando a nota fiscal',
        `${C.esperaNF.length} compra(s) lançada(s) sem nota${pagas ? ` · <b class="r">${pagas} já paga(s) pelo Financeiro</b>` : ''} · coloque a nota fiscal`,
        brl(sum(C.esperaNF, x => +x.n.total || 0)),
        pagas > 0,
        tbl(
          [
            ['Compra', x => `<b>${fd(x.n.data)}</b>`],
            ['Fornecedor', x => `<b>${esc(x.n.fornecedor || '—')}</b><br><span class="sm mut">${esc(x.n.descricao || '')}</span>`],
            [
              'Centro de custo',
              x =>
                esc(obraNome(x.n.obraId)) +
                (x.n.cc && x.n.cc !== obraNome(x.n.obraId) ? `<br><span class="sm mut">${esc(x.n.cc)}</span>` : '')
            ],
            [
              'Financeiro',
              x =>
                x.pago
                  ? pill('Paga' + (x.ls.every(temComprov) ? ' · com comprovante' : ''), 'g')
                  : x.ls.some(precisaAut)
                    ? pill('Esperando autorização', 'y')
                    : x.ls.length
                      ? pill(
                          'A pagar · vence ' +
                            fd(
                              x.ls
                                .filter(aberto)
                                .map(l => l.venc)
                                .sort()[0]
                            ),
                          'n'
                        )
                      : pill('—', 'n')
            ],
            [
              'Valor',
              x =>
                `<button type="button" class="pvl" data-act="pendNota" data-id="${esc(x.n.id)}" title="Abrir esta compra e colocar a nota">${brl(x.n.total)} <span aria-hidden="true">→</span></button>`,
              'n'
            ]
          ],
          C.esperaNF
        )
      )
    );
  }
  if (C.notas.length)
    blocos.push(
      pcDetalhe(
        'pc:notas',
        'Notas com dados incompletos',
        `${C.notas.length} nota(s) · falta obra, centro de custo ou quem pediu`,
        num(C.notas.length),
        false,
        tbl(
          [
            ['Data', n => `<b>${fd(n.data)}</b>`],
            ['Fornecedor', n => `<b>${esc(n.fornecedor || '—')}</b>`],
            ['NF', n => esc(n.nf || 's/n')],
            ['Itens', n => num((n.itens || []).length)],
            [
              'Valor',
              n =>
                `<button type="button" class="pvl" data-act="pendNota" data-id="${esc(n.id)}" title="Abrir esta nota">${brl(n.total)} <span aria-hidden="true">→</span></button>`,
              'n'
            ]
          ],
          C.notas
        )
      )
    );
  if (C.sped.length)
    blocos.push(
      pcDetalhe(
        'pc:sped',
        'Notas sem dados para o SPED',
        `${C.sped.length} nota(s) desde ${fd(C.desde)} · complete antes de gerar o SPED`,
        num(C.sped.length),
        true,
        tbl(
          [
            ['Entrada', x => `<b>${fd(x.n.dtEnt || x.n.data)}</b>`],
            ['Fornecedor', x => `<b>${esc(x.n.fornecedor || '—')}</b><br><span class="sm mut">NF ${esc(x.n.nf || 's/n')}</span>`],
            [
              'O que falta',
              x =>
                x.P.slice(0, 4)
                  .map(p => `<span class="pill r">${esc(p)}</span>`)
                  .join(' ') + (x.P.length > 4 ? ` <span class="sm mut">e mais ${x.P.length - 4}</span>` : '')
            ],
            [
              'Valor',
              x =>
                `<button type="button" class="pvl" data-act="pendNota" data-id="${esc(x.n.id)}" title="Abrir esta nota">${brl(x.n.total)} <span aria-hidden="true">→</span></button>`,
              'n'
            ]
          ],
          C.sped
        )
      )
    );
  if (C.semNF.length)
    blocos.push(
      pcDetalhe(
        'pc:semnf',
        'Compras sem nota fiscal',
        `${C.semNF.length} compra(s) de materiais desde ${fd(C.desde)} · anexe a nota`,
        brl(sum(C.semNF, l => +l.valor)),
        true,
        pcLancTbl(C.semNF, l => l.dataPag || l.venc)
      )
    );
  if (C.semC.length)
    blocos.push(
      pcDetalhe(
        'pc:semc',
        'Compras pagas sem comprovante',
        `${C.semC.length} compra(s) desde ${fd(C.desde)} · anexe o comprovante de pagamento`,
        brl(sum(C.semC, l => +l.valor)),
        true,
        pcLancTbl(C.semC, l => l.dataPag || l.venc)
      )
    );
  const ped = C.grupos
    .map(g =>
      pcDetalhe(
        'pc:m:' + g.k,
        g.nome,
        `${g.itens.length} pedido(s)${g.atr ? ` · <span class="r">${g.atr} atrasado(s)</span>` : ''}${g.apr ? ` · ${g.apr} aguardando aprovação` : ''} · ${esc([...new Set(g.itens.map(p => obraNome(p.obraId)))].slice(0, 3).join(', '))}`,
        g.total ? brl(g.total) : num(g.itens.length),
        g.atr > 0,
        tbl(
          [
            ['Precisa até', p => `<b>${fd(p.dataNec)}</b>`],
            ['Item', p => `${esc(p.item)}<br><span class="sm mut">${num(p.qtd, 2)} ${esc(p.unid || '')}</span>`],
            ['Obra / centro de custo', p => esc(obraNome(p.obraId))],
            ['Pedido por', p => esc(quem(p.criadoPor || (p.hist && p.hist[0] && p.hist[0].u)))],
            ['Situação', p => pedSit(p, C)],
            [
              '',
              p =>
                `<button type="button" class="pvl" data-act="pendPed" data-id="${esc(p.id)}" title="Abrir este pedido">${p.total ? brl(p.total) : 'Abrir'} <span aria-hidden="true">→</span></button>`,
              'n'
            ]
          ],
          g.itens
        )
      )
    )
    .join('');
  const atrN = C.P.filter(C.atrasado).length;
  return (
    (comKpi
      ? `<div class="kpis">${kpi('Pedidos em aberto', num(C.P.length), atrN ? atrN + ' atrasado(s)' : 'nenhum atrasado', atrN ? 'r' : '')}${kpi('Compras sem nota fiscal', num(C.semNF.length), brlk(sum(C.semNF, l => +l.valor)), C.semNF.length ? 'r' : '')}${kpi('Pagas sem comprovante', num(C.semC.length), brlk(sum(C.semC, l => +l.valor)), C.semC.length ? 'y' : '')}${kpi('Esperando o Financeiro', num(C.aut.length), brlk(sum(C.aut, l => +l.valor)), C.aut.length ? 'y' : '')}</div>`
      : '') +
    `<h2 class="pdt" style="margin-top:22px">Compras</h2><p class="sm mut" style="margin:-4px 0 10px">Pedidos agrupados pelo material e documentos que faltam nas compras. Toque num grupo para ver cada item e no botão da direita para abrir o item em Compras.</p>` +
    (blocos.join('') || '') +
    (ped
      ? `<h3 class="pdt" style="font-size:15.5px;margin-top:14px">Pedidos de material em aberto, por material</h3>` + ped
      : '<div class="empty">Nenhum pedido de material em aberto.</div>')
  );
}
// abre o item exato em Compras (a troca de aba fecha janelas, então abre depois de navegar)
const irEAbrir = (hash, fn) => {
  if (location.hash === '#' + hash) {
    render();
    fn();
  } else {
    location.hash = hash;
    setTimeout(fn, 80);
  }
};
A.pendPed = d => {
  UI.tab.compras = 'gestao';
  LS.set('og.tab', UI.tab);
  irEAbrir('compras', () => A.verPed({ id: d.id }));
};
A.pendNota = d => {
  UI.tab.compras = 'notas';
  LS.set('og.tab', UI.tab);
  irEAbrir('compras', () => A.notaVer({ id: d.id }));
};
A.pendLanc = d => {
  if (can('v:fin')) {
    A.abrirLanc(d);
    return;
  }
  UI.tab.compras = 'pag';
  UI.q.cp = '';
  UI.q.cpF = '';
  UI.q.cpMes = '';
  LS.set('og.tab', UI.tab);
  irEAbrir('compras', () => A.verLanc({ id: d.id }));
};
