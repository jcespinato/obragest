// ================= USUÁRIOS E ACESSOS =================
const EMAILS = {};
async function registrarAcesso() {
  if (me.conta || registrarAcesso.feito || !db || !ACC.idOk || !me.id || me.id === 'local') return;
  registrarAcesso.feito = 1;
  const a = D.acessos[me.id];
  if (a && a.visto && a.visto.slice(0, 10) === today()) return;
  try {
    await db
      .collection('acessos')
      .doc(me.id)
      .set({ id: me.id, uid: me.id, visto: new Date().toISOString(), primeiro: (a && a.primeiro) || new Date().toISOString() });
  } catch (e) {}
}
function semAcessoHTML() {
  if (!me.id || me.id === 'local')
    return `<div class="card" style="max-width:640px"><h2>Entre na sua conta</h2><p>Para usar o ObraGest é preciso estar conectado à sua conta do Claude, na mesma organização da empresa.</p></div>`;
  const u = D.usuarios[me.id];
  return `<div class="card" style="max-width:640px"><h2>${u && u.ativo === false ? 'Seu acesso está bloqueado' : 'Aguardando liberação do acesso'}</h2><p>Olá${me.name ? ', ' + esc(me.name) : ''}. ${u && u.ativo === false ? 'Fale com a Direção ou com o administrador do sistema.' : 'Seu pedido de acesso foi registrado. Assim que o administrador definir o seu perfil (RH, Financeiro, Compras, Almoxarifado, Engenheiro, Direção ou Mestre de obras), as telas aparecem aqui.'}</p></div>`;
}
const ROLE_DESC = {
  diretoria: 'Vê tudo, libera pagamentos acima da alçada, recebe aviso das compras acima dela, cadastra obras e altera configurações.',
  rh: 'Funcionários, salários, férias, EPI, ASO e treinamentos.',
  financeiro: 'Contas a pagar e receber, relação de pagamentos, conciliação e relatórios; vê salários.',
  comprador:
    'Requisições, cotações, compras, notas fiscais, comprovantes das compras de materiais e SPED. Não vê pagamentos de funcionários.',
  almoxarife: 'Ferramentas, máquinas, empréstimos, manutenção, pedidos de ferramentas das obras e entrega de EPI.',
  engenheiro: 'Cronograma, medições, diário, requisições e transferência de ferramentas — só nas obras vinculadas.',
  mestre: 'Só três telas: pedido de material, pedido de ferramentas e diário de obra (RDO) — só nas obras vinculadas.'
};
VIEWS.admin = () => {
  if (mode !== 'db')
    return (
      head('Usuários e senhas', '') +
      abasUsuarios('admin') +
      `<div class="empty">A gestão de usuários funciona no sistema publicado, com os dados compartilhados. Aqui, use o seletor “Perfil” no topo para simular cada acesso.</div>`
    );
  const ed = ACC.admin,
    U = all('usuarios').sort(by(u => (NAMES[u.uid || u.id] || '').toLowerCase())),
    ids = new Set(U.map(u => u.uid || u.id)),
    pend = all('acessos')
      .filter(a => !ids.has(a.uid || a.id) && !a.ignorado)
      .sort(by(a => a.visto || '', -1));
  const nm = id =>
    esc(NAMES[id] || (id === me.id ? me.name || 'Você' : 'Pessoa sem nome visível')) +
    (EMAILS[id] ? `<br><span class="sm mut">${esc(EMAILS[id])}</span>` : '');
  const visto = id => {
    const a = D.acessos[id];
    return a && a.visto ? fd(a.visto.slice(0, 10)) : 'nunca entrou';
  };
  return (
    head(
      'Usuários e senhas',
      `Acessos pela conta Claude: ${U.filter(u => u.ativo !== false).length} pessoas${pend.length ? ' · ' + pend.length + ' aguardando liberação' : ''}`
    ) +
    abasUsuarios('admin') +
    (ed
      ? ''
      : `<div class="tip"><span>Só o dono do sistema e quem é <b>Editor</b> do ObraGest no Claude podem alterar acessos. Você pode consultar a lista.</span></div>`) +
    (ed
      ? `<div class="card" style="margin-bottom:16px"><h2>Adicionar pessoa</h2><p class="sm mut">Busque pelo nome ou e-mail de quem trabalha na empresa. Depois de liberar, compartilhe o link do ObraGest com a pessoa no Claude (como Colaborador ou Editor) para ela conseguir abrir e registrar dados.</p><input type="search" class="inp" id="admQ" placeholder="Nome ou e-mail" autocomplete="off" style="width:min(100%,460px)"><div id="admRes" class="mt10"></div></div>`
      : '') +
    (pend.length
      ? `<div class="card" style="margin-bottom:16px"><h2>Aguardando liberação (${pend.length})</h2>${tbl(
          [
            ['Pessoa', a => nm(a.uid || a.id)],
            ['Primeiro acesso', a => fd((a.primeiro || a.visto || '').slice(0, 10))],
            [
              '',
              a =>
                ed
                  ? `<button class="btn sm" data-act="admEdit" data-id="${esc(a.uid || a.id)}">Liberar acesso</button> <button class="btn s sm" data-act="admIgn" data-id="${esc(a.id)}">Ignorar</button>`
                  : ''
            ]
          ],
          pend
        )}</div>`
      : '') +
    `<div class="card"><h2>Pessoas com acesso</h2>${tbl(
      [
        ['Pessoa', u => nm(u.uid || u.id) + (u.uid === me.id || u.id === me.id ? ' ' + pill('você', 'n') : '')],
        [
          'Perfis',
          u =>
            (u.perfis || []).map(p => pill(PERFIS[p] || p, p === 'diretoria' ? 'r' : p === 'mestre' ? 'y' : '')).join(' ') ||
            '<span class="mut">nenhum</span>'
        ],
        [
          'Obras',
          u =>
            (u.perfis || []).some(p => GLOBAIS.includes(p))
              ? '<span class="mut">todas</span>'
              : (u.obras || []).length
                ? (u.obras || []).map(o => esc(obraNome(o))).join('<br>')
                : '<span class="mut">todas</span>'
        ],
        ['Funcionário', u => (u.funcId ? esc(funcNome(u.funcId)) : '—')],
        ['Último acesso', u => visto(u.uid || u.id)],
        ['Situação', u => (u.ativo === false ? pill('Bloqueado', 'r') : pill('Ativo', 'g'))],
        ['', u => (ed ? `<button class="btn s sm" data-act="admEdit" data-id="${esc(u.uid || u.id)}">Editar</button>` : '')]
      ],
      U,
      ACC.owner ? 'Ninguém cadastrado ainda. Você, como dono, entra como Direção até se cadastrar aqui.' : 'Ninguém cadastrado ainda.'
    )}</div>
  <div class="card mt16"><h2>O que cada perfil faz</h2><p class="sm mut">Uma pessoa pode ter vários perfis: as permissões se somam. Para Engenheiro e Mestre de obras, escolha as obras que a pessoa enxerga (sem obra marcada = todas).</p>${tbl(
    [
      ['Perfil', p => `<b>${esc(PERFIS[p])}</b>`],
      ['Acesso', p => esc(ROLE_DESC[p])]
    ],
    Object.keys(PERFIS)
  )}</div>`
  );
};
document.addEventListener('input', e => {
  if (e.target.id !== 'admQ' || !userNS) return;
  const q = e.target.value.trim(),
    box = $('#admRes');
  if (!q) {
    box.innerHTML = '';
    return;
  }
  userNS.search(q).then(hits => {
    if (e.target.value.trim() !== q) return;
    hits.forEach(h => {
      NAMES[h.id] = h.name;
      if (h.email) EMAILS[h.id] = h.email;
    });
    box.innerHTML = hits.length
      ? hits
          .map(h => {
            const ja = D.usuarios[h.id];
            return `<div class="al"><img src="${esc(h.avatarUrl)}" alt="" width="32" height="32" style="border-radius:50%"><div class="t"><b>${esc(h.name)}</b><small>${esc(h.email || '')}${h.guest ? ' · convidado de fora' : ''}</small></div><button class="btn sm ${ja ? 's' : ''}" data-act="admEdit" data-id="${esc(h.id)}">${ja ? 'Editar acesso' : 'Dar acesso'}</button></div>`;
          })
          .join('')
      : '<p class="sm mut">Ninguém encontrado com esse nome na organização.</p>';
  });
});
A.admEdit = d => {
  if (!ACC.admin) return;
  const id = d.id,
    u = D.usuarios[id] || {},
    nome = NAMES[id] || (id === me.id ? me.name : '') || 'esta pessoa';
  const obras = all('obras')
    .filter(o => o.status !== 'Concluída' || (u.obras || []).includes(o.id))
    .sort(by(o => o.nome));
  const fields = [
    ['_p', 'Perfis (marque um ou mais)', 'hr'],
    ...Object.keys(PERFIS).map(p => ['r_' + p, PERFIS[p] + ' — ' + ROLE_DESC[p], 'bool', 0, 'w']),
    ['_o', 'Obras que enxerga (Engenheiro e Mestre de obras)', 'hr'],
    ...obras.map(o => ['o_' + o.id, o.nome, 'bool']),
    ['_x', 'Outros', 'hr'],
    ['funcId', 'É o funcionário', 'sel', 'func', 'b'],
    ['ativo', 'Acesso ativo', 'bool', 0, 'w']
  ];
  const obj = { ativo: u.ativo !== false, funcId: u.funcId || '' };
  (u.perfis || []).forEach(p => (obj['r_' + p] = true));
  (u.obras || []).forEach(o => (obj['o_' + o] = true));
  openForm({
    title: 'Acesso de ' + nome,
    fields,
    obj,
    ok: 'Salvar acesso',
    after: fm => {
      if (D.usuarios[id] && id !== me.id) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn d';
        b.textContent = 'Remover acesso';
        b.onclick = async () => {
          if (!(await ask('Remover o acesso de ' + nome + '?', 'Remover', 1))) return;
          try {
            await del('usuarios', id);
            toast('Acesso removido');
          } catch (e) {
            toast('Não foi possível remover: ' + e.message);
          }
        };
        fm.querySelector('.acts').prepend(b);
      }
    },
    onSave: async r => {
      const perfis = Object.keys(PERFIS).filter(p => r['r_' + p]);
      if (!perfis.length && r.ativo) throw 'Marque pelo menos um perfil.';
      if (id === me.id && ACC.owner === false && !perfis.includes('diretoria') && (u.perfis || []).includes('diretoria'))
        throw 'Você não pode tirar a Direção de si mesmo.';
      const n = {
        ...clone(u),
        id,
        uid: id,
        perfis,
        obras: obras.filter(o => r['o_' + o.id]).map(o => o.id),
        funcId: r.funcId || '',
        ativo: !!r.ativo,
        por: me.id
      };
      try {
        await put(
          'usuarios',
          n,
          D.usuarios[id]
            ? 'Alterou acesso: ' + perfis.map(p => PERFIS[p]).join(' + ')
            : 'Deu acesso: ' + perfis.map(p => PERFIS[p]).join(' + ')
        );
      } catch (e) {
        throw 'Não foi possível salvar. Só o dono e os Editores do ObraGest podem alterar acessos.';
      }
    },
    done: 'Acesso salvo'
  });
};
A.admIgn = async d => {
  try {
    const a = clone(D.acessos[d.id]);
    a.ignorado = true;
    await db.collection('acessos').doc(d.id).set(a);
    toast('Pedido ignorado');
  } catch (e) {
    toast('Não foi possível');
  }
};
