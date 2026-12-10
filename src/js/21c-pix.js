// ================= QUEM RECEBEU CADA PAGAMENTO: PRIMEIRO PELA CHAVE PIX =================
// A planilha de pagamentos muitas vezes tem só o primeiro nome ("FULANA", "CICLANO"), mas traz a chave PIX
// na coluna de dados bancários. Por isso cada pagamento é ligado a um funcionário ou fornecedor nesta ordem:
//   1. chave PIX (CPF, CNPJ, telefone, e-mail ou chave aleatória) igual à do cadastro;
//   2. nome completo ou "nome na planilha" (apelido) igual;
//   3. primeiro + último nome igual a um só cadastro;
//   4. só o primeiro nome, quando ele é de um só funcionário ativo e o pagamento é de pessoal.
// quemRecebeu(l) devolve { tipo: 'func'|'forn', id, por: 'pix'|'nome'|'nome parcial'|'primeiro nome', chave }.

// chaves PIX que aparecem num texto, já no formato único (só números, e-mail em minúsculas ou chave aleatória)
function chavesPix(txt) {
  let s = String(txt ?? '').trim();
  if (!s || /^[*\-–.\s]+$/.test(s)) return [];
  const K = new Set();
  (s.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []).forEach(e => K.add(e.toLowerCase()));
  (s.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi) || []).forEach(e => K.add(e.toLowerCase()));
  s = s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, ' ').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ' ');
  for (const g of s.match(/[+(]?\d[\d.\-/\s()]{6,}\d/g) || []) {
    let d = soDig(g);
    // a planilha costuma perder o zero da frente de CPF e CNPJ, e telefone vem com 0 ou 55 na frente
    if (d.length > 14) continue;
    if (d.length === 14 && !cnpjOk(d) && d.startsWith('55')) d = d.slice(2);
    else if (d.length === 13) d = cnpjOk('0' + d) ? '0' + d : d.startsWith('55') ? d.slice(2) : d;
    else if (d.length === 12) d = d.startsWith('0') ? d.slice(1) : d.startsWith('55') ? d.slice(2) : d;
    else if (d.length === 10 && cpfOk('0' + d)) d = '0' + d;
    else if (d.length === 9 && cpfOk('00' + d)) d = '00' + d;
    if (d.length >= 10 && d.length <= 14) K.add(d);
  }
  return [...K];
}
const nomeChave = s =>
  normTxt(s)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// chaves que o cadastro do funcionário ou fornecedor tem: PIX, CPF/CNPJ, telefone, e-mail e as ligadas pela associação
const chavesDoFunc = f => [
  ...new Set([...chavesPix(f.pix), ...chavesPix(f.cpf), ...chavesPix(f.telefone), ...chavesPix(f.email), ...(f.chavesPix || [])])
];
const chavesDoForn = f => [
  ...new Set([...chavesPix(f.cnpj), ...chavesPix(f.banco), ...chavesPix(f.telefone), ...chavesPix(f.email), ...(f.chavesPix || [])])
];
let PIXIDX = { v: -1 },
  QMEMO = { v: -1, m: new Map() };
function idxPessoas() {
  if (PIXIDX.v === VER) return PIXIDX;
  const chave = new Map(),
    nome = new Map(),
    primeiro = new Map();
  const add = (M, k, p) => {
    if (!k) return;
    const e = M.get(k);
    if (e === undefined) M.set(k, p);
    else if (e && (e.tipo !== p.tipo || e.id !== p.id)) M.set(k, 0); // a mesma chave em dois cadastros: não usa
  };
  for (const f of all('funcionarios')) {
    const p = { tipo: 'func', id: f.id };
    chavesDoFunc(f).forEach(k => add(chave, k, p));
    const n = nomeChave(f.nome),
      w = n.split(' ');
    add(nome, n, p);
    String(f.aliases || '')
      .split(',')
      .map(nomeChave)
      .forEach(a => add(nome, a, p));
    // primeiro nome + qualquer sobrenome ("FULANA SOUZA" de "FULANA DE TESTE SOUZA"); repetidos em duas pessoas são ignorados
    w.slice(1)
      .filter(x => !/^(de|da|do|das|dos|e)$/.test(x))
      .forEach(x => add(nome, w[0] + ' ' + x, p));
    if (f.status !== 'Desligado' && w[0]) add(primeiro, w[0], p);
  }
  for (const f of all('fornecedores')) {
    const p = { tipo: 'forn', id: f.id };
    chavesDoForn(f).forEach(k => add(chave, k, p));
    [f.nome, f.fantasia, ...String(f.aliases || '').split(',')].map(nomeChave).forEach(a => {
      // nome de funcionário tem preferência sobre fornecedor com o mesmo nome
      if (a && !(nome.get(a) && nome.get(a).tipo === 'func')) add(nome, a, p);
    });
  }
  PIXIDX = { v: VER, chave, nome, primeiro };
  return PIXIDX;
}
// nome e um sobrenome do pagamento que apontam para uma só pessoa (todos os sobrenomes têm de concordar)
function nomeParcial(I, w) {
  if (w.length < 2) return null;
  const ps = w
    .slice(1)
    .filter(x => !/^(de|da|do|das|dos|e)$/.test(x))
    .map(x => I.nome.get(w[0] + ' ' + x))
    .filter(x => x !== undefined);
  if (!ps.length || ps.some(x => !x)) return null;
  return ps.every(x => x.tipo === ps[0].tipo && x.id === ps[0].id) ? ps[0] : null;
}
function quemRecebeu(l) {
  if (QMEMO.v !== VER) QMEMO = { v: VER, m: new Map() };
  const k0 = l.id || l.hh;
  if (k0 && QMEMO.m.has(k0)) return QMEMO.m.get(k0);
  const I = idxPessoas();
  let r = null;
  for (const k of chavesPix(l.dadosBanc)) {
    const p = I.chave.get(k);
    if (p) {
      r = { ...p, por: 'pix', chave: k };
      break;
    }
  }
  if (!r) {
    const n = nomeChave(l.fornecedor),
      w = n.split(' ').filter(Boolean);
    const p = n && (I.nome.get(n) || nomeParcial(I, w));
    if (p) r = { ...p, por: I.nome.get(n) ? 'nome' : 'nome parcial' };
    else if (w.length === 1 && RE_PESS.test(l.descricao || '')) {
      const q = I.primeiro.get(w[0]);
      if (q) r = { ...q, por: 'primeiro nome' };
    }
  }
  if (k0) QMEMO.m.set(k0, r);
  return r;
}
const POR_TXT = { pix: 'chave PIX', nome: 'nome', 'nome parcial': 'nome e sobrenome', 'primeiro nome': 'só o primeiro nome' };

// ----- associação: descobre as chaves PIX de cada funcionário pelos pagamentos com o nome dele -----
function pixSugestoes() {
  const I = idxPessoas(),
    S = new Map();
  for (const l of LANC()) {
    if (l.tipo !== 'pagar' || l.cancelado) continue;
    const ks = chavesPix(l.dadosBanc);
    if (!ks.length) continue;
    const n = nomeChave(l.fornecedor),
      w = n.split(' ').filter(Boolean);
    // só nome forte (completo, apelido ou nome e sobrenome); primeiro nome sozinho não basta para ligar uma chave
    const p = n && (I.nome.get(n) || nomeParcial(I, w));
    if (!p || p.tipo !== 'func') continue;
    const f = get('funcionarios', p.id);
    if (!f) continue;
    const ja = new Set(chavesDoFunc(f));
    for (const k of ks) {
      if (ja.has(k)) continue;
      const dono = I.chave.get(k);
      if (dono && (dono.tipo !== 'func' || dono.id !== f.id)) continue;
      const x = S.get(f.id) || { f, ks: new Map() };
      const c = x.ks.get(k) || { k, n: 0, nomes: new Set() };
      c.n++;
      c.nomes.add(String(l.fornecedor).trim());
      x.ks.set(k, c);
      S.set(f.id, x);
    }
  }
  // quantos pagamentos passam a ficar ligados com cada chave (inclusive os que têm só o primeiro nome)
  const porChave = new Map();
  for (const l of LANC())
    if (l.tipo === 'pagar' && !l.cancelado) for (const k of chavesPix(l.dadosBanc)) porChave.set(k, (porChave.get(k) || 0) + 1);
  return [...S.values()]
    .map(x => ({ f: x.f, ks: [...x.ks.values()].map(c => ({ ...c, total: porChave.get(c.k) || c.n, nomes: [...c.nomes] })) }))
    .sort(by(x => normTxt(x.f.nome)));
}
const fmtChave = k =>
  /^\d{11}$/.test(k) && cpfOk(k) ? k.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : /^\d{14}$/.test(k) ? fmtCnpj(k) : k;
A.pixLigar = () => {
  if (!can('pessoal.edit')) return;
  const L = pixSugestoes();
  modal(`<h3>Ligar chaves PIX aos funcionários</h3>
  <p class="sm">O sistema procurou, nos pagamentos com o nome completo de cada funcionário, a chave PIX usada. Ligando a chave ao cadastro, todos os pagamentos para essa chave passam a aparecer na ficha dele, mesmo os que estão na planilha só com o primeiro nome.</p>
  ${
    L.length
      ? `<div class="nfwrap"><table class="tbl"><thead><tr><th></th><th>Funcionário</th><th>Chave PIX encontrada</th><th>Nomes usados na planilha</th><th class="n">Pagamentos com a chave</th></tr></thead><tbody>${L.flatMap(
          x =>
            x.ks.map(
              c =>
                `<tr><td><input type="checkbox" checked data-pixf="${esc(x.f.id)}" data-pixk="${esc(c.k)}" aria-label="Ligar ${esc(c.k)} a ${esc(x.f.nome)}"></td><td><b>${esc(x.f.nome)}</b></td><td>${esc(fmtChave(c.k))}</td><td class="sm">${esc(c.nomes.slice(0, 3).join(', '))}</td><td class="n">${num(c.total)}</td></tr>`
            )
        ).join('')}</tbody></table></div>`
      : '<p class="mut">Nenhuma chave nova encontrada: os pagamentos com o nome dos funcionários não trazem chave PIX, ou as chaves já estão ligadas.</p>'
  }
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${L.length ? '<button class="btn" id="pixOk">Ligar as chaves marcadas</button>' : ''}</div>`);
  $('.box').classList.add('wide');
  const ok = $('#pixOk');
  if (ok)
    ok.onclick = async () => {
      const M = new Map();
      document.querySelectorAll('[data-pixf]').forEach(c => {
        if (c.checked) M.set(c.dataset.pixf, [...(M.get(c.dataset.pixf) || []), c.dataset.pixk]);
      });
      ok.disabled = true;
      for (const [id, ks] of M) {
        const f = clone(get('funcionarios', id));
        f.chavesPix = [...new Set([...(f.chavesPix || []), ...ks])];
        if (!f.pix) f.pix = fmtChave(ks[0]);
        await put('funcionarios', f, 'Ligou chave PIX dos pagamentos', 1);
      }
      closeModal();
      toast(`${[...M.values()].flat().length} chave(s) ligada(s) a ${M.size} funcionário(s)`);
    };
};
