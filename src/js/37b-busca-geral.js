// ================= BUSCA GERAL =================
// Procura em todo o sistema só o que o perfil pode ver e abre o item exato.
// Busca em todas as obras do escopo da pessoa, sem depender do filtro de obra do topo.
// Abre pelo botão "Buscar" no topo, por Ctrl+K ou pela tecla "/".
const BUSCA_MAX = 8;
function buscaGeral(q) {
  const pal = normTxt(q).trim().split(/\s+/).filter(Boolean);
  if (!pal.length || pal.join('').length < 2) return [];
  const bate = (...xs) => {
    const h = normTxt(xs.filter(x => x != null && x !== '').join(' '));
    return pal.every(p => h.includes(p));
  };
  const valor = v => (+v ? [num(+v, 2), String(+v)] : []);
  const G = [],
    grupo = (nome, itens) => {
      if (itens.length) G.push({ nome, itens });
    };
  if (can('v:obras'))
    grupo(
      'Obras',
      all('obras')
        .filter(o => noEscopo(o.id) && bate(o.nome, o.cc, o.orgao, o.cidade, o.processo, o.status))
        .sort(by(o => o.nome))
        .map(o => ({
          t: o.nome,
          d: [o.status, o.orgao && o.orgao !== '(completar)' ? o.orgao : ''].filter(Boolean).join(' · '),
          k: 'obra',
          id: o.id
        }))
    );
  if (can('v:fin') || can('compras.edit'))
    grupo(
      'Pagamentos e recebimentos',
      LANC()
        .filter(
          l =>
            !l.cancelado &&
            noEscopo(l.obraId) &&
            podeVerL(l) &&
            bate(l.descricao, l.fornecedor, l.cc, obraNome(l.obraId), l.nf, l.forma, ...valor(l.valor))
        )
        .sort(by(l => l.venc || l.dataPag || '', -1))
        .map(l => ({
          t: (l.descricao || '(sem descrição)') + (l.fornecedor ? ' — ' + l.fornecedor : ''),
          d: [
            brl(+l.valor || 0),
            (l.tipo === 'receber' ? 'recebe ' : 'vence ') + fd(l.venc || l.dataPag),
            aberto(l) ? 'em aberto' : 'pago',
            obraNome(l.obraId) || l.cc
          ]
            .filter(Boolean)
            .join(' · '),
          k: 'lanc',
          id: l.id
        }))
    );
  if (can('v:forn'))
    grupo(
      'Fornecedores',
      all('fornecedores')
        .filter(f => bate(f.nome, f.fantasia, f.cnpj, String(f.cnpj || '').replace(/\D/g, ''), f.cidade, (f.segmentos || []).join(' ')))
        .sort(by(f => f.nome))
        .map(f => ({ t: f.nome, d: [f.fantasia, f.cnpj, f.cidade].filter(Boolean).join(' · '), k: 'forn', id: f.id }))
    );
  if (can('v:pessoal') || can('v:rh'))
    grupo(
      'Funcionários',
      all('funcionarios')
        .filter(f => noEscopo(f.obraId) && bate(f.nome, f.cpf, String(f.cpf || '').replace(/\D/g, ''), f.funcao, obraNome(f.obraId)))
        .sort(by(f => f.nome))
        .map(f => ({ t: f.nome, d: [f.funcao, obraNome(f.obraId), f.status].filter(Boolean).join(' · '), k: 'func', id: f.id }))
    );
  if (can('v:compras')) {
    grupo(
      'Pedidos de compra',
      all('pedidos')
        .filter(p => noEscopo(p.obraId) && bate(p.item, obraNome(p.obraId), p.status, p.fornecedor, ...valor(p.total)))
        .sort(by(p => p.dataNec || '', -1))
        .map(p => ({
          t: p.item,
          d: [num(p.qtd, 2) + ' ' + (p.unid || ''), obraNome(p.obraId), p.status, p.dataNec ? 'precisa até ' + fd(p.dataNec) : '']
            .filter(Boolean)
            .join(' · '),
          k: 'ped',
          id: p.id
        }))
    );
    grupo(
      'Notas de compra',
      all('notas')
        .filter(n => noEscopo(n.obraId) && bate(n.fornecedor, n.cnpj, n.nf, n.chave, obraNome(n.obraId), ...valor(n.total)))
        .sort(by(n => n.data || '', -1))
        .map(n => ({
          t: 'NF ' + (n.nf || 's/ nº') + ' — ' + (n.fornecedor || ''),
          d: [brl(+n.total || 0), fd(n.data), obraNome(n.obraId)].filter(Boolean).join(' · '),
          k: 'nota',
          id: n.id
        }))
    );
  }
  if (can('v:arq') || can('v:obras'))
    grupo(
      'Documentos',
      all('documentos')
        .filter(x => (!x.obraId || noEscopo(x.obraId)) && bate(x.nome, x.numero, x.tags, x.descricao, x.categoria, obraNome(x.obraId)))
        .sort(by(x => x.nome))
        .map(x => ({
          t: x.nome + (+x.versao > 1 ? ' (v' + x.versao + ')' : ''),
          d: [x.categoria, obraNome(x.obraId) || 'Empresa', x.numero].filter(Boolean).join(' · '),
          k: 'doc',
          id: x.id
        }))
    );
  if (can('v:almox'))
    grupo(
      'Ferramentas e máquinas',
      all('ativos')
        .filter(a => bate(a.nome, a.codigo, a.pat, a.marca, a.modelo, a.local))
        .sort(by(a => a.nome))
        .map(a => ({ t: a.nome, d: [a.codigo || a.pat, a.status].filter(Boolean).join(' · '), k: 'ativo', id: a.id }))
    );
  return G;
}
function buscaHTML(q) {
  if (normTxt(q).trim().length < 2)
    return '<p class="sm mut">Digite pelo menos 2 letras. Dá para buscar por nome, descrição, fornecedor, CPF, CNPJ, número da nota ou valor (ex.: 1.500,00).</p>';
  const G = buscaGeral(q);
  if (!G.length) return '<p class="mut">Nada encontrado com essas palavras.</p>';
  return G.map(
    g =>
      `<div class="bgg"><h4>${esc(g.nome)} <span class="mut">(${g.itens.length})</span></h4>${g.itens
        .slice(0, BUSCA_MAX)
        .map(
          r =>
            `<button type="button" class="bgi" data-act="buscaIr" data-k="${r.k}" data-id="${esc(r.id)}"><b>${esc(r.t)}</b><span>${esc(r.d)}</span></button>`
        )
        .join(
          ''
        )}${g.itens.length > BUSCA_MAX ? `<p class="sm mut">e mais ${g.itens.length - BUSCA_MAX}. Use mais palavras para achar o item.</p>` : ''}</div>`
  ).join('');
}
const podeBuscar = () => can('v:painel');
A.busca = () => {
  if (!podeBuscar()) return;
  modal(
    `<h3>Buscar no sistema</h3><input type="search" id="bgQ" class="inp" style="width:100%" placeholder="Nome, descrição, fornecedor, CPF, CNPJ, NF ou valor" autocomplete="off" value="${esc(UI.q.bg || '')}"><div id="bgR" class="bgr"></div><div class="acts"><button class="btn s" data-act="close">Fechar</button></div>`
  );
  const i = $('#bgQ'),
    f = () => {
      UI.q.bg = i.value;
      $('#bgR').innerHTML = buscaHTML(i.value);
    };
  i.oninput = f;
  f();
  setTimeout(() => {
    i.focus();
    i.select();
  }, 40);
};
A.buscaIr = d => {
  closeModal();
  const id = d.id;
  (
    ({
      obra: () => {
        location.hash = 'obra-' + id;
      },
      lanc: () => (can('v:fin') && get('lancamentos', id) ? A.abrirLanc({ id }) : A.verLanc({ id })),
      forn: () => A.fornVer({ id }),
      func: () => A.verFunc({ id }),
      ped: () => A.pendPed({ id }),
      nota: () => A.pendNota({ id }),
      doc: () => A.arqVers({ id }),
      ativo: () => A.verAtivo({ id })
    })[d.k] || (() => {})
  )();
};
document.addEventListener('keydown', e => {
  const t = e.target,
    digitando = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !digitando && !$('#modal').innerHTML)) {
    if (!podeBuscar() || SEG.locked || $('#lgU')) return;
    e.preventDefault();
    A.busca();
  }
});
function posRenderBusca() {
  const b = $('#btnBusca');
  if (b) b.hidden = !podeBuscar() || !!$('#lgU');
}
