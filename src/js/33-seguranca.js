// ================= segurança =================
COLN.lixeira = 'Lixeira';
const CONN = { lento: false },
  GOT = new Set();
function semDbHTML() {
  return `<div class="card" style="max-width:640px"><h2>Não foi possível conectar aos dados da empresa</h2><p>Este aparelho não conseguiu acessar o servidor do ObraGest agora. <b>Os dados não foram apagados</b>: obras, contas e cadastros continuam salvos.</p><p>Verifique a internet e tente de novo. Se continuar, abra o ObraGest pelo computador.</p><div class="row"><button class="btn" data-act="recarregar">Tentar de novo</button></div></div><div style="max-width:640px;margin-top:16px">${ajudaContatoHTML()}</div>`;
}
A.recarregar = () => location.reload();
COLN.chamados = 'Chamado de ajuda';
// contato do suporte: configurável em Configurações (nada fica fixo no código)
const SUP = {
  get dig() {
    const d = String(cfg().suporteTel || '').replace(/\D/g, '');
    return d.length < 10 ? '' : d.length <= 11 ? '55' + d : d;
  },
  get tel() {
    return this.dig ? '+' + this.dig : '';
  },
  get fmt() {
    const d = this.dig;
    if (!d) return '';
    const m = d.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
    return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : '+' + d;
  }
};
const supTxt = (pre = 'Fale com o suporte: ') => (SUP.tel ? pre + SUP.fmt : 'Fale com a Direção ou o administrador do sistema');
const supLinha = () => (SUP.tel ? `<p class="sm mut lks">Suporte: <a href="tel:${SUP.tel}">${SUP.fmt}</a></p>` : '');
const waLink = t => 'https://wa.me/' + SUP.dig + '?text=' + encodeURIComponent(t);
// ----- envio de arquivos: bloqueia tipos perigosos e arquivos grandes -----
const UP_BLOQ =
    /\.(html?|xhtml|shtml|svgz?|js|mjs|cjs|exe|bat|cmd|com|scr|msi|apk|jar|vbs|vbe|ps1|psm1|sh|dll|php|hta|lnk|reg|pif|cpl|wsf)$/i,
  UP_MAX = 25 * 1024 * 1024;
function checaArquivo(f) {
  if (!f || typeof f !== 'object') return;
  const n = String(f.name || '');
  if (n && UP_BLOQ.test(n))
    throw new Error(
      'Por segurança, arquivos “.' +
        n.split('.').pop().toLowerCase() +
        '” não podem ser enviados. Envie PDF, imagem, XML, planilha ou documento.'
    );
  if (+f.size > UP_MAX) throw new Error('Arquivo grande demais (' + num(f.size / 1048576, 1) + ' MB). O limite é 25 MB.');
  if (n && /text\/html|image\/svg|javascript|x-msdownload|x-sh\b/i.test(f.type || ''))
    throw new Error('Por segurança, este tipo de arquivo não pode ser enviado.');
}
function protegeAssets(a) {
  if (!a) return a;
  const w = {};
  const ks = new Set([...Object.getOwnPropertyNames(a)]);
  for (const k in a) ks.add(k);
  ks.forEach(k => {
    const v = a[k];
    w[k] = typeof v === 'function' ? v.bind(a) : v;
  });
  w.upload = async (f, ...r) => {
    checaArquivo(f);
    return a.upload(f, ...r);
  };
  return w;
}
// ----- conferência de permissão no clique (a tabela ACTP fica em 04-permissoes.js) -----
function actOk(act) {
  const p = ACTP[act];
  if (!p) return true;
  if ([].concat(p).some(x => can(x))) return true;
  toast('Seu acesso não permite esta ação');
  audit('Tentativa de ação sem permissão', 'auditoria', { nome: act });
  return false;
}
// ----- segregação de funções -----
const outrosCom = perfis =>
  USERS().filter(u => u.ativo !== false && (u.perfis || []).some(p => perfis.includes(p)) && (u.uid || u.id) !== me.id).length;
const segAutoBloq = (autor, perfis = ['diretoria']) =>
  cfg().segregacao !== false && mode === 'db' && !!autor && autor === me.id && outrosCom(perfis) > 0;
// ----- dados bancários: troca exige confirmação por telefone -----
const tokB = s =>
  new Set(
    (
      String(s || '')
        .toLowerCase()
        .match(/[\w.+-]+@[\w-]+\.[\w.-]+|\d[\d .\-\/]{3,}\d/g) || []
    )
      .map(t => (t.includes('@') ? t : t.replace(/\D/g, '')))
      .filter(t => t.length >= 5)
  );
function bancoDiverge(a, b) {
  const A1 = tokB(a),
    B1 = tokB(b);
  if (!A1.size || !B1.size) return false;
  for (const t of A1) for (const u of B1) if (t === u || t.includes(u) || u.includes(t)) return false;
  return true;
}
// antes de pagar: avisa se os dados bancários mudaram ou divergem do cadastro (true = pode seguir)
async function confirmaBancoAntesDePagar(l) {
  const f = fornDe(l.fornecedor, l.cnpj),
    av = [];
  if (f && f.bancoPend)
    av.push(`Os dados bancários de ${f.nome} foram alterados em ${fd(f.bancoAltEm)} e ainda não foram confirmados por telefone.`);
  if (f && f.banco && l.dadosBanc && bancoDiverge(f.banco, l.dadosBanc))
    av.push(`Os dados bancários desta conta (${l.dadosBanc}) são diferentes dos do cadastro do fornecedor (${f.banco}).`);
  if (!av.length) return true;
  if (
    !(await ask(
      av.join(' ') + ' Ligue para o fornecedor no telefone já cadastrado antes de pagar. Registrar o pagamento mesmo assim?',
      'Registrar mesmo assim',
      1
    ))
  )
    return false;
  audit('Pagamento com alerta de dados bancários', 'lancamentos', l, av.join(' ').slice(0, 160));
  return true;
}
A.fornBancoOk = d => {
  const f = get('fornecedores', d.id);
  if (!f) return;
  openForm({
    title: 'Confirmar dados bancários — ' + f.nome,
    sub: 'Ligue para o telefone que já estava no cadastro (não para um número que veio junto com o pedido de troca) e confirme os novos dados.',
    fields: [
      ['tel', 'Telefone em que você ligou', 'text', 0, '*'],
      ['com', 'Com quem falou', 'text', 0, '*'],
      ['obs', 'Observações', 'area']
    ],
    ok: 'Confirmei por telefone',
    onSave: async r => {
      if (segAutoBloq(f.bancoAltPor, ['financeiro', 'diretoria']))
        throw 'Regra de segurança: a confirmação deve ser feita por outra pessoa do Financeiro ou da Direção, não por quem alterou os dados.';
      const n = clone(get('fornecedores', f.id));
      n.bancoPend = false;
      n.bancoConf = { em: new Date().toISOString(), por: me.id, tel: r.tel, com: r.com, obs: r.obs };
      await put('fornecedores', n, 'Confirmou dados bancários por telefone');
    },
    done: 'Dados bancários confirmados'
  });
};
// selo de dados bancários na ficha do fornecedor (alterados e ainda não confirmados, ou já confirmados)
function seloBancoFornecedor(f) {
  const h = $('#modal h3');
  if (!f || !h) return;
  if (f.bancoPend) {
    const u = (f.bancoHist || []).slice(-1)[0] || {};
    h.insertAdjacentHTML(
      'afterend',
      `<div class="segwarn"><b>Dados bancários alterados — confirme antes de pagar</b><span>Alterado em ${fd(f.bancoAltEm)} por ${esc(quem(f.bancoAltPor))}. Antes: “${esc(u.antes || '—')}” · Agora: “${esc(u.depois || '—')}”. Ligue para o telefone já cadastrado do fornecedor e confirme.</span>${can('fin.edit') || can('fin.aprovar') ? `<button class="btn sm" data-act="fornBancoOk" data-id="${esc(f.id)}">Confirmei por telefone</button>` : ''}</div>`
    );
  } else if (f.bancoConf)
    h.insertAdjacentHTML(
      'afterend',
      `<p class="sm mut">Dados bancários confirmados por telefone em ${fd(f.bancoConf.em)} por ${esc(quem(f.bancoConf.por))} (${esc(f.bancoConf.com || '')}).</p>`
    );
}
// ----- cópia de segurança e restauração -----
A.segRestFile = async (d, t) => {
  const f = t.files && t.files[0];
  if (!f) return;
  t.value = '';
  if (mode === 'db' && !ACC.admin) {
    toast('Somente o administrador restaura cópias');
    return;
  }
  let j;
  try {
    j = JSON.parse(await f.text());
  } catch (e) {
    toast('Arquivo inválido: não é uma cópia do ObraGest');
    return;
  }
  const plano = [];
  COLS.forEach(c => {
    if (c === 'lixeira') return;
    let arr = j[c];
    if (!arr) return;
    if (!Array.isArray(arr)) arr = Object.values(arr);
    arr.forEach(o => {
      if (o && typeof o === 'object' && o.id && !D[c][o.id]) plano.push([c, o]);
    });
  });
  if (!plano.length) {
    toast('Nada a restaurar: tudo o que está na cópia já existe no sistema');
    return;
  }
  const por = {};
  plano.forEach(([c]) => (por[c] = (por[c] || 0) + 1));
  if (
    !(await ask(
      `Restaurar ${plano.length} registro(s) que estão na cópia e não existem mais no sistema (${Object.entries(por)
        .map(([c, n]) => (COLN[c] || c) + ': ' + n)
        .join(', ')})? Nada do que existe hoje é alterado.`,
      'Restaurar',
      0
    ))
  )
    return;
  let ok = 0,
    er = 0;
  for (const [c, o] of plano) {
    try {
      D[c][o.id] = o;
      if (db) await db.collection(c).doc(o.id).set(clone(o));
      ok++;
    } catch (e) {
      er++;
      delete D[c][o.id];
    }
  }
  if (!db) saveLocal();
  schedule();
  audit('Restaurou registros de cópia de segurança', 'config', { nome: f.name }, ok + ' restaurados' + (er ? ', ' + er + ' com erro' : ''));
  toast(ok + ' registro(s) restaurado(s)' + (er ? ' · ' + er + ' com erro' : ''));
};
// ----- lixeira -----
A.lxRest = async d => {
  const x = get('lixeira', d.id);
  if (!x) return;
  if (x.col === 'histlinha') {
    const h = get('histpag', x.dados.histId);
    if (h && (h.rows || []).some(r => r[0] === x.docId)) return toast('Este pagamento já está de volta na planilha');
    if (!(await ask(`Restaurar “${x.ref}” na Relação de pagamentos?`, 'Restaurar'))) return;
    await put('histpag', { ...(h ? clone(h) : { id: x.dados.histId }), rows: [...((h && h.rows) || []), x.dados.row] }, 0, 1);
    await del('lixeira', x.id);
    audit('Restaurou da lixeira', 'histpag', { descricao: x.ref });
    toast('Pagamento restaurado');
    return;
  }
  if (D[x.col] && D[x.col][x.docId]) {
    toast('Este registro já existe de novo no sistema');
    return;
  }
  if (!(await ask(`Restaurar “${x.ref}” (${COLN[x.col] || x.col})?`, 'Restaurar'))) return;
  try {
    const o = x.dados;
    D[x.col][o.id] = o;
    if (db) await db.collection(x.col).doc(o.id).set(clone(o));
    else saveLocal();
    await del('lixeira', x.id);
    audit('Restaurou da lixeira', x.col, o);
    toast('Registro restaurado');
  } catch (e) {
    delete D[x.col][x.docId];
    toast('Não foi possível restaurar: ' + (e.message || e));
  }
};
A.lxApagar = async d => {
  const x = get('lixeira', d.id);
  if (!x) return;
  if (!(await ask(`Apagar de vez “${x.ref}”? Não dá para desfazer.`, 'Apagar de vez', 1))) return;
  await del('lixeira', x.id);
  audit('Apagou de vez da lixeira', x.col, x.dados || { nome: x.ref });
  toast('Apagado de vez');
};
A.lxLimpar = async () => {
  const L = all('lixeira').filter(x => diff(String(x.em).slice(0, 10)) < -180);
  if (!L.length) {
    toast('Nada com mais de 180 dias na lixeira');
    return;
  }
  if (!(await ask(`Apagar de vez ${L.length} item(ns) com mais de 180 dias na lixeira?`, 'Apagar de vez', 1))) return;
  for (const x of L) await del('lixeira', x.id);
  audit('Esvaziou itens antigos da lixeira', 'lixeira', { nome: L.length + ' itens' });
  toast(L.length + ' item(ns) apagado(s)');
};
// ----- bloqueio de tela por inatividade + PIN pessoal -----
const SEG = { last: Date.now(), pin: null, pinOk: false, pinSub: false, locked: false };
const segPinKey = () => 'og.pin.' + (me.id || 'local');
async function pbkdf(pin, salt, iter = 150000) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: iter, hash: 'SHA-256' },
    k,
    256
  );
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const pinDoc = () => (db && me.id && me.id !== 'local' ? db.collection('data/users/' + me.id).doc('seguranca') : null);
async function pinSalvar(v) {
  const p = pinDoc();
  if (p) {
    if (v) await p.set(v);
    else await p.delete();
  } else {
    if (v) LS.set(segPinKey(), v);
    else {
      try {
        localStorage.removeItem(segPinKey());
      } catch (e) {}
    }
  }
  SEG.pin = v;
  SEG.pinOk = true;
}
function segTick() {
  if (!SEG.pinSub) {
    if (db && me.id && me.id !== 'local') {
      SEG.pinSub = true;
      try {
        db.collection('data/users/' + me.id).onSnapshot(
          s => {
            const x = s.docs.find(z => z.id === 'seguranca');
            SEG.pin = x ? x.data() : null;
            SEG.pinOk = true;
            if (SEG.locked) segLockRender();
          },
          () => {
            SEG.pinOk = true;
            if (SEG.locked) segLockRender();
          }
        );
      } catch (e) {
        SEG.pinOk = true;
      }
    } else if (mode === 'local') {
      SEG.pinSub = true;
      SEG.pin = LS.get(segPinKey(), null);
      SEG.pinOk = true;
    }
  }
  const m = +cfg().bloqueioMin;
  if (!SEG.locked && m > 0 && mode !== 'loading' && Date.now() - SEG.last > m * 60000) segLock();
  const b = $('#btnLock');
  if (b) b.hidden = mode === 'loading';
}
function segLock() {
  if (SEG.locked) return;
  SEG.locked = true;
  LS.set('og.locked', 1);
  segLockRender();
}
function segLockRender() {
  if (SEG.locked && me.conta) {
    bloqueioComSenha();
    return;
  }
  const el = $('#segLock');
  if (!el) return;
  el.hidden = !SEG.locked;
  if (!SEG.locked) {
    el.innerHTML = '';
    return;
  }
  const t = LS.get('og.lockTry', { n: 0, ate: 0 }),
    espera = t.ate > Date.now() ? Math.ceil((t.ate - Date.now()) / 60000) : 0,
    m = +cfg().bloqueioMin;
  const cad = `<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  const nome = me.name ? esc(me.name) : 'você';
  let corpo;
  if (!SEG.pinOk && mode === 'db') corpo = `<p>Carregando…</p>`;
  else if (SEG.pin && SEG.pin.hash)
    corpo = espera
      ? `<p class="r"><b>Muitas tentativas erradas.</b> Tente de novo em ${espera} min.</p>`
      : `<form id="lkF" class="lkf"><label class="fld">Digite seu PIN<input type="password" id="lkPin" inputmode="numeric" autocomplete="off" maxlength="8"></label><p class="err" id="lkErr"></p><button class="btn">Desbloquear</button></form><button class="lkx" type="button" data-act="segEsqueci">Esqueci o PIN</button>`;
  else
    corpo = `<button class="btn" type="button" data-act="segUnlock">Continuar como ${nome}</button><p class="sm mut mt12">Computador compartilhado? Crie um PIN em Ajuda › Minha segurança.</p>`;
  el.innerHTML = `<div class="lkbox" role="dialog" aria-modal="true" aria-label="Tela bloqueada"><div class="lki">${cad}</div><h2>Tela bloqueada</h2><p class="mut">${m > 0 ? `O ObraGest foi bloqueado depois de ${m} min sem uso, para proteger os dados da empresa.` : 'O ObraGest foi bloqueado.'}${me.name ? `<br>Sessão de <b>${nome}</b>.` : ''}</p>${corpo}${supLinha()}</div>`;
  const f = $('#lkF');
  if (f) {
    setTimeout(() => $('#lkPin')?.focus(), 30);
    f.onsubmit = async e => {
      e.preventDefault();
      const v = $('#lkPin').value.trim();
      if (!v) return;
      const ok = (await pbkdf(v, SEG.pin.salt, SEG.pin.iter || 150000)) === SEG.pin.hash;
      if (ok) {
        LS.set('og.lockTry', { n: 0, ate: 0 });
        segUnlock();
      } else {
        const t2 = LS.get('og.lockTry', { n: 0, ate: 0 });
        t2.n = (t2.n || 0) + 1;
        if (t2.n >= 5) {
          t2.n = 0;
          t2.ate = Date.now() + 5 * 60000;
          LS.set('og.lockTry', t2);
          audit('PIN errado 5 vezes — bloqueio de 5 min', 'auditoria', { nome: 'Bloqueio de tela' });
          segLockRender();
          return;
        }
        LS.set('og.lockTry', t2);
        $('#lkErr').textContent = `PIN incorreto (${5 - t2.n} tentativa(s) antes de esperar 5 min).`;
        $('#lkPin').value = '';
      }
    };
  }
}
function segUnlock() {
  SEG.locked = false;
  SEG.last = Date.now();
  LS.set('og.locked', 0);
  segLockRender();
}
A.segUnlock = () => segUnlock();
A.segLockNow = () => {
  closeModal();
  segLock();
};
A.segEsqueci = () => {
  const el = $('#segLock .lkbox');
  if (!el) return;
  const em = me.email || '';
  el.insertAdjacentHTML(
    'beforeend',
    `<form id="lkR" class="lkf mt14"><p class="sm">${em ? 'Para apagar o PIN, digite o e-mail da sua conta:' : 'Para apagar o PIN, digite seu nome completo como aparece acima:'}</p><input id="lkRe" autocomplete="off"><p class="err" id="lkRErr"></p><button class="btn s sm">Apagar PIN e entrar</button></form>`
  );
  $('#segLock [data-act=segEsqueci]').remove();
  $('#lkR').onsubmit = async e => {
    e.preventDefault();
    const v = $('#lkRe').value.trim().toLowerCase(),
      alvo = (em || me.name || '').trim().toLowerCase();
    if (!alvo || v !== alvo) {
      $('#lkRErr').textContent = 'Não confere. ' + supTxt() + '.';
      return;
    }
    try {
      await pinSalvar(null);
    } catch (e2) {}
    audit('Apagou o próprio PIN pela tela de bloqueio', 'auditoria', { nome: 'PIN de bloqueio' });
    segUnlock();
    toast('PIN apagado. Crie um novo em Ajuda › Minha segurança');
  };
};
A.segPin = () => {
  modal(
    `<form id="pinF" class="frm" novalidate><h3>${SEG.pin && SEG.pin.hash ? 'Trocar PIN de bloqueio' : 'Criar PIN de bloqueio'}</h3><p class="mut sm">O PIN destrava a tela quando o ObraGest bloqueia por falta de uso. Use de 4 a 8 números. Ele fica guardado só para você, cifrado.</p><div class="grid"><label class="fld">Novo PIN<input type="password" id="pin1" inputmode="numeric" maxlength="8" autocomplete="new-password"></label><label class="fld">Repita o PIN<input type="password" id="pin2" inputmode="numeric" maxlength="8" autocomplete="new-password"></label></div><p class="err" id="ferr"></p><div class="acts"><button type="button" class="btn s" data-act="close">Cancelar</button><button class="btn" id="fok">Salvar PIN</button></div></form>`
  );
  $('#pinF').onsubmit = async e => {
    e.preventDefault();
    const a = $('#pin1').value.trim(),
      b = $('#pin2').value.trim(),
      er = $('#ferr');
    if (!/^\d{4,8}$/.test(a)) {
      er.textContent = 'Use de 4 a 8 números.';
      return;
    }
    if (/^(\d)\1+$/.test(a) || '0123456789'.includes(a) || '9876543210'.includes(a)) {
      er.textContent = 'PIN fácil demais (repetido ou em sequência). Escolha outro.';
      return;
    }
    if (a !== b) {
      er.textContent = 'Os dois PINs não são iguais.';
      return;
    }
    $('#fok').disabled = true;
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    try {
      await pinSalvar({ hash: await pbkdf(a, salt), salt, iter: 150000, em: new Date().toISOString() });
      closeModal();
      audit('Criou ou trocou o PIN de bloqueio', 'auditoria', { nome: 'PIN de bloqueio' });
      toast('PIN salvo');
      render();
    } catch (err) {
      er.textContent = 'Não foi possível salvar: ' + (err.message || err);
      $('#fok').disabled = false;
    }
  };
};
A.segPinDel = async () => {
  if (!(await ask('Remover seu PIN? A tela continua bloqueando por falta de uso, mas destrava com um clique.', 'Remover PIN', 1))) return;
  await pinSalvar(null);
  audit('Removeu o PIN de bloqueio', 'auditoria', { nome: 'PIN de bloqueio' });
  toast('PIN removido');
  render();
};
function segInit() {
  const lk = document.createElement('div');
  lk.id = 'segLock';
  lk.hidden = true;
  document.body.appendChild(lk);
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev =>
    addEventListener(
      ev,
      () => {
        if (!SEG.locked) SEG.last = Date.now();
      },
      { passive: true, capture: true }
    )
  );
  if (LS.get('og.locked', 0)) {
    SEG.locked = true;
    segLockRender();
  }
  setInterval(() => {
    try {
      segTick();
    } catch (e) {}
  }, 15000);
  setTimeout(() => {
    try {
      segTick();
    } catch (e) {}
  }, 2500);
}
// ----- alertas de segurança -----
function segAlertas(add) {
  all('fornecedores')
    .filter(f => f.bancoPend)
    .forEach(f =>
      add(
        'r',
        'Segurança · Fornecedor',
        `Dados bancários alterados: ${f.nome}`,
        `Confirme por telefone antes de pagar · alterado em ${fd(f.bancoAltEm)}`,
        ['financeiro', 'diretoria'],
        '',
        'fornecedores'
      )
    );
  const tot = COLS.reduce((s, c) => (c === 'auditoria' ? s : s + Object.keys(D[c]).length), 0);
  if (tot > 20) {
    const ub = cfg().ultimoBackup,
      dias = ub && ub.em ? -diff(String(ub.em).slice(0, 10)) : null,
      lim = +cfg().diasBackup || 7;
    if (dias == null || dias > lim)
      add(
        'y',
        'Segurança · Cópia',
        dias == null ? 'Nenhuma cópia de segurança dos dados ainda' : `Última cópia de segurança há ${dias} dias`,
        `Baixe uma cópia em Proteção do sistema (a cada ${lim} dias)`,
        ['diretoria'],
        '',
        'seguranca'
      );
  }
  const ab = all('chamados').filter(c => c.status === 'Aberto');
  if (ab.length)
    add(
      'y',
      'Ajuda · Chamados',
      `${ab.length} chamado(s) de ajuda em aberto`,
      ab
        .slice(0, 3)
        .map(c => c.assunto)
        .join(' · '),
      ['diretoria'],
      '',
      'ajuda'
    );
}
// ----- verificação do sistema (integridade e segurança) -----
const cpfOk = c => {
  c = String(c || '').replace(/\D/g, '');
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => {
    let s = 0;
    for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === +c[9] && dv(10) === +c[10];
};
function diagnostico() {
  const C = cfg(),
    R = [];
  const it = (area, nome, lista, nivel = 'y', dica = '') => R.push({ area, nome, lista, nivel, dica });
  const users = USERS(),
    ativos = users.filter(u => u.ativo !== false);
  it(
    'Acesso',
    'Pessoas ativas sem perfil definido',
    ativos.filter(u => !(u.perfis || []).length).map(u => quem(u.uid || u.id)),
    'y',
    'Defina o perfil ou bloqueie em Usuários e senhas.'
  );
  it(
    'Acesso',
    'Engenheiro ou mestre sem obra vinculada (enxerga todas as obras)',
    ativos
      .filter(u => (u.perfis || []).length && !(u.perfis || []).some(p => GLOBAIS.includes(p)) && !(u.obras || []).length && !u.todasObras)
      .map(u => quem(u.uid || u.id)),
    'y',
    'Vincule só as obras em que a pessoa trabalha, ou marque “trabalha no escritório” em Logins e senhas.'
  );
  it(
    'Acesso',
    'Login com senha fraca e acesso total',
    all('contas')
      .filter(c => c.ativo !== false && c.senhaFraca)
      .map(c => c.nome || c.id),
    'r',
    'Troque a senha desse login (entre com ele e use Ajuda › Minha segurança › Trocar senha) ou bloqueie em Logins e senhas.'
  );
  const dir = ativos.filter(u => (u.perfis || []).includes('diretoria'));
  it(
    'Acesso',
    'Pessoas com perfil Direção (acesso total)',
    dir.length > 3 ? dir.map(u => quem(u.uid || u.id)) : [],
    'y',
    'Mantenha o acesso total só com quem precisa.'
  );
  const vis = id => {
    const v = ultAc(USERS().find(x => (x.uid || x.id) === id) || { id });
    return v ? -diff(v.slice(0, 10)) : null;
  };
  it(
    'Acesso',
    'Acesso ativo sem uso há mais de 60 dias',
    ativos
      .filter(u => {
        const v = vis(u.uid || u.id);
        return v != null && v > 60;
      })
      .map(u => quem(u.uid || u.id) + ' · ' + vis(u.uid || u.id) + ' dias'),
    'y',
    'Se a pessoa saiu da empresa, bloqueie o acesso.'
  );
  it(
    'Acesso',
    'Pedidos de acesso aguardando análise',
    loginAtivo()
      ? []
      : Object.keys(D.acessos)
          .filter(id => !D.usuarios[id])
          .map(id => quem(id)),
    'i'
  );
  const L = all('lancamentos').filter(l => !l.cancelado);
  it(
    'Financeiro',
    'Contas com valor zerado ou inválido',
    L.filter(l => !(+l.valor > 0)).map(l => l.descricao || l.id),
    'r',
    'Abra a conta e corrija o valor.'
  );
  it(
    'Financeiro',
    'Contas sem data de vencimento válida',
    L.filter(l => !/^\d{4}-\d{2}-\d{2}$/.test(String(l.venc || ''))).map(l => l.descricao || l.id),
    'r'
  );
  const g = {};
  L.filter(l => !l.parcelas).forEach(l => {
    const k = [l.tipo, normTxt(l.fornecedor), r2(+l.valor), l.venc, normTxt(l.descricao)].join('|');
    (g[k] = g[k] || []).push(l);
  });
  it(
    'Financeiro',
    'Possíveis contas lançadas em duplicidade',
    Object.values(g)
      .filter(a => a.length > 1)
      .map(a => `${a[0].descricao} · ${brl(a[0].valor)} · venc. ${fd(a[0].venc)} (${a.length}×)`),
    'y',
    'Confira e cancele a cópia, se for o caso.'
  );
  it(
    'Financeiro',
    'Pago acima do valor da conta (sem juros registrados)',
    L.filter(l => (+l.valorPago || 0) > +l.valor + 0.01).map(l => `${l.descricao} · pago ${brl(l.valorPago)} de ${brl(l.valor)}`),
    'y'
  );
  it(
    'Financeiro',
    'Contas ligadas a obra que não existe mais',
    L.filter(l => l.obraId && !D.obras[l.obraId]).map(l => l.descricao),
    'y',
    'Reclassifique o centro de custo.'
  );
  it(
    'Financeiro',
    'Pagamentos acima da alçada pagos sem liberação',
    L.filter(l => l.tipo === 'pagar' && +l.valor > C.alcada && (+l.valorPago || 0) > 0 && !l.aprovadoPor && !l.hist).map(
      l => `${l.descricao} · ${brl(l.valor)}`
    ),
    'r',
    'Pela regra, a Direção libera antes do pagamento.'
  );
  const F = all('fornecedores');
  it(
    'Fornecedores',
    'Dados bancários alterados sem confirmação por telefone',
    F.filter(f => f.bancoPend).map(f => f.nome),
    'r',
    'Ligue para o fornecedor e confirme na ficha dele.'
  );
  it(
    'Fornecedores',
    'CNPJ inválido',
    F.filter(f => {
      const d = cnpjD(f.cnpj);
      return d.length === 14 && !cnpjOk(d);
    }).map(f => f.nome + ' · ' + f.cnpj),
    'y'
  );
  const gc = {};
  F.forEach(f => {
    const d = cnpjD(f.cnpj);
    if (d) (gc[d] = gc[d] || []).push(f.nome);
  });
  it(
    'Fornecedores',
    'CNPJ cadastrado em mais de um fornecedor',
    Object.entries(gc)
      .filter(([, a]) => a.length > 1)
      .map(([d, a]) => fmtCnpj(d) + ': ' + a.join(', ')),
    'y'
  );
  const FU = all('funcionarios');
  it(
    'Funcionários',
    'CPF inválido',
    FU.filter(f => f.cpf && !cpfOk(f.cpf)).map(f => f.nome + ' · ' + f.cpf),
    'y',
    'Corrija no cadastro do funcionário.'
  );
  const gf = {};
  FU.forEach(f => {
    const d = String(f.cpf || '').replace(/\D/g, '');
    if (d) (gf[d] = gf[d] || []).push(f.nome);
  });
  it(
    'Funcionários',
    'CPF repetido em mais de um cadastro',
    Object.values(gf)
      .filter(a => a.length > 1)
      .map(a => a.join(', ')),
    'y'
  );
  const gn = {};
  all('notas').forEach(n => {
    const k = n.chave || (n.nf && cnpjD(n.cnpj) ? n.nf + '|' + cnpjD(n.cnpj) : '');
    if (k) (gn[k] = gn[k] || []).push(n);
  });
  it(
    'Compras',
    'Nota fiscal lançada mais de uma vez',
    Object.values(gn)
      .filter(a => a.length > 1)
      .map(a => `NF ${a[0].nf || 's/n'} · ${a[0].fornecedor} (${a.length}×)`),
    'r',
    'Exclua a nota repetida (ela vai para a lixeira).'
  );
  it(
    'Compras',
    'Pedidos ligados a obra que não existe mais',
    [...all('pedidos'), ...all('pedferr')].filter(p => p.obraId && !D.obras[p.obraId]).map(p => p.item),
    'y'
  );
  const ga = {};
  all('ativos').forEach(a => {
    if (a.codigo) (ga[a.codigo] = ga[a.codigo] || []).push(a.nome);
  });
  it(
    'Almoxarifado',
    'Código de patrimônio repetido',
    Object.entries(ga)
      .filter(([, a]) => a.length > 1)
      .map(([c, a]) => c + ': ' + a.join(', ')),
    'y'
  );
  const ub = C.ultimoBackup,
    dias = ub && ub.em ? -diff(String(ub.em).slice(0, 10)) : null;
  it(
    'Proteção dos dados',
    'Cópia de segurança em dia',
    dias == null ? ['Nenhuma cópia gerada ainda'] : dias > (+C.diasBackup || 7) ? [`Última cópia há ${dias} dias`] : [],
    'y',
    'Proteção do sistema › Baixar cópia de segurança.'
  );
  it('Proteção dos dados', 'Bloqueio automático de tela ligado', +C.bloqueioMin > 0 ? [] : ['Desligado em Configurações'], 'y');
  it(
    'Proteção dos dados',
    'Quem lança não libera o próprio pagamento',
    C.segregacao !== false ? [] : ['Regra desligada em Configurações'],
    'y'
  );
  const docs = COLS.reduce((s, c) => s + Object.keys(D[c]).length, 0);
  it('Proteção dos dados', 'Espaço do banco de dados', docs > 20000 ? [`${num(docs)} de 25.000 registros`] : [], 'y');
  return { R, docs };
}
// ----- tela Segurança -----
const ckd = n => `<span class="ckd ${n}">${n === 'g' ? '✓' : n === 'r' ? '!' : n === 'i' ? 'i' : '!'}</span>`;
VIEWS.seguranca = () => {
  if (!can('v:seg') && !ACC.admin) return noAccess();
  const T = tabs('seguranca', [
    ['geral', 'Visão geral'],
    ['verif', 'Verificação do sistema'],
    ['lixeira', 'Lixeira'],
    ['eventos', 'Eventos de segurança'],
    ['protocolos', 'Protocolos']
  ]);
  const C = cfg(),
    { R, docs } = diagnostico(),
    prob = R.filter(x => x.lista.length && x.nivel !== 'i'),
    crit = prob.filter(x => x.nivel === 'r');
  const ub = C.ultimoBackup,
    dias = ub && ub.em ? -diff(String(ub.em).slice(0, 10)) : null,
    bp = all('fornecedores').filter(f => f.bancoPend).length;
  let b = '';
  if (T.cur === 'geral') {
    const P = [
      [
        true,
        'Login individual',
        'Cada pessoa entra com a própria conta e só vê as abas do seu perfil. Ações sensíveis também são conferidas no clique.'
      ],
      [
        +C.bloqueioMin > 0,
        'Bloqueio automático da tela',
        +C.bloqueioMin > 0
          ? `Bloqueia após ${C.bloqueioMin} min sem uso; destrava com o PIN pessoal, se a pessoa criou um.`
          : 'Desligado — ligue em Configurações.'
      ],
      [
        !!(SEG.pin && SEG.pin.hash),
        'Seu PIN de bloqueio',
        SEG.pin && SEG.pin.hash ? 'Criado.' : 'Você ainda não criou um PIN. Recomendado em computador compartilhado.',
        'i'
      ],
      [
        C.segregacao !== false,
        'Dupla checagem de pagamentos',
        `Contas acima de ${brl(C.alcada)} só são pagas depois da liberação da Direção${C.segregacao !== false ? '; quem lança não libera o próprio pagamento' : ''}.`
      ],
      [
        !bp,
        'Confirmação de dados bancários por telefone',
        bp
          ? `${bp} fornecedor(es) com dados bancários alterados aguardando confirmação.`
          : 'Troca de banco ou PIX de fornecedor exige confirmação por telefone antes de pagar.'
      ],
      [true, 'Lixeira', `Exclusões podem ser desfeitas pela Direção. ${num(all('lixeira').length)} item(ns) na lixeira.`],
      [
        dias != null && dias <= (+C.diasBackup || 7),
        'Cópia de segurança',
        dias == null ? 'Nenhuma cópia gerada ainda.' : `Última cópia há ${dias} dia(s) (${fd(String(ub.em).slice(0, 10))}).`
      ],
      [
        true,
        'Trilha de auditoria',
        `${num(all('auditoria').length)} registros de quem fez o quê, inclusive exportações, exclusões e tentativas sem permissão.`
      ],
      [true, 'Envio de arquivos protegido', 'Arquivos de programa, páginas e scripts são recusados; limite de 25 MB por arquivo.']
    ];
    b = `<div class="kpis">${kpi('Verificação do sistema', prob.length ? num(prob.length) + ' ponto(s)' : 'Tudo certo', crit.length ? crit.length + ' crítico(s)' : '', crit.length ? 'r' : prob.length ? 'y' : '')}${kpi('Cópia de segurança', dias == null ? 'Nunca' : dias === 0 ? 'Hoje' : dias + ' d', '', dias == null || dias > (+C.diasBackup || 7) ? 'y' : '')}${kpi('Bloqueio de tela', +C.bloqueioMin > 0 ? C.bloqueioMin + ' min' : 'Desligado', '', +C.bloqueioMin > 0 ? '' : 'y')}${kpi('Pessoas com acesso', num(USERS().filter(u => u.ativo !== false).length), num(USERS().filter(u => u.ativo === false).length) + ' bloqueada(s)')}</div>
    <div class="grid2"><div class="card"><h2>Protocolos ativos</h2><div class="ckl">${P.map(([ok, t, s, n]) => `<div>${ckd(ok ? 'g' : n || 'y')}<div><b>${esc(t)}</b><small>${esc(s)}</small></div><span></span></div>`).join('')}</div></div>
    <div class="card"><h2>Ações</h2><div class="ckl">
      <div>${ckd('i')}<div><b>Cópia de segurança</b><small>Baixa todos os dados num arquivo. Guarde num local seguro da empresa.</small></div><button class="btn sm" data-act="backup">Baixar cópia</button></div>
      <div>${ckd('i')}<div><b>Restaurar de uma cópia</b><small>Só traz de volta o que estiver faltando; não altera nada que existe hoje.</small></div><label class="btn s sm" style="cursor:pointer">Escolher arquivo<input type="file" accept=".json,application/json" data-ch="segRestFile" hidden></label></div>
      <div>${ckd('i')}<div><b>Bloquear a tela agora</b><small>Ao sair de perto do computador.</small></div><button class="btn s sm" data-act="segLockNow">Bloquear</button></div>
      <div>${ckd('i')}<div><b>Seu PIN de bloqueio</b><small>${SEG.pin && SEG.pin.hash ? 'Criado em ' + fd(String(SEG.pin.em || '').slice(0, 10)) : 'Não criado'}</small></div><button class="btn s sm" data-act="segPin">${SEG.pin && SEG.pin.hash ? 'Trocar PIN' : 'Criar PIN'}</button></div>
      <div>${ckd('i')}<div><b>Regras</b><small>Alçada, minutos para bloquear, intervalo das cópias e dupla checagem ficam em Configurações.</small></div><a class="btn s sm" href="#config">Configurações</a></div>
    </div></div></div>`;
  } else if (T.cur === 'verif') {
    const areas = [...new Set(R.map(x => x.area))];
    b =
      `<div class="tip"><span>A verificação confere acessos, contas, fornecedores, funcionários, notas e a proteção dos dados. Ela roda sozinha sempre que você abre esta aba, com os dados atuais (${num(docs)} registros).</span></div>` +
      areas
        .map(
          a =>
            `<div class="card" style="margin-bottom:14px"><h2>${esc(a)}</h2><div class="ckl">${R.filter(x => x.area === a)
              .map(x => {
                const n = x.lista.length ? x.nivel : 'g';
                return `<div>${ckd(n)}<div><b>${esc(x.nome)}</b><small>${x.lista.length ? esc(x.lista.slice(0, 8).join(' · ')) + (x.lista.length > 8 ? ` · e mais ${x.lista.length - 8}` : '') + (x.dica ? '<br>' + esc(x.dica) : '') : 'Nenhum problema encontrado.'}</small></div><span>${x.lista.length ? pill(num(x.lista.length), n === 'i' ? 'n' : n) : ''}</span></div>`;
              })
              .join('')}</div></div>`
        )
        .join('');
  } else if (T.cur === 'lixeira') {
    const Lx = all('lixeira').sort(by(x => x.em, -1));
    b =
      `<div class="tip"><span>Tudo o que é excluído no sistema fica guardado aqui e pode ser restaurado. ${ACC.admin || mode === 'local' ? 'O administrador pode apagar de vez.' : ''}</span>${ACC.admin || mode !== 'db' ? '<button class="btn s sm" data-act="lxLimpar">Apagar itens com mais de 180 dias</button>' : ''}</div>` +
      tbl(
        [
          [
            'Excluído em',
            x => {
              const d = new Date(x.em);
              return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
            }
          ],
          ['Por', x => esc(quem(x.por))],
          ['Tipo', x => pill(COLN[x.col] || x.col, 'n')],
          ['Registro', x => esc(x.ref)],
          [
            '',
            x =>
              `<button class="btn s sm" data-act="lxRest" data-id="${esc(x.id)}">Restaurar</button>${ACC.admin || mode === 'local' ? ` <button class="btn d sm" data-act="lxApagar" data-id="${esc(x.id)}">Apagar de vez</button>` : ''}`
          ]
        ],
        Lx,
        'A lixeira está vazia.'
      );
  } else if (T.cur === 'eventos') {
    const re = /Exclu|Liberou|Restaur|cópia|Exportou|banc|PIN|permiss|Bloque|acesso|Acesso|segurança|Tentativa|próprio/i;
    const E = all('auditoria')
      .filter(a => re.test(a.acao) || a.col === 'usuarios' || a.col === 'lixeira')
      .sort(by(a => a.ts, -1))
      .slice(0, 300);
    const U = USERS().sort(by(u => ultAc(u) || '', -1));
    b = `<div class="grid2"><div class="card"><h2>Últimos acessos</h2>${tbl(
      [
        ['Pessoa', u => esc(quem(u.uid || u.id))],
        ['Perfis', u => esc((u.perfis || []).map(p => PERFIS[p]).join(' + ') || '—')],
        [
          'Último acesso',
          u => {
            const v = ultAc(u);
            return v ? fd(v.slice(0, 10)) : '—';
          }
        ],
        ['Situação', u => (u.ativo === false ? pill('Bloqueado', 'r') : pill('Ativo', 'g'))]
      ],
      U,
      'Ninguém cadastrado ainda.'
    )}</div>
    <div class="card"><h2>Eventos de segurança</h2><p class="sm mut">Exclusões, liberações de pagamento, mudanças de acesso, dados bancários, cópias, exportações e tentativas sem permissão.</p>${tbl(
      [
        [
          'Quando',
          a => {
            const d = new Date(a.ts);
            return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
          }
        ],
        ['Quem', a => esc(quem(a.uid))],
        ['O quê', a => `<b>${esc(a.acao)}</b><br><span class="sm mut">${esc(COLN[a.col] || a.col)} · ${esc(a.ref)}</span>`]
      ],
      E,
      'Nenhum evento ainda.'
    )}</div></div>`;
  } else {
    b = `<div class="grid2">${PROTO.map(([t, itens]) => `<div class="card"><h2>${esc(t)}</h2><ol style="margin:0;padding-left:20px;line-height:1.55">${itens.map(x => `<li style="margin-bottom:6px">${esc(x)}</li>`).join('')}</ol></div>`).join('')}</div>`;
  }
  return head('Proteção do sistema', 'Proteção dos dados, verificação do sistema, lixeira e protocolos da empresa') + T.html + b;
};
const PROTO = [
  [
    '1. Acesso e contas',
    [
      'Cada pessoa usa a própria conta. Nunca compartilhe login nem deixe a conta de outra pessoa aberta.',
      'Dê a cada pessoa só os perfis de que ela precisa. Engenheiro e mestre: vincule apenas as obras em que trabalham.',
      'Quando alguém sair da empresa, bloqueie o acesso no mesmo dia em Usuários e senhas.',
      'Revise a lista de acessos uma vez por mês (aba Eventos de segurança).',
      'Compartilhe o link do ObraGest só com pessoas nomeadas. Nunca deixe o link público na internet: os dados financeiros e dos funcionários ficariam visíveis.'
    ]
  ],
  [
    '2. Pagamentos',
    [
      'Contas acima da alçada só são pagas depois da liberação da Direção.',
      'Quem lança uma conta não libera o próprio pagamento (quando há mais de uma pessoa na Direção).',
      'Pedido de troca de banco ou PIX de fornecedor: ligue para o telefone que já estava no cadastro, nunca para o número que veio no e-mail, no WhatsApp ou no boleto novo.',
      'Confira no boleto se o beneficiário (nome e CNPJ) é o mesmo fornecedor do cadastro.',
      'Desconfie de pedidos urgentes de pagamento fora do normal, mesmo que pareçam vir de um diretor.',
      'Anexe o comprovante em todo pagamento.'
    ]
  ],
  [
    '3. Dados pessoais (LGPD)',
    [
      'CPF, salários, exames (ASO) e dados bancários de funcionários são vistos só por RH, Financeiro e Direção.',
      'Exporte planilhas com dados de pessoas só quando for necessário, guarde em local seguro e apague a cópia depois do uso.',
      'Não mande dados de funcionários por grupos de WhatsApp.'
    ]
  ],
  [
    '4. Arquivos e documentos',
    [
      'Anexe só PDF, imagem, XML, planilha ou documento. Arquivos de programa são recusados pelo sistema.',
      'Não guarde senhas em anexos, observações ou documentos do sistema.',
      'Editais, contratos e projetos ficam no Arquivo de obras, com versão e validade.'
    ]
  ],
  [
    '5. Cópia de segurança',
    [
      'A Direção baixa uma cópia de segurança pelo menos uma vez por semana (o sistema lembra).',
      'Guarde as cópias num local seguro da empresa, fora do computador do dia a dia.',
      'A restauração só traz de volta o que estiver faltando, sem apagar nada do que existe.',
      'Exclusões do dia a dia podem ser desfeitas pela Lixeira.'
    ]
  ],
  [
    '6. Computadores e celulares',
    [
      'A tela bloqueia sozinha depois de alguns minutos sem uso.',
      'Em computador compartilhado (escritório ou canteiro), crie um PIN em Ajuda › Minha segurança.',
      'Bloqueie a tela ao sair de perto (botão Bloquear, no topo).',
      'Mantenha o navegador e o celular atualizados e com senha de bloqueio.'
    ]
  ],
  [
    '7. Em caso de suspeita ou incidente',
    [
      'Bloqueie na hora o acesso da pessoa envolvida (Usuários e senhas).',
      'Pagamento suspeito: ligue imediatamente para o banco. Se foi PIX, peça a devolução pelo MED (Mecanismo Especial de Devolução).',
      'Registre boletim de ocorrência quando houver fraude.',
      'Veja em Auditoria e em Eventos de segurança o que foi feito, por quem e quando.',
      'Recupere registros apagados pela Lixeira ou pela cópia de segurança.',
      'Fale com o suporte (o contato fica na tela Ajuda).'
    ]
  ]
];
