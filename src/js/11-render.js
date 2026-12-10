// ================= render e roteamento =================
const VIEWS = {};
let rq = 0;
function schedule() {
  VER++;
  if (!rq)
    rq = requestAnimationFrame(() => {
      rq = 0;
      render();
    });
}
// render: tela de login (quando ativa), a tela pedida e os ajustes do menu
function render() {
  if (SEG.locked && !SEG.pinSub) {
    try {
      segTick();
    } catch (e) {}
  }
  if (!loginGate()) {
    renderTela();
    posRenderLogin();
  }
  posRenderMenu();
  posRenderBusca();
}
function renderTela() {
  const ae = document.activeElement,
    fid = ae && ae.id && $('#view').contains(ae) ? ae.id : null,
    ss = fid && ae.selectionStart;
  ALS = alertas();
  calcAcesso();
  const navOk = NAV.filter(n => !n.h && (!n.p || can(n.p)) && !(n.k === 'arquivo' && can('v:obras'))),
    primeira = navOk[0] ? navOk[0].k : 'painel';
  const h = decodeURIComponent((location.hash || '#' + primeira).slice(1));
  let v = h,
    id = null;
  if (h.startsWith('obra-')) {
    v = 'obra';
    id = h.slice(5);
  }
  if (!VIEWS[v]) v = primeira;
  const nv = NAV.find(n => n.k === (v === 'obra' ? 'obras' : v));
  if (nv && nv.p && !can(nv.p)) v = primeira;
  const crit = myAlerts().length;
  $('#nav').innerHTML = navOk
    .map(
      n =>
        `<a href="#${n.k}" class="${v === n.k || (v === 'obra' && n.k === 'obras') || (v === 'admin' && n.k === 'contas') ? 'on' : ''}">${esc(n.l)}${n.k === 'pendencias' && crit ? `<b class="badge">${crit}</b>` : ''}</a>`
    )
    .join('');
  const on = $('#nav a.on');
  if (on && innerWidth <= 900) {
    const n = $('#nav');
    n.scrollLeft = on.offsetLeft - n.offsetWidth / 2 + on.offsetWidth / 2;
  }
  const fo2 = $('#fObra');
  fo2.innerHTML =
    `<option value="">Todas as obras</option>` +
    OPT.obraTodas()
      .map(([a, b]) => `<option value="${esc(a)}"${a === UI.obra ? ' selected' : ''}>${esc(b)}</option>`)
      .join('');
  if (UI.obra && !get('obras', UI.obra) && mode !== 'loading' && all('obras').length) UI.obra = '';
  const pl = $('#fPerfilL'),
    pv = $('#fPerfil');
  if (mode === 'db') {
    pl.firstChild.textContent = ACC.admin ? 'Ver como ' : '';
    pl.hidden = !ACC.admin;
    pv.innerHTML =
      `<option value="">Meu acesso (${esc(ACC.roles.map(r => PERFIS[r]).join(' + ') || 'sem perfil')})</option>` +
      Object.entries(PERFIS)
        .map(([a, b]) => `<option value="${a}"${a === UI.preview ? ' selected' : ''}>${esc(b)}</option>`)
        .join('');
  } else {
    pl.hidden = false;
    pl.firstChild.textContent = 'Perfil ';
    pv.innerHTML = Object.entries(PERFIS)
      .map(([a, b]) => `<option value="${a}"${a === UI.perfil ? ' selected' : ''}>${esc(b)}</option>`)
      .join('');
  }
  const uc = $('#userChip');
  uc.hidden = mode !== 'db' || !me.id || me.id === 'local';
  if (!uc.hidden) {
    uc.textContent = (me.name || 'Você') + ' · ' + rolesLabel();
  }
  $('#fObraL').hidden = !can('v:painel') && !can('mestre.mat');
  const sy = $('#sync');
  sy.className = 'sync' + (mode === 'db' ? '' : ' loc');
  sy.lastChild.textContent =
    mode === 'db'
      ? 'Dados compartilhados e salvos'
      : mode === 'local'
        ? 'Modo local · só neste navegador'
        : mode === 'semdb'
          ? 'Sem conexão com os dados'
          : 'Conectando…';
  if (mode === 'semdb') {
    $('#nav').innerHTML = '';
    $('#view').innerHTML = semDbHTML();
    return;
  }
  if (mode === 'loading' || !ACC.ready) {
    $('#view').innerHTML =
      `<div class="empty">Carregando dados das obras…${CONN.lento ? '<br><span class="sm">A conexão está lenta. Continuo tentando — seus dados estão salvos no servidor.</span>' : ''}</div>`;
    return;
  }
  if (mode === 'db') registrarAcesso();
  if (mode === 'db' && !ROLES().length && !ACC.admin) {
    $('#nav').innerHTML = '';
    $('#view').innerHTML = semAcessoHTML() + '<div style="max-width:640px;margin-top:16px">' + ajudaContatoHTML() + '</div>';
    return;
  }
  let html;
  try {
    html = tip(v) + VIEWS[v](id);
  } catch (e) {
    console.error(e);
    html = `<div class="empty">Erro ao montar esta tela: ${esc(e.message)}</div>`;
  }
  if (mode === 'db' && GOT.size < COLS.length)
    html =
      `<div class="tip"><span><b>Ainda carregando parte dos dados…</b> Se alguma lista aparecer vazia, espere alguns segundos: ela se completa sozinha.</span></div>` +
      html;
  $('#view').innerHTML = html;
  marcarLanc(v);
  if (fid) {
    const el = document.getElementById(fid);
    if (el) {
      el.focus();
      try {
        el.setSelectionRange(ss, ss);
      } catch (e) {}
    }
  }
  resolveNames();
}
async function resolveNames() {
  if (!userNS) return;
  const ids = [
    ...new Set(
      all('auditoria')
        .map(a => a.uid)
        .concat(Object.keys(D.usuarios), Object.keys(D.acessos))
        .concat(all('lancamentos').flatMap(l => [l.aprovadoPor, l.baixaPor, l.criadoPor]))
        .filter(x => x && x !== 'local' && !(x in NAMES))
    )
  ];
  if (!ids.length) return;
  ids.forEach(i => (NAMES[i] = ''));
  try {
    const ps = await userNS.profiles(ids);
    let ch = 0;
    for (const i of ids) {
      const n = ps[i] && ps[i].name;
      if (n) {
        NAMES[i] = n;
        ch = 1;
      }
      if (ps[i] && ps[i].email) EMAILS[i] = ps[i].email;
    }
    if (ch) schedule();
  } catch (e) {}
}
const quem = id => (!id ? '—' : id === me.id ? 'Você' : NAMES[id] || (id === 'local' ? 'Este navegador' : 'Usuário'));
