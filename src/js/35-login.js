// ================= LOGIN COM USUÁRIO E SENHA =================
// Sem senha padrão: cada login novo e cada senha redefinida recebe uma senha provisória
// aleatória, mostrada uma única vez para quem criou, e a pessoa troca no primeiro acesso.
const SENHA_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function senhaProvisoria(n = 12) {
  const out = [];
  while (out.length < n) {
    const b = crypto.getRandomValues(new Uint8Array(n * 2));
    for (const x of b) if (x < 224 && out.length < n) out.push(SENHA_ABC[x % SENHA_ABC.length]); // sem viés
  }
  const t = out.join('');
  return t.slice(0, 4) + '-' + t.slice(4, 8) + '-' + t.slice(8);
}
// SHA-256 síncrono (o token de sessão é conferido a cada tela, sem esperar o navegador)
function sha256Hex(txt) {
  const K = [],
    H = [];
  let n = 2;
  for (let c = 0; c < 64; n++) {
    let pr = true;
    for (let d = 2; d * d <= n; d++)
      if (n % d === 0) {
        pr = false;
        break;
      }
    if (!pr) continue;
    if (c < 8) H[c] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0;
    K[c++] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0;
  }
  const b = [...new TextEncoder().encode(String(txt))],
    bits = b.length * 8;
  b.push(0x80);
  while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < b.length; o += 64) {
    const w = [];
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
      else {
        const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3),
          s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
    }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0,
        t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      [h, g, f, e, d, c, bb, a] = [g, f, e, (d + t1) | 0, c, bb, a, (t1 + t2) | 0];
    }
    [a, bb, c, d, e, f, g, h].forEach((x, i) => (H[i] = (H[i] + x) | 0));
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const SESS_MAX = 30 * 24 * 3600e3; // validade máxima de uma sessão, mesmo com uso
const loginNorm = s => normTxt(s).replace(/[^a-z0-9._-]/g, '');
const loginAtivo = () => mode === 'db' && all('contas').some(c => c.ativo !== false);
function USERS() {
  return loginAtivo()
    ? all('contas').map(c => ({
        id: 'c_' + c.id,
        uid: 'c_' + c.id,
        conta: c.id,
        nome: c.nome,
        perfis: c.perfis || [],
        obras: c.obras || [],
        ativo: c.ativo !== false,
        ultimo: c.ultimoAcesso || '',
        todasObras: !!c.todasObras
      }))
    : Object.values(D.usuarios);
}
const ultAc = u => u.ultimo || (D.acessos[u.uid || u.id] || {}).visto || '';
let CLAUDE_ME = null;
const LOG = { tGate: 0 };
function sessao() {
  const s = LS.get('og.sess', null);
  if (!s || !s.login || typeof s.tk !== 'string' || s.tk.length < 32) return null;
  const c = D.contas[s.login];
  if (!c || c.ativo === false || (+c.senhaVer || 1) !== (+s.ver || 1) || Date.now() - (+s.t || 0) > 12 * 3600e3) {
    return null;
  }
  // a sessão só vale se o token guardado neste aparelho estiver registrado (como hash) na conta
  const reg = (c.sessoes || {})[sha256Hex(s.tk)];
  if (!reg || Date.now() - (+reg.criado || 0) > SESS_MAX) return null;
  return { login: s.login, ver: s.ver, t: s.t, conta: c };
}
// cria um token aleatório neste aparelho e registra só o hash dele na conta (c é a cópia que vai ser gravada)
function sessaoSalvar(c) {
  const tk = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
  const agora = Date.now();
  const ses = Object.entries(c.sessoes || {})
    .filter(([, v]) => agora - (+v.criado || 0) < SESS_MAX)
    .sort((x, y) => y[1].criado - x[1].criado)
    .slice(0, 9);
  c.sessoes = Object.fromEntries([[sha256Hex(tk), { criado: agora }], ...ses]);
  LS.set('og.sess', { login: c.id, ver: +c.senhaVer || 1, t: agora, tk });
}
// tira a sessão deste aparelho da conta (ao sair)
async function sessaoEncerrar() {
  const s = LS.get('og.sess', null);
  const c = s && s.login && D.contas[s.login];
  if (!c || typeof s.tk !== 'string') return;
  const h = sha256Hex(s.tk);
  if (!(c.sessoes || {})[h]) return;
  const n = clone(c);
  delete n.sessoes[h];
  try {
    await put('contas', n, '', 1);
  } catch (e) {}
}
function sair(motivo) {
  try {
    localStorage.removeItem('og.sess');
  } catch (e) {}
  if (me.conta && CLAUDE_ME) me = CLAUDE_ME;
  SEG.locked = false;
  LS.set('og.locked', 0);
  segLockRender();
  closeModal();
  if (motivo) toast(motivo);
  location.hash = '';
  render();
}
A.sair = async () => {
  if (!(await ask('Sair do ObraGest neste aparelho?', 'Sair'))) return;
  audit('Saiu do sistema', 'contas', { nome: me.name || '' });
  await sessaoEncerrar();
  sair('Você saiu do sistema');
};
// atividade mantém a sessão viva (12 h sem uso = sai sozinho)
addEventListener(
  'pointerdown',
  () => {
    const s = LS.get('og.sess', null);
    if (s && Date.now() - (+s.t || 0) > 60000) {
      s.t = Date.now();
      LS.set('og.sess', s);
    }
  },
  { passive: true, capture: true }
);
async function hashSenha(p) {
  const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  return { salt, hash: await pbkdf(p, salt), iter: 150000 };
}
const senhaConfere = async (c, p) => !!(c && c.hash && (await pbkdf(p, c.salt, c.iter || 150000)) === c.hash);
function senhaFraca(p, login) {
  if (String(p).length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (
    /^(.)\1+$/.test(p) ||
    '0123456789012345678'.includes(p) ||
    '9876543210987654321'.includes(p) ||
    'abcdefghijklmnopqrstuvwxyz'.includes(p.toLowerCase())
  )
    return 'Senha fácil demais (repetida ou em sequência).';
  if (login && normTxt(p).includes(login)) return 'A senha não pode conter o seu usuário.';
  if (/^\d+$/.test(p)) return 'Use letras e números na senha, não só números.';
  return '';
}
// identidade e perfis vêm do login quando ele está ativo
function aplicarLogin() {
  // a lista de usuários ainda não chegou: não dá para saber se o login é exigido, então ninguém tem permissão
  if (mode === 'db' && !GOT.has('contas')) {
    ACC.roles = [];
    ACC.admin = false;
    return;
  }
  all('contas').forEach(c => {
    NAMES['c_' + c.id] = c.nome || c.id;
  });
  const s = loginAtivo() ? sessao() : null;
  if (!s) {
    if (me.conta) {
      me = CLAUDE_ME || { id: 'local' };
    }
    if (loginAtivo()) {
      ACC.roles = [];
      ACC.admin = false;
    }
    return;
  }
  if (!me.conta) CLAUDE_ME = me;
  const c = s.conta;
  me = { ...(CLAUDE_ME || {}), id: 'c_' + c.id, name: c.nome || c.id, conta: c.id, claudeId: CLAUDE_ME && CLAUDE_ME.id };
  ACC.roles = (c.perfis || []).filter(p => PERFIS[p]);
  ACC.obras = c.obras || [];
  ACC.todasObras = !!c.todasObras;
  ACC.admin = !!ACC.userAdmin && ACC.roles.includes('diretoria');
  ACC.ready = ACC.idOk || true;
}
// tela de login / troca obrigatória de senha
function loginGate() {
  if (mode !== 'db') return false;
  if (!GOT.has('contas')) {
    if (!LOG.tGate) LOG.tGate = Date.now();
    $('#nav').innerHTML = '';
    // sem a lista de usuários o sistema não abre (nunca entra sem login por demora ou erro do banco)
    $('#view').innerHTML =
      Date.now() - LOG.tGate < 15000
        ? '<div class="empty">Carregando…</div>'
        : '<div class="empty">Não foi possível carregar a lista de usuários. <button class="btn s sm" data-act="recarregar">Recarregar a página</button></div>';
    setTimeout(schedule, 1500);
    return true;
  }
  if (!loginAtivo()) return false;
  const s = sessao();
  calcAcesso();
  const topo = v => {
    ['#fObraL', '#fPerfilL', '#btnLock', '#btnSair'].forEach(x => {
      const e = $(x);
      if (e) e.hidden = v;
    });
  };
  if (!s) {
    topo(true);
    $('#nav').innerHTML = '';
    const uc = $('#userChip');
    if (uc) uc.hidden = true;
    if (!$('#lgF')) $('#view').innerHTML = loginHTML();
    return true;
  }
  if (s.conta.trocar) {
    topo(true);
    $('#nav').innerHTML = '';
    if (!$('#tsF')) $('#view').innerHTML = trocaHTML(true);
    return true;
  }
  return false;
}
function posRenderLogin() {
  const b = $('#btnSair');
  if (b) b.hidden = !me.conta;
  const bl = $('#btnLock');
  if (bl && me.conta) bl.hidden = false;
}
function loginHTML() {
  return `<div class="lgw"><form id="lgF" class="card frm lgc" novalidate autocomplete="on"><div class="lgi"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect x="3" y="12" width="12" height="19" rx="2" fill="var(--pri)"/><rect x="18" y="5" width="13" height="26" rx="2" fill="#ff6a13"/></svg></div><h2>Entrar no ObraGest</h2><p class="sm mut">Use o seu usuário e a sua senha. No primeiro acesso, use a senha provisória que a Direção passou: o sistema pede para criar a sua.</p>
  <label class="fld">Usuário<input name="u" id="lgU" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ex.: maria.silva"></label>
  <label class="fld">Senha<input name="p" id="lgP" type="password" autocomplete="current-password"></label><p class="err" id="lgErr"></p><button class="btn" id="lgB">Entrar</button>
  <p class="sm mut mt12">Esqueceu a senha? Peça à Direção para redefinir${SUP.tel ? `, ou ligue para o suporte: <a href="tel:${SUP.tel}">${SUP.fmt}</a>` : ''}.</p></form></div>`;
}
function trocaHTML(obrig) {
  return `<div class="lgw"><form id="tsF" class="card frm lgc" novalidate><h2>${obrig ? 'Crie a sua senha' : 'Trocar senha'}</h2><p class="sm mut">${obrig ? 'Este é o seu primeiro acesso (ou a senha foi redefinida). Para continuar, troque a senha provisória por uma senha só sua.' : 'Digite a senha atual e a nova senha.'}</p>
  ${obrig ? '' : '<label class="fld">Senha atual<input id="tsA" type="password" autocomplete="current-password"></label>'}
  <label class="fld">Nova senha<input id="ts1" type="password" autocomplete="new-password"></label><label class="fld">Repita a nova senha<input id="ts2" type="password" autocomplete="new-password"></label>
  <p class="sm mut">Pelo menos 8 caracteres, com letras e números. Não use a senha provisória nem o seu nome de usuário.</p><p class="err" id="tsErr"></p>
  <div class="row"><button class="btn" id="tsB">Salvar nova senha</button>${obrig ? '<button type="button" class="btn s" data-act="sairSem">Sair</button>' : '<button type="button" class="btn s" data-act="close">Cancelar</button>'}</div></form></div>`;
}
A.sairSem = () => sair('');
document.addEventListener(
  'submit',
  async e => {
    const f = e.target;
    if (f.id === 'lgF') {
      e.preventDefault();
      await entrar();
    } else if (f.id === 'tsF') {
      e.preventDefault();
      await trocarSenha(f);
    }
  },
  true
);
async function entrar() {
  const u = loginNorm($('#lgU').value),
    p = $('#lgP').value,
    er = $('#lgErr'),
    b = $('#lgB');
  er.textContent = '';
  if (!u || !p) {
    er.textContent = 'Preencha usuário e senha.';
    return;
  }
  const c = D.contas[u];
  const agora = Date.now();
  if (c && +c.bloqueadoAte > agora) {
    er.textContent = `Muitas tentativas erradas. Tente de novo em ${Math.ceil((c.bloqueadoAte - agora) / 60000)} min ou peça à Direção para redefinir a senha.`;
    return;
  }
  b.disabled = true;
  b.textContent = 'Conferindo…';
  const ok = c && c.ativo !== false && (await senhaConfere(c, p));
  if (!ok) {
    b.disabled = false;
    b.textContent = 'Entrar';
    $('#lgP').value = '';
    if (c) {
      const n = clone(c);
      n.tentativas = (+n.tentativas || 0) + 1;
      if (n.tentativas >= 5) {
        n.tentativas = 0;
        n.bloqueadoAte = agora + 10 * 60000;
      }
      try {
        await put('contas', n, '', 1);
      } catch (x) {}
      audit('Senha errada no login', 'contas', { nome: c.nome || c.id }, n.bloqueadoAte > agora ? 'login travado por 10 min' : '');
    }
    er.textContent = c && c.ativo === false ? 'Este acesso está bloqueado. Fale com a Direção.' : 'Usuário ou senha incorretos.';
    return;
  }
  const n = clone(c);
  n.tentativas = 0;
  n.bloqueadoAte = 0;
  n.ultimoAcesso = new Date().toISOString();
  sessaoSalvar(n);
  try {
    await put('contas', n, '', 1);
  } catch (x) {}
  calcAcesso();
  audit('Entrou no sistema', 'contas', { nome: c.nome || c.id });
  SEG.locked = false;
  LS.set('og.locked', 0);
  SEG.last = Date.now();
  if (!c.trocar) toast('Olá, ' + (c.nome || c.id).split(' ')[0] + '!');
  location.hash = '';
  render();
}
async function trocarSenha(f) {
  const obrig = !$('#tsA'),
    er = $('#tsErr'),
    b = $('#tsB');
  er.textContent = '';
  const s = sessao();
  if (!s) {
    sair('Entre de novo');
    return;
  }
  const c = s.conta,
    a = $('#tsA')?.value || '',
    p1 = $('#ts1').value,
    p2 = $('#ts2').value;
  if (!obrig && !(await senhaConfere(c, a))) {
    er.textContent = 'A senha atual não confere.';
    return;
  }
  const fr = senhaFraca(p1, c.id);
  if (fr) {
    er.textContent = fr;
    return;
  }
  if (p1 !== p2) {
    er.textContent = 'As duas senhas não são iguais.';
    return;
  }
  if (await senhaConfere(c, p1)) {
    er.textContent = 'A nova senha precisa ser diferente da atual.';
    return;
  }
  b.disabled = true;
  b.textContent = 'Salvando…';
  try {
    const n = clone(c);
    Object.assign(n, await hashSenha(p1));
    n.trocar = false;
    n.senhaFraca = false;
    n.senhaVer = (+n.senhaVer || 1) + 1;
    n.senhaEm = new Date().toISOString();
    n.sessoes = {}; // senha nova derruba as outras sessões
    sessaoSalvar(n);
    await put('contas', n, '', 1);
    audit('Trocou a própria senha', 'contas', { nome: c.nome || c.id });
    closeModal();
    toast('Senha alterada');
    location.hash = '';
    render();
  } catch (x) {
    er.textContent = 'Não foi possível salvar: ' + (x.message || x);
    b.disabled = false;
    b.textContent = 'Salvar nova senha';
  }
}
A.trocarSenha = () => {
  modal(trocaHTML(false));
};
// bloqueio de tela pede a senha do login
// tela bloqueada quando o login com senha está ativo: pede a senha da pessoa
function bloqueioComSenha() {
  const el = $('#segLock');
  el.hidden = false;
  const m = +cfg().bloqueioMin;
  el.innerHTML = `<div class="lkbox" role="dialog" aria-modal="true" aria-label="Tela bloqueada"><div class="lki"><svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg></div><h2>Tela bloqueada</h2><p class="mut">${m > 0 ? `Bloqueado depois de ${m} min sem uso.` : 'Bloqueado.'}<br>Sessão de <b>${esc(me.name || '')}</b>.</p><form id="lkS" class="lkf"><label class="fld">Digite sua senha<input type="password" id="lkSp" autocomplete="current-password"></label><p class="err" id="lkSe"></p><button class="btn">Desbloquear</button></form><button class="lkx" type="button" data-act="sairSem">Não sou eu — sair</button>${supLinha()}</div>`;
  setTimeout(() => $('#lkSp')?.focus(), 30);
  let erros = 0;
  $('#lkS').onsubmit = async e => {
    e.preventDefault();
    const s = sessao();
    if (!s) {
      sair('Entre de novo');
      return;
    }
    if (await senhaConfere(s.conta, $('#lkSp').value)) {
      segUnlock();
    } else {
      erros++;
      $('#lkSp').value = '';
      if (erros >= 5) {
        audit('Senha errada 5 vezes na tela de bloqueio', 'contas', { nome: me.name || '' });
        sair('Muitas tentativas: entre de novo');
        return;
      }
      $('#lkSe').textContent = 'Senha incorreta.';
    }
  };
}
// ----- administração dos logins (Direção) -----
const PERFIS_ORD = ['diretoria', 'financeiro', 'rh', 'comprador', 'almoxarife', 'engenheiro', 'mestre'];
function contaForm(c) {
  const novo = !c;
  const o = c ? { ...c } : { ativo: true, perfis: [], obras: [] };
  PERFIS_ORD.forEach(p => (o['r_' + p] = (o.perfis || []).includes(p)));
  all('obras').forEach(ob => (o['o_' + ob.id] = (o.obras || []).includes(ob.id)));
  const fields = [
    ['nome', 'Nome da pessoa', 'text', 0, '*'],
    ['login', 'Usuário (para entrar)', 'text', 0, '*'],
    ['_p', 'Perfis (pode marcar mais de um)', 'hr'],
    ...PERFIS_ORD.map(p => ['r_' + p, PERFIS[p], 'bool']),
    ['_o', 'Obras que a pessoa vê (só para Engenheiro e Mestre de obras)', 'hr'],
    ['todasObras', 'Vê todas as obras (trabalha no escritório)', 'bool'],
    ...all('obras')
      .filter(ob => ob.status !== 'Encerrada')
      .sort(by(ob => ob.nome))
      .map(ob => ['o_' + ob.id, ob.nome, 'bool']),
    ['_s', 'Situação', 'hr'],
    ['ativo', 'Acesso ativo', 'bool']
  ];
  o.login = c ? c.id : '';
  openForm({
    title: novo ? 'Novo login' : 'Editar login — ' + (c.nome || c.id),
    sub: novo
      ? 'O sistema gera uma senha provisória, que aparece uma vez só ao criar o login. No primeiro acesso, a pessoa cria a própria senha.'
      : '',
    fields,
    obj: o,
    ok: novo ? 'Criar login' : 'Salvar',
    onSave: async r => {
      const login = loginNorm(r.login);
      if (!login || login.length < 3) throw 'O usuário precisa ter pelo menos 3 letras (sem espaços).';
      if (novo && D.contas[login]) throw 'Já existe o usuário “' + login + '”.';
      if (!novo && login !== c.id) throw 'O usuário não pode ser mudado depois de criado. Crie um login novo, se precisar.';
      const perfis = PERFIS_ORD.filter(p => r['r_' + p]);
      if (!perfis.length) throw 'Marque pelo menos um perfil.';
      if (!novo && c.id === me.conta && (!r.ativo || !perfis.includes('diretoria')))
        throw 'Você não pode bloquear o seu próprio acesso nem tirar o seu perfil Direção. Peça a outra pessoa da Direção.';
      const obras = all('obras')
        .filter(ob => r['o_' + ob.id])
        .map(ob => ob.id);
      const prov = novo ? senhaProvisoria() : '';
      const n = novo ? { id: login, ...(await hashSenha(prov)), trocar: true, senhaVer: 1, criadoPorNome: me.name || '' } : clone(c);
      n.nome = String(r.nome).trim();
      n.perfis = perfis;
      n.todasObras = !!r.todasObras;
      n.obras = perfis.some(p => GLOBAIS.includes(p)) || n.todasObras ? [] : obras;
      n.ativo = !!r.ativo;
      const dirAtivos =
        all('contas').filter(x => x.id !== n.id && x.ativo !== false && (x.perfis || []).includes('diretoria')).length +
        (n.ativo && perfis.includes('diretoria') ? 1 : 0);
      if (!dirAtivos) throw 'Precisa ficar pelo menos uma pessoa ativa com perfil Direção.';
      await put('contas', n, novo ? 'Criou login' : 'Alterou login');
      if (prov) setTimeout(() => senhaMostrar(n, prov, 'Login criado'), 0);
    },
    done: novo ? 'Login criado' : 'Login salvo'
  });
}
A.contaNova = () => contaForm(null);
A.contaEdit = d => contaForm(get('contas', d.id));
A.contaReset = async d => {
  const c = get('contas', d.id);
  if (!c) return;
  if (
    !(await ask(
      `Redefinir a senha de ${c.nome || c.id}? O sistema gera uma senha provisória nova, e no próximo acesso a pessoa vai precisar criar a dela.`,
      'Redefinir senha',
      1
    ))
  )
    return;
  const prov = senhaProvisoria();
  const n = clone(c);
  Object.assign(n, await hashSenha(prov));
  n.sessoes = {};
  n.trocar = true;
  n.senhaFraca = false;
  n.senhaVer = (+n.senhaVer || 1) + 1;
  n.tentativas = 0;
  n.bloqueadoAte = 0;
  await put('contas', n, 'Redefiniu a senha');
  senhaMostrar(n, prov, 'Senha redefinida');
};
// mostra a senha provisória uma única vez: ela não fica guardada em lugar nenhum
function senhaMostrar(c, prov, titulo) {
  modal(
    `<h3>${esc(titulo)} — ${esc(c.nome || c.id)}</h3><p>Passe para a pessoa, de forma reservada, o usuário e a senha provisória abaixo. Ela <b>não aparece de novo</b>: se perder, redefina a senha.</p><p class="sm mut">Usuário</p><p><b>${esc(c.id)}</b></p><p class="sm mut">Senha provisória</p><p><code id="spV" style="font-size:1.25em;letter-spacing:.04em;user-select:all">${esc(prov)}</code></p><p class="sm mut">No primeiro acesso, o sistema pede para criar uma senha própria.</p><div class="acts"><button class="btn s" id="spC">Copiar senha</button><button class="btn" id="spOk">Pronto</button></div>`
  );
  $('#spC').onclick = async () => {
    try {
      await navigator.clipboard.writeText(prov);
      toast('Senha copiada');
    } catch (e) {
      toast('Selecione a senha e copie');
    }
  };
  $('#spOk').onclick = () => closeModal();
}
// Usuários e senhas: logins (principal) e, numa segunda aba, os acessos pela conta Claude
const abasUsuarios = cur =>
  `<div class="tabs" role="tablist">${[
    ['contas', 'Logins e senhas'],
    ['admin', 'Acessos pela conta Claude']
  ]
    .map(([k, l]) => `<a role="tab" class="${k === cur ? 'on' : ''}" href="#${k}">${l}</a>`)
    .join('')}</div>`;
VIEWS.contas = () => {
  if (!can('admin')) return noAccess();
  const L = all('contas').sort(by(c => (c.ativo === false ? '1' : '0') + (c.nome || c.id)));
  return (
    head(
      'Usuários e senhas',
      'Cada pessoa entra com usuário e senha. Ao criar um login ou redefinir a senha, o sistema mostra uma senha provisória uma única vez, e a pessoa cria a própria no primeiro acesso.',
      '<button class="btn" data-act="contaNova">Novo login</button>'
    ) +
    abasUsuarios('contas') +
    (L.length
      ? ''
      : `<div class="tip"><span>Assim que o primeiro login for criado, o ObraGest passa a pedir usuário e senha para todo mundo — inclusive para você. Crie o seu login com o perfil Direção primeiro.</span></div>`) +
    tbl(
      [
        ['Pessoa', c => `<b>${esc(c.nome || c.id)}</b><br><span class="sm mut">usuário: ${esc(c.id)}</span>`],
        ['Perfis', c => (c.perfis || []).map(p => pill(PERFIS[p] || p, 'n')).join(' ')],
        [
          'Obras',
          c =>
            (c.perfis || []).some(p => GLOBAIS.includes(p))
              ? '<span class="sm mut">todas</span>'
              : c.todasObras
                ? '<span class="sm mut">todas (escritório)</span>'
                : (c.obras || []).length
                  ? esc((c.obras || []).map(obraNome).join(', '))
                  : '<span class="sm y">todas (nenhuma marcada)</span>'
        ],
        [
          'Situação',
          c =>
            (c.ativo === false ? pill('Bloqueado', 'r') : pill('Ativo', 'g')) +
            (c.trocar ? ' ' + pill('Ainda não trocou a senha', 'y') : '') +
            (c.senhaFraca ? ' ' + pill('Senha fraca', 'r') : '') +
            (+c.bloqueadoAte > Date.now() ? ' ' + pill('Travado por senha errada', 'r') : '')
        ],
        ['Último acesso', c => (c.ultimoAcesso ? fd(c.ultimoAcesso.slice(0, 10)) : '—')],
        [
          '',
          c =>
            `<button class="btn s sm" data-act="contaEdit" data-id="${esc(c.id)}">Editar</button> <button class="btn d sm" data-act="contaReset" data-id="${esc(c.id)}">Redefinir senha</button>`
        ]
      ],
      L,
      'Nenhum login criado ainda.'
    )
  );
};
