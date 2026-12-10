// ================= CATEGORIAS DE PAGAMENTO, ANEXOS EM TODOS OS PAGAMENTOS, COMPRAS × FINANCEIRO =================
const CATS = { material: 'Materiais', pessoal: 'Pessoal', outras: 'Outras despesas', socios: 'Retirada de sócios / pró-labore' };
// retiradas dos sócios ficam separadas do custo da empresa e das obras
const RE_SOCIOS =
  /pr[oó].?labore|retirada (de |dos? )?s[oó]cios?|distribui[cç][aã]o de lucros?|(pagamentos?|despesas?|gastos?) pessoa(l|is)/i;
const RE_PESSOAL =
  /sal[aá]rio|f[eé]rias|rescis|vale|ticket|ajuda de custo|adiantamento|di[aá]ria|\b13\b|13[ºo°]|d[eé]cimo|hora.?extra|fgts|inss|pens[aã]o|comiss[aã]o|odontol|plano de sa[uú]de|bonifica|premia[cç]|folha|alimenta[cç][aã]o|cesta b[aá]sica|exame admiss|aso\b/i;
const RE_BENEF = /\b(flash|ticket|alelo|sodexo|pluxee|caju|vr benef)/i;
const RE_MATERIAL =
  /materia(l|is)|cimento|areia|brita|pedra|ferro\b|a[cç]o\b|vergalh|madeira|t[aá]bua|compensado|tinta|bloco|tijolo|telha|ferragem|el[eé]tric|hidr[aá]ulic|tubo|cano|conex|argamassa|concreto|\bcal\b|gesso|piso|cer[aâ]mic|porcelanato|vidro|esquadri|parafus|prego|ferramenta|\bepi\b|uniforme|impermeabil|forro|drywall|registro|torneira|fio\b|cabo\b|disjuntor|lumin[aá]ria|l[aâ]mpada|quadro de|mangueira|lona|arame|tela\b|pvc/i;
let CATMEMO = { v: -1, f: null };
function nomesTodosFunc() {
  if (CATMEMO.v !== VER) {
    const s = new Set();
    all('funcionarios').forEach(f => {
      const n = normTxt(f.nome);
      if (n) {
        s.add(n);
        const p = n.split(' ');
        if (p.length > 2) s.add(p.slice(0, 2).join(' '));
      }
    });
    CATMEMO = { v: VER, f: s };
  }
  return CATMEMO.f;
}
function catL(l) {
  if (l.categoria && CATS[l.categoria]) return l.categoria;
  if (l.notaId || l.compraId || l.pedidoId) return 'material';
  const d = String(l.descricao || '');
  if (RE_SOCIOS.test(d)) return 'socios';
  if (l.rhMov || l.origem === 'rh' || l.funcId || RE_PESSOAL.test(d) || RE_BENEF.test(l.fornecedor || '')) return 'pessoal';
  if (RE_MATERIAL.test(d)) return 'material';
  // pagamento para a chave PIX ou o nome de um funcionário é de pessoal
  const q = quemRecebeu(l);
  if (q && q.tipo === 'func') return 'pessoal';
  if (l.fornecedor && nomesTodosFunc().has(normTxt(l.fornecedor))) return 'pessoal';
  return 'outras';
}
const catPill = (l, det) => {
  const c = catL(l);
  return (
    pill(CATS[c], c === 'material' ? 'g' : c === 'pessoal' ? 'y' : c === 'socios' ? 'b' : 'n') +
    (det && !l.categoria ? ' <span class="sm mut">(automático pela descrição)</span>' : '')
  );
};
// Direção, Financeiro e Engenheiro veem tudo; Compras vê só as compras de materiais
const verTudoFin = () => can('v:fin');
const podeVerL = l => verTudoFin() || (can('compras.edit') && catL(l) === 'material');
const podeAnexar = l => !!assets && podeVerL(l) && (can('fin.edit') || can('fin.solicitar') || can('compras.edit') || can('fin.aprovar'));
const hpKey = h =>
  'hp-' +
  String(h)
    .replace(/[^A-Za-z0-9_.-]/g, '_')
    .slice(0, 120);
function hpDados(h) {
  const p = D.pagdocs && D.pagdocs[hpKey(h)];
  return p ? { docs: p.docs || [], categoria: p.categoria || '', nf: p.nf || '', notaId: p.notaId || '' } : {};
}
A.lancCat = d => {
  const l = getL(d.id);
  if (!l || (!can('fin.edit') && !can('fin.aprovar'))) return;
  openForm({
    title: 'Categoria do pagamento',
    sub: `${l.descricao} · ${l.fornecedor || ''}. Define quem enxerga este pagamento: o setor de Compras vê só “Materiais”.`,
    fields: [
      [
        'categoria',
        'Categoria',
        'sel',
        [
          ['', 'Automática (pela descrição) — hoje: ' + CATS[catL({ ...l, categoria: '' })]],
          ['material', 'Materiais'],
          ['pessoal', 'Pessoal (salários, benefícios, encargos)'],
          ['outras', 'Outras despesas da obra'],
          ['socios', 'Retirada de sócios / pró-labore (fora do custo da empresa)']
        ]
      ]
    ],
    obj: { categoria: l.categoria || '' },
    onSave: async o => {
      if (l.hist) {
        const k = hpKey(l.hh),
          p = clone(
            D.pagdocs[k] || {
              id: k,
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
        p.categoria = o.categoria;
        await put('pagdocs', p, 'Mudou categoria de pagamento da planilha');
      } else {
        const n = clone(get('lancamentos', l.id));
        n.categoria = o.categoria;
        await put('lancamentos', n, 'Mudou categoria do pagamento');
      }
    },
    done: 'Categoria salva'
  });
};
A.ogF = (d, t) => {
  UI.q[d.k] = t.value;
  render();
};
// ----- filtro por centro de custo / obra, igual em todas as listas de compras e pagamentos -----
// valor "o:<obra>" (tudo da obra) ou "c:<centro de custo>" (centro de custo sem obra, ex.: escritório)
const ccChave = x => (x.obraId ? 'o:' + x.obraId : 'c:' + String(x.cc || '').trim());
const ccRotulo = k => (k.startsWith('o:') ? obraNome(k.slice(2)) : k.slice(2) ? k.slice(2) + ' (sem obra)' : 'Sem centro de custo');
function ccSel(k, L) {
  const v = UI.q[k] || '',
    ks = [...new Set(L.map(ccChave))];
  if (v && !ks.includes(v)) ks.push(v);
  const ops = ks.map(x => [x, ccRotulo(x)]).sort((a, b) => (a[0][0] === b[0][0] ? a[1].localeCompare(b[1]) : a[0] < b[0] ? 1 : -1));
  return `<select class="inp wauto" data-ch="ogF" data-k="${k}" aria-label="Centro de custo / obra"><option value="">Todos os centros de custo / obras</option>${ops
    .map(([a, b]) => `<option value="${esc(a)}"${a === v ? ' selected' : ''}>${esc(b)}</option>`)
    .join('')}</select>`;
}
const ccOk = (k, x) => !UI.q[k] || ccChave(x) === UI.q[k];
const mesesDe = L =>
  [...new Set(L.map(l => String(l.dataPag || l.venc || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
const selMes = (k, L) =>
  `<select data-ch="ogF" data-k="${k}"><option value="">Todos os meses</option>${mesesDe(L)
    .map(m => `<option value="${m}"${UI.q[k] === m ? ' selected' : ''}>${esc(mesNome(m))}</option>`)
    .join('')}</select>`;
const pagoDe = l => (aberto(l) ? +l.valorPago || 0 : pagoFinal(l) || +l.valor || 0);
// ----- Compras › Compras e pagamentos (só materiais) -----
function comprasPagHTML() {
  const L0 = LANC().filter(l => l.tipo === 'pagar' && !l.cancelado && fo(l) && catL(l) === 'material' && podeVerL(l)),
    L = L0.filter(l => ccOk('cpCC', l));
  const f = UI.q.cpF || '',
    m = UI.q.cpMes || '',
    q = normTxt(UI.q.cp || '');
  const pagos = L.filter(l => !aberto(l) || +l.valorPago > 0),
    semNF = L.filter(l => !temNF(l)),
    semC = pagos.filter(l => !temComprov(l)),
    ab = L.filter(aberto);
  const F = L.filter(
    l =>
      (!m || String(l.dataPag || l.venc || '').startsWith(m)) &&
      (!q || normTxt(l.descricao + ' ' + (l.fornecedor || '') + ' ' + (l.nf || '') + ' ' + (l.cc || '')).includes(q)) &&
      (f === '' ||
        (f === 'semnf'
          ? !temNF(l)
          : f === 'semcomp'
            ? (!aberto(l) || +l.valorPago > 0) && !temComprov(l)
            : f === 'aberto'
              ? aberto(l)
              : true))
  ).sort(by(l => l.dataPag || l.venc, -1));
  return (
    `<div class="tip"><span>Aqui ficam <b>todas as compras de materiais</b> com o pagamento ligado no Financeiro. Toda compra precisa da <b>nota fiscal</b> e, depois de paga, do <b>comprovante de pagamento</b>: toque em “+ NF” ou “+ Comprov.” para anexar. Um pagamento com vários materiais: toque em <b>“+ Itens”</b> e coloque todos os produtos, como numa nota fiscal. Um pagamento que faz parte de outra compra (mesma nota): abra o pagamento e use <b>“Juntar a outra compra”</b>. Pagamentos de funcionários não aparecem aqui.</span></div>
  <div class="kpis">${kpi('Compras de materiais', brlk(sum(F, l => +l.valor)), F.length + ' pagamentos no filtro')}${kpi('Sem nota fiscal', num(semNF.length), brlk(sum(semNF, l => +l.valor)), semNF.length ? 'r' : '')}${kpi('Pagas sem comprovante', num(semC.length), brlk(sum(semC, pagoDe)), semC.length ? 'y' : '')}${kpi('A pagar', brlk(sum(ab, saldoL)), ab.length + ' em aberto')}</div>
  <div class="row mb12"><input type="search" id="qCp" data-q="cp" placeholder="Buscar fornecedor, material, NF ou obra" value="${esc(UI.q.cp || '')}">
  <select data-ch="ogF" data-k="cpF">${[
    ['', 'Todas'],
    ['semnf', 'Sem nota fiscal'],
    ['semcomp', 'Pagas sem comprovante'],
    ['aberto', 'A pagar']
  ]
    .map(([a, b]) => `<option value="${a}"${f === a ? ' selected' : ''}>${b}</option>`)
    .join('')}</select>${selMes('cpMes', L)}${ccSel('cpCC', L0)}</div>` + tabelaLanc(F, 'cp')
  );
}
// ----- Obra › Compras e gastos -----
OBRA_TABS.gastos = o => {
  const L = LANC().filter(l => l.obraId === o.id && l.tipo === 'pagar' && !l.cancelado && podeVerL(l));
  const c = UI.q.ogCat || '',
    m = UI.q.ogMes || '',
    q = normTxt(UI.q.og || '');
  const B = L.filter(l => !m || String(l.dataPag || l.venc || '').startsWith(m));
  const F = B.filter(
    l => (!c || catL(l) === c) && (!q || normTxt(l.descricao + ' ' + (l.fornecedor || '') + ' ' + (l.nf || '')).includes(q))
  ).sort(by(l => l.dataPag || l.venc, -1));
  const cats = Object.keys(CATS)
    .filter(k => verTudoFin() || k === 'material')
    .map(k => {
      const x = B.filter(l => catL(l) === k);
      return { k, n: x.length, tot: sum(x, l => +l.valor), pago: sum(x, pagoDe), ab: sum(x.filter(aberto), saldoL) };
    })
    .filter(x => x.n || x.k !== 'socios');
  const G = {};
  F.forEach(l => {
    const k =
      normTxt(l.descricao)
        .replace(/[^a-z0-9 ]/g, '')
        .trim() || 'sem descricao';
    const g = (G[k] = G[k] || { nome: l.descricao || '(sem descrição)', n: 0, tot: 0, pago: 0, ab: 0 });
    g.n++;
    g.tot += +l.valor;
    g.pago += pagoDe(l);
    if (aberto(l)) g.ab += saldoL(l);
  });
  const GL = Object.values(G).sort(by(g => -g.tot));
  const N = all('notas')
    .filter(n => n.obraId === o.id && (!m || String(n.data || '').startsWith(m)))
    .sort(by(n => n.data, -1));
  const semNF = F.filter(l => catL(l) === 'material' && !temNF(l)).length,
    semC = F.filter(l => (!aberto(l) || +l.valorPago > 0) && !temComprov(l)).length;
  return (
    `<div class="row mb12">${selMes('ogMes', L)}<input type="search" id="qOg" data-q="og" placeholder="Buscar descrição, fornecedor ou NF" value="${esc(UI.q.og || '')}">${c ? `<button class="btn s sm" data-act="ogCat" data-k="${c}">Ver todas as categorias</button>` : ''}</div>
  <div class="kpis">${kpi('Total gasto (pago)', brlk(sum(F, pagoDe)), m ? esc(mesNome(m)) : 'desde o início')}${kpi('A pagar', brlk(sum(F.filter(aberto), saldoL)), F.filter(aberto).length + ' em aberto', F.some(l => aberto(l) && diff(l.venc) < 0) ? 'r' : '')}${kpi('Compras sem nota fiscal', num(semNF), '', semNF ? 'r' : '')}${kpi('Pagos sem comprovante', num(semC), '', semC ? 'y' : '')}</div>
  <div class="ogcats">${cats.map(x => `<button type="button" class="ogcat${c === x.k ? ' on' : ''}" data-act="ogCat" data-k="${x.k}"><span>${esc(CATS[x.k])}</span><b>${brl(x.tot)}</b><small>${x.n} pagamento(s) · pago ${brlk(x.pago)}${x.ab > 0.005 ? ' · a pagar ' + brlk(x.ab) : ''}</small></button>`).join('')}</div>
  <div class="grid2 mt16"><div class="card"><h2>Por tipo de gasto${c ? ' — ' + esc(CATS[c]) : ''}</h2>${tbl(
    [
      ['Tipo', g => `<b>${esc(g.nome)}</b><br><span class="sm mut">${g.n} pagamento(s)</span>`],
      ['Total', g => brl(g.tot), 'n'],
      ['Pago', g => brl(g.pago), 'n'],
      ['A pagar', g => (g.ab > 0.005 ? `<span class="r">${brl(g.ab)}</span>` : '—'), 'n']
    ],
    GL.slice(0, 15),
    'Nenhum gasto neste filtro.'
  )}${GL.length > 15 ? `<p class="sm mut">e mais ${GL.length - 15} tipos na lista abaixo.</p>` : ''}</div>
  <div class="card"><h2>Notas fiscais de compra da obra (${N.length})</h2>${tbl(
    [
      ['Data', n => fd(n.data)],
      [
        'Fornecedor',
        n =>
          `<a href="#" data-act="notaVer" data-id="${esc(n.id)}"><b>${esc(n.fornecedor || '')}</b></a><br><span class="sm mut">NF ${esc(n.nf || 's/n')} · ${(n.itens || []).length} item(ns)</span>`
      ],
      ['Total', n => brl(n.total), 'n'],
      [
        'Arquivo',
        n =>
          n.arquivo && n.arquivo.id
            ? anexo(n.arquivo)
            : n.arq && n.arq.id
              ? anexo(n.arq)
              : n.xml && n.xml.id
                ? anexo(n.xml)
                : pill('falta', 'r')
      ]
    ],
    N.slice(0, 12),
    'Nenhuma nota fiscal lançada para esta obra.'
  )}${N.length > 12 ? `<p class="sm mut">Mais ${N.length - 12} notas em Compras › Compras lançadas.</p>` : ''}</div></div>
  <h2 style="font-size:18px;margin:18px 0 8px">Todos os pagamentos${c ? ' — ' + esc(CATS[c]) : ''} (${F.length})</h2>` + tabelaLanc(F, 'og')
  );
};
A.ogCat = d => {
  UI.q.ogCat = UI.q.ogCat === d.k ? '' : d.k;
  render();
};
