// ================= FORNECEDORES =================
const SEGMENTOS = [
  'Madeira',
  'Aço e ferragens',
  'Cimento, areia e agregados',
  'Blocos, tijolos e pré-moldados',
  'Acabamento',
  'Elétrico',
  'Hidráulico',
  'Tintas',
  'Vidros e esquadrias',
  'Coberturas e telhas',
  'Ferramentas e EPI',
  'Locação de máquinas e equipamentos',
  'Combustível',
  'Transporte e frete',
  'Serviços',
  'Escritório e limpeza',
  'Alimentação e hospedagem',
  'Diversos'
];
const DOCS_FORN = [
  'Cartão CNPJ',
  'Contrato social / requerimento de empresário',
  'Comprovante de inscrição estadual',
  'CND Federal (Receita e PGFN)',
  'CND Estadual',
  'CND Municipal',
  'CRF do FGTS',
  'CNDT (débitos trabalhistas)',
  'Alvará de funcionamento',
  'Comprovante de dados bancários'
];
const DOC_VAL = [3, 4, 5, 6, 7, 8];
const FPAG_FORN = ['PIX', 'Boleto', 'DDA', 'Transferência', 'Cartão', 'Dinheiro', 'Cheque'];
const REGIMES = ['Simples Nacional', 'MEI', 'Lucro Presumido', 'Lucro Real', 'Não informado'];
const UFS = [
  '',
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO'
];
const cnpjD = s => String(s || '').replace(/\D/g, '');
const fmtCnpj = s => {
  const d = cnpjD(s);
  return d.length === 14
    ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
    : d.length === 11
      ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
      : String(s || '');
};
function cnpjOk(s) {
  const c = cnpjD(s);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => {
    let t = 0,
      p = n - 7;
    for (let i = 0; i < n; i++) {
      t += +c[i] * p--;
      if (p < 2) p = 9;
    }
    const r = t % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === +c[12] && dv(13) === +c[13];
}
const fornPorCnpj = c => {
  const d = cnpjD(c);
  return d ? all('fornecedores').find(f => cnpjD(f.cnpj) === d) : null;
};
const fornDe = (nome, cnpj) =>
  fornPorCnpj(cnpj) ||
  (nome
    ? all('fornecedores').find(
        f =>
          normTxt(f.nome) === normTxt(nome) ||
          (f.fantasia && normTxt(f.fantasia) === normTxt(nome)) ||
          String(f.aliases || '')
            .split(',')
            .some(a => a.trim() && normTxt(a) === normTxt(nome))
      )
    : null);
function fornDocs(f) {
  const dias = +cfg().diasDocForn || 90,
    docs = f.docs || {};
  const val = DOCS_FORN.filter((t, i) => DOC_VAL.includes(i) && docs[t] && docs[t].validade);
  const venc = val.filter(t => diff(docs[t].validade) < 0),
    vencendo = val.filter(t => diff(docs[t].validade) >= 0 && diff(docs[t].validade) <= 15);
  const faltam = DOCS_FORN.filter(t => !docs[t] || !(docs[t].arquivo || docs[t].validade || docs[t].ok));
  const ult = f.docsAtualizadosEm || '',
    atrasada = !ult || -diff(ult) > dias,
    prox = ult ? addD(ult, dias) : today();
  const lvl = venc.length ? 'r' : atrasada || vencendo.length || faltam.length ? 'y' : 'g';
  const txt = venc.length
    ? `${venc.length} certidão(ões) vencida(s)`
    : !ult
      ? 'nunca atualizada'
      : atrasada
        ? `atualizar (última em ${fd(ult)})`
        : vencendo.length
          ? `${vencendo.length} vencendo em 15 dias`
          : faltam.length
            ? `${faltam.length} documento(s) faltando`
            : `em dia · próxima em ${fd(prox)}`;
  return { venc, vencendo, faltam, ult, prox, atrasada, lvl, txt };
}
const faltaSped = f => {
  if (!f) return ['sem cadastro'];
  const m = [];
  if (cnpjD(f.cnpj).length < 11) m.push('CNPJ');
  if (!/^\d{7}$/.test(String(f.codMun || ''))) m.push('código IBGE do município');
  if (!f.logradouro) m.push('endereço');
  if (!f.uf) m.push('UF');
  if (!f.ie) m.push('inscrição estadual (ou ISENTO)');
  return m;
};
function emitDados(emit) {
  if (!emit) return {};
  const T2 = (el, t) => (el ? el.getElementsByTagName(t)[0] : null),
    g2 = (el, t) => (T2(el, t)?.textContent || '').trim(),
    E = T2(emit, 'enderEmit'),
    crt = g2(emit, 'CRT');
  return {
    fantasia: g2(emit, 'xFant'),
    ie: g2(emit, 'IE'),
    regime: crt === '4' ? 'MEI' : crt === '1' || crt === '2' ? 'Simples Nacional' : '',
    logradouro: g2(E, 'xLgr'),
    numero: g2(E, 'nro'),
    complemento: g2(E, 'xCpl'),
    bairro: g2(E, 'xBairro'),
    codMun: g2(E, 'cMun'),
    cidade: g2(E, 'xMun'),
    uf: g2(E, 'UF'),
    cep: g2(E, 'CEP'),
    telefone: g2(E, 'fone')
  };
}
async function fornUpsert(nome, cnpj, emit) {
  const ex = fornDe(nome, cnpj),
    e = emit || {};
  const dados = {
    nome,
    cnpj: fmtCnpj(cnpj),
    fantasia: e.fantasia,
    ie: e.ie,
    regime: e.regime,
    logradouro: e.logradouro,
    numero: e.numero,
    complemento: e.complemento,
    bairro: e.bairro,
    cidade: e.cidade,
    uf: e.uf,
    cep: e.cep,
    codMun: e.codMun,
    telefone: e.telefone
  };
  // só completa um cadastro que já existe: fornecedor novo é cadastrado de propósito, em Fornecedores ou no quadro da compra
  if (!ex) return;
  const n = clone(ex);
  let mud = 0;
  for (const [k, v] of Object.entries(dados))
    if (v && !n[k]) {
      n[k] = v;
      mud = 1;
    }
  if (mud) await put('fornecedores', n, 'Completou cadastro pela nota fiscal', 1);
}
function fornAviso(r) {
  const f = fornDe(r.fornecedor, r.cnpj);
  if (!f) return r.fornecedor ? ' ATENÇÃO: fornecedor não cadastrado. É obrigatório cadastrar antes de salvar a compra.' : '';
  const s = fornDocs(f);
  return (
    (f.status === 'Bloqueado' ? ' ATENÇÃO: fornecedor BLOQUEADO no cadastro.' : '') +
    (f.fatura === 'Não'
      ? ' Este fornecedor NÃO fatura para a empresa (só à vista).'
      : f.fatura === 'Sim'
        ? ` Fatura para a empresa${f.prazoFat ? ' (' + f.prazoFat + ')' : ''}.`
        : '') +
    (s.venc.length ? ' Documentação do fornecedor vencida.' : '')
  );
}
const FFORN2 = () => [
  ['_a', 'Identificação', 'hr'],
  ['cnpj', 'CNPJ (ou CPF)', 'text', 0, '*'],
  ['nome', 'Razão social', 'text', 0, '*w'],
  ['fantasia', 'Nome fantasia'],
  ['regime', 'Regime tributário', 'sel', REGIMES],
  ['ie', 'Inscrição estadual (ou ISENTO)'],
  ['im', 'Inscrição municipal'],
  ['status', 'Situação', 'sel', ['Ativo', 'Inativo', 'Bloqueado']],
  ['_b', 'Endereço — usado no SPED', 'hr'],
  ['cep', 'CEP'],
  ['logradouro', 'Logradouro (rua, avenida)', 'text', 0, 'w'],
  ['numero', 'Número'],
  ['complemento', 'Complemento'],
  ['bairro', 'Bairro'],
  ['cidade', 'Cidade'],
  ['uf', 'UF', 'sel', UFS],
  ['codMun', 'Código IBGE do município (7 dígitos)'],
  ['_c', 'Contato', 'hr'],
  ['contato', 'Pessoa de contato / vendedor'],
  ['telefone', 'Telefone / WhatsApp'],
  ['email', 'E-mail comercial'],
  ['emailFin', 'E-mail do financeiro / faturamento'],
  ['_d', 'Centro comercial — o que fornece', 'hr'],
  ...SEGMENTOS.map((s, i) => ['seg_' + i, s, 'bool']),
  ['_e', 'Onde atende', 'hr'],
  ['atende', 'Cidades ou regiões que atende (separe com vírgula)', 'text', 0, 'w'],
  ['prazoEntrega', 'Prazo de entrega típico (dias)', 'num'],
  ['entregaObra', 'Entrega na obra', 'bool'],
  ['_f', 'Pagamento e faturamento', 'hr'],
  [
    'fatura',
    'Fatura para a empresa?',
    'sel',
    [
      ['', 'Não informado'],
      ['Sim', 'Sim — vende a prazo (faturado)'],
      ['Não', 'Não — só à vista'],
      ['Em análise', 'Em análise']
    ]
  ],
  ['prazoFat', 'Prazo de faturamento (ex.: 28 dias, 30/60/90)'],
  ['limite', 'Limite de crédito (R$)', 'money'],
  ...FPAG_FORN.map((s, i) => ['fp_' + i, 'Aceita ' + s, 'bool']),
  ['banco', 'Dados bancários / chave PIX', 'text', 0, 'w'],
  ['obs', 'Observações', 'area']
];
function objForn(f) {
  const o = clone(f);
  (f.segmentos || []).forEach(s => {
    const i = SEGMENTOS.indexOf(s);
    if (i >= 0) o['seg_' + i] = true;
  });
  (f.formas || []).forEach(s => {
    const i = FPAG_FORN.indexOf(s);
    if (i >= 0) o['fp_' + i] = true;
  });
  return o;
}
async function salvarForn(o) {
  const d = cnpjD(o.cnpj);
  if (d.length === 14 && !cnpjOk(d)) throw 'CNPJ inválido: confira os números.';
  if (d.length && d.length !== 14 && d.length !== 11) throw 'O CNPJ precisa ter 14 dígitos (ou 11, se for CPF).';
  const dupl = all('fornecedores').find(f => f.id !== o.id && cnpjD(f.cnpj) === d && d);
  if (dupl) throw `Já existe um fornecedor com este CNPJ: ${dupl.nome}.`;
  if (o.codMun && !/^\d{7}$/.test(cnpjD(o.codMun))) throw 'O código IBGE do município tem 7 dígitos.';
  o.cnpj = fmtCnpj(d);
  o.codMun = cnpjD(o.codMun);
  o.segmentos = SEGMENTOS.filter((s, i) => o['seg_' + i]);
  o.formas = FPAG_FORN.filter((s, i) => o['fp_' + i]);
  Object.keys(o)
    .filter(k => /^(seg|fp)_\d+$/.test(k))
    .forEach(k => delete o[k]);
  {
    const old = o.id && get('fornecedores', o.id),
      nb = normTxt(o.banco),
      ob = old ? normTxt(old.banco) : '';
    if (old && ob && nb !== ob) {
      o.bancoHist = [
        ...(old.bancoHist || []),
        { antes: old.banco || '', depois: o.banco || '', em: new Date().toISOString(), por: me.id }
      ].slice(-20);
      o.bancoPend = true;
      o.bancoAltPor = me.id;
      o.bancoAltEm = today();
    }
  }
  // nome mudou: o nome antigo vira apelido, para as compras e pagamentos antigos continuarem ligados a ele
  {
    const old = o.id && get('fornecedores', o.id);
    if (old && old.nome && normTxt(old.nome) !== normTxt(o.nome)) {
      const al = String(o.aliases || old.aliases || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
      if (!al.some(x => normTxt(x) === normTxt(old.nome))) al.push(old.nome);
      o.aliases = al.join(', ');
    }
  }
  o.status = o.status || 'Ativo';
  return put('fornecedores', o);
}
A.fornNovo = d =>
  openForm({
    title: 'Novo fornecedor',
    sub: 'Os dados de endereço, inscrição estadual e código IBGE do município são usados no SPED. Ao lançar uma nota pelo XML, eles são preenchidos sozinhos.',
    fields: FFORN2(),
    obj: { status: 'Ativo', regime: 'Não informado', ...(d && d.pre ? JSON.parse(d.pre) : {}) },
    onSave: salvarForn,
    done: 'Fornecedor cadastrado'
  });
A.fornEdit = d => openForm({ title: 'Editar fornecedor', fields: FFORN2(), obj: objForn(get('fornecedores', d.id)), onSave: salvarForn });
A.fornDocs = d => {
  const f = get('fornecedores', d.id),
    docs = f.docs || {};
  const fields = [];
  DOCS_FORN.forEach((t, i) => {
    fields.push(['_h' + i, t, 'hr']);
    if (DOC_VAL.includes(i)) fields.push(['dv_' + i, 'Validade', 'date']);
    fields.push(['da_' + i, 'Arquivo', 'anexo'], ['dk_' + i, 'Recebido e conferido', 'bool']);
  });
  const obj = {};
  DOCS_FORN.forEach((t, i) => {
    const x = docs[t] || {};
    obj['dv_' + i] = x.validade || '';
    obj['da_' + i] = x.arquivo || null;
    obj['dk_' + i] = !!(x.ok || x.arquivo);
  });
  openForm({
    title: 'Documentação — ' + f.nome,
    sub: `Atualize as certidões e documentos. O sistema volta a pedir a atualização a cada ${cfg().diasDocForn || 90} dias.`,
    fields,
    obj,
    ok: 'Salvar documentação',
    onSave: async r => {
      const n = clone(get('fornecedores', f.id)),
        nd = { ...(n.docs || {}) };
      DOCS_FORN.forEach((t, i) => {
        const val = r['dv_' + i] || '',
          arq = r['da_' + i] || null,
          ok = !!r['dk_' + i];
        if (val || arq || ok) nd[t] = { validade: val, arquivo: arq, ok: ok || !!arq, atualizado: today(), por: me.id };
        else delete nd[t];
      });
      n.docs = nd;
      n.docsAtualizadosEm = today();
      await put('fornecedores', n, 'Atualizou documentação do fornecedor');
    },
    done: 'Documentação salva'
  });
};
function pedidoDocsTexto(f) {
  const s = fornDocs(f),
    docs = f.docs || {};
  const lista = DOCS_FORN.filter(
    (t, i) => !docs[t] || !(docs[t].arquivo || docs[t].ok) || (DOC_VAL.includes(i) && (!docs[t].validade || diff(docs[t].validade) <= 15))
  );
  const emp = cfg().empresa || 'nossa empresa';
  return `Olá${f.contato ? ', ' + f.contato : ''}! Tudo bem?\n\nAqui é do escritório da ${emp}. Estamos atualizando o cadastro de fornecedores e precisamos que nos envie os documentos abaixo:\n\n${(lista.length ? lista : DOCS_FORN.filter((t, i) => DOC_VAL.includes(i))).map(t => '• ' + t).join('\n')}\n\nSe mudou algo nos dados bancários, nas formas de pagamento aceitas ou nas condições de faturamento para a nossa empresa, por favor nos avise também.\n\nObrigado!`;
}
A.fornPedir = d => {
  const f = get('fornecedores', d.id),
    t = pedidoDocsTexto(f),
    em = f.emailFin || f.email || '';
  modal(
    `<h3>Pedir documentos — ${esc(f.nome)}</h3><p class="sm mut">Copie a mensagem e envie por e-mail ou WhatsApp${em ? ' para <b>' + esc(em) + '</b>' : ''}${f.telefone ? ' · ' + esc(f.telefone) : ''}. Quando os documentos chegarem, use “Atualizar documentação”.</p><textarea class="inp" id="pdTxt" style="width:100%;min-height:240px;padding:12px;font-size:15px">${esc(t)}</textarea><div class="acts"><button class="btn s" data-act="close">Fechar</button>${em ? `<a class="btn s" href="mailto:${esc(em)}?subject=${encodeURIComponent('Atualização de cadastro de fornecedor')}&body=${encodeURIComponent(t)}">Abrir no e-mail</a>` : ''}<button class="btn" id="pdCp">Copiar mensagem</button></div>`
  );
  $('#pdCp').onclick = () =>
    navigator.clipboard.writeText($('#pdTxt').value).then(
      async () => {
        toast('Mensagem copiada');
        const n = clone(get('fornecedores', f.id));
        n.docsPedidoEm = today();
        await put('fornecedores', n, 'Pediu documentos ao fornecedor', 1);
      },
      () => toast('Não foi possível copiar: selecione o texto e copie')
    );
};
function comprasForn(f) {
  const d = cnpjD(f.cnpj),
    nm = normTxt(f.nome),
    fa = normTxt(f.fantasia || '');
  const C = all('compras').filter(c => (d && cnpjD(c.cnpj) === d) || normTxt(c.fornecedor) === nm);
  const N = all('notas').filter(n => (d && cnpjD(n.cnpj) === d) || normTxt(n.fornecedor) === nm);
  const P = LANC().filter(
    l =>
      l.tipo === 'pagar' &&
      !l.cancelado &&
      podeVerL(l) &&
      ((q => q && q.tipo === 'forn' && q.id === f.id)(quemRecebeu(l)) ||
        normTxt(l.fornecedor) === nm ||
        (fa && normTxt(l.fornecedor) === fa) ||
        (f.aliases || '').split(',').map(normTxt).filter(Boolean).includes(normTxt(l.fornecedor)))
  );
  return { C, N, P };
}
A.fornVer = d => {
  const f = get('fornecedores', d.id);
  if (!f) return;
  const s = fornDocs(f),
    fs = faltaSped(f),
    { C, N, P } = comprasForn(f),
    ano = addM(today(), -12),
    P12 = P.filter(l => (l.dataPag || l.venc) >= ano),
    docs = f.docs || {};
  modal(`<h3>${esc(f.nome)}</h3><p class="mut">${esc(fmtCnpj(f.cnpj) || 'sem CNPJ')}${f.fantasia ? ' · ' + esc(f.fantasia) : ''} ${pill(f.status || 'Ativo', f.status === 'Bloqueado' ? 'r' : f.status === 'Inativo' ? 'n' : 'g')} ${f.fatura ? pill(f.fatura === 'Sim' ? 'Fatura para a empresa' : f.fatura === 'Não' ? 'Só à vista' : 'Faturamento em análise', f.fatura === 'Sim' ? 'g' : f.fatura === 'Não' ? 'y' : 'n') : ''}</p>
  <div class="kpis" style="margin:12px 0">${kpi('Pago nos últimos 12 meses', brl(sum(P12, pagoFinal)), P12.length + ' pagamentos')}${kpi('Notas lançadas', num(N.length), brlk(sum(N, n => n.total)))}${kpi('Documentação', s.lvl === 'g' ? 'Em dia' : s.venc.length ? 'Vencida' : 'Atualizar', s.txt, s.lvl === 'g' ? '' : s.lvl)}${kpi('SPED', fs.length ? 'Incompleto' : 'Completo', fs.length ? 'falta: ' + fs.join(', ') : 'cadastro pronto', fs.length ? 'y' : '')}</div>
  ${tbl(
    [
      ['Dado', x => esc(x[0])],
      ['', x => x[1]]
    ],
    [
      ['Regime / IE / IM', esc([f.regime, f.ie && 'IE ' + f.ie, f.im && 'IM ' + f.im].filter(Boolean).join(' · ') || '—')],
      [
        'Endereço',
        esc([f.logradouro, f.numero, f.complemento, f.bairro].filter(Boolean).join(', ') || '—') +
          '<br>' +
          esc([f.cidade, f.uf, f.cep && 'CEP ' + f.cep, f.codMun && 'IBGE ' + f.codMun].filter(Boolean).join(' · '))
      ],
      ['Contato', esc([f.contato, f.telefone, f.email, f.emailFin && 'financeiro: ' + f.emailFin].filter(Boolean).join(' · ') || '—')],
      ['Centro comercial', (f.segmentos || []).map(x => pill(x, 'n')).join(' ') || '—'],
      [
        'Onde atende',
        esc(f.atende || '—') +
          (f.prazoEntrega ? ' · entrega em ~' + esc(f.prazoEntrega) + ' dias' : '') +
          (f.entregaObra ? ' · entrega na obra' : '')
      ],
      [
        'Pagamento',
        esc((f.formas || []).join(', ') || '—') +
          (f.prazoFat ? ' · prazo ' + esc(f.prazoFat) : '') +
          (+f.limite ? ' · limite ' + brl(f.limite) : '')
      ],
      ['Dados bancários / PIX', esc(f.banco || '—')],
      ['Observações', esc(f.obs || '—')]
    ]
  )}
  <h3 class="h16">Documentação ${f.docsAtualizadosEm ? '<span class="sm mut">atualizada em ' + fd(f.docsAtualizadosEm) + '</span>' : ''}</h3>${tbl(
    [
      ['Documento', t => esc(t)],
      [
        'Validade',
        t => {
          const x = docs[t];
          return x && x.validade
            ? pill(fd(x.validade) + ' · ' + dl(diff(x.validade)), lvl(diff(x.validade), 15))
            : DOC_VAL.includes(DOCS_FORN.indexOf(t))
              ? '<span class="mut">—</span>'
              : '';
        }
      ],
      [
        'Arquivo',
        t => {
          const x = docs[t];
          return x && x.arquivo ? anexo(x.arquivo) : x && x.ok ? pill('conferido', 'g') : pill('falta', 'y');
        }
      ]
    ],
    DOCS_FORN
  )}
  ${
    N.length
      ? `<h3 class="h16">Últimas notas fiscais</h3>${tbl(
          [
            ['Data', n => fd(n.data)],
            ['NF', n => `<a href="#" data-act="notaVer" data-id="${esc(n.id)}">${esc(n.nf || 's/n')}</a>`],
            ['Itens', n => num((n.itens || []).length), 'n'],
            ['Obra / CC', n => esc(n.obraId ? obraNome(n.obraId) : n.cc || '')],
            ['Total', n => brl(n.total), 'n']
          ],
          N.slice()
            .sort(by(n => n.data, -1))
            .slice(0, 10)
        )}`
      : ''
  }
  ${
    P.length
      ? `<h3 class="h16">Pagamentos (financeiro)</h3>${tbl(
          [
            ['Data', l => fd(l.dataPag || l.venc)],
            ['Descrição', l => `<a href="#" data-act="verLanc" data-id="${esc(l.id)}">${esc(l.descricao)}</a>`],
            ['Centro de custo', l => esc(l.cc || '')],
            ['Valor', l => brl(pagoFinal(l) || l.valor), 'n']
          ],
          P.slice()
            .sort(by(l => l.dataPag || l.venc, -1))
            .slice(0, 12)
        )}${P.length > 12 ? `<p class="sm mut">+ ${P.length - 12} pagamentos anteriores.</p>` : ''}`
      : ''
  }
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('fornecedores', f.id, 'Apagar fornecedor')}${can('forn.edit') ? `<button class="btn s" data-act="fornPedir" data-id="${esc(f.id)}">Pedir documentos</button><button class="btn s" data-act="fornDocs" data-id="${esc(f.id)}">Atualizar documentação</button><button class="btn" data-act="fornEdit" data-id="${esc(f.id)}">Editar cadastro</button>` : ''}</div>`);
  seloBancoFornecedor(f);
};
const RE_NAOFORN =
  /sal[aá]rio|f[eé]rias|rescis|vale.?transp|ticket|ajuda de custo|adiantamento|di[aá]ria|13|d[eé]cimo|hora extra|fgts|inss|irpj|csll|pis|cofins|confins|darf|imposto/i;
function fornListaHTML() {
  const q = (UI.q.forn || '').toLowerCase(),
    fs = UI.q.fornSeg || '',
    ff = UI.q.fornF || '',
    ano = addM(today(), -12);
  const P = LANC().filter(l => l.tipo === 'pagar' && !l.cancelado && podeVerL(l) && (l.dataPag || l.venc) >= ano),
    pagoPor = {};
  P.forEach(l => {
    const k = normTxt(l.fornecedor);
    pagoPor[k] = (pagoPor[k] || 0) + (pagoFinal(l) || 0);
  });
  const L = all('fornecedores')
    .map(f => ({
      f,
      s: fornDocs(f),
      sp: faltaSped(f),
      pago: (pagoPor[normTxt(f.nome)] || 0) + (f.fantasia ? pagoPor[normTxt(f.fantasia)] || 0 : 0)
    }))
    .filter(
      x =>
        (!q ||
          [x.f.nome, x.f.fantasia, x.f.cnpj, cnpjD(x.f.cnpj), x.f.cidade, x.f.uf, x.f.atende, (x.f.segmentos || []).join(' ')]
            .join(' ')
            .toLowerCase()
            .includes(q)) &&
        (!fs || (x.f.segmentos || []).includes(fs)) &&
        (!ff ||
          (ff === 'fatura'
            ? x.f.fatura === 'Sim'
            : ff === 'avista'
              ? x.f.fatura === 'Não'
              : ff === 'docs'
                ? x.s.lvl !== 'g'
                : ff === 'vencida'
                  ? x.s.venc.length
                  : ff === 'sped'
                    ? x.sp.length
                    : ff === 'bloq'
                      ? x.f.status === 'Bloqueado'
                      : ff === 'inativo'
                        ? x.f.status === 'Inativo'
                        : true))
    )
    .sort((a, b) => b.pago - a.pago || normTxt(a.f.nome).localeCompare(normTxt(b.f.nome)));
  return (
    `<div class="row mb12"><input type="search" id="qForn" data-q="forn" placeholder="Nome, CNPJ, cidade ou região atendida" value="${esc(UI.q.forn || '')}"><select class="inp wauto" data-ch="fornFlt" data-k="fornSeg"><option value="">Todos os centros comerciais</option>${SEGMENTOS.map(s => `<option${s === fs ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select><select class="inp wauto" data-ch="fornFlt" data-k="fornF">${[
      ['', 'Todos'],
      ['fatura', 'Faturam para a empresa'],
      ['avista', 'Só à vista'],
      ['docs', 'Documentação a atualizar'],
      ['vencida', 'Certidão vencida'],
      ['sped', 'Cadastro incompleto para o SPED'],
      ['bloq', 'Bloqueados'],
      ['inativo', 'Inativos']
    ]
      .map(([a, c]) => `<option value="${a}"${a === ff ? ' selected' : ''}>${c}</option>`)
      .join('')}</select>${can('forn.edit') ? '<button class="btn" data-act="fornNovo">Novo fornecedor</button>' : ''}</div>` +
    tbl(
      [
        [
          'Fornecedor',
          x =>
            `<a href="#" data-act="fornVer" data-id="${esc(x.f.id)}"><b>${esc(x.f.nome)}</b></a>${x.f.fantasia ? '<br><span class="sm">' + esc(x.f.fantasia) + '</span>' : ''}<br><span class="sm mut">${esc(fmtCnpj(x.f.cnpj) || 'sem CNPJ')}</span>${x.f.status && x.f.status !== 'Ativo' ? ' ' + pill(x.f.status, x.f.status === 'Bloqueado' ? 'r' : 'n') : ''}`
        ],
        [
          'Centro comercial',
          x =>
            (x.f.segmentos || [])
              .slice(0, 3)
              .map(s => pill(s, 'n'))
              .join(' ') + ((x.f.segmentos || []).length > 3 ? ` <span class="sm mut">+${x.f.segmentos.length - 3}</span>` : '') ||
            '<span class="mut">—</span>'
        ],
        [
          'Local / atende',
          x =>
            esc([x.f.cidade, x.f.uf].filter(Boolean).join('/') || '—') +
            (x.f.atende ? '<br><span class="sm mut">atende: ' + esc(String(x.f.atende).slice(0, 60)) + '</span>' : '')
        ],
        [
          'Fatura?',
          x =>
            x.f.fatura === 'Sim'
              ? pill('Sim' + (x.f.prazoFat ? ' · ' + x.f.prazoFat : ''), 'g')
              : x.f.fatura === 'Não'
                ? pill('Só à vista', 'y')
                : x.f.fatura
                  ? pill(x.f.fatura, 'n')
                  : '<span class="mut">—</span>'
        ],
        ['Pagamento', x => `<span class="sm">${esc((x.f.formas || []).join(', ') || '—')}</span>`],
        ['Documentação', x => pill(x.s.txt, x.s.lvl)],
        ['SPED', x => (x.sp.length ? pill('falta ' + x.sp.length, 'y') : pill('ok', 'g'))],
        ['Pago 12 meses', x => (x.pago ? brl(x.pago) : '—'), 'n']
      ],
      L,
      all('fornecedores').length
        ? 'Nenhum fornecedor com esses filtros.'
        : 'Nenhum fornecedor cadastrado. Cadastre aqui ou veja a aba “Encontrados nos pagamentos”.'
    )
  );
}
A.fornFlt = (d, t) => {
  UI.q[d.k] = t.value;
  render();
};
function fornDocsHTML() {
  const L = all('fornecedores')
    .filter(f => (f.status || 'Ativo') === 'Ativo')
    .map(f => ({ f, s: fornDocs(f) }))
    .filter(x => x.s.lvl !== 'g')
    .sort(by(x => (x.s.venc.length ? '0' : x.s.atrasada ? '1' : '2') + normTxt(x.f.nome)));
  return (
    `<div class="tip"><span>A cada <b>${cfg().diasDocForn || 90} dias</b> o sistema pede ao escritório que atualize a documentação de cada fornecedor ativo (prazo ajustável em Configurações). Use “Pedir documentos” para gerar a mensagem pronta para o fornecedor.</span></div>` +
    tbl(
      [
        [
          'Fornecedor',
          x =>
            `<a href="#" data-act="fornVer" data-id="${esc(x.f.id)}"><b>${esc(x.f.nome)}</b></a><br><span class="sm mut">${esc(fmtCnpj(x.f.cnpj))}</span>`
        ],
        ['Situação', x => pill(x.s.txt, x.s.lvl)],
        ['Vencidas / vencendo', x => `<span class="sm">${esc([...x.s.venc, ...x.s.vencendo].join(', ') || '—')}</span>`],
        ['Faltando', x => `<span class="sm">${x.s.faltam.length} de ${DOCS_FORN.length}</span>`],
        ['Último pedido', x => (x.f.docsPedidoEm ? fd(x.f.docsPedidoEm) : '—')],
        [
          '',
          x =>
            can('forn.edit')
              ? `<button class="btn s sm" data-act="fornPedir" data-id="${esc(x.f.id)}">Pedir documentos</button> <button class="btn sm" data-act="fornDocs" data-id="${esc(x.f.id)}">Atualizar</button>`
              : ''
        ]
      ],
      L,
      'Toda a documentação dos fornecedores ativos está em dia.'
    )
  );
}
function fornSugHTML() {
  const cad = new Set();
  all('fornecedores').forEach(f => {
    cad.add(normTxt(f.nome));
    if (f.fantasia) cad.add(normTxt(f.fantasia));
    String(f.aliases || '')
      .split(',')
      .map(normTxt)
      .filter(Boolean)
      .forEach(x => cad.add(x));
  });
  const pess = new Set();
  all('funcionarios').forEach(f => nomesFunc(f).forEach(n => pess.add(n)));
  const ign = new Set(cfg().ignorarForn || []),
    ano = addM(today(), -12),
    g = {};
  LANC()
    .filter(
      l =>
        l.tipo === 'pagar' &&
        !l.cancelado &&
        l.fornecedor &&
        (l.dataPag || l.venc) >= ano &&
        !RE_NAOFORN.test(l.descricao || '') &&
        podeVerL(l)
    )
    .forEach(l => {
      const k = normTxt(l.fornecedor);
      if (!k || cad.has(k) || pess.has(k) || ign.has(k) || quemRecebeu(l)) return;
      const x = (g[k] = g[k] || { nome: l.fornecedor.trim(), n: 0, tot: 0, ult: '', desc: {}, doc: '' });
      x.n++;
      x.tot += pagoFinal(l) || +l.valor || 0;
      const dt = l.dataPag || l.venc;
      if (dt > x.ult) x.ult = dt;
      const t = String(l.descricao || '')
        .toUpperCase()
        .trim();
      x.desc[t] = (x.desc[t] || 0) + 1;
      const db = cnpjD(l.dadosBanc);
      if (db.length === 14) x.doc = db;
    });
  const L = Object.entries(g)
    .map(([k, x]) => ({ k, ...x }))
    .filter(x => x.tot >= 500)
    .sort((a, b) => b.tot - a.tot)
    .slice(0, 150);
  return (
    `<p class="sm mut">Quem recebeu pagamentos de compra nos últimos 12 meses (Relação de pagamentos e lançamentos) e ainda não tem cadastro. Salários, impostos e benefícios ficam de fora. Cadastre os principais para completar documentação e dados do SPED.</p>` +
    tbl(
      [
        [
          'Nome nos pagamentos',
          x =>
            `<b>${esc(x.nome)}</b>${x.doc ? '<br><span class="sm mut">CNPJ nos dados bancários: ' + esc(fmtCnpj(x.doc)) + '</span>' : ''}`
        ],
        ['Pago em 12 meses', x => brl(x.tot) + '<br><span class="sm mut">' + x.n + ' pagamentos</span>', 'n'],
        [
          'O que comprou',
          x =>
            `<span class="sm">${Object.entries(x.desc)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([t]) => esc(t))
              .join(', ')}</span>`
        ],
        ['Último', x => fd(x.ult)],
        [
          '',
          x =>
            can('forn.edit')
              ? `<button class="btn sm" data-act="fornSugCad" data-k="${esc(x.k)}">Cadastrar</button> <button class="btn s sm" data-act="fornSugIgn" data-k="${esc(x.k)}">Ignorar</button>`
              : ''
        ]
      ],
      L,
      'Nenhum fornecedor novo encontrado nos pagamentos.'
    )
  );
}
A.fornSugCad = d => {
  const ls = LANC().filter(l => normTxt(l.fornecedor) === d.k);
  const u = ls[0] || {},
    doc = ls.map(l => cnpjD(l.dadosBanc)).find(x => x.length === 14) || '',
    pix = (ls.find(l => l.dadosBanc && l.dadosBanc !== '*') || {}).dadosBanc || '',
    fp = [...new Set(ls.map(l => l.forma).filter(Boolean))];
  A.fornNovo({
    pre: JSON.stringify({
      nome: String(u.fornecedor || '').trim(),
      cnpj: doc ? fmtCnpj(doc) : '',
      banco: pix,
      aliases: String(u.fornecedor || '').trim(),
      ...Object.fromEntries(FPAG_FORN.map((s, i) => ['fp_' + i, fp.some(x => normTxt(x) === normTxt(s))]))
    })
  });
};
A.fornSugIgn = async d => {
  const c = clone(D.config.geral || {});
  c.id = 'geral';
  c.ignorarForn = [...new Set([...(c.ignorarForn || []), d.k])];
  await put('config', c, 'Ignorou sugestão de fornecedor', 1);
  toast('Não será mais sugerido');
};
VIEWS.fornecedores = () => {
  if (!can('v:forn')) return noAccess();
  const F = all('fornecedores'),
    at = F.filter(f => (f.status || 'Ativo') === 'Ativo'),
    st = at.map(fornDocs),
    T = tabs('fornecedores', [
      ['lista', 'Fornecedores'],
      ['docs', 'Documentação'],
      ['sug', 'Encontrados nos pagamentos']
    ]);
  return (
    head(
      'Fornecedores',
      `${at.length} ativos · ${at.filter(f => f.fatura === 'Sim').length} faturam para a empresa`,
      can('forn.edit') ? '<button class="btn" data-act="fornNovo">Novo fornecedor</button>' : ''
    ) +
    `<div class="kpis">${kpi('Fornecedores ativos', num(at.length), F.length - at.length ? F.length - at.length + ' inativos ou bloqueados' : '')}${kpi('Certidão vencida', num(st.filter(s => s.venc.length).length), '', st.some(s => s.venc.length) ? 'r' : '')}${kpi('Documentação a atualizar', num(st.filter(s => s.lvl !== 'g').length), 'a cada ' + (cfg().diasDocForn || 90) + ' dias', st.some(s => s.lvl !== 'g') ? 'y' : '')}${kpi('Cadastro incompleto p/ SPED', num(at.filter(f => faltaSped(f).length).length), 'endereço, IE ou código IBGE', at.some(f => faltaSped(f).length) ? 'y' : '')}</div>` +
    T.html +
    (T.cur === 'docs' ? fornDocsHTML() : T.cur === 'sug' ? fornSugHTML() : fornListaHTML())
  );
};

// ----- compra só de fornecedor cadastrado -----
// o fornecedor precisa existir em Fornecedores (pelo CNPJ ou, sem CNPJ, pelo nome); nenhuma compra cadastra fornecedor sozinha
// (pelo nome só vale se o cadastro ainda não tem CNPJ: o CNPJ da nota completa o cadastro)
function fornCadastrado(nome, cnpj) {
  const pc = soDig(cnpj) && fornPorCnpj(cnpj);
  if (pc) return pc;
  const pn = nome ? fornDe(nome, '') : null;
  return pn && (!soDig(cnpj) || !soDig(pn.cnpj)) ? pn : null;
}
const msgFornFalta = (nome, cnpj) =>
  `O fornecedor ${nome || ''}${soDig(cnpj) ? ' (CNPJ ' + fmtCnpj(cnpj) + ')' : ''} não está cadastrado. É obrigatório cadastrar o fornecedor antes de registrar a compra` +
  (can('forn.edit')
    ? ': use “Cadastrar fornecedor” logo abaixo dos dados dele.'
    : ': peça ao Compras, ao Financeiro ou à Direção para cadastrar em Fornecedores.');
// dados da nota (XML) já arrumados para o cadastro do fornecedor
const fornPre = n =>
  JSON.stringify({
    nome: n.fornecedor || '',
    cnpj: fmtCnpj(n.cnpj || ''),
    ie: n.ie || '',
    uf: n.uf || '',
    ...Object.fromEntries(
      Object.entries(n.emit || {}).filter(
        ([k, v]) => v && ['fantasia', 'logradouro', 'numero', 'bairro', 'cidade', 'cep', 'codMun', 'telefone', 'regime'].includes(k)
      )
    )
  });
