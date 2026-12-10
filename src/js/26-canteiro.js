// ================= MODO CANTEIRO =================
VIEWS.campo = () => {
  const b = [
    ['novoDiario', 'Diário de obra', 'Registrar o dia (RDO)', 'obras.diario', 1],
    ['novoPed', 'Pedir material', 'Requisição de compra', 'compras.req'],
    ['novoEPI', 'Entregar EPI', 'Com assinatura na ficha', 'rh.epi', 1],
    ['campoAtv', 'Ferramenta', 'Retirada ou devolução', 'almox.uso'],
    ['campoAcesso', 'Catraca', 'Liberar entrada no canteiro', 'v:rh', 1],
    ['campoAvanco', 'Avanço da etapa', 'Atualizar % físico', 'obras.etapas']
  ].filter(x => can(x[3]));
  const ob = UI.obra && get('obras', UI.obra);
  return (
    head('Modo canteiro', ob ? esc(ob.nome) : 'Escolha a obra no topo para agilizar os registros.') +
    (b.length
      ? `<div class="field-btns">${b.map(([a, t, s, , o]) => `<button class="${o ? 'o' : ''}" data-act="${a}" data-o="${esc(UI.obra)}">${esc(t)}<small>${esc(s)}</small></button>`).join('')}</div>`
      : '<div class="empty">Este perfil não tem ações de campo.</div>') +
    `<p class="sm mut mt16">Os registros são salvos na hora e aparecem para o escritório. Sem sinal, mantenha a tela aberta e salve quando a conexão voltar.</p>`
  );
};
A.campoAtv = () =>
  openForm({
    title: 'Ferramenta — retirada ou devolução',
    sub: 'Digite ou leia o código da etiqueta.',
    fields: [['cod', 'Código patrimonial', 'text', 0, '*']],
    obj: {},
    ok: 'Buscar',
    onSave: r => {
      const c = r.cod
          .replace(/^OBRAGEST:/i, '')
          .trim()
          .toUpperCase(),
        a = all('ativos').find(x => String(x.codigo).toUpperCase() === c);
      if (!a) throw 'Código não encontrado.';
      setTimeout(() => A.verAtivo({ id: a.id }), 50);
    },
    done: 'Ativo encontrado'
  });
A.campoAcesso = () => {
  UI.tab.rh = 'acesso';
  location.hash = 'rh';
};
A.campoAvanco = () => {
  const ets = all('etapas')
    .filter(e => !UI.obra || e.obraId === UI.obra)
    .filter(e => +e.avanco < 100);
  openForm({
    title: 'Atualizar avanço físico',
    fields: [
      ['etapa', 'Etapa', 'sel', ets.map(e => [e.id, obraNome(e.obraId).slice(0, 24) + ' › ' + e.nome + ' (' + num(e.avanco, 0) + '%)'])],
      ['avanco', 'Novo avanço (%)', 'num', 0, '*']
    ],
    obj: {},
    onSave: r => {
      const e = clone(get('etapas', r.etapa));
      if (!e.id) throw 'Escolha a etapa.';
      e.avanco = clamp(+r.avanco);
      return put('etapas', e, 'Atualizou avanço');
    }
  });
};
