// ================= EXPORTAÇÃO PARA O CONTADOR =================
// Planilha do mês com TODOS os pagamentos e recebimentos (contas do Financeiro e linhas da relação de pagamentos),
// para o contador lançar na contabilidade (SPED Contábil / ECD). Não muda o SPED Fiscal, que segue só com compras.
// contadorDados(mes, crit, cx): mes 'AAAA-MM'; crit 'pag' (data do pagamento) ou 'venc' (vencimento da conta);
// cx: chave de centro de custo / obra (ccChave) ou '' para todos. Só Financeiro (fin.edit) e Direção (admin).
const podeContador = () => can('fin.edit') || can('admin');
// cada baixa da conta vira uma linha; conta antiga sem a lista de baixas vira uma baixa só
function contadorEventos(l) {
  if (l.cancelado) return [];
  const ps = l.pagamentos || [];
  if (ps.length)
    return ps.map((p, i) => ({
      data: p.data || l.dataPag || l.venc,
      principal: +p.principal || 0,
      final: +p.valorFinal || 0,
      forma: p.forma || l.forma || '',
      fonte: p.fonte || l.fonte || '',
      comprov: p.comprovante && p.comprovante.id ? p.comprovante : null,
      cod: l.id + (ps.length > 1 ? '-' + (i + 1) : '')
    }));
  if (+l.valorPago > 0)
    return [
      {
        data: l.dataPag || l.venc,
        principal: +l.valorPago,
        final: +l.totalPago || +l.valorPago,
        forma: l.forma || '',
        fonte: l.fonte || '',
        comprov: null,
        cod: l.id
      }
    ];
  return [];
}
// CPF ou CNPJ de quem recebeu: o da conta, ou o do cadastro ligado por quemRecebeu
function contadorDoc(l) {
  if (l.cnpj) return l.cnpj;
  if (l.tipo === 'receber') return '';
  const q = quemRecebeu(l),
    p = q && get(q.tipo === 'func' ? 'funcionarios' : 'fornecedores', q.id);
  return (p && (p.cpf || p.cnpj)) || '';
}
function contadorNota(l) {
  const n = l.notaId && get('notas', l.notaId);
  return { nf: l.nf || (n && n.nf) || '', chave: (n && !n.semNota && n.chave) || '', n };
}
const contadorCat = l => (l.tipo === 'receber' ? 'Recebimento' : CATS[catL(l)] || '');
const contadorCC = l => l.cc || (l.obraId ? obraNome(l.obraId) : '');
// arquivos anexados à conta (nota, boleto, outros) e à compra ligada; comprovantes vêm de cada baixa
function contadorArquivosConta(l, n) {
  const a = [];
  const add = (tipo, x) => x && x.id && !a.some(y => y.arq.id === x.id) && a.push({ tipo, arq: x });
  add('Nota fiscal', l.nfArq);
  add('Boleto', l.boleto);
  add('Boleto ou nota', l.arq);
  (l.docs || []).forEach(x => add(x.tipo || 'Documento', x));
  if (n && !n.semNota) {
    add('Nota fiscal', n.arquivo);
    add('Nota fiscal', n.arq);
    add('XML da nota', n.xml);
    add('XML da nota', n.xmlArq);
  }
  return a;
}
const CT_COLS = [
  ['Data do pagamento', 'data', 13],
  ['Vencimento', 'data', 12],
  ['Competência', 'texto', 11],
  ['Descrição', 'texto', 34],
  ['Fornecedor ou quem recebeu', 'texto', 30],
  ['CPF/CNPJ', 'texto', 19],
  ['Categoria', 'texto', 18],
  ['Obra', 'texto', 26],
  ['Centro de custo', 'texto', 24],
  ['Valor da conta', 'moeda', 14],
  ['Valor pago', 'moeda', 14],
  ['Juros/multa (+) ou desconto (−)', 'moeda', 16],
  ['Forma de pagamento', 'texto', 14],
  ['Conta de onde saiu', 'texto', 18],
  ['Parcela', 'texto', 8],
  ['Nº da nota', 'texto', 11],
  ['Chave da NF-e', 'texto', 46],
  ['Tem nota?', 'texto', 9],
  ['Tem comprovante?', 'texto', 11],
  ['Código interno', 'texto', 22]
];
function contadorDados(mes, crit, cx) {
  const r = { pag: [], rec: [], aberto: [], pend: [], anexos: [], totPag: 0, totRec: 0, porCat: {}, porCC: {} };
  const L = LANC().filter(l => !l.cancelado && podeVerL(l) && noEscopo(l.obraId) && (!cx || ccChave(l) === cx));
  const doMes = d => String(d || '').slice(0, 7) === mes;
  for (const l of L) {
    const { nf, chave, n } = contadorNota(l),
      cat = contadorCat(l),
      cc = contadorCC(l),
      doc = contadorDoc(l);
    const evs = contadorEventos(l).filter(e => (crit === 'venc' ? doMes(l.venc) : doMes(e.data)));
    const pagar = l.tipo !== 'receber';
    for (const e of evs) {
      const comprov = !!e.comprov || temComprov(l),
        nota = pagar ? (temNF(l) ? 'Sim' : 'Não') : '';
      (pagar ? r.pag : r.rec).push([
        e.data,
        l.venc,
        String(l.venc || '').slice(0, 7),
        l.descricao || '',
        l.fornecedor || '',
        doc,
        cat,
        obraNome(l.obraId),
        cc,
        r2(+l.valor || 0),
        r2(e.final),
        r2(e.final - e.principal),
        e.forma,
        e.fonte,
        l.parcelas ? l.parcela + '/' + l.parcelas : '',
        nf,
        chave,
        nota,
        comprov ? 'Sim' : 'Não',
        e.cod
      ]);
      if (pagar) {
        r.totPag = r2(r.totPag + e.final);
        r.porCat[cat] = r2((r.porCat[cat] || 0) + e.final);
        if (!comprov) r.pend.push(['Pagamento sem comprovante', e.data, l.descricao || '', l.fornecedor || '', r2(e.final), e.cod]);
      } else r.totRec = r2(r.totRec + e.final);
      const k = cc || 'Sem centro de custo';
      r.porCC[k] = r.porCC[k] || { pago: 0, rec: 0 };
      r.porCC[k][pagar ? 'pago' : 'rec'] = r2(r.porCC[k][pagar ? 'pago' : 'rec'] + e.final);
      if (e.comprov) r.anexos.push({ cod: e.cod, pasta: cat, tipo: 'Comprovante', arq: e.comprov });
    }
    if (evs.length) {
      contadorArquivosConta(l, n).forEach(x => r.anexos.push({ cod: l.id, pasta: cat, tipo: x.tipo, arq: x.arq }));
      if (pagar && catL(l) === 'material' && !temNF(l))
        r.pend.push([
          'Compra de material sem nota fiscal',
          evs[0].data,
          l.descricao || '',
          l.fornecedor || '',
          r2(sum(evs, e => e.final)),
          l.id
        ]);
    }
    if (aberto(l) && doMes(l.venc))
      r.aberto.push([
        pagar ? 'A pagar' : 'A receber',
        l.venc,
        l.descricao || '',
        l.fornecedor || '',
        doc,
        cat,
        obraNome(l.obraId),
        cc,
        r2(+l.valor || 0),
        saldoL(l),
        l.parcelas ? l.parcela + '/' + l.parcelas : '',
        l.id
      ]);
  }
  const ord = (a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[3]).localeCompare(String(b[3]));
  r.pag.sort(ord);
  r.rec.sort(ord);
  r.aberto.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  r.pend.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  return r;
}
function contadorAbas(r, mes, extrasPend) {
  const col = c => ({ t: c[0], tipo: c[1], w: c[2] });
  const resumo = [
    ...Object.entries(r.porCat)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ['Pagamentos por categoria', k, v, null]),
    ...Object.entries(r.porCC)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ['Por obra / centro de custo', k, v.pago || null, v.rec || null]),
    ['Total do mês', 'Total pago', r.totPag, null],
    ['Total do mês', 'Total recebido', null, r.totRec]
  ];
  return [
    { nome: 'Pagamentos', colunas: CT_COLS.map(col), linhas: r.pag },
    { nome: 'Recebimentos', colunas: CT_COLS.map(col), linhas: r.rec },
    {
      nome: 'Em aberto',
      colunas: [
        ['Tipo', 'texto', 11],
        ['Vencimento', 'data', 12],
        ['Descrição', 'texto', 34],
        ['Fornecedor ou quem recebe', 'texto', 30],
        ['CPF/CNPJ', 'texto', 19],
        ['Categoria', 'texto', 18],
        ['Obra', 'texto', 26],
        ['Centro de custo', 'texto', 24],
        ['Valor da conta', 'moeda', 14],
        ['Saldo em aberto', 'moeda', 14],
        ['Parcela', 'texto', 8],
        ['Código interno', 'texto', 22]
      ].map(col),
      linhas: r.aberto
    },
    {
      nome: 'Resumo',
      colunas: [
        ['Grupo', 'texto', 28],
        ['Item', 'texto', 34],
        ['Pago', 'moeda', 16],
        ['Recebido', 'moeda', 16]
      ].map(col),
      linhas: [['Mês', mes.slice(5) + '/' + mes.slice(0, 4), null, null], ...resumo],
      negrito: l => l[0] === 'Total do mês'
    },
    {
      nome: 'Pendências',
      colunas: [
        ['O que falta', 'texto', 34],
        ['Data', 'data', 12],
        ['Descrição', 'texto', 34],
        ['Fornecedor', 'texto', 30],
        ['Valor', 'moeda', 14],
        ['Código interno', 'texto', 22]
      ].map(col),
      linhas: [...r.pend, ...(extrasPend || [])]
    }
  ];
}
// nome de arquivo só com letras, números, espaço, ponto, traço e sublinhado
const nomeArqSeguro = s =>
  String(s || '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
const contadorNomeBase = mes => `Contador ${mes} ${nomeArqSeguro(cfg().fantasia || cfg().empresa || 'ObraGest') || 'ObraGest'}`.trim();
function contadorPrevia() {
  const mes = $('#ctMes') && $('#ctMes').value,
    box = $('#ctPrev');
  if (!box) return;
  if (!/^\d{4}-\d{2}$/.test(mes || '')) {
    box.innerHTML = '<p class="sm mut">Escolha o mês.</p>';
    return;
  }
  const r = contadorDados(mes, $('#ctCrit').value, $('#ctCC').value);
  box.innerHTML = `<div class="kpis mt12">${kpi('Pagamentos', num(r.pag.length), brl(r.totPag))}${kpi('Recebimentos', num(r.rec.length), brl(r.totRec))}${kpi('Em aberto no mês', num(r.aberto.length), 'contas a pagar e a receber')}${kpi('Pendências', num(r.pend.length), 'sem comprovante ou sem nota', r.pend.length ? 'y' : '')}</div>`;
}
A.contadorAbrir = () => {
  if (!podeContador()) return toast('Seu acesso não permite esta ação');
  const mesAnt = addM(today(), -1).slice(0, 7);
  const ccs = [
    ...new Set(
      LANC()
        .filter(l => !l.cancelado && podeVerL(l) && noEscopo(l.obraId))
        .map(ccChave)
    )
  ]
    .map(k => [k, ccRotulo(k)])
    .sort((a, b) => a[1].localeCompare(b[1]));
  modal(
    `<h3>Exportar para o contador</h3><p class="sm mut">Planilha do mês com todos os pagamentos e recebimentos (folha, benefícios, impostos, compras, medições…), para a contabilidade. Abas: Pagamentos, Recebimentos, Em aberto, Resumo e Pendências.</p><div class="frm"><div class="grid"><label class="fld">Mês<input type="month" id="ctMes" value="${mesAnt}"></label><label class="fld">Critério<select id="ctCrit"><option value="pag">Pela data do pagamento</option><option value="venc">Pelo vencimento da conta</option></select></label><label class="fld">Centro de custo / obra<select id="ctCC"><option value="">Todos</option>${ccs.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('')}</select></label><label class="fld chk"><input type="checkbox" id="ctZip"> Incluir notas e comprovantes (arquivo .zip)</label></div></div><div id="ctPrev"></div><p class="sm mt12"><b>Atenção:</b> o arquivo tem dados pessoais (CPF e salários). Envie só ao contador, por um canal seguro.</p><div class="acts"><button class="btn s" data-act="close">Cancelar</button><button class="btn" data-act="contadorGerar">Gerar</button></div>`
  );
  ['#ctMes', '#ctCrit', '#ctCC'].forEach(s => ($(s).onchange = contadorPrevia));
  contadorPrevia();
};
A.contadorGerar = async () => {
  if (!podeContador()) return toast('Seu acesso não permite esta ação');
  const mes = $('#ctMes') && $('#ctMes').value;
  if (!/^\d{4}-\d{2}$/.test(mes || '')) return toast('Escolha o mês');
  const crit = $('#ctCrit').value === 'venc' ? 'venc' : 'pag',
    cx = $('#ctCC').value,
    comZip = $('#ctZip').checked;
  const r = contadorDados(mes, crit, cx);
  if (!r.pag.length && !r.rec.length && !r.aberto.length) return toast('Nada para exportar neste mês');
  const base = contadorNomeBase(mes);
  closeModal();
  if (!comZip) {
    await salvarArquivo(base + '.xlsx', xlsxPlanilha(contadorAbas(r, mes)));
  } else {
    toast('Juntando notas e comprovantes…');
    const arqs = [],
      falhas = [],
      vistos = new Set();
    for (const x of r.anexos) {
      if (vistos.has(x.arq.id)) continue;
      vistos.add(x.arq.id);
      try {
        const resp = await fetch('/_blob/' + encodeURIComponent(x.arq.id));
        if (!resp.ok) throw new Error(String(resp.status));
        const nome = `${nomeArqSeguro(x.cod)} - ${nomeArqSeguro(x.tipo)} - ${nomeArqSeguro(x.arq.nome || 'arquivo') || 'arquivo'}`;
        arqs.push({ nome: `Anexos/${nomeArqSeguro(x.pasta) || 'Outros'}/${nome}`, dados: new Uint8Array(await resp.arrayBuffer()) });
      } catch (e) {
        falhas.push([`Anexo não baixado: ${x.tipo}`, null, x.arq.nome || '', '', null, x.cod]);
      }
    }
    const planilha = new Uint8Array(await xlsxPlanilha(contadorAbas(r, mes, falhas)).arrayBuffer());
    await salvarArquivo(base + '.zip', zipArquivos([{ nome: base + '.xlsx', dados: planilha }, ...arqs]));
  }
  audit('Exportou para o contador', 'config', { nome: 'Exportação para o contador ' + mes }, `${r.pag.length + r.rec.length} linhas`);
};
