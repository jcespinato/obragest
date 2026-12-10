// ================= ÁREA DO MESTRE DE OBRAS =================
function obraDoMestre() {
  const ops = OPT.obra();
  if (UI.obra && ops.some(o => o[0] === UI.obra)) return UI.obra;
  return ops.length === 1 ? ops[0][0] : '';
}
function escolhaObra() {
  const ops = OPT.obra();
  if (!ops.length) return '<div class="empty">Nenhuma obra liberada para você. Peça ao administrador para vincular sua obra.</div>';
  return `<div class="card"><h2>Escolha a obra</h2><div class="field-btns">${ops.map(([id, n]) => `<button data-act="mObra" data-id="${esc(id)}">${esc(n)}<small>Toque para escolher</small></button>`).join('')}</div></div>`;
}
A.mObra = d => {
  UI.obra = d.id;
  LS.set('og.obra', UI.obra);
  render();
};
const PASSOS = ['Solicitado', 'Em cotação', 'Aprovado', 'Comprado', 'Em transporte', 'Entregue na obra'];
function passos(p) {
  const i = PASSOS.indexOf(p.status);
  if (p.status === 'Cancelado') return pill('Cancelado', 'n');
  return `<div class="row" style="gap:4px;margin-top:6px">${PASSOS.map((s, k) => `<span class="pill ${k < i ? 'g' : k === i ? '' : 'n'}" style="${k === i ? 'outline:2px solid var(--acc)' : ''}">${esc(s === 'Entregue na obra' ? 'Entregue' : s)}</span>`).join('')}</div>`;
}

VIEWS.material = () => {
  if (!can('mestre.mat')) return noAccess();
  const ob = obraDoMestre();
  if (!ob) return head('Pedido de material', '') + escolhaObra();
  const P = all('pedidos').filter(p => p.obraId === ob && p.tipoItem !== 'ativo'),
    ab = P.filter(p => !['Entregue na obra', 'Cancelado'].includes(p.status)).sort(by(p => p.dataNec)),
    canc = P.filter(p => p.status === 'Cancelado' && diff(p.canceladoEm || (p.hist || []).slice(-1)[0]?.d) >= -15),
    ok = P.filter(p => p.status === 'Entregue na obra')
      .sort(by(p => p.entregaEm || '', -1))
      .slice(0, 15);
  return (
    head('Pedido de material', esc(obraNome(ob))) +
    `<div class="field-btns" style="margin-bottom:18px"><button class="o" data-act="mPedir">Pedir material<small>Cimento, areia, ferro, tubos…</small></button></div>
  <h2 style="font-size:19px;margin-bottom:10px">Pedidos em andamento (${ab.length})</h2>${ab.length ? ab.map(p => `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><b style="font-size:17px">${esc(p.item)}</b><br><span class="mut">${num(p.qtd, 2)} ${esc(p.unid)} · precisa até ${fd(p.dataNec)}${diff(p.dataNec) < 0 && !['Comprado', 'Em transporte'].includes(p.status) ? ' ' + pill('atrasado', 'r') : ''}</span></div>${['Comprado', 'Em transporte'].includes(p.status) ? `<button class="btn" data-act="mChegou" data-id="${esc(p.id)}">Chegou na obra</button>` : ''}</div>${passos(p)}</div>`).join('') : '<div class="empty">Nenhum pedido em andamento.</div>'}
  ${
    canc.length
      ? `<h2 class="h19">Cancelados (últimos 15 dias)</h2>` +
        tbl(
          [
            ['Material', p => `<b>${esc(p.item)}</b><br><span class="sm mut">${num(p.qtd, 2)} ${esc(p.unid)}</span>`],
            ['Motivo', p => esc(p.motivoCanc || '—')],
            ['Cancelado por', p => esc(quem(p.canceladoPor || (p.hist || []).slice(-1)[0]?.u))]
          ],
          canc
        )
      : ''
  }
  ${
    ok.length
      ? `<h2 class="h19">Já entregues</h2>` +
        tbl(
          [
            ['Material', p => `<b>${esc(p.item)}</b>`],
            ['Qtd.', p => num(p.qtd, 2) + ' ' + esc(p.unid), 'n'],
            ['Entregue em', p => fd(p.entregaEm)],
            ['Obs.', p => esc(p.obsReceb || '')]
          ],
          ok
        )
      : ''
  }`
  );
};
A.mPedir = () => {
  const ob = obraDoMestre();
  openForm({
    title: 'Pedir material — ' + obraNome(ob),
    fields: [
      ['item', 'O que precisa', 'text', 0, '*w'],
      ['qtd', 'Quantidade', 'num', 0, '*'],
      ['unid', 'Unidade', 'list', ['un', 'sc', 'm³', 'm²', 'm', 'kg', 't', 'L', 'barra', 'pç', 'cx', 'rolo']],
      ['dataNec', 'Precisa até', 'date', 0, '*'],
      ['justif', 'Para quê / onde vai usar', 'area']
    ],
    obj: { qtd: '', unid: 'un', dataNec: addD(today(), 3) },
    ok: 'Enviar pedido',
    onSave: p => {
      p.obraId = ob;
      p.tipoItem = 'insumo';
      p.status = 'Solicitado';
      p.cc = get('obras', ob)?.cc;
      p.cotacoes = [];
      p.hist = [{ s: 'Solicitado', d: today(), u: me.id }];
      p.solicitante = me.id;
      return put('pedidos', p, 'Pediu material');
    },
    done: 'Pedido enviado para Compras'
  });
};
A.mChegou = d => {
  const p = get('pedidos', d.id);
  openForm({
    title: 'Chegou na obra — ' + p.item,
    sub: `Pedido: ${num(p.qtd, 2)} ${p.unid}`,
    fields: [
      ['entrega', 'Data', 'date', 0, '*'],
      ['qtdRec', 'Quantidade recebida', 'num', 0, '*'],
      ['obsReceb', 'Observação (faltou, veio avariado…)', 'area']
    ],
    obj: { entrega: today(), qtdRec: p.qtd },
    ok: 'Confirmar recebimento',
    onSave: async r => {
      const n = clone(p);
      n.status = 'Entregue na obra';
      n.entregaEm = r.entrega;
      n.noPrazo = r.entrega <= p.dataNec;
      n.qtdRec = +r.qtdRec;
      n.obsReceb = (+r.qtdRec < +p.qtd ? `Recebido ${num(r.qtdRec, 2)} de ${num(p.qtd, 2)}. ` : '') + (r.obsReceb || '');
      n.recebidoPor = me.id;
      n.hist = [...(n.hist || []), { s: 'Entregue na obra', d: r.entrega, u: me.id }];
      await put('pedidos', n, 'Confirmou recebimento na obra');
      await sincPedFerr(n);
    },
    done: 'Recebimento confirmado'
  });
};

// ----- pedido de ferramentas (atendido pelo almoxarifado) -----
const FSTAT = ['Solicitado', 'Separado', 'Enviado', 'Recebido'];
VIEWS.ferramentas = () => {
  if (!can('mestre.ferr')) return noAccess();
  const ob = obraDoMestre();
  if (!ob) return head('Pedido de ferramentas', '') + escolhaObra();
  const P = all('pedferr').filter(p => p.obraId === ob),
    ab = P.filter(p => !['Recebido', 'Recusado', 'Cancelado'].includes(p.status)).sort(by(p => p.dataNec)),
    hist = P.filter(p => ['Recebido', 'Recusado'].includes(p.status))
      .sort(by(p => p.upd || '', -1))
      .slice(0, 10);
  const naObra = all('ativos')
    .filter(a => a.local === ob && a.status !== 'Baixado')
    .sort(by(a => a.nome));
  return (
    head('Pedido de ferramentas', esc(obraNome(ob))) +
    `<div class="field-btns" style="margin-bottom:18px"><button class="o" data-act="mFerr">Pedir ferramenta<small>Betoneira, martelete, andaime, serra…</small></button></div>
  <h2 style="font-size:19px;margin-bottom:10px">Pedidos em andamento (${ab.length})</h2>${ab.length ? ab.map(p => `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><b style="font-size:17px">${esc(p.item)}</b> × ${num(p.qtd)}<br><span class="mut">precisa até ${fd(p.dataNec)}${p.ate ? ' · usar até ' + fd(p.ate) : ''}</span>${p.status === 'Encaminhado para compra' ? `<br><span class="sm">Não tinha no almoxarifado: foi para Compras${p.compraStatus ? ' · compra: ' + esc(p.compraStatus.toLowerCase()) : ''}.</span>` : ''}</div>${p.status === 'Enviado' ? `<button class="btn" data-act="mFerrOk" data-id="${esc(p.id)}">Chegou na obra</button>` : ''}</div><div class="row" style="gap:4px;margin-top:6px">${p.status === 'Encaminhado para compra' ? pill('Encaminhado para compra', 'y') : FSTAT.map((s, k) => `<span class="pill ${k < FSTAT.indexOf(p.status) ? 'g' : k === FSTAT.indexOf(p.status) ? '' : 'n'}">${s}</span>`).join('')}</div></div>`).join('') : '<div class="empty">Nenhum pedido em andamento.</div>'}
  <h2 class="h19">Ferramentas que estão na obra (${naObra.length})</h2>${tbl(
    [
      ['Código', a => esc(a.codigo)],
      ['Ferramenta', a => `<b>${esc(a.nome)}</b>`],
      ['Com quem', a => (a.respId ? esc(funcNome(a.respId)) : '<span class="mut">na obra</span>')]
    ],
    naObra,
    'Nenhuma ferramenta registrada nesta obra.'
  )}
  ${
    hist.length
      ? `<h2 class="h19">Últimos pedidos</h2>` +
        tbl(
          [
            ['Ferramenta', p => esc(p.item) + ' × ' + num(p.qtd)],
            ['Situação', p => pill(p.status, p.status === 'Recebido' ? 'g' : 'r')],
            ['Obs.', p => esc(p.motivo || '')]
          ],
          hist
        )
      : ''
  }`
  );
};
A.mFerr = () => {
  const ob = obraDoMestre(),
    nomes = [
      ...new Set(
        all('ativos')
          .filter(a => a.status !== 'Baixado')
          .map(a => a.nome)
      )
    ].sort();
  openForm({
    title: 'Pedir ferramenta — ' + obraNome(ob),
    sub: 'Escolha da lista do almoxarifado ou escreva o nome da ferramenta.',
    fields: [
      ['item', 'Ferramenta', 'list', nomes.map(n => n), '*w'],
      ['qtd', 'Quantidade', 'num', 0, '*'],
      ['dataNec', 'Precisa até', 'date', 0, '*'],
      ['ate', 'Vai usar até (previsão de devolução)', 'date'],
      ['obs', 'Observação', 'area']
    ],
    obj: { qtd: 1, dataNec: addD(today(), 2) },
    ok: 'Enviar pedido',
    onSave: p => {
      p.obraId = ob;
      p.status = 'Solicitado';
      p.solicitante = me.id;
      p.hist = [{ s: 'Solicitado', d: today(), u: me.id }];
      return put('pedferr', p, 'Pediu ferramenta');
    },
    done: 'Pedido enviado ao almoxarifado'
  });
};
A.mFerrOk = async d => {
  const p = clone(get('pedferr', d.id));
  p.status = 'Recebido';
  p.recebidoEm = today();
  p.hist = [...(p.hist || []), { s: 'Recebido', d: today(), u: me.id }];
  await put('pedferr', p, 'Confirmou ferramenta na obra');
  toast('Recebimento confirmado');
};

// ----- diário de obra (RDO) -----
VIEWS.rdo = () => {
  if (!can('mestre.rdo')) return noAccess();
  const ob = obraDoMestre();
  if (!ob) return head('Diário de obra (RDO)', '') + escolhaObra();
  const R = all('diario')
      .filter(r => r.obraId === ob && !r.auto)
      .sort(by(r => r.data, -1)),
    hoje = R.find(r => r.data === today());
  return (
    head('Diário de obra (RDO)', esc(obraNome(ob))) +
    `<div class="big ${hoje ? 'g' : 'r'}" style="font-size:22px;padding:16px;margin-bottom:14px">${hoje ? 'RDO de hoje registrado ✓' : 'RDO de hoje ainda não registrado'}</div>
  <div class="field-btns" style="margin-bottom:18px">${hoje ? `<button data-act="mRdoEd" data-id="${esc(hoje.id)}">Editar o RDO de hoje<small>${esc(hoje.clima)} · ${num(hoje.efetivo)} pessoas</small></button>` : `<button class="o" data-act="mRdo">Registrar o dia<small>Clima, equipe, tarefas, fotos, ocorrências</small></button>`}</div>
  <h2 style="font-size:19px;margin-bottom:10px">Últimos registros</h2>${tbl(
    [
      ['Data', r => `<b>${fd(r.data)}</b>`],
      ['Clima', r => esc(r.clima)],
      ['Efetivo', r => num(r.efetivo), 'n'],
      ['Tarefas', r => esc(String(r.atividades || '').slice(0, 90))],
      ['', r => `<button class="btn s sm" data-act="verRDO" data-id="${esc(r.id)}">Ver</button>`]
    ],
    R.slice(0, 14),
    'Nenhum RDO registrado ainda.'
  )}`
  );
};
A.mRdo = () => {
  const ob = obraDoMestre();
  A.novoDiario({ o: ob });
};
A.mRdoEd = d => A.editDiario(d);
