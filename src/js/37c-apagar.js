// ================= APAGAR (só administrador e Direção) =================
// Para corrigir erros: o administrador e a Direção (can('admin')) apagam qualquer registro. Sempre aparece a mensagem
// de confirmação com o que vai junto (conta a pagar do pedido, itens da compra…). Tudo vai para a Lixeira
// (Proteção do sistema › Lixeira), de onde dá para restaurar. O RDO tem exclusão própria e definitiva (A.delRDO).
const podeApagar = () => can('admin');
const btnApagar = (c, id, txt = 'Apagar', sm) =>
  podeApagar()
    ? `<button type="button" class="btn d${sm ? ' sm' : ''}" data-act="apagar" data-c="${esc(c)}" data-id="${esc(id)}">${esc(txt)}</button>`
    : '';
const rotApagar = (c, o) =>
  c === 'lancamentos'
    ? `${o.descricao || ''} · ${o.fornecedor || ''} · ${brl(o.valor)}`
    : c === 'pedidos'
      ? `${o.item} · ${obraNome(o.obraId)}${o.total ? ' · ' + brl(o.total) : ''}`
      : c === 'notas'
        ? `${o.fornecedor || ''} · ${o.semNota ? 'sem NF' : 'NF ' + (o.nf || 's/n')} · ${brl(o.total)}`
        : c === 'compras'
          ? `${o.descricao || ''} · ${o.fornecedor || ''} · ${brl(o.total)}`
          : c === 'funcionarios' || c === 'fornecedores' || c === 'obras'
            ? o.nome || o.id
            : c === 'epis' || c === 'treinamentos' || c === 'asos'
              ? `${o.tipo || COLN[c]} · ${funcNome(o.funcId)} · ${fd(o.entrega || o.data)}`
              : String(rotulo(c, o));
// o que vai junto: [{c, id, txt, marcado}] (desmarcável) e o que só é desligado (aviso)
function vinculosApagar(c, o) {
  const V = [],
    avisos = [];
  const add = (cc, x, txt, m = true) =>
    x.id !== o.id &&
    !V.some(v => v.c === cc && v.id === x.id) &&
    V.push({ c: cc, id: x.id, txt: (COLN[cc] || cc) + ': ' + (txt || rotApagar(cc, x)), m });
  // de baixo para cima: o item ou a conta de um pedido levam o pedido (e o resto dele), senão o pedido continua aparecendo como comprado
  const doPedido = (pid, marcado) => {
    const p = pid && get('pedidos', pid);
    if (!p) return;
    add('pedidos', p, rotApagar('pedidos', p) + (p.semCotacao ? ' (compra urgente sem cotação)' : ''), marcado);
    all('lancamentos')
      .filter(l => l.pedidoId === p.id)
      .forEach(l => add('lancamentos', l, (+l.valorPago > 0 ? '(já tem pagamento) ' : '') + rotApagar('lancamentos', l), marcado));
    all('compras')
      .filter(x => x.pedidoId === p.id && !x.notaId)
      .forEach(x => add('compras', x, rotApagar('compras', x), marcado));
  };
  if (c === 'pedidos') {
    all('lancamentos')
      .filter(l => l.pedidoId === o.id)
      .forEach(l => add('lancamentos', l, (+l.valorPago > 0 ? '(já tem pagamento) ' : '') + rotApagar('lancamentos', l)));
    all('compras')
      .filter(x => x.pedidoId === o.id && !x.notaId)
      .forEach(x => add('compras', x));
    all('notas')
      .filter(n => n.pedidoId === o.id)
      .forEach(n => add('notas', n, rotApagar('notas', n) + ' (com os itens e as contas dela)', false));
  }
  if (c === 'notas') {
    (o.compraIds || [])
      .map(i => get('compras', i))
      .filter(Boolean)
      .forEach(x => add('compras', x));
    pagsDaNota(o).forEach(l => {
      if (!l.hist && l.origem === 'compra')
        add('lancamentos', l, (+l.valorPago > 0 ? '(já tem pagamento) ' : '') + rotApagar('lancamentos', l));
      else avisos.push(`O pagamento “${l.descricao}” continua no Financeiro (só deixa de estar ligado a esta compra).`);
    });
  }
  if (c === 'lancamentos') {
    if (o.grupo)
      all('lancamentos')
        .filter(l => l.grupo === o.grupo && l.id !== o.id)
        .forEach(l => add('lancamentos', l, 'outra parcela: ' + rotApagar('lancamentos', l), false));
    if (o.notaId && get('notas', o.notaId)) avisos.push('A compra ligada a este pagamento continua em Compras.');
    if (+o.valorPago > 0) avisos.push('Este pagamento já tem baixa registrada: o histórico do pagamento sai junto.');
  }
  if (c === 'funcionarios')
    ['epis', 'treinamentos', 'asos', 'ocorrencias', 'ferias', 'rhmovs'].forEach(cc =>
      all(cc)
        .filter(x => x.funcId === o.id)
        .forEach(x => add(cc, x, rotApagar(cc, x), false))
    );
  if (c === 'fornecedores') {
    const n = all('compras').filter(x => soDig(x.cnpj) && soDig(x.cnpj) === soDig(o.cnpj)).length;
    if (n)
      avisos.push(`${n} item(ns) de compra deste fornecedor continuam no histórico. Novas compras dele vão exigir o cadastro de novo.`);
  }
  if (c === 'compras' && o.notaId && get('notas', o.notaId))
    avisos.push('Este item faz parte de uma compra lançada: ele sai da lista de itens da compra e o total dela é refeito.');
  if (c === 'compras') doPedido(o.pedidoId, o.origem === 'pedido' && !o.notaId);
  if (c === 'lancamentos' && o.pedidoId) doPedido(o.pedidoId, (get('pedidos', o.pedidoId) || {}).lancId === o.id);
  if (c === 'notas' && o.pedidoId) doPedido(o.pedidoId, false);
  return { V, avisos };
}
// o que impede apagar
function bloqueioApagar(c, o) {
  if (c === 'obras') {
    const n = [
      'lancamentos',
      'compras',
      'notas',
      'pedidos',
      'funcionarios',
      'diario',
      'medicoes',
      'etapas',
      'orcamentos',
      'documentos'
    ].reduce((s, cc) => s + all(cc).filter(x => x.obraId === o.id).length, 0);
    if (n)
      return `A obra tem ${n} registro(s) ligados (pagamentos, compras, funcionários, diário…). Apague ou mova esses registros antes, ou use “Encerrar obra”.`;
  }
  return '';
}
A.apagar = d => {
  if (!podeApagar()) {
    toast('Só o administrador e a Direção podem apagar.');
    return;
  }
  const l = d.c === 'lancamentos' ? getL(d.id) : null;
  if (l && l.hist) return apagarLinhaPlanilha(l);
  const c = d.c,
    o = get(c, d.id);
  if (!o) return;
  const bl = bloqueioApagar(c, o);
  if (bl) {
    modal(
      `<h3>Não dá para apagar esta obra</h3><p>${esc(bl)}</p><div class="acts"><button class="btn s" data-act="close">Fechar</button></div>`
    );
    return;
  }
  const { V, avisos } = vinculosApagar(c, o);
  modal(`<h3 class="r">Apagar ${esc((COLN[c] || c).toLowerCase())}?</h3>
  <div class="card rdoDel"><p><b>Atenção: você está APAGANDO</b> ${esc(COLN[c] || c)}: <b>${esc(rotApagar(c, o))}</b>.</p>
  <p>Ele sai do sistema e vai para a <b>Lixeira</b> (Proteção do sistema › Lixeira), de onde o administrador ou a Direção podem restaurar se foi engano. Fica registrado na auditoria quem apagou e quando.</p>
  ${avisos.map(a => `<p class="sm">${esc(a)}</p>`).join('')}</div>
  ${
    V.length
      ? `<p class="mt12"><b>Apagar junto</b> (desmarque o que deve ficar):</p>${V.map((v, i) => `<label class="fld chk w"><input type="checkbox" data-vi="${i}"${v.m ? ' checked' : ''}> ${esc(v.txt)}</label>`).join('')}`
      : ''
  }
  <label class="fld w mt12">Motivo (opcional, vai para a auditoria)<input class="inp" id="apMot" placeholder="Ex.: lançado só para teste"></label>
  <p class="err" id="apErr"></p>
  <div class="acts"><button class="btn s" data-act="close">Cancelar</button><button class="btn d" id="apGo">Apagar</button></div>`);
  $('#apGo').onclick = async () => {
    const go = $('#apGo');
    go.disabled = true;
    go.textContent = 'Apagando…';
    const mot = $('#apMot').value.trim();
    try {
      const junto = [...document.querySelectorAll('#modal [data-vi]')].filter(x => x.checked).map(x => V[+x.dataset.vi]);
      await apagarComVinculos(c, o, junto, mot);
      closeModal();
      toast('Apagado. Se foi engano, restaure em Proteção do sistema › Lixeira.');
    } catch (e) {
      $('#apErr').textContent = 'Não foi possível apagar: ' + ((e && e.message) || e);
      go.disabled = false;
      go.textContent = 'Apagar';
    }
  };
};
async function apagarComVinculos(c, o, junto, mot) {
  const ids = new Set(junto.map(v => v.c + ':' + v.id));
  // pedidos e notas apagados junto levam o que é deles (o que já vem marcado)
  ids.add(c + ':' + o.id);
  for (let k = 0; k < junto.length; k++) {
    const v = junto[k];
    if (!['notas', 'pedidos'].includes(v.c) || !get(v.c, v.id)) continue;
    for (const x of vinculosApagar(v.c, get(v.c, v.id)).V)
      if (x.m && !ids.has(x.c + ':' + x.id) && !(x.c === 'pedidos')) (junto.push(x), ids.add(x.c + ':' + x.id));
  }
  const tudo = [{ c, id: o.id }, ...junto];
  for (const v of tudo) {
    const x = get(v.c, v.id);
    if (!x) continue;
    await desligarDe(v.c, x, ids);
    await del(v.c, v.id);
  }
  audit(
    'Apagou (administrador/Direção)',
    c,
    o,
    (junto.length ? `com ${junto.length} registro(s) ligado(s)` : '') + (mot ? ' · motivo: ' + mot : '')
  );
}
// tira as referências ao que foi apagado nos registros que continuam
async function desligarDe(c, x, apagados) {
  const fica = (cc, id) => !apagados.has(cc + ':' + id);
  if (c === 'lancamentos') {
    if (x.notaId && get('notas', x.notaId) && fica('notas', x.notaId)) {
      const n = clone(get('notas', x.notaId));
      n.lancIds = (n.lancIds || []).filter(i => i !== x.id);
      await put('notas', n, 0, 1);
    }
    if (x.pedidoId && get('pedidos', x.pedidoId) && fica('pedidos', x.pedidoId) && get('pedidos', x.pedidoId).lancId === x.id) {
      const p = clone(get('pedidos', x.pedidoId));
      p.lancId = '';
      await put('pedidos', p, 0, 1);
    }
  }
  if (c === 'notas') {
    for (const l of pagsDaNota(x)) {
      if (!fica('lancamentos', l.id)) continue;
      if (l.hist) {
        const p = hpDoc(l);
        p.notaId = '';
        await put('pagdocs', p, 0, 1);
      } else if (get('lancamentos', l.id)) {
        const y = clone(get('lancamentos', l.id));
        y.notaId = '';
        await put('lancamentos', y, 0, 1);
      }
    }
    for (const id of x.compraIds || [])
      if (get('compras', id) && fica('compras', id)) {
        const y = clone(get('compras', id));
        y.notaId = '';
        await put('compras', y, 0, 1);
      }
  }
  if (c === 'compras' && x.notaId && get('notas', x.notaId) && fica('notas', x.notaId)) {
    const n = clone(get('notas', x.notaId)),
      k = (n.compraIds || []).indexOf(x.id);
    if (k >= 0) {
      n.compraIds.splice(k, 1);
      (n.itens || []).splice(k, 1);
      Object.assign(n, totaisNota(n.itens || [], n));
      await put('notas', n, 0, 1);
    }
  }
}
// pagamento da planilha (Relação de pagamentos): a linha sai do mês e vai para a Lixeira
function apagarLinhaPlanilha(l) {
  modal(`<h3 class="r">Apagar este pagamento da planilha?</h3>
  <div class="card rdoDel"><p><b>Atenção: você está APAGANDO</b> o pagamento <b>${esc(l.descricao)}</b> · ${esc(l.fornecedor || '')} · ${brl(l.valor)} · ${fd(l.dataPag || l.venc)}, que veio da planilha de pagamentos.</p>
  <p>Ele sai da Relação de pagamentos e vai para a <b>Lixeira</b>, de onde dá para restaurar. Fica registrado na auditoria.</p></div>
  <label class="fld w mt12">Motivo (opcional)<input class="inp" id="apMot"></label>
  <div class="acts"><button class="btn s" data-act="close">Cancelar</button><button class="btn d" id="apGo">Apagar</button></div>`);
  $('#apGo').onclick = async () => {
    const h = get('histpag', l.id.replace(/^h-/, '').replace(/-\d+$/, ''));
    if (!h) return closeModal();
    const rows = (h.rows || []).filter(r => r[0] !== l.hh),
      row = (h.rows || []).find(r => r[0] === l.hh);
    await put(
      'lixeira',
      {
        id: 'lx_' + uid(),
        col: 'histlinha',
        docId: l.hh,
        ref: String(l.descricao + ' · ' + (l.fornecedor || '') + ' · ' + brl(l.valor)).slice(0, 120),
        dados: { id: l.hh, histId: h.id, row },
        em: new Date().toISOString(),
        por: me.id
      },
      0,
      1
    );
    await put('histpag', { ...clone(h), rows }, 0, 1);
    audit('Apagou pagamento da planilha', 'histpag', { descricao: l.descricao }, $('#apMot').value.trim());
    closeModal();
    toast('Apagado. Se foi engano, restaure em Proteção do sistema › Lixeira.');
  };
}
