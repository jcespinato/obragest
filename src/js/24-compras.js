// ================= COMPRAS =================
const FREQ = [
  ['obraId', 'Obra', 'sel', 'obra'],
  ['item', 'Item', 'text', 0, '*w'],
  ['qtd', 'Quantidade', 'num', 0, '*'],
  ['unid', 'Unidade', 'list', ['un', 'm³', 'm²', 'm', 'kg', 'sc', 't', 'L', 'cx', 'vb', 'pç']],
  ['dataNec', 'Data necessária na obra', 'date', 0, '*'],
  [
    'tipoItem',
    'Tipo',
    'sel',
    [
      ['insumo', 'Insumo / material de consumo'],
      ['ativo', 'Ferramenta / equipamento (vai para o almoxarifado)']
    ]
  ],
  ['etapaId', 'Etapa (opcional)', 'sel', 'etapa', 'b'],
  ['justif', 'Justificativa', 'area']
];
A.novoPed = () =>
  openForm({
    title: 'Requisição de compra',
    sub: 'O comprador recebe a requisição no painel de compras.',
    fields: FREQ,
    obj: { obraId: UI.obra || OPT.obra()[0]?.[0], dataNec: addD(today(), 7), unid: 'un', tipoItem: 'insumo', qtd: 1 },
    onSave: p => {
      if (!p.obraId) throw 'Escolha a obra.';
      p.status = 'Solicitado';
      p.cc = get('obras', p.obraId)?.cc;
      p.cotacoes = [];
      p.hist = [{ s: 'Solicitado', d: today(), u: me.id }];
      return put('pedidos', p);
    },
    done: 'Requisição enviada ao comprador'
  });
const pedLvl = p => {
  if (['Entregue na obra', 'Cancelado'].includes(p.status)) return 'g';
  const d = diff(p.dataNec);
  if (['Comprado', 'Em transporte'].includes(p.status)) return d < 0 ? 'y' : 'g';
  return d < 0 ? 'r' : d <= cfg().diasCompra ? 'y' : 'g';
};
async function setStatus(p, s, extra) {
  p = clone(p);
  Object.assign(p, extra || {});
  p.status = s;
  p.hist = [...(p.hist || []), { s, d: today(), u: me.id }];
  await put('pedidos', p, 'Pedido: ' + s);
  await sincPedFerr(p);
  return p;
}
// pedido de ferramenta que o almoxarifado mandou comprar acompanha o pedido de compra (o mestre vê na tela dele)
async function sincPedFerr(p) {
  const st = { 'Em transporte': 'Enviado', 'Entregue na obra': 'Recebido', Cancelado: 'Recusado' }[p.status];
  for (const f of all('pedferr').filter(f => f.pedidoId === p.id && f.status !== st && !['Recebido', 'Recusado'].includes(f.status))) {
    const n = clone(f);
    n.compraStatus = p.status;
    if (st) {
      n.status = st;
      if (st === 'Recebido') n.recebidoEm = p.entregaEm || today();
      if (st === 'Recusado') n.motivo = 'Compra cancelada' + (p.motivoCanc ? ': ' + p.motivoCanc : '');
      n.hist = [...(n.hist || []), { s: st, d: today(), u: me.id }];
    }
    await put('pedferr', n, 0, 1);
  }
}
A.verPed = d => {
  const p = get('pedidos', d.id),
    c = p.cotacoes || [],
    w = c[p.escolhida],
    acima = p.total > cfg().alcada;
  const prox = { Solicitado: 'Em cotação', Aprovado: 'Comprado', Comprado: 'Em transporte', 'Em transporte': 'Entregue na obra' }[p.status];
  const podeAvancar =
    (p.status === 'Solicitado' && can('compras.edit')) ||
    (p.status === 'Aprovado' && can('compras.edit')) ||
    (p.status === 'Comprado' && can('compras.edit')) ||
    (p.status === 'Em transporte' && (can('compras.receber') || can('almox.entrada') || can('compras.edit')));
  modal(`<h3>${esc(p.item)}</h3><p class="mut">${num(p.qtd, 2)} ${esc(p.unid)} · ${esc(obraNome(p.obraId))} · necessário em ${fd(p.dataNec)} ${pill(p.status, pedLvl(p))}</p>${p.justif ? `<p class="sm">${esc(p.justif)}</p>` : ''}
  <h3 style="font-size:16px;margin-top:12px">Cotações (${c.length})</h3>${tbl(
    [
      [
        '',
        x =>
          (c.indexOf(x) === p.escolhida ? pill('Escolhida', 'g') : '') +
          (c.length > 1 && +x.valor === minCot(c) ? ' ' + pill('Menor preço', 'b') : '')
      ],
      ['Fornecedor', x => esc(x.forn)],
      ['Valor total', x => brl(x.valor), 'n'],
      ['Diferença', x => (c.length > 1 && +x.valor > minCot(c) ? `<span class="r">+${brl(+x.valor - minCot(c))}</span>` : '—'), 'n'],
      ['Prazo', x => esc(x.prazo) + ' d', 'n'],
      ['Pagamento', x => esc(x.cond || '')]
    ],
    c,
    'Nenhuma cotação registrada.'
  )}
  ${p.semCotacao ? `<p class="sm">${pill('Compra urgente sem cotação', 'y')} ${esc(p.motivoUrgencia || '')} <span class="mut">(${esc(quem(p.aprovadoPor))}, ${fd(p.aprovadoEm)})</span></p>` : ''}
  ${p.status === 'Em cotação' && w ? `<p class="sm">${acima ? `Valor acima da alçada de ${brl(cfg().alcada)}: Compras pode aprovar, e a Direção recebe um aviso.` : 'Compras pode aprovar esta cotação.'}</p>` : ''}
  <p class="sm mut">Histórico: ${(p.hist || []).map(h => esc(h.s) + ' ' + fd(h.d) + ' (' + esc(quem(h.u)) + ')').join(' → ')}</p>
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('pedidos', p.id)}
  ${!['Entregue na obra', 'Cancelado', 'Comprado', 'Em transporte'].includes(p.status) && (can('compras.edit') || can('compras.req')) ? `<button class="btn d" data-act="cancPed" data-id="${esc(p.id)}">Cancelar</button>` : ''}
  ${['Solicitado', 'Em cotação'].includes(p.status) && can('compras.edit') ? `<button class="btn s" data-act="pedirCot" data-id="${esc(p.id)}">Copiar pedido de cotação</button><button class="btn s" data-act="cotar" data-id="${esc(p.id)}">Registrar cotações</button>` : ''}
  ${['Solicitado', 'Em cotação', 'Aprovado'].includes(p.status) && (can('compras.edit') || can('admin')) ? `<button class="btn s" data-act="compraUrgente" data-id="${esc(p.id)}">Comprar sem cotação (urgente)</button>` : ''}
  ${p.status === 'Em cotação' && w && can('compras.aprovar') ? `<button class="btn o" data-act="aprovPed" data-id="${esc(p.id)}">Aprovar compra (${brl(p.total)})</button>` : ''}
  ${['Aprovado', 'Comprado', 'Em transporte', 'Entregue na obra'].includes(p.status) && can('compras.nota') && !all('notas').some(n => n.pedidoId === p.id) ? `<button class="btn o" data-act="notaDoPedido" data-id="${esc(p.id)}">Lançar a nota fiscal${p.status === 'Aprovado' ? ' e finalizar a compra' : ''}</button>` : ''}
  ${prox && podeAvancar && p.status !== 'Solicitado' ? `<button class="btn${p.status === 'Aprovado' ? ' s' : ''}" data-act="avPed" data-id="${esc(p.id)}">${p.status === 'Aprovado' ? 'Finalizar sem a nota (chega depois)' : `Marcar como “${prox}”`}</button>` : ''}</div>`);
};
// cotação: menor preço destacado e mensagem pronta para pedir preço aos fornecedores
const minCot = c => Math.min(...c.map(x => +x.valor || Infinity));
const msgCotacao = p => {
  const o = get('obras', p.obraId) || {};
  return `Olá! Pode me passar o orçamento deste item?\n\n• ${p.item}\n• Quantidade: ${num(p.qtd, 2)} ${p.unid || ''}\n• Entrega: ${o.nome || 'obra'}${o.cidade ? ' — ' + o.cidade : ''}\n• Precisa até: ${fd(p.dataNec)}\n\nPor favor, informe o valor total, o prazo de entrega e a condição de pagamento. Obrigado!`;
};
A.pedirCot = async d => {
  const p = get('pedidos', d.id);
  if (!p) return;
  const t = msgCotacao(p);
  try {
    await navigator.clipboard.writeText(t);
    toast('Mensagem copiada: cole no WhatsApp ou no e-mail de cada fornecedor');
  } catch (e) {
    modal(
      `<h3>Pedido de cotação</h3><p class="sm mut">Copie a mensagem abaixo e envie a cada fornecedor.</p><textarea class="inp" style="width:100%;min-height:180px">${esc(t)}</textarea><div class="acts"><button class="btn s" data-act="close">Fechar</button></div>`
    );
  }
};
// cancelar pede o motivo: quem pediu (mestre, engenheiro) vê na tela dele
A.cancPed = d => {
  const p = get('pedidos', d.id);
  if (!p) return;
  openForm({
    title: 'Cancelar pedido — ' + p.item,
    sub: 'Quem pediu vai ver o pedido cancelado e o motivo.',
    fields: [['motivoCanc', 'Motivo do cancelamento', 'area', 0, '*']],
    obj: {},
    ok: 'Cancelar pedido',
    onSave: r => setStatus(p, 'Cancelado', { motivoCanc: r.motivoCanc, canceladoEm: today(), canceladoPor: me.id }),
    done: 'Pedido cancelado'
  });
};
A.cotar = d => {
  const p = get('pedidos', d.id),
    c = (p.cotacoes || []).slice();
  while (c.length < 3) c.push({ forn: '', valor: '', prazo: '', cond: '' });
  const fl = [];
  c.forEach((x, i) => {
    fl.push(
      ['_h' + i, 'Fornecedor ' + (i + 1), 'hr'],
      ['f' + i, 'Fornecedor', 'list', 'forn'],
      ['v' + i, 'Valor total (R$)', 'money'],
      ['p' + i, 'Prazo de entrega (dias)', 'num'],
      ['c' + i, 'Condição de pagamento']
    );
  });
  fl.push(
    ['_e', 'Decisão', 'hr'],
    ['esc', 'Fornecedor escolhido', 'sel', c.map((x, i) => [i, 'Fornecedor ' + (i + 1)])],
    ['just', 'Motivo da escolha', 'area']
  );
  const o = { esc: p.escolhida ?? 0, just: p.justEsc || '' };
  c.forEach((x, i) => {
    o['f' + i] = x.forn;
    o['v' + i] = x.valor;
    o['p' + i] = x.prazo;
    o['c' + i] = x.cond;
  });
  openForm({
    title: 'Cotação comparativa — ' + p.item,
    sub: 'Registre 2 ou mais fornecedores para deixar a decisão documentada.',
    fields: fl,
    obj: o,
    onSave: async r => {
      const arr = c
        .map((x, i) => ({ i, forn: r['f' + i], valor: +r['v' + i] || 0, prazo: +r['p' + i] || 0, cond: r['c' + i] }))
        .filter(x => x.forn && x.valor);
      if (arr.length < 2) throw 'Registre pelo menos 2 cotações com fornecedor e valor.';
      const idx = arr.findIndex(x => x.i === +r.esc);
      if (idx < 0) throw 'O fornecedor escolhido precisa ter nome e valor preenchidos.';
      if (arr[idx].valor > minCot(arr) && !String(r.just || '').trim())
        throw 'O fornecedor escolhido não tem o menor preço: explique o motivo da escolha (prazo, qualidade, condição de pagamento…).';
      const cs = arr.map(({ i, ...x }) => x);
      // cotar com qualquer empresa pode; comprar, só de fornecedor cadastrado
      if (!fornCadastrado(cs[idx].forn, ''))
        throw `O fornecedor escolhido (${cs[idx].forn}) não está cadastrado. É obrigatório cadastrar em Fornecedores antes de fechar a compra com ele.`;
      await setStatus(p, 'Em cotação', { cotacoes: cs, escolhida: idx, total: cs[idx].valor, fornecedor: cs[idx].forn, justEsc: r.just });
    }
  });
};
A.aprovPed = async d => {
  const p = get('pedidos', d.id);
  if (!p) return;
  // Compras tem autonomia: aprova a própria cotação, de qualquer valor. Acima da alçada a Direção é avisada.
  if (!can('compras.edit') && segAutoBloq(p.criadoPor)) {
    toast('Regra de segurança: quem pediu a compra não aprova a própria cotação. Peça a outra pessoa da Direção.');
    return;
  }
  await setStatus(p, 'Aprovado', { aprovadoPor: me.id, aprovadoEm: today(), acimaAlcada: +p.total > cfg().alcada });
  closeModal();
  toast('Compra aprovada');
};
// pedido comprado: a conta vai para o Financeiro e o item fica registrado (a nota entra depois)
async function comprarPedido(p, r) {
  const ob = get('obras', p.obraId);
  const l = await put(
    'lancamentos',
    {
      tipo: 'pagar',
      obraId: p.obraId,
      cc: ob?.cc || p.cc,
      etapaId: p.etapaId || '',
      fornecedor: p.fornecedor,
      comprador: quem(me.id),
      descricao: `${p.item} (${num(p.qtd, 2)} ${p.unid})` + (p.semCotacao ? ' — compra urgente sem cotação' : ''),
      valor: p.total,
      venc: r.venc,
      forma: r.forma,
      nf: r.nf,
      valorPago: 0,
      pedidoId: p.id,
      origem: 'pedido',
      aprovadoPor: p.aprovadoPor,
      aprovadoEm: today(),
      ...(p.semCotacao ? { semCotacao: 1 } : {})
    },
    p.semCotacao ? 'Compra urgente sem cotação enviada ao Financeiro' : 'Gerado pela compra'
  );
  const fo2 = fornCadastrado(p.fornecedor, '');
  await put(
    'compras',
    {
      data: today(),
      obraId: p.obraId,
      cc: ob?.cc,
      fornecedor: p.fornecedor,
      cnpj: fo2?.cnpj || '',
      descricao: p.item,
      qtd: +p.qtd,
      unid: p.unid,
      vUnit: +(p.total / (+p.qtd || 1)).toFixed(4),
      total: p.total,
      nf: r.nf || '',
      pedidoId: p.id,
      origem: 'pedido'
    },
    'Registrou compra'
  );
  return setStatus(get('pedidos', p.id) || p, 'Comprado', { lancId: l.id, compradoEm: today() });
}
// ----- compra urgente sem cotação: para item barato que precisa ser comprado na hora -----
// sem limite de valor (o comprador tem autonomia); fornecedor cadastrado e motivo obrigatórios; aparece no painel por 7 dias
A.compraUrgente = d => {
  const p0 = d && d.id ? get('pedidos', d.id) : null;
  if (p0 && !['Solicitado', 'Em cotação', 'Aprovado'].includes(p0.status)) return;
  const itemF = p0
    ? []
    : [
        ['obraId', 'Obra', 'sel', 'obra', 'E'],
        ['item', 'Item comprado', 'text', 0, '*w'],
        ['qtd', 'Quantidade', 'num', 0, '*'],
        ['unid', 'Unidade', 'list', ['un', 'm³', 'm²', 'm', 'kg', 'sc', 't', 'L', 'cx', 'vb', 'pç']],
        [
          'tipoItem',
          'Tipo',
          'sel',
          [
            ['insumo', 'Insumo / material de consumo'],
            ['ativo', 'Ferramenta / equipamento (vai para o almoxarifado)']
          ]
        ]
      ];
  openForm({
    title: 'Compra urgente sem cotação' + (p0 ? ' — ' + p0.item : ''),
    sub: 'Para resolver na hora uma compra que não deu tempo de cotar: registre o fornecedor (cadastrado) e o preço. A conta vai para o Financeiro e a compra aparece no painel por 7 dias como compra urgente sem cotação. Quando a nota chegar, lance pelo pedido.',
    fields: [
      ...itemF,
      ['fornecedor', 'Fornecedor (cadastrado)', 'list', 'forn', '*w'],
      ['total', 'Valor total pago (R$)', 'money', 0, '*'],
      ['motivo', 'Por que não deu para cotar (urgência)', 'area', 0, '*'],
      ['venc', 'Vencimento do pagamento', 'date', 0, '*'],
      ['forma', 'Forma de pagamento', 'sel', ['PIX', 'Boleto', 'Transferência', 'Cartão', 'Dinheiro']],
      ['nf', 'Nº da nota fiscal (se já tiver)']
    ],
    obj: {
      obraId: UI.obra || '',
      unid: 'un',
      tipoItem: 'insumo',
      qtd: 1,
      venc: today(),
      forma: 'PIX',
      fornecedor: (p0 && p0.fornecedor) || ''
    },
    ok: 'Registrar compra',
    onSave: async r => {
      if (!p0 && !r.obraId) throw 'Escolha a obra.';
      if (!(+r.total > 0)) throw 'Informe o valor da compra.';
      if (!fornCadastrado(r.fornecedor, ''))
        throw `O fornecedor ${r.fornecedor} não está cadastrado. É obrigatório cadastrar em Fornecedores antes de registrar a compra.`;
      if (String(r.motivo || '').trim().length < 5) throw 'Explique o motivo da urgência.';
      const urg = {
        fornecedor: r.fornecedor,
        total: +r.total,
        cotacoes: [{ forn: r.fornecedor, valor: +r.total, prazo: 0, cond: r.forma, semCotacao: 1 }],
        escolhida: 0,
        semCotacao: 1,
        motivoUrgencia: String(r.motivo).trim(),
        aprovadoPor: me.id,
        aprovadoEm: today(),
        acimaAlcada: +r.total > cfg().alcada
      };
      let p;
      if (p0) p = { ...clone(p0), ...urg };
      else {
        const ob = get('obras', r.obraId);
        p = {
          obraId: r.obraId,
          cc: ob && ob.cc,
          item: r.item,
          qtd: +r.qtd,
          unid: r.unid || 'un',
          tipoItem: r.tipoItem || 'insumo',
          dataNec: today(),
          justif: 'Compra urgente: ' + String(r.motivo).trim(),
          hist: [{ s: 'Solicitado', d: today(), u: me.id }],
          ...urg
        };
      }
      p.hist = [...(p.hist || []), { s: 'Compra urgente sem cotação', d: today(), u: me.id }];
      p = await put('pedidos', p, 'Compra urgente sem cotação: ' + p.item + ' — ' + brl(p.total));
      await comprarPedido(p, r);
    },
    done: 'Compra urgente registrada e enviada ao Financeiro'
  });
};
A.avPed = async d => {
  const p = get('pedidos', d.id),
    prox = { Aprovado: 'Comprado', Comprado: 'Em transporte', 'Em transporte': 'Entregue na obra' }[p.status];
  if (prox === 'Comprado') {
    if (!fornCadastrado(p.fornecedor, '')) {
      toast(`O fornecedor ${p.fornecedor || ''} não está cadastrado. Cadastre em Fornecedores antes de finalizar a compra.`);
      return;
    }
    const ob = get('obras', p.obraId);
    const c = p.cotacoes[p.escolhida] || {};
    openForm({
      title: 'Finalizar compra sem a nota',
      sub: 'Gera o lançamento em Contas a pagar no centro de custo da obra. Quando a nota chegar, lance em “Lançar a nota fiscal” neste pedido: os itens vão para o SPED.',
      fields: [
        ['venc', 'Vencimento do pagamento', 'date', 0, '*'],
        ['forma', 'Forma de pagamento', 'sel', ['Boleto', 'PIX', 'Transferência', 'Cartão']],
        ['nf', 'Nº da nota fiscal (se já tiver)']
      ],
      obj: { venc: addD(today(), +((c.cond || '').match(/\d+/) || [28])[0]), forma: 'Boleto' },
      onSave: r => comprarPedido(p, r),
      done: 'Compra registrada e enviada ao Financeiro'
    });
    return;
  }
  if (prox === 'Entregue na obra') {
    openForm({
      title: 'Confirmar entrega na obra',
      sub:
        p.tipoItem === 'ativo'
          ? 'O item será cadastrado no almoxarifado, localizado nesta obra.'
          : 'O item entra no estoque de consumo da obra.',
      fields: [
        ['entrega', 'Data de entrega', 'date', 0, '*'],
        ['nota', 'Avaliação do fornecedor (1 a 5)', 'sel', [5, 4, 3, 2, 1]],
        ['qualidade', 'Comentário sobre a entrega', 'area']
      ],
      obj: { entrega: today(), nota: 5 },
      onSave: async r => {
        const noPrazo = r.entrega <= p.dataNec;
        if (p.tipoItem === 'ativo') {
          const q = +p.qtd || 1,
            ind = q <= 10;
          for (let i = 0; i < (ind ? q : 1); i++)
            await put(
              'ativos',
              {
                codigo: novoPat(),
                nome: ind ? p.item : `${p.item} (lote de ${num(q)} ${p.unid})`,
                categoria: 'Ferramenta',
                aquisicao: r.entrega,
                valor: +(ind ? p.total / q : p.total).toFixed(2),
                fornecedor: p.fornecedor,
                local: p.obraId,
                desde: r.entrega,
                status: 'Disponível'
              },
              'Entrada pelo pedido'
            );
        } else {
          const o = get('obras', p.obraId);
          if (o)
            await put(
              'diario',
              {
                obraId: p.obraId,
                data: r.entrega,
                clima: '—',
                efetivo: 0,
                atividades: 'Recebimento de material',
                materiais: `Recebido: ${num(p.qtd, 2)} ${p.unid} de ${p.item} (${p.fornecedor})`,
                auto: true
              },
              'Entrada no estoque da obra',
              1
            );
        }
        await setStatus(p, 'Entregue na obra', { entregaEm: r.entrega, nota: +r.nota, noPrazo, qualidade: r.qualidade });
      },
      done: 'Entrega registrada'
    });
    return;
  }
  await setStatus(p, prox);
  closeModal();
  toast('Pedido: ' + prox);
};
function tabelaPedidos(ps) {
  return tbl(
    [
      ['', p => dot(pedLvl(p))],
      [
        'Item',
        p =>
          `<a href="#" data-act="verPed" data-id="${esc(p.id)}"><b>${esc(p.item)}</b></a><br><span class="sm mut">${num(p.qtd, 2)} ${esc(p.unid)}</span>`
      ],
      ['Obra', p => esc(obraNome(p.obraId))],
      ['Necessário em', p => fd(p.dataNec)],
      ['Fornecedor', p => esc(p.fornecedor || '—')],
      ['Valor', p => (p.total ? brl(p.total) : '—'), 'n'],
      ['Status', p => pill(p.status, p.status === 'Cancelado' ? 'n' : '')]
    ],
    ps.sort(by(p => p.dataNec)),
    'Nenhum pedido.'
  );
}
VIEWS.compras = () => {
  if (!can('v:compras')) return noAccess();
  const P = all('pedidos').filter(fo);
  const T = tabs('compras', [
    ['gestao', 'Gestão de compras'],
    ['notas', 'Compras lançadas'],
    ['pag', 'Compras e pagamentos'],
    ['hist', 'Compras (histórico e NF)'],
    ['preco', 'Consulta de preços'],
    ['forn', 'Fornecedores'],
    ['sped', 'SPED Fiscal']
  ]);
  let b = '';
  if (T.cur === 'gestao') {
    const PG = P.filter(p => ccOk('pedCC', p));
    const sem = PG.filter(p => ['Solicitado', 'Em cotação', 'Aprovado'].includes(p.status) && diff(p.dataNec) <= 7 && diff(p.dataNec) >= 0),
      atr = PG.filter(p => ['Solicitado', 'Em cotação', 'Aprovado'].includes(p.status) && diff(p.dataNec) < 0),
      apr = PG.filter(p => p.status === 'Em cotação' && p.escolhida != null);
    const cols = PSTAT.filter(s => s !== 'Cancelado');
    b = `<div class="row mb12">${ccSel('pedCC', P)}</div><div class="kpis">${kpi('Comprar esta semana', num(sem.length), 'necessários em até 7 dias', sem.length ? 'y' : '')}${kpi('Atrasados', num(atr.length), 'data necessária já passou', atr.length ? 'r' : '')}${kpi('Aguardando aprovação', num(apr.length), brlk(sum(apr, p => p.total)), apr.length ? 'y' : '')}${kpi('Em transporte', num(PG.filter(p => p.status === 'Em transporte').length))}</div>
    <div class="kb">${cols
      .map(s => {
        let l = PG.filter(p => p.status === s).sort(by(p => p.dataNec));
        if (s === 'Entregue na obra') l = l.sort(by(p => p.entregaEm || '', -1)).slice(0, 8);
        return `<div class="col"><h3>${esc(s)} <span class="pill n">${l.length}</span></h3>${l.map(p => `<div class="kc k-${pedLvl(p)}" data-act="verPed" data-id="${esc(p.id)}" tabindex="0"><b>${esc(p.item)}</b>${num(p.qtd, 2)} ${esc(p.unid)} · ${esc(obraNome(p.obraId).slice(0, 30))}<br><span class="mut">${s === 'Entregue na obra' ? 'entregue ' + fd(p.entregaEm) : 'até ' + fd(p.dataNec)}${p.total ? ' · ' + brl(p.total) : ''}</span></div>`).join('') || '<p class="sm mut" style="margin:4px">—</p>'}</div>`;
      })
      .join('')}</div>`;
  }
  if (T.cur === 'hist') {
    const q = (UI.q.hist || '').toLowerCase(),
      C0 = all('compras').filter(fo),
      C = C0.filter(c => ccOk('histCC', c) && (!q || (c.descricao + c.fornecedor + (c.nf || '')).toLowerCase().includes(q))).sort(
        by(c => c.data, -1)
      );
    b =
      `<div class="row mb12"><input type="search" id="qHist" data-q="hist" placeholder="Buscar item, fornecedor ou NF" value="${esc(UI.q.hist || '')}">${ccSel('histCC', C0)}${can('compras.edit') ? `<label class="btn">Importar XML da NF-e<input type="file" accept=".xml" multiple hidden data-ch="nfe"></label>` : ''}<button class="btn s" data-act="expHist">Exportar</button></div><p class="sm mut">Fonte única do que foi efetivamente comprado. Ao importar o XML da NF-e, CFOP, CST, base de cálculo e impostos são preenchidos sozinhos.</p>` +
      tbl(
        [
          ['Data', c => fd(c.data)],
          [
            'Item',
            c => `<b>${esc(c.descricao)}</b><br><span class="sm mut">${num(c.qtd, 2)} ${esc(c.unid || '')} × ${brl(c.vUnit)}</span>`
          ],
          ['Fornecedor', c => esc(c.fornecedor)],
          ['Obra', c => esc(obraNome(c.obraId))],
          ['NF', c => (c.nf ? esc(c.nf) + (c.xml ? ' ' + pill('XML', 'g') : '') : pill('sem NF', 'r'))],
          ['CFOP / CST', c => (c.cfop ? esc(c.cfop) + ' / ' + esc(c.cst || '—') : pill('pendente', 'y'))],
          ['Total', c => brl(c.total), 'n'],
          [
            '',
            c =>
              (can('compras.edit') ? `<button class="btn s sm" data-act="editCompra" data-id="${esc(c.id)}">Editar</button> ` : '') +
              (podeJuntar()
                ? `<button class="btn s sm" data-act="juntarCompra" ${c.notaId && get('notas', c.notaId) ? `data-nota="${esc(c.notaId)}"` : `data-compra="${esc(c.id)}"`} title="Este item faz parte de outra compra, com a mesma nota fiscal">Juntar</button>`
                : '') +
              (podeApagar() ? ' ' + btnApagar('compras', c.id, 'Apagar', 1) : '')
          ]
        ],
        C,
        'Nenhuma compra registrada.'
      );
  }
  if (T.cur === 'preco') {
    const q = (UI.q.preco || '').toLowerCase().trim();
    const C =
      q.length > 1
        ? all('compras')
            .filter(c => c.descricao.toLowerCase().includes(q) && fo(c) && ccOk('precoCC', c))
            .sort(by(c => c.data, -1))
        : [];
    const ult = C[0],
      min = C.slice().sort(by(c => +c.vUnit))[0];
    b = `<div class="card"><h2>Quanto pagamos da última vez?</h2><input type="search" class="inp" id="qPreco" data-q="preco" placeholder="Ex.: cimento, vergalhão, areia" value="${esc(UI.q.preco || '')}" style="width:min(100%,460px)"> ${ccSel('precoCC', all('compras').filter(fo))}${
      ult
        ? `<div class="kpis mt14">${kpi('Última compra', brl(ult.vUnit) + ' / ' + esc(ult.unid || 'un'), esc(ult.fornecedor) + ' · ' + fd(ult.data))}${kpi('Menor preço', brl(min.vUnit), esc(min.fornecedor) + ' · ' + fd(min.data))}${kpi('Compras encontradas', num(C.length), 'média ' + brl(sum(C, c => c.vUnit) / C.length))}</div>` +
          tbl(
            [
              ['Data', c => fd(c.data)],
              ['Item', c => esc(c.descricao)],
              ['Fornecedor', c => esc(c.fornecedor)],
              ['Obra', c => esc(obraNome(c.obraId))],
              ['Preço unit.', c => brl(c.vUnit), 'n']
            ],
            C
          )
        : q.length > 1
          ? '<p class="mut">Nenhuma compra encontrada com esse termo.</p>'
          : ''
    }</div>`;
  }
  if (T.cur === 'forn') {
    b = fornListaHTML();
  }
  if (T.cur === 'notas') b = notasHTML();
  if (T.cur === 'sped') b = spedHTML(UI.q.spedComp || addM(today(), -1).slice(0, 7));
  if (T.cur === 'pag') b = comprasPagHTML();
  return (
    head(
      'Compras',
      `${P.filter(p => !['Entregue na obra', 'Cancelado'].includes(p.status)).length} pedidos em andamento`,
      (can('compras.nota') ? '<button class="btn o" data-act="notaNova">Lançar compra</button>' : '') +
        (can('compras.edit') || can('admin')
          ? '<button class="btn s" data-act="compraUrgente">Compra urgente (sem cotação)</button>'
          : '') +
        (can('compras.req') ? '<button class="btn" data-act="novoPed">Nova requisição</button>' : '')
    ) +
    T.html +
    b
  );
};
A.spedComp = (d, t) => {
  UI.q.spedComp = t.value;
  render();
};
const FCOMPRA = [
  ['data', 'Data de emissão', 'date', 0, '*'],
  ['dtEnt', 'Data de entrada', 'date'],
  ['obraId', 'Obra', 'sel', 'obra', 'bB'],
  ['fornecedor', 'Fornecedor', 'list', 'forn', 0],
  ['cnpj', 'CNPJ do fornecedor'],
  ['ieForn', 'Inscrição estadual do fornecedor'],
  ['ufForn', 'UF do fornecedor', 'sel', () => UFS, 'b'],
  ['modelo', 'Modelo da nota', 'sel', () => MOD_NF],
  ['nf', 'Nº da NF'],
  ['serie', 'Série'],
  ['chave', 'Chave de acesso', 'text', 0, 'w'],
  ['cprod', 'Código do produto'],
  ['descricao', 'Item', 'text', 0, '*w'],
  ['ncm', 'NCM (8 dígitos)'],
  ['unid', 'Unidade'],
  ['qtd', 'Quantidade', 'num'],
  ['vUnit', 'Valor unitário', 'money'],
  ['total', 'Valor total', 'money', 0, '*'],
  ['cfopNota', 'CFOP da nota (do fornecedor)'],
  ['cfop', 'CFOP de entrada (1xxx, 2xxx)'],
  ['orig', 'Origem (0 = nacional)'],
  ['cst', 'CST (2 dígitos) ou CSOSN (3)'],
  ['tipoItem', 'Tipo do item (SPED)', 'sel', () => TIPO_ITEM],
  ['bcIcms', 'Base de cálculo ICMS', 'money'],
  ['aliqIcms', '% ICMS', 'num'],
  ['icms', 'ICMS', 'money'],
  ['icmsSt', 'ICMS ST', 'money'],
  ['ipi', 'IPI', 'money'],
  ['pis', 'PIS', 'money'],
  ['cofins', 'COFINS', 'money']
];
A.editCompra = d => {
  const c = get('compras', d.id);
  if (c && c.notaId && get('notas', c.notaId)) return A.notaEdit({ id: c.notaId });
  openForm({
    title: 'Compra / nota fiscal',
    sub: 'Item lançado sem a nota completa. Preencha os dados da nota para o SPED.',
    fields: FCOMPRA,
    obj: {
      modelo: '55',
      orig: '0',
      tipoItem: '07',
      dtEnt: c && c.data,
      ...c,
      cfopNota: (c && (c.cfopNota || (/^[567]/.test(soDig(c.cfop)) ? c.cfop : ''))) || '',
      cfop: c && /^[123]/.test(soDig(c.cfop)) ? c.cfop : ''
    },
    onSave: o => {
      if (!fornCadastrado(o.fornecedor, o.cnpj)) throw msgFornFalta(o.fornecedor, o.cnpj);
      o.cfop = soDig(o.cfop) || cfopEntrada(o.cfopNota, o.ufForn, o.tipoItem);
      return put('compras', o, 'Completou dados fiscais da compra');
    }
  });
};
A.expHist = () =>
  exportar(
    'compras',
    all('compras')
      .filter(c => fo(c) && ccOk('histCC', c))
      .sort(by(c => c.data))
      .map(c => ({
        Data: fd(c.data),
        Obra: obraNome(c.obraId),
        Fornecedor: c.fornecedor,
        CNPJ: c.cnpj || '',
        Item: c.descricao,
        Quantidade: c.qtd,
        Unidade: c.unid || '',
        'Valor unitário': c.vUnit,
        Total: c.total,
        NF: c.nf || '',
        CFOP: c.cfop || '',
        CST: c.cst || '',
        ICMS: c.icms || 0,
        IPI: c.ipi || 0,
        PIS: c.pis || 0,
        COFINS: c.cofins || 0
      }))
  );
function parseNFe(txt) {
  const x = new DOMParser().parseFromString(txt, 'text/xml');
  if (x.getElementsByTagName('parsererror').length) throw new Error('XML inválido');
  const T = (el, t) => (el ? el.getElementsByTagName(t)[0] : null),
    g = (el, t) => (T(el, t)?.textContent || '').trim();
  const ide = T(x, 'ide'),
    emit = T(x, 'emit');
  if (!ide || !emit) throw new Error('Não parece uma NF-e');
  const chave = (T(x, 'infNFe')?.getAttribute('Id') || '').replace(/^NFe/, '');
  const itens = [...x.getElementsByTagName('det')].map(d => {
    const p = T(d, 'prod'),
      im = T(d, 'imposto'),
      ic = T(im, 'ICMS')?.firstElementChild;
    return {
      descricao: g(p, 'xProd'),
      ncm: g(p, 'NCM'),
      cfop: g(p, 'CFOP'),
      unid: g(p, 'uCom'),
      qtd: +g(p, 'qCom'),
      vUnit: +(+g(p, 'vUnCom')).toFixed(4),
      total: +g(p, 'vProd'),
      cst: g(ic, 'CST') || g(ic, 'CSOSN'),
      orig: g(ic, 'orig'),
      bcIcms: +g(ic, 'vBC') || 0,
      aliqIcms: +g(ic, 'pICMS') || 0,
      icms: +g(ic, 'vICMS') || 0,
      bcSt: +g(ic, 'vBCST') || 0,
      icmsSt: +g(ic, 'vICMSST') || 0,
      ipi: +g(T(im, 'IPI'), 'vIPI') || 0,
      pis: +g(T(im, 'PIS'), 'vPIS') || 0,
      cofins: +g(T(im, 'COFINS'), 'vCOFINS') || 0,
      desc: +g(p, 'vDesc') || 0,
      cprod: g(p, 'cProd'),
      codigo: g(p, 'cProd'),
      cest: g(p, 'CEST')
    };
  });
  return {
    nf: g(ide, 'nNF'),
    serie: g(ide, 'serie'),
    data: (g(ide, 'dhEmi') || g(ide, 'dEmi')).slice(0, 10),
    fornecedor: g(emit, 'xNome'),
    cnpj: g(emit, 'CNPJ') || g(emit, 'CPF'),
    ie: g(emit, 'IE'),
    uf: g(T(emit, 'enderEmit'), 'UF'),
    emit: emitDados(emit),
    chave,
    itens,
    vNF: +g(T(x, 'ICMSTot'), 'vNF') || 0,
    vFrete: +g(T(x, 'ICMSTot'), 'vFrete') || 0,
    vSeg: +g(T(x, 'ICMSTot'), 'vSeg') || 0,
    vOutro: +g(T(x, 'ICMSTot'), 'vOutro') || 0,
    modelo: g(ide, 'mod') || '55',
    indFrt: g(T(x, 'transp'), 'modFrete') || '9',
    dtSaiEnt: (g(ide, 'dhSaiEnt') || g(ide, 'dSaiEnt')).slice(0, 10),
    dups: [...x.getElementsByTagName('dup')].map(d => ({ venc: g(d, 'dVenc'), valor: +g(d, 'vDup') })).filter(d => d.valor > 0),
    tPag: g(T(x, 'detPag'), 'tPag')
  };
}
A.nfe = async (d, t) => {
  const files = [...t.files];
  t.value = '';
  const notas = [],
    semForn = [];
  for (const f of files) {
    try {
      const txt = await f.text();
      const n = parseNFe(txt);
      n.arquivo = f.name;
      n.txt = txt;
      if (all('compras').some(c => c.chave && c.chave === n.chave)) {
        toast('NF ' + n.nf + ' já importada');
        continue;
      }
      if (!fornCadastrado(n.fornecedor, n.cnpj)) {
        semForn.push(n);
        continue;
      }
      notas.push(n);
    } catch (e) {
      toast(f.name + ': ' + e.message);
    }
  }
  if (semForn.length) {
    modal(
      `<h3>Fornecedor não cadastrado</h3><p>É obrigatório cadastrar o fornecedor antes de importar a nota. ${notas.length ? `As outras ${notas.length} nota(s) podem ser importadas depois.` : ''}</p>` +
        tbl(
          [
            ['Nota', n => `NF ${esc(n.nf)} · ${brl(n.vNF)}`],
            ['Fornecedor', n => `<b>${esc(n.fornecedor)}</b><br><span class="sm mut">${esc(fmtCnpj(n.cnpj))}</span>`],
            [
              '',
              n =>
                can('forn.edit')
                  ? `<button class="btn o sm" data-act="fornNovo" data-pre="${esc(fornPre(n))}">Cadastrar</button>`
                  : '<span class="sm mut">peça o cadastro ao Compras</span>'
            ]
          ],
          semForn
        ) +
        `<p class="sm mut">O cadastro já vem com os dados do XML. Depois de cadastrar, importe o XML de novo.</p><div class="acts"><button class="btn s" data-act="close">Fechar</button></div>`
    );
    return;
  }
  if (!notas.length) return;
  openForm({
    title: `Importar ${notas.length} NF-e`,
    sub: notas.map(n => `NF ${n.nf} · ${n.fornecedor} · ${n.itens.length} itens · ${brl(n.vNF)}`).join(' | '),
    fields: [
      ['obraId', 'Obra de destino', 'sel', 'obra', 'bB'],
      [
        'pedidoId',
        'Vincular a pedido comprado (opcional)',
        'sel',
        () =>
          all('pedidos')
            .filter(p => ['Comprado', 'Em transporte', 'Entregue na obra'].includes(p.status))
            .map(p => [p.id, p.item + ' · ' + p.fornecedor]),
        'b'
      ]
    ],
    obj: { obraId: UI.obra },
    ok: 'Importar',
    onSave: async r => {
      const ob = get('obras', r.obraId);
      for (const n of notas) {
        let xml = null;
        if (assets) {
          try {
            const up = await assets.upload(new Blob([n.txt], { type: 'text/plain' }));
            xml = { id: up.id, nome: n.arquivo };
          } catch (e) {}
        }
        await fornUpsert(n.fornecedor, n.cnpj, n.emit);
        for (const i of n.itens)
          await put(
            'compras',
            {
              ...i,
              data: n.data,
              obraId: r.obraId,
              cc: ob?.cc || '',
              fornecedor: n.fornecedor,
              cnpj: n.cnpj,
              ufForn: n.uf,
              ieForn: n.ie,
              nf: n.nf,
              serie: n.serie,
              chave: n.chave,
              xml,
              pedidoId: r.pedidoId || ''
            },
            'Importou NF-e ' + n.nf
          );
        if (r.pedidoId) {
          const p = get('pedidos', r.pedidoId),
            l = p && p.lancId && get('lancamentos', p.lancId);
          if (l && !l.nf) {
            const L = clone(l);
            L.nf = n.nf;
            await put('lancamentos', L, 'Vinculou NF');
          }
          for (const c of all('compras').filter(c => c.pedidoId === r.pedidoId && !c.nf && c.origem === 'pedido'))
            await del('compras', c.id);
        }
      }
    },
    done: 'Notas importadas'
  });
};
// validaSped, geraSped, A.gerSped e A.baixSped ficam em 31c-sped.js
A.stSped = d => {
  const s = get('sped', d.id),
    em = cfg().emailContab;
  openForm({
    title: 'Envio à contabilidade — ' + s.competencia,
    sub: em
      ? `Envie o arquivo para ${em} (o envio por e-mail é feito pelo seu programa de e-mail) e registre aqui o status.`
      : 'Cadastre o e-mail do escritório contábil em Configurações.',
    fields: [
      ['status', 'Status', 'sel', ['Gerado', 'Enviado', 'Aceito pela contabilidade']],
      ['obs', 'Observação', 'area']
    ],
    obj: s,
    onSave: o => put('sped', o, 'SPED: ' + o.status)
  });
};
