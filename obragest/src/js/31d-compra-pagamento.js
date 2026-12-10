// ================= COMPRAS × PAGAMENTOS: itens de um pagamento, compra sem nota, juntar compras da mesma nota =================
// Uma compra (registro em "notas") guarda os itens e liga os pagamentos dela: as contas que ela gerou (lancIds e
// lançamento.notaId) e os pagamentos da planilha (pagdocs.notaId). Ela pode estar esperando a nota fiscal (semNota).

// o mínimo para registrar uma compra que ainda não tem nota: quem vendeu e o que foi comprado
function problemasSemNota(h, itens) {
  const P = [];
  if (!String(h.fornecedor || '').trim()) P.push('Fornecedor sem nome');
  if (soDig(h.cnpj) && !docOk(h.cnpj)) P.push('CNPJ/CPF do fornecedor inválido');
  if (!h.data) P.push('Sem a data da compra');
  if (!(itens || []).length) P.push('Nenhum item');
  (itens || []).forEach((i, k) => {
    const f = [];
    if (!String(i.descricao || '').trim()) f.push('descrição');
    if (!(+i.qtd > 0)) f.push('quantidade');
    if (!(vItemDe(i) > 0)) f.push('valor');
    if (f.length) P.push(`Item ${k + 1} sem ${f.join(', ')}`);
  });
  return P;
}
// todos os pagamentos de uma compra: os que ela gerou e os já existentes que foram ligados a ela (inclusive da planilha)
function pagsDaNota(n) {
  const ids = new Set(n.lancIds || []);
  return LANC()
    .filter(l => ids.has(l.id) || l.notaId === n.id)
    .sort(by(l => l.venc || l.dataPag || ''));
}
const notaDeL = l => (l && l.notaId && get('notas', l.notaId)) || null;
// registro de documentos de um pagamento da planilha (pagdocs), criado na primeira vez
const hpDoc = l =>
  clone(
    D.pagdocs[hpKey(l.hh)] || {
      id: hpKey(l.hh),
      lancId: l.id,
      hh: l.hh,
      descricao: l.descricao,
      fornecedor: l.fornecedor,
      valor: l.valor,
      data: l.dataPag || l.venc,
      cc: l.cc,
      docs: []
    }
  );
// liga um pagamento (conta ou linha da planilha) a uma compra
async function ligarPagNota(l, notaId, nf, arq) {
  if (!l) return;
  if (l.hist) {
    const p = hpDoc(l);
    p.notaId = notaId;
    if (nf) p.nf = nf;
    await put('pagdocs', p, 'Ligou pagamento da planilha a uma compra', 1);
    return;
  }
  const x = clone(get('lancamentos', l.id));
  if (!x) return;
  x.notaId = notaId;
  if (nf) x.nf = nf;
  if (arq && arq.id && !(x.nfArq && x.nfArq.id)) x.nfArq = arq;
  await put('lancamentos', x, 'Ligou pagamento a uma compra', 1);
}
const podeItens = l =>
  !!l &&
  l.tipo === 'pagar' &&
  !l.cancelado &&
  podeVerL(l) &&
  (catL(l) === 'material' || !!notaDeL(l)) &&
  (can('compras.nota') || can('compras.edit') || can('fin.edit'));
const podeJuntar = () => can('compras.nota') || can('compras.edit') || can('fin.edit');
// selo na lista de pagamentos: quantos itens a compra tem, ou o botão para colocar os itens
function itensPill(l) {
  if (l.tipo !== 'pagar') return '';
  const n = notaDeL(l);
  if (n) {
    const k = (n.itens || []).length;
    return (
      `<button type="button" class="pill n pillbt" data-act="notaVer" data-id="${esc(n.id)}" title="Ver os itens desta compra">${k} ite${k === 1 ? 'm' : 'ns'}</button>` +
      (n.semNota ? ' <span class="pill y" title="O Compras ainda vai colocar a nota fiscal">espera NF</span>' : '')
    );
  }
  return podeItens(l)
    ? `<button type="button" class="pill n pillbt" data-act="itensPag" data-id="${esc(l.id)}" title="Colocar os produtos comprados neste pagamento">+ Itens</button>`
    : '';
}
// itens da compra dentro da tela do pagamento (o Financeiro vê o que está pagando)
function notaItensHTML(n) {
  const it = n.itens || [],
    ps = pagsDaNota(n),
    tp = r2(sum(ps, l => (l.cancelado ? 0 : +l.valor || 0)));
  return `<h3 class="h16">Itens desta compra (${it.length})</h3><p class="sm">${
    n.semNota
      ? pill('Nota fiscal ainda não chegou', 'y') + ' <span class="mut">O Compras coloca a nota depois do pagamento.</span>'
      : pill('Nota fiscal nº ' + (n.nf || 's/n'), 'g')
  } <span class="mut">${esc(n.fornecedor || '')} · ${fd(n.data)} · quem comprou: ${esc(n.comprador || '—')}${n.solicitante ? ' · pediu: ' + esc(n.solicitante) : ''}</span></p>${tbl(
    [
      ['Item', i => esc(i.descricao) + (i.codigo || i.cprod ? `<br><span class="sm mut">cód. ${esc(i.codigo || i.cprod)}</span>` : '')],
      ['Qtd.', i => num(i.qtd, 2) + ' ' + esc(i.unid || ''), 'n'],
      ['Unit.', i => brl(i.vUnit), 'n'],
      ['Total', i => brl(vItemDe(i)), 'n']
    ],
    it,
    'Sem itens.'
  )}<p class="sm mut">Total da compra ${brl(n.total)}${ps.length > 1 ? ` · ${ps.length} pagamentos somam ${brl(tp)}` : ''}${ps.length && Math.abs(tp - (+n.total || 0)) >= 0.01 ? ` <span class="y">(diferença de ${brl(Math.abs(tp - (+n.total || 0)))} entre itens e pagamentos)</span>` : ''}</p>`;
}

// ----- itens de um pagamento já lançado -----
A.itensPag = d => {
  const l = getL(d.id);
  if (!l) return;
  if (!podeItens(l)) {
    toast('Seu acesso não permite colocar itens neste pagamento');
    return;
  }
  const n = notaDeL(l);
  if (n) {
    A.notaVer({ id: n.id });
    return;
  }
  const fx = fornDe(l.fornecedor, '') || {},
    dt = l.dataPag || l.venc || today();
  notaForm(
    {
      origem: 'manual',
      lancLig: l.id,
      vPag: pagoFinal(l) || +l.valor || 0,
      fornecedor: l.fornecedor || '',
      cnpj: soDig(fx.cnpj),
      data: dt,
      dtEnt: dt,
      obraId: l.obraId || '',
      cc: l.cc || '',
      nf: soDig(l.nf),
      semNota: soDig(l.nf) ? 0 : 1,
      comprador: l.comprador || '',
      solicitante: l.solicitanteNome || '',
      pedidoId: l.pedidoId || '',
      itens: []
    },
    null
  );
};

// ----- colocar a nota fiscal numa compra que foi lançada sem ela -----
A.notaPorNF = d => {
  const n = get('notas', d.id);
  if (!n) return;
  if (!(can('compras.edit') || can('compras.nota') || n.criadoPor === me.id)) return toast('Seu acesso não permite editar esta compra');
  const abrir = (r, f) => {
    // a nota lida traz cabeçalho e itens completos; sem itens na leitura, ficam os itens já lançados
    const it = (r.itens || []).length ? r.itens : (n.itens || []).map(i => ({ ...i, codigo: i.codigo || i.cprod || '' }));
    const fo2 = fornPorCnpj(r.cnpj || n.cnpj) || {};
    notaForm(
      {
        ...n,
        ...Object.fromEntries(
          Object.entries(r).filter(([k, v]) => v !== '' && v != null && !['itens', 'origem', 'dups', 'forma'].includes(k))
        ),
        itens: it,
        semNota: 0,
        origem: r.origem || n.origem,
        ie: r.ie || n.ie || fo2.ie || '',
        uf: r.uf || n.uf || fo2.uf || '',
        dtEnt: n.dtEnt || r.data,
        vNF: (r.itens || []).length ? r.vNF || 0 : 0
      },
      f,
      n
    );
  };
  modal(`<h3>Colocar a nota fiscal — ${esc(n.fornecedor || '')}</h3><p class="mut sm">Compra de ${fd(n.data)}, ${brl(n.total)}, ${(n.itens || []).length} item(ns). Com o <b>XML</b> a nota vem completa, com os itens; com o <b>PDF</b> ou a <b>foto</b> o sistema lê a chave de acesso e o que conseguir, e você confere. Ou preencha à mão os dados da nota em cima dos itens que já estão lançados.</p>
  <div class="row mt12"><label class="btn o">Escolher XML, PDF ou foto da nota<input type="file" id="nfFile2" accept=".xml,.pdf,application/pdf,image/*" hidden></label><button class="btn s" id="nfManual2">Preencher à mão</button></div><p id="nfMsg2" class="sm mt12"></p><div class="acts"><button class="btn s" data-act="close">Cancelar</button></div>`);
  $('#nfManual2').onclick = () => abrir({}, null);
  $('#nfFile2').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const msg = $('#nfMsg2');
    try {
      abrir(
        await lerNota(f, t => {
          msg.textContent = t;
        }),
        f
      );
    } catch (err) {
      msg.innerHTML = `<span class="r">${esc((err && err.message) || err)}</span>`;
    }
  };
};

// ----- juntar a outra compra (o produto foi comprado na mesma nota de outra compra) -----
const autoDesc = it =>
  it.length ? it[0].descricao + (it.length > 1 ? ` e mais ${it.length - 1} ite${it.length > 2 ? 'ns' : 'm'}` : '') : '';
const itemDaCompra = c => ({
  codigo: c.codigo || c.cprod || '',
  descricao: c.descricao,
  ncm: c.ncm || '',
  cest: c.cest || '',
  cfopNota: c.cfopNota || '',
  cfop: c.cfop || '',
  orig: c.orig || '0',
  cst: c.cst || '',
  tipoItem: c.tipoItem || '07',
  unid: c.unid || 'UN',
  qtd: +c.qtd || 0,
  vUnit: +c.vUnit || 0,
  total: +c.total || 0,
  desc: +c.desc || 0,
  bcIcms: +c.bcIcms || 0,
  aliqIcms: +c.aliqIcms || 0,
  icms: +c.icms || 0,
  bcSt: +c.bcSt || 0,
  icmsSt: +c.icmsSt || 0,
  ipi: +c.ipi || 0,
  pis: +c.pis || 0,
  cofins: +c.cofins || 0
});
A.juntarCompra = d => {
  if (!podeJuntar()) {
    toast('Seu acesso não permite juntar compras');
    return;
  }
  const l = d.id ? getL(d.id) : null,
    c = d.compra ? get('compras', d.compra) : null,
    S = d.nota ? get('notas', d.nota) : notaDeL(l) || (c && c.notaId && get('notas', c.notaId)) || null;
  if (!S && !l && !c) return;
  const forn = normTxt((S && S.fornecedor) || (l && l.fornecedor) || (c && c.fornecedor) || ''),
    cnpj = soDig((S && S.cnpj) || (c && c.cnpj) || '');
  const mesmo = n => (cnpj && soDig(n.cnpj) === cnpj) || (forn && normTxt(n.fornecedor) === forn);
  const ops = all('notas')
    .filter(n => (!S || n.id !== S.id) && fo(n) && !(cnpj && soDig(n.cnpj) && soDig(n.cnpj) !== cnpj))
    .sort(by(n => (mesmo(n) ? '0' : '1') + String(99999999 - +String(n.data || '0').replace(/\D/g, '')).padStart(8, '0')))
    .slice(0, 300)
    .map(n => [
      n.id,
      `${fd(n.data)} · ${n.fornecedor || '—'} · ${n.semNota ? 'sem NF ainda' : 'NF ' + (n.nf || 's/n')} · ${(n.itens || []).length} ite${(n.itens || []).length === 1 ? 'm' : 'ns'} · ${brl(n.total)}`
    ]);
  if (!ops.length) {
    toast('Não há outra compra lançada para juntar. Use “+ Itens” para lançar os itens deste pagamento.');
    return;
  }
  const oque = S
    ? `a compra de ${S.fornecedor || ''} (${(S.itens || []).length} item(ns), ${brl(S.total)})`
    : l
      ? `o pagamento “${l.descricao}” de ${brl(l.valor)}`
      : `o item “${c.descricao}”`;
  openForm({
    title: 'Juntar a outra compra',
    sub: `Use quando ${oque} faz parte de outra compra já lançada, com a mesma nota fiscal. ${S ? 'Os itens, os pagamentos e os anexos passam para a compra escolhida, e esta deixa de existir separada.' : l ? 'O pagamento passa a ser desta compra: os itens dela e a nota fiscal valem para ele também.' : 'O item passa para a compra escolhida.'} Aparecem primeiro as compras do mesmo fornecedor.`,
    fields: [['alvo', 'Juntar na compra', 'sel', ops, '*E']],
    obj: { alvo: '' },
    ok: 'Juntar',
    onSave: o => juntarNaNota(o.alvo, { S, l: S ? null : l, c: S ? null : c }),
    done: 'Compras juntadas na mesma nota'
  });
};
async function juntarNaNota(alvoId, src) {
  const T0 = get('notas', alvoId);
  if (!T0) throw 'Escolha a compra.';
  const { S, l, c } = src;
  if (S && soDig(S.cnpj) && soDig(T0.cnpj) && soDig(S.cnpj) !== soDig(T0.cnpj))
    throw 'As duas compras são de fornecedores diferentes (CNPJ diferente). Só dá para juntar itens da mesma nota fiscal.';
  if (S && !S.semNota && !T0.semNota && soDig(S.nf) && soDig(T0.nf) && String(+soDig(S.nf)) !== String(+soDig(T0.nf)))
    throw `As duas compras já têm notas fiscais diferentes (nº ${S.nf} e nº ${T0.nf}). Só junte compras da mesma nota.`;
  const T = clone(T0);
  const pags = [];
  if (S) {
    // o destino ainda espera a nota e a origem já tem: a nota da origem vale para as duas
    if (T.semNota && !S.semNota) {
      for (const k of ['fornecedor', 'cnpj', 'ie', 'uf', 'modelo', 'nf', 'serie', 'chave', 'data', 'dtEnt', 'indFrt', 'origem'])
        T[k] = S[k];
      T.semNota = 0;
    }
    T.itens = [...(T.itens || []), ...(S.itens || []).map(i => ({ ...i }))];
    T.compraIds = [...(T.compraIds || []), ...(S.compraIds || [])];
    T.lancIds = [...new Set([...(T.lancIds || []), ...(S.lancIds || [])])];
    for (const k of ['vFrete', 'vSeg', 'vOutro']) T[k] = r2((+T[k] || 0) + (+S[k] || 0));
    // anexos: o que o destino não tem passa para ele; o resto vai para "outros"
    const ja = new Set([T.arquivo, T.xmlArq, T.boleto, ...(T.outros || [])].filter(a => a && a.id).map(a => a.id));
    for (const k of ['arquivo', 'xmlArq', 'boleto']) {
      const a = S[k];
      if (!a || !a.id || ja.has(a.id)) continue;
      if (!(T[k] && T[k].id)) T[k] = a;
      else T.outros = [...(T.outros || []), { ...a, nome: a.nome || k }];
      ja.add(a.id);
    }
    for (const a of S.outros || []) if (a && a.id && !ja.has(a.id)) T.outros = [...(T.outros || []), a];
    if (S.obs) T.obs = [T.obs, S.obs].filter(Boolean).join(' · ');
    pags.push(...pagsDaNota(S));
  }
  if (l) pags.push(l);
  if (c) {
    T.itens = [...(T.itens || []), itemDaCompra(c)];
    T.compraIds = [...(T.compraIds || []), c.id];
  }
  // frete, seguro e outras despesas redivididos entre todos os itens; totais refeitos
  ratear(T.itens, T);
  Object.assign(T, totaisNota(T.itens, T));
  T.descricao = autoDesc(T.itens);
  T.juntada = 1;
  if (T.status === 'Aguardando nota fiscal' && !T.semNota)
    T.status = T.solicitante && (T.obraId || T.cc) ? 'Classificada' : 'A classificar';
  await put(
    'notas',
    T,
    'Juntou ' + (S ? 'outra compra' : l ? 'um pagamento' : 'um item') + ' na compra ' + (T.semNota ? 'sem NF' : 'NF ' + (T.nf || 's/n'))
  );
  // os registros de item (SPED, preços) seguem a nota: mesmo cabeçalho e o frete redividido
  const cab = {
    fornecedor: T.fornecedor,
    cnpj: soDig(T.cnpj),
    ie: T.ie || '',
    uf: T.uf || '',
    ufForn: T.uf || '',
    ieForn: T.ie || '',
    modelo: T.modelo || '55',
    nf: soDig(T.nf),
    serie: T.serie || '',
    chave: soDig(T.chave),
    data: T.data,
    dtEnt: T.dtEnt,
    indFrt: T.indFrt || '9',
    indPgto: T.indPgto || '1',
    notaId: T.id
  };
  for (let k = 0; k < T.compraIds.length; k++) {
    const r = get('compras', T.compraIds[k]),
      i = T.itens[k];
    if (!r) continue;
    const x = { ...clone(r), ...cab, origem: r.origem === 'pedido' ? 'nota' : r.origem };
    if (i)
      Object.assign(x, {
        frete: +i.frete || 0,
        seguro: +i.seguro || 0,
        outras: +i.outras || 0,
        codItem: r.codItem || codItemDe(i, T.cnpj)
      });
    await put('compras', x, 0, 1);
  }
  for (const p of pags) await ligarPagNota(p, T.id, soDig(T.nf), T.arquivo);
  const T2 = clone(get('notas', T.id));
  T2.lancIds = [...new Set([...(T2.lancIds || []), ...pags.filter(p => !p.hist).map(p => p.id)])];
  await put('notas', T2, 0, 1);
  if (S) await del('notas', S.id);
}
