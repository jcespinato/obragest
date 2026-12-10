// ================= ADMINISTRAÇÃO DE FUNCIONÁRIOS =================
const CONTRATOS = ['CLT', 'CLT — obra certa', 'Diarista', 'Autônomo / PJ', 'Temporário', 'Estágio', 'Aprendiz'];
const EXPER = [
  ['', 'Sem contrato de experiência'],
  ['45+45', 'Experiência 45 + 45 dias'],
  ['30+60', 'Experiência 30 + 60 dias'],
  ['90', 'Experiência 90 dias']
];
const canSal = () => can('pessoal.sal');
const FPESS = [
  ['nome', 'Nome completo', 'text', 0, '*w'],
  ['cpf', 'CPF'],
  ['rg', 'RG'],
  ['nascimento', 'Data de nascimento', 'date'],
  ['telefone', 'Telefone'],
  ['email', 'E-mail'],
  ['endereco', 'Endereço', 'text', 0, 'w'],
  ['_c', 'Contrato', 'hr'],
  ['funcao', 'Função / cargo', 'sel', 'funcao', 'b'],
  ['obraId', 'Obra atual', 'sel', 'obra', 'b'],
  ['tipoContrato', 'Tipo de contrato', 'sel', CONTRATOS],
  ['experiencia', 'Experiência', 'sel', EXPER],
  ['admissao', 'Data de admissão', 'date', 0, '*'],
  ['admEstimada', 'Data de admissão ainda não confirmada (não calcula férias)', 'bool', 0, 'w'],
  ['jornada', 'Jornada (ex.: 44 h semanais)'],
  ['status', 'Situação', 'sel', ['Ativo', 'Férias', 'Afastado', 'Desligado']],
  [
    'risco',
    'Risco da função (ASO)',
    'sel',
    [
      ['normal', 'Normal — ASO anual'],
      ['insalubre', 'Insalubre — ASO semestral']
    ]
  ],
  ['_r', 'Remuneração e benefícios (mensal)', 'hr'],
  ['salario', 'Salário base (R$)', 'money'],
  [
    'tipoSalario',
    'Salário é',
    'sel',
    [
      ['mensal', 'Mensal'],
      ['diaria', 'Por dia (diária)'],
      ['hora', 'Por hora']
    ]
  ],
  ['vt', 'Vale-transporte (R$/mês)', 'money'],
  ['alimentacao', 'Ticket / alimentação (R$/mês)', 'money'],
  ['ajudaCusto', 'Ajuda de custo (R$/mês)', 'money'],
  ['outrosBenef', 'Outros benefícios (R$/mês)', 'money'],
  ['alojamento', 'Alojamento / aluguel (R$/mês)', 'money'],
  ['_b', 'Pagamento', 'hr'],
  ['pix', 'Chave PIX / dados bancários (se tiver mais de uma chave, separe com vírgula)', 'text', 0, 'w'],
  ['aliases', 'Nome como aparece na planilha de pagamentos (separe com vírgula)', 'text', 0, 'w'],
  ['obsAdm', 'Observações', 'area']
];
const SALK = ['salario', 'tipoSalario', 'vt', 'alimentacao', 'ajudaCusto', 'outrosBenef', 'alojamento', 'pix'];
const fPess = () => FPESS.filter(f => canSal() || (!SALK.includes(f[0]) && f[0] !== '_r' && f[0] !== '_b'));
const mensalSal = f => {
  const s = +f.salario || 0;
  return f.tipoSalario === 'diaria' ? s * 22 : f.tipoSalario === 'hora' ? s * 220 : s;
};
const benef = f => (+f.vt || 0) + (+f.alimentacao || 0) + (+f.ajudaCusto || 0) + (+f.outrosBenef || 0) + (+f.alojamento || 0);
const custoMes = f => {
  const s = mensalSal(f);
  return s * (1 + (+cfg().encargos || 0) / 100) + benef(f);
};
const ehCLT = f => /^CLT/.test(f.tipoContrato || 'CLT');
// nomes de UM funcionário como podem aparecer na planilha de pagamentos (sem argumento: todos os funcionários)
function nomesFunc(f) {
  if (!f) return nomesTodosFunc();
  const n = normTxt(f.nome),
    t = n.split(' ').filter(Boolean),
    s = new Set([n]);
  // "primeiro + último nome" só vale se nenhum outro funcionário tiver o mesmo nome curto
  if (t.length > 1) {
    const curto = t[0] + ' ' + t[t.length - 1];
    const repetido = all('funcionarios').some(x => {
      if (x.id === f.id) return false;
      const u = normTxt(x.nome).split(' ').filter(Boolean);
      return u.join(' ') === curto || (u.length > 1 && u[0] + ' ' + u[u.length - 1] === curto);
    });
    if (!repetido) s.add(curto);
  }
  String(f.aliases || '')
    .split(',')
    .map(normTxt)
    .filter(Boolean)
    .forEach(x => s.add(x));
  return s;
}
// pagamentos do funcionário: primeiro pela chave PIX, depois pelo nome (quemRecebeu, em 21c-pix.js)
function pagosFunc(f) {
  return LANC()
    .filter(l => {
      if (l.tipo !== 'pagar' || l.cancelado) return false;
      const q = quemRecebeu(l);
      return q && q.tipo === 'func' && q.id === f.id;
    })
    .sort(by(l => l.dataPag || l.venc, -1));
}
function situacao(f) {
  if (f.status === 'Desligado') return ['Desligado', 'n'];
  const t = today();
  if (all('ferias').some(x => x.funcId === f.id && x.inicio <= t && addD(x.inicio, (+x.dias || 0) - 1) >= t)) return ['Em férias', ''];
  if (
    f.status === 'Afastado' ||
    all('ocorrencias').some(o => o.funcId === f.id && o.tipo === 'Afastamento' && o.data <= t && (!o.fim || o.fim >= t))
  )
    return ['Afastado', 'y'];
  if (f.status === 'Férias') return ['Em férias', ''];
  return ['Ativo', 'g'];
}
function experInfo(f) {
  if (!f.experiencia || !f.admissao) return null;
  const [a, b] = f.experiencia === '90' ? [90, 0] : f.experiencia.split('+').map(Number);
  const v1 = addD(f.admissao, a - 1),
    v2 = b ? addD(f.admissao, a + b - 1) : null,
    fim = v2 || v1;
  if (diff(fim) < 0 || f.status === 'Desligado') return null;
  const prox = diff(v1) >= 0 ? v1 : v2;
  return { v1, v2, prox, d: diff(prox), etapa: diff(v1) >= 0 ? (b ? '1º período' : 'fim') : 'prorrogação' };
}
function feriasInfo(f) {
  if (!f.admissao || !ehCLT(f) || f.status === 'Desligado') return null;
  if (f.admEstimada) return { per: [], pend: [], p: null, atual: null, st: ['Confirmar admissão', 'n'], d: null };
  const fs = all('ferias').filter(x => x.funcId === f.id),
    per = [];
  for (let k = 0; k < 40; k++) {
    const ini = addM(f.admissao, 12 * k),
      fim = addD(addM(f.admissao, 12 * (k + 1)), -1);
    if (ini > today()) break;
    // períodos anteriores a feriasQuitadasAte foram informados como já concedidos (importação da planilha)
    const usado =
      f.feriasQuitadasAte && ini < f.feriasQuitadasAte
        ? 30
        : sum(
            fs.filter(x => x.periodo === ini),
            x => (+x.dias || 0) + (+x.abono || 0)
          );
    per.push({
      ini,
      fim,
      limite: addD(addM(f.admissao, 12 * (k + 2)), -1),
      completo: fim < today(),
      usado,
      saldo: Math.max(0, 30 - usado)
    });
  }
  const pend = per.filter(p => p.completo && p.saldo > 0);
  const atual = per.find(p => !p.completo);
  const p = pend[0];
  let st = ['Adquirindo', 'n'],
    d = null;
  if (p) {
    d = diff(p.limite);
    st = d < 0 ? ['Vencida (pagar em dobro)', 'r'] : d <= 60 ? ['Vence em ' + d + ' d', 'y'] : ['A programar', 'g'];
  }
  return { per, pend, p, atual, st, d };
}
async function regMov(f, tipo, desc, extra) {
  await put('rhmovs', { funcId: f.id, obraId: f.obraId || '', tipo, desc, data: (extra && extra.data) || today(), ...(extra || {}) }, 0, 1);
}

// ----- salvar com histórico automático de movimentações -----
async function salvarPess(o) {
  const old = get('funcionarios', o.id);
  if (old && o.obraId !== old.obraId && o.obraId && cfg().bloqueioASO) {
    const k = conf(old);
    if (!k.aso || k.asoD < 0) throw 'Transferência bloqueada: ASO vencido ou ausente (bloqueio configurável).';
  }
  if (o.obraId && (!old || old.obraId !== o.obraId)) o.hist = [...(old?.hist || []), { obraId: o.obraId, desde: today() }];
  if (!old && o.tipoContrato == null) o.tipoContrato = 'CLT';
  await put('funcionarios', o, old ? 'Atualizou cadastro' : 'Admitiu funcionário');
  if (!old)
    await regMov(
      o,
      'Admissão',
      [o.funcao, o.obraId ? obraNome(o.obraId) : '', canSal() && o.salario ? brl(o.salario) : ''].filter(Boolean).join(' · ') || '—',
      { data: o.admissao }
    );
  else {
    if (old.obraId !== o.obraId) await regMov(o, 'Transferência', `${obraNome(old.obraId)} → ${obraNome(o.obraId)}`);
    if (old.funcao !== o.funcao) await regMov(o, 'Mudança de função', `${old.funcao || '—'} → ${o.funcao || '—'}`);
    if (canSal() && +old.salario !== +o.salario && (old.salario || o.salario))
      await regMov(
        o,
        old.salario ? 'Alteração salarial' : 'Salário definido',
        `${old.salario ? brl(old.salario) + ' → ' : ''}${brl(o.salario)}${old.salario ? ' (' + (o.salario >= old.salario ? '+' : '') + num(pct(o.salario - old.salario, old.salario), 1) + '%)' : ''}`,
        { de: +old.salario || 0, para: +o.salario || 0 }
      );
  }
}
A.pessNovo = d =>
  openForm({
    title: 'Admitir funcionário',
    sub: 'Depois de salvar, registre ASO admissional, EPI e treinamentos na aba RH.',
    fields: fPess(),
    obj: {
      status: 'Ativo',
      tipoContrato: 'CLT',
      experiencia: '45+45',
      admissao: today(),
      funcao: '',
      risco: 'normal',
      tipoSalario: 'mensal',
      obraId: UI.obra,
      ...(d && d.pre ? JSON.parse(d.pre) : {})
    },
    onSave: salvarPess,
    done: 'Funcionário admitido'
  });
A.pessEdit = d => openForm({ title: 'Editar funcionário', fields: fPess(), obj: get('funcionarios', d.id), onSave: salvarPess });

// ----- ficha -----
A.pessFicha = d => {
  const f = get('funcionarios', d.id);
  if (!f) return;
  const [st, sl] = situacao(f),
    fe = feriasInfo(f),
    ex = experInfo(f),
    k = conf(f),
    ps = canSal() ? pagosFunc(f) : [],
    mv = all('rhmovs')
      .filter(m => m.funcId === f.id)
      .sort(by(m => m.data + (m.criado || ''), -1)),
    ats = all('ativos').filter(a => a.respId === f.id),
    dc = f.docs || [];
  const ano = ps.filter(l => (l.dataPag || l.venc) >= addM(today(), -12));
  const grp = {};
  ano.forEach(l => {
    const t =
      String(l.descricao || '')
        .toUpperCase()
        .replace(/\s*\(.*$/, '')
        .trim() || '—';
    grp[t] = (grp[t] || 0) + pagoFinal(l);
  });
  const tempo = f.admissao
    ? (() => {
        const m = Math.floor((pd(f.desligamento?.data || today()) - pd(f.admissao)) / (864e5 * 30.44));
        return m >= 12 ? Math.floor(m / 12) + ' ano' + (m >= 24 ? 's' : '') + (m % 12 ? ' e ' + (m % 12) + ' m' : '') : m + ' meses';
      })()
    : '—';
  modal(`<h3>${esc(f.nome)}</h3><p class="mut">${esc([f.funcao, obraNome(f.obraId), f.tipoContrato || 'CLT'].filter(Boolean).join(' · '))} · admitido em ${fd(f.admissao)} (${tempo}) ${pill(st, sl)}</p>
  <div class="kpis" style="margin:12px 0">${canSal() ? kpi('Salário', brl(f.salario) + (f.tipoSalario === 'diaria' ? '/dia' : f.tipoSalario === 'hora' ? '/h' : ''), 'benefícios ' + brl(benef(f)) + '/mês') + kpi('Pago nos últimos 12 meses', brl(sum(ano, pagoFinal)), ano.length + ' pagamentos') : ''}${kpi('Férias', fe ? (fe.p ? fe.p.saldo + ' dias' : '—') : '—', fe ? fe.st[0] : 'não se aplica', fe ? fe.st[1] : '')}${kpi('Canteiro', k.liberado ? 'Liberado' : 'Bloqueado', k.mot.slice(0, 2).join(' · '), k.liberado ? '' : 'r')}</div>
  ${ex ? `<p class="sm"><b>Contrato de experiência:</b> 1º vencimento ${fd(ex.v1)}${ex.v2 ? ' · 2º vencimento ' + fd(ex.v2) : ''} ${pill(ex.d + ' dias para decidir', ex.d <= 7 ? 'y' : 'n')}</p>` : ''}
  ${ats.length ? `<p class="sm r"><b>Ferramentas em posse:</b> ${ats.map(a => esc(a.codigo + ' ' + a.nome)).join(', ')}</p>` : ''}
  ${tbl(
    [
      ['Dado', r => esc(r[0])],
      ['', r => r[1]]
    ],
    [
      ['CPF / RG', esc(f.cpf || '—') + ' · ' + esc(f.rg || '—')],
      ['Nascimento', fd(f.nascimento)],
      ['Contato', esc([f.telefone, f.email].filter(Boolean).join(' · ') || '—')],
      ['Endereço', esc(f.endereco || '—')],
      ['Jornada', esc(f.jornada || '—')],
      ...(canSal()
        ? [
            ['Dados bancários / PIX', esc(f.pix || '—')],
            ['Chaves PIX que ligam os pagamentos', esc(chavesDoFunc(f).map(fmtChave).join(', ') || '—')],
            ['Nome na planilha de pagamentos', esc([...nomesFunc(f)].join(', '))]
          ]
        : []),
      ['Histórico de obras', (f.hist || []).map(h => esc(obraNome(h.obraId)) + ' (' + fd(h.desde) + ')').join(' → ') || '—'],
      ...(f.desligamento
        ? [
            [
              'Desligamento',
              `${fd(f.desligamento.data)} · ${esc(f.desligamento.tipo)} · aviso ${esc(f.desligamento.aviso || '—')} · ${esc(f.desligamento.motivo || '')}`
            ]
          ]
        : [])
    ]
  )}
  ${
    fe && fe.per.length
      ? `<h3 class="h16">Férias por período aquisitivo</h3>${tbl(
          [
            ['Período', p => fd(p.ini) + ' → ' + fd(p.fim)],
            ['Gozadas / vendidas', p => num(p.usado) + ' d', 'n'],
            ['Saldo', p => (p.completo ? num(p.saldo) + ' d' : 'adquirindo'), 'n'],
            [
              'Conceder até',
              p =>
                p.completo && p.saldo > 0
                  ? fd(p.limite) + ' ' + pill(dl(diff(p.limite)), lvl(diff(p.limite), 60))
                  : p.completo
                    ? pill('quitado', 'g')
                    : '—'
            ]
          ],
          fe.per.slice().reverse()
        )}`
      : ''
  }
  ${
    canSal() && ps.length
      ? `<h3 class="h16">Pagamentos recebidos (financeiro)</h3><div class="tip mt10"><span><b>Atenção:</b> os pagamentos são ligados a este funcionário pela chave PIX que foi paga. Quando a planilha do Financeiro não tem chave PIX, a ligação é pelo nome, e aí pode faltar ou aparecer pagamento errado. Confira a coluna “Ligado por”: “só o primeiro nome” é o caso mais arriscado. Para corrigir, cadastre a chave PIX em Editar ou use “Ligar chaves PIX” na lista de funcionários.</span></div><p class="sm mut">Últimos 12 meses por tipo: ${
          Object.entries(grp)
            .sort((a, b) => b[1] - a[1])
            .map(([t, v]) => esc(t) + ' ' + brl(v))
            .join(' · ') || '—'
        }</p>${tbl(
          [
            ['Data', l => fd(l.dataPag || l.venc)],
            [
              'Descrição',
              l =>
                `<a href="#" data-act="verLanc" data-id="${esc(l.id)}">${esc(l.descricao)}</a><br><span class="sm mut">${esc(l.fornecedor || '')}</span>`
            ],
            [
              'Ligado por',
              l =>
                (q => (q ? pill(POR_TXT[q.por] || q.por, q.por === 'pix' ? 'g' : q.por === 'primeiro nome' ? 'y' : 'n') : ''))(
                  quemRecebeu(l)
                )
            ],
            ['Centro de custo', l => esc(l.cc || '')],
            ['Valor', l => brl(pagoFinal(l) || l.valor), 'n'],
            ['Status', l => pill(stPlan(l), stPlan(l) === 'PAGO' ? 'g' : 'y')]
          ],
          ps.slice(0, 24)
        )}${ps.length > 24 ? `<p class="sm mut">+ ${ps.length - 24} pagamentos anteriores.</p>` : ''}`
      : ''
  }
  ${
    mv.length
      ? `<h3 class="h16">Movimentações</h3>${tbl(
          [
            ['Data', m => fd(m.data)],
            ['Tipo', m => esc(m.tipo)],
            ['Detalhe', m => (canSal() || !/Sal[aá]ri/.test(m.tipo) ? esc(m.desc) : '—')]
          ],
          mv
        )}`
      : ''
  }
  ${dc.length ? `<h3 class="h16">Documentos</h3><div class="row">${dc.map(x => `<span class="pill n">${esc(x.tipo)}</span> ${anexo(x)}`).join(' &nbsp; ')}</div>` : ''}
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('funcionarios', f.id, 'Apagar funcionário')}${can('pessoal.edit') ? `${f.status !== 'Desligado' ? `<button class="btn d" data-act="pessDeslig" data-id="${esc(f.id)}">Desligar</button>` : ''}${assets ? `<button class="btn s" data-act="pessDoc" data-id="${esc(f.id)}">Anexar documento</button>` : ''}${fe && f.status !== 'Desligado' ? `<button class="btn s" data-act="pessFerias" data-id="${esc(f.id)}">Programar férias</button>` : ''}${f.status !== 'Desligado' ? `<button class="btn s" data-act="pessAfast" data-id="${esc(f.id)}">Afastamento</button>` : ''}` : ''}${canSal() && can('fin.solicitar') ? `<button class="btn s" data-act="pessPagar" data-id="${esc(f.id)}">Lançar pagamento</button>` : ''}${can('pessoal.edit') ? `<button class="btn" data-act="pessEdit" data-id="${esc(f.id)}">Editar</button>` : ''}</div>`);
};
A.pessPagar = d => {
  if (!canSal()) return toast('Seu acesso não permite esta ação');
  const f = get('funcionarios', d.id),
    o = get('obras', f.obraId);
  A.novoLanc({
    t: 'pagar',
    pre: JSON.stringify({
      fornecedor: f.nome,
      descricao: 'SALÁRIO',
      obraId: f.obraId || '',
      cc: o ? o.cc : cfg().ccCorp[0],
      dadosBanc: f.pix || '',
      forma: 'PIX',
      valor: mensalSal(f) || ''
    })
  });
};
A.pessDoc = d => {
  const f = get('funcionarios', d.id);
  openForm({
    title: 'Documento — ' + f.nome,
    fields: [
      [
        'tipo',
        'Tipo',
        'sel',
        [
          'Contrato de trabalho',
          'RG / CPF',
          'CTPS',
          'Comprovante de residência',
          'Certificado',
          'Atestado',
          'Advertência assinada',
          'Termo de rescisão',
          'Outro'
        ]
      ],
      ['arquivo', 'Arquivo', 'anexo'],
      ['nome', 'Descrição (opcional)']
    ],
    obj: { tipo: 'Contrato de trabalho' },
    ok: 'Anexar',
    onSave: async r => {
      if (!r.arquivo) throw 'Escolha o arquivo.';
      const n = clone(f);
      n.docs = [...(n.docs || []), { tipo: r.tipo, id: r.arquivo.id, nome: r.nome || r.arquivo.nome, data: today(), por: me.id }];
      await put('funcionarios', n, 'Anexou ' + r.tipo);
    },
    done: 'Documento anexado'
  });
};
A.pessAfast = d => {
  const f = get('funcionarios', d.id);
  openForm({
    title: 'Afastamento — ' + f.nome,
    fields: [
      [
        'motivo',
        'Motivo',
        'sel',
        [
          'Doença (atestado)',
          'Acidente de trabalho',
          'Licença-maternidade',
          'Licença-paternidade',
          'INSS (auxílio-doença)',
          'Licença não remunerada',
          'Outro'
        ]
      ],
      ['data', 'Início', 'date', 0, '*'],
      ['fim', 'Retorno previsto', 'date'],
      ['descricao', 'Observação', 'area']
    ],
    obj: { data: today() },
    onSave: async r => {
      await put('ocorrencias', {
        funcId: f.id,
        obraId: f.obraId,
        tipo: 'Afastamento',
        data: r.data,
        fim: r.fim,
        descricao: r.motivo + (r.descricao ? ' — ' + r.descricao : '')
      });
      await regMov(f, 'Afastamento', `${r.motivo} · ${fd(r.data)}${r.fim ? ' a ' + fd(r.fim) : ''}`, { data: r.data });
    },
    done: 'Afastamento registrado'
  });
};
A.pessFerias = d => {
  const f = get('funcionarios', d.id),
    fe = feriasInfo(f),
    ops = [...fe.pend, ...(fe.atual ? [fe.atual] : [])].map(p => [
      p.ini,
      `${fd(p.ini)} a ${fd(p.fim)} — saldo ${p.saldo} d${p.completo ? '' : ' (antecipadas)'}`
    ]);
  if (!ops.length) {
    toast('Sem saldo de férias');
    return;
  }
  openForm({
    title: 'Programar férias — ' + f.nome,
    sub: 'Regras da CLT: até 3 períodos, um com pelo menos 14 dias e os demais com 5 ou mais; abono de até 10 dias; pagamento até 2 dias antes do início.',
    fields: [
      ['periodo', 'Período aquisitivo', 'sel', ops],
      ['inicio', 'Início', 'date', 0, '*'],
      ['dias', 'Dias de descanso', 'num', 0, '*'],
      ['abono', 'Dias vendidos (abono)', 'num'],
      ...(canSal()
        ? [
            ['valor', 'Valor a pagar das férias (R$)', 'money'],
            ['lancar', 'Lançar o pagamento no Financeiro', 'bool']
          ]
        : []),
      ['obs', 'Observação', 'area']
    ],
    obj: { periodo: ops[0][0], inicio: addD(today(), 30), dias: Math.min(30, (fe.pend[0] || fe.atual).saldo), abono: 0, lancar: true },
    onSave: async r => {
      const p = fe.per.find(x => x.ini === r.periodo),
        dias = +r.dias || 0,
        ab = +r.abono || 0;
      if (dias < 5) throw 'Cada período de férias precisa ter pelo menos 5 dias.';
      if (ab > 10) throw 'O abono é de no máximo 10 dias.';
      if (dias + ab > p.saldo) throw `Saldo do período: ${p.saldo} dias.`;
      if (r.lancar && !(+r.valor > 0)) throw 'Informe o valor das férias ou desmarque “Lançar o pagamento no Financeiro”.';
      const ant = all('ferias')
        .filter(x => x.funcId === f.id && x.periodo === r.periodo)
        .map(x => +x.dias || 0);
      if (ant.length >= 3) throw 'Pela CLT, as férias de um período podem ser divididas em no máximo 3 partes.';
      const resta = p.saldo - dias - ab;
      if (![...ant, dias].some(x => x >= 14) && (resta < 14 || ant.length + 1 >= 3))
        throw `Pela CLT, uma das partes das férias precisa ter pelo menos 14 dias. Com esta programação sobram ${resta} dias neste período.`;
      const x = await put(
        'ferias',
        { funcId: f.id, obraId: f.obraId, periodo: r.periodo, inicio: r.inicio, dias, abono: ab, valor: +r.valor || 0, obs: r.obs },
        'Programou férias'
      );
      await regMov(f, 'Férias', `${fd(r.inicio)} a ${fd(addD(r.inicio, dias - 1))} (${dias} d${ab ? ' + ' + ab + ' vendidos' : ''})`, {
        data: r.inicio
      });
      if (r.lancar && +r.valor > 0) {
        const o = get('obras', f.obraId);
        const l = await put(
          'lancamentos',
          {
            tipo: 'pagar',
            fornecedor: f.nome,
            descricao: 'FÉRIAS',
            obraId: f.obraId || '',
            cc: o ? o.cc : cfg().ccCorp[0],
            valor: +r.valor,
            venc: addD(r.inicio, -2),
            forma: 'PIX',
            fonte: cfg().fontes[0],
            dadosBanc: f.pix || '',
            valorPago: 0,
            origem: 'ferias'
          },
          'Pagamento de férias'
        );
        const n = clone(x);
        n.lancId = l.id;
        await put('ferias', n, 0, 1);
      }
    },
    done: 'Férias programadas'
  });
};
A.pessDeslig = d => {
  const f = get('funcionarios', d.id),
    ats = all('ativos').filter(a => a.respId === f.id);
  openForm({
    title: 'Desligamento — ' + f.nome,
    sub:
      (ats.length ? `Atenção: ainda está com ${ats.length} ferramenta(s): ${ats.map(a => a.codigo).join(', ')}. ` : '') +
      'O ASO demissional fica como pendência no RH.',
    fields: [
      ['data', 'Último dia trabalhado', 'date', 0, '*'],
      [
        'tipo',
        'Tipo',
        'sel',
        [
          'Sem justa causa',
          'Pedido de demissão',
          'Justa causa',
          'Término do contrato de experiência',
          'Término de contrato (obra certa / temporário)',
          'Acordo (art. 484-A)'
        ]
      ],
      ['aviso', 'Aviso prévio', 'sel', ['Trabalhado', 'Indenizado', 'Dispensado', 'Não se aplica']],
      ['motivo', 'Motivo / observação', 'area'],
      ...(canSal()
        ? [
            ['valor', 'Valor da rescisão (R$)', 'money'],
            ['lancar', 'Lançar o pagamento no Financeiro (prazo legal: 10 dias)', 'bool']
          ]
        : [])
    ],
    obj: { data: today(), tipo: 'Sem justa causa', aviso: 'Indenizado', lancar: true },
    ok: 'Confirmar desligamento',
    onSave: async r => {
      const n = clone(f);
      n.status = 'Desligado';
      n.desligamento = { data: r.data, tipo: r.tipo, aviso: r.aviso, motivo: r.motivo, valor: +r.valor || 0 };
      await put('funcionarios', n, 'Desligou funcionário');
      await regMov(f, 'Desligamento', `${r.tipo} · aviso ${r.aviso}${canSal() && r.valor ? ' · rescisão ' + brl(r.valor) : ''}`, {
        data: r.data
      });
      if (r.lancar && +r.valor > 0) {
        const o = get('obras', f.obraId);
        await put(
          'lancamentos',
          {
            tipo: 'pagar',
            fornecedor: f.nome,
            descricao: 'RESCISÃO',
            obraId: f.obraId || '',
            cc: o ? o.cc : cfg().ccCorp[0],
            valor: +r.valor,
            venc: addD(r.data, 10),
            forma: 'PIX',
            fonte: cfg().fontes[0],
            dadosBanc: f.pix || '',
            valorPago: 0,
            origem: 'rescisao'
          },
          'Rescisão lançada'
        );
      }
    },
    done: 'Desligamento registrado'
  });
};

// ----- tela -----
VIEWS.pessoal = () => {
  if (!can('v:pessoal')) return noAccess();
  const F = all('funcionarios').filter(fo),
    at = F.filter(f => f.status !== 'Desligado'),
    q = (UI.q.pess || '').toLowerCase(),
    ff = UI.q.pessF || 'ativos';
  const T = tabs('pessoal', [
    ['quadro', 'Quadro de pessoal'],
    ['ferias', 'Férias'],
    ['exper', 'Experiência'],
    ['movs', 'Movimentações'],
    ['deslig', 'Desligados'],
    ['custo', 'Custo de pessoal'],
    ['sug', 'Encontrados nos pagamentos']
  ]);
  const fer = at.map(f => ({ f, i: feriasInfo(f) })).filter(x => x.i);
  const ex = at.map(f => ({ f, e: experInfo(f) })).filter(x => x.e);
  let b = '';
  if (T.cur === 'quadro') {
    const L = (ff === 'todos' ? F : ff === 'ativos' ? at : F.filter(f => situacao(f)[0] === ff))
      .filter(f => !q || (f.nome + ' ' + (f.cpf || '') + ' ' + (f.funcao || '') + ' ' + (f.aliases || '')).toLowerCase().includes(q))
      .sort(by(f => normTxt(f.nome)));
    b =
      `<div class="row mb12"><select class="inp wauto" data-ch="pessF">${[
        ['ativos', 'Ativos (inclui férias e afastados)'],
        ['Em férias', 'Em férias'],
        ['Afastado', 'Afastados'],
        ['todos', 'Todos']
      ]
        .map(([a, c]) => `<option value="${a}"${a === ff ? ' selected' : ''}>${c}</option>`)
        .join(
          ''
        )}</select><input type="search" id="qPess" data-q="pess" placeholder="Nome, CPF ou função" value="${esc(UI.q.pess || '')}"><button class="btn s" data-act="pessExp">Exportar</button></div>` +
      tbl(
        [
          [
            'Funcionário',
            f =>
              `<a href="#" data-act="pessFicha" data-id="${esc(f.id)}"><b>${esc(f.nome)}</b></a><br><span class="sm mut">${esc([f.funcao, f.tipoContrato || 'CLT'].filter(Boolean).join(' · '))}</span>`
          ],
          ['Obra', f => esc(obraNome(f.obraId))],
          ['Admissão', f => fd(f.admissao) + (f.admEstimada ? ' <span class="pill n">a confirmar</span>' : '')],
          ...(canSal()
            ? [
                [
                  'Salário',
                  f =>
                    f.salario
                      ? brl(f.salario) + (f.tipoSalario === 'diaria' ? '/dia' : f.tipoSalario === 'hora' ? '/h' : '')
                      : '<span class="mut">—</span>',
                  'n'
                ],
                ['Benefícios', f => (benef(f) ? brl(benef(f)) : '—'), 'n']
              ]
            : []),
          [
            'Férias',
            f => {
              const i = feriasInfo(f);
              return i ? pill(i.st[0], i.st[1]) : '—';
            }
          ],
          [
            'Situação',
            f => {
              const [s, l] = situacao(f);
              const e = experInfo(f);
              return pill(s, l) + (e && e.d <= 7 ? ' ' + pill('experiência ' + fd(e.prox), 'y') : '');
            }
          ]
        ],
        L,
        F.length
          ? 'Ninguém neste filtro.'
          : 'Nenhum funcionário cadastrado. Use “Admitir funcionário” ou a aba “Encontrados nos pagamentos”.'
      );
  }
  if (T.cur === 'ferias')
    b =
      `<p class="sm mut">Períodos calculados pela data de admissão (CLT): a cada 12 meses o funcionário adquire 30 dias, que precisam ser concedidos nos 12 meses seguintes. Faltas injustificadas que reduzem o direito não são consideradas.</p>` +
      tbl(
        [
          ['Funcionário', x => `<a href="#" data-act="pessFicha" data-id="${esc(x.f.id)}"><b>${esc(x.f.nome)}</b></a>`],
          ['Obra', x => esc(obraNome(x.f.obraId))],
          [
            'Período pendente',
            x => (x.i.p ? fd(x.i.p.ini) + ' → ' + fd(x.i.p.fim) : x.i.atual ? 'adquirindo até ' + fd(x.i.atual.fim) : '—')
          ],
          ['Saldo', x => (x.i.p ? x.i.p.saldo + ' d' : '—'), 'n'],
          ['Conceder até', x => (x.i.p ? fd(x.i.p.limite) : '—')],
          ['Situação', x => pill(x.i.st[0], x.i.st[1])],
          [
            'Programadas',
            x =>
              all('ferias')
                .filter(v => v.funcId === x.f.id && v.inicio >= addD(today(), -30))
                .map(v => fd(v.inicio) + ' (' + v.dias + ' d)')
                .join(', ') || '—'
          ],
          [
            '',
            x => (can('pessoal.edit') ? `<button class="btn s sm" data-act="pessFerias" data-id="${esc(x.f.id)}">Programar</button>` : '')
          ]
        ],
        fer.sort(by(x => x.i.d ?? 9999)),
        'Nenhum funcionário CLT com data de admissão.'
      );
  if (T.cur === 'exper')
    b =
      `<p class="sm mut">Contratos de experiência em andamento. Decida antes do vencimento se prorroga, efetiva ou encerra.</p>` +
      tbl(
        [
          [
            'Funcionário',
            x =>
              `<a href="#" data-act="pessFicha" data-id="${esc(x.f.id)}"><b>${esc(x.f.nome)}</b></a><br><span class="sm mut">${esc(x.f.funcao || '')}</span>`
          ],
          ['Obra', x => esc(obraNome(x.f.obraId))],
          ['Admissão', x => fd(x.f.admissao)],
          ['1º vencimento', x => fd(x.e.v1)],
          ['2º vencimento', x => (x.e.v2 ? fd(x.e.v2) : '—')],
          ['Próxima decisão', x => pill(fd(x.e.prox) + ' · ' + x.e.d + ' d', x.e.d <= 7 ? 'y' : 'n')]
        ],
        ex.sort(by(x => x.e.d)),
        'Nenhum contrato de experiência em andamento.'
      );
  if (T.cur === 'movs')
    b = tbl(
      [
        ['Data', m => fd(m.data)],
        ['Funcionário', m => `<a href="#" data-act="pessFicha" data-id="${esc(m.funcId)}">${esc(funcNome(m.funcId))}</a>`],
        ['Tipo', m => pill(m.tipo, m.tipo === 'Desligamento' ? 'r' : m.tipo === 'Admissão' ? 'g' : '')],
        ['Detalhe', m => (canSal() || !/Sal[aá]ri/.test(m.tipo) ? esc(m.desc) : '—')]
      ],
      all('rhmovs')
        .filter(m => !UI.obra || m.obraId === UI.obra)
        .sort(by(m => m.data + (m.criado || ''), -1))
        .slice(0, 300),
      'Nenhuma movimentação registrada.'
    );
  if (T.cur === 'deslig')
    b = tbl(
      [
        [
          'Funcionário',
          f =>
            `<a href="#" data-act="pessFicha" data-id="${esc(f.id)}"><b>${esc(f.nome)}</b></a><br><span class="sm mut">${esc(f.funcao || '')}</span>`
        ],
        ['Admissão → saída', f => fd(f.admissao) + ' → ' + fd(f.desligamento?.data)],
        ['Tipo', f => esc(f.desligamento?.tipo || '—')],
        ...(canSal() ? [['Rescisão', f => (f.desligamento?.valor ? brl(f.desligamento.valor) : '—'), 'n']] : []),
        [
          'ASO demissional',
          f => (all('asos').some(a => a.funcId === f.id && a.tipo === 'Demissional') ? pill('feito', 'g') : pill('pendente', 'y'))
        ],
        [
          'Ferramentas',
          f => {
            const n = all('ativos').filter(a => a.respId === f.id).length;
            return n ? pill(n + ' não devolvida(s)', 'r') : pill('ok', 'g');
          }
        ]
      ],
      F.filter(f => f.status === 'Desligado').sort(by(f => f.desligamento?.data || '', -1)),
      'Nenhum desligamento.'
    );
  if (T.cur === 'custo') {
    if (!canSal()) b = '<div class="empty">Valores de salário ficam visíveis só para RH, Financeiro e Diretoria.</div>';
    else {
      const obs = [...new Set(at.map(f => f.obraId || ''))],
        ini = addM(today().slice(0, 7) + '-01', -3),
        pg = LANC().filter(l => l.tipo === 'pagar' && !l.cancelado && (l.venc || '') >= ini),
        porId = {};
      at.forEach(f => (porId[f.id] = f));
      const rows = obs
        .map(id => {
          const fs = at.filter(f => (f.obraId || '') === id);
          const ls = pg.filter(l => {
            const q = quemRecebeu(l),
              f = q && q.tipo === 'func' && porId[q.id];
            return f && (f.obraId || '') === id;
          });
          return { id, n: fs.length, sal: sum(fs, mensalSal), ben: sum(fs, benef), tot: sum(fs, custoMes), pago: sum(ls, pagoFinal) / 3 };
        })
        .sort((a, b) => b.tot - a.tot);
      b =
        `<div class="kpis">${kpi('Funcionários ativos', num(at.length))}${kpi('Folha mensal (salários)', brl(sum(at, mensalSal)))}${kpi('Benefícios por mês', brl(sum(at, benef)))}${kpi('Custo mensal estimado', brl(sum(at, custoMes)), +cfg().encargos ? 'com ' + num(cfg().encargos) + '% de encargos' : 'sem encargos (defina em Configurações)')}</div>` +
        tbl(
          [
            ['Obra', r => `<b>${esc(r.id ? obraNome(r.id) : 'Sem obra')}</b>`],
            ['Pessoas', r => num(r.n), 'n'],
            ['Salários', r => brl(r.sal), 'n'],
            ['Benefícios', r => brl(r.ben), 'n'],
            ['Custo mensal estimado', r => brl(r.tot), 'n'],
            ['Pago de fato (média 3 meses)', r => brl(r.pago), 'n']
          ],
          rows,
          'Nenhum funcionário ativo.'
        ) +
        `<p class="sm mut">“Pago de fato” soma os pagamentos do financeiro feitos a funcionários cadastrados (pela chave PIX paga ou, sem chave, pelo nome), média dos últimos 3 meses. Pode haver erros nos pagamentos sem chave PIX quando o nome está errado ou escrito de outro jeito na planilha do Financeiro.</p>`;
    }
  }
  if (T.cur === 'sug') b = sugHTML();
  return (
    head(
      'Administração de funcionários',
      `${at.length} ativos · ${at.filter(f => situacao(f)[0] === 'Em férias').length} em férias · ${at.filter(f => situacao(f)[0] === 'Afastado').length} afastados`,
      can('pessoal.edit')
        ? '<button class="btn s" data-act="pixLigar">Ligar chaves PIX</button><button class="btn s" data-act="impfAbrir">Importar planilha</button><button class="btn" data-act="pessNovo">Admitir funcionário</button>'
        : ''
    ) +
    `<div class="kpis">${kpi('Ativos', num(at.length))}${kpi('Férias vencidas ou vencendo', num(fer.filter(x => x.i.st[1] === 'r' || x.i.st[1] === 'y').length), '', fer.some(x => x.i.st[1] === 'r') ? 'r' : fer.some(x => x.i.st[1] === 'y') ? 'y' : '')}${kpi('Experiência vence em 7 dias', num(ex.filter(x => x.e.d <= 7).length), '', ex.some(x => x.e.d <= 7) ? 'y' : '')}${canSal() ? kpi('Folha mensal', brlk(sum(at, mensalSal)), '+ ' + brlk(sum(at, benef)) + ' benefícios') : ''}</div>` +
    T.html +
    b
  );
};
A.pessF = (d, t) => {
  UI.q.pessF = t.value;
  render();
};
A.pessExp = () =>
  exportar(
    'funcionarios',
    all('funcionarios')
      .filter(fo)
      .sort(by(f => normTxt(f.nome)))
      .map(f => ({
        Nome: f.nome,
        CPF: f.cpf || '',
        Função: f.funcao || '',
        Obra: obraNome(f.obraId),
        Contrato: f.tipoContrato || 'CLT',
        Admissão: fd(f.admissao),
        Situação: situacao(f)[0],
        ...(canSal()
          ? {
              Salário: +f.salario || 0,
              'Tipo de salário': f.tipoSalario || 'mensal',
              'Vale-transporte': +f.vt || 0,
              Alimentação: +f.alimentacao || 0,
              'Ajuda de custo': +f.ajudaCusto || 0,
              'Outros benefícios': +f.outrosBenef || 0,
              Alojamento: +f.alojamento || 0,
              'PIX / banco': f.pix || ''
            }
          : {}),
        Telefone: f.telefone || '',
        Desligamento: f.desligamento ? fd(f.desligamento.data) : ''
      }))
  );

// ----- sugestões a partir dos pagamentos da planilha -----
const RE_PESS =
  /sal[aá]rio|f[eé]rias|rescis|vale.?transp|ticket|ajuda de custo|adiantamento|di[aá]ria|13|d[eé]cimo|hora extra|pagamento funcion/i;
let SUGG = new Map();
function sugHTML() {
  if (!canSal()) return '<div class="empty">Disponível para RH, Financeiro e Diretoria.</div>';
  const ign = new Set(cfg().ignorarPess || []);
  const G = new Map();
  // agrupa pela chave PIX: "FULANA" e "Fulana de Teste" com a mesma chave são a mesma pessoa
  LANC()
    .filter(l => l.tipo === 'pagar' && !l.cancelado && RE_PESS.test(l.descricao || '') && l.fornecedor)
    .forEach(l => {
      if (quemRecebeu(l)) return;
      const nk = nomeChave(l.fornecedor),
        ks = chavesPix(l.dadosBanc);
      if (!nk || /^(fgts|inss|receita|caixa|darf|sindicato)/.test(nk)) return;
      const k = ks.length ? 'pix:' + ks[0] : 'nome:' + nk;
      const x = G.get(k) || { k, chave: ks[0] || '', nomes: new Set(), ls: [], n: 0, tot: 0, ult: '', pri: '9999', tipos: {}, sal: null };
      x.nomes.add(nk);
      x.ls.push(l);
      G.set(k, x);
    });
  // um nome que aparece sem chave entra no grupo da chave que já usou esse mesmo nome
  for (const [k, x] of [...G]) {
    if (!k.startsWith('nome:')) continue;
    const alvo = [...G.values()].find(y => y.chave && y.nomes.has(k.slice(5)));
    if (alvo) {
      alvo.ls.push(...x.ls);
      G.delete(k);
    }
  }
  for (const x of G.values()) {
    for (const l of x.ls) {
      x.n++;
      x.tot += pagoFinal(l) || +l.valor;
      const dt = l.dataPag || l.venc;
      if (dt > x.ult) {
        x.ult = dt;
        x.cc = l.cc;
        x.obraId = l.obraId;
      }
      if (dt < x.pri) x.pri = dt;
      const t = String(l.descricao).toUpperCase().trim();
      x.tipos[t] = (x.tipos[t] || 0) + 1;
      if (/sal[aá]rio/i.test(l.descricao) && (!x.salD || dt > x.salD)) {
        x.sal = +l.valor;
        x.salD = dt;
      }
    }
    x.nomesL = [...new Set(x.ls.map(l => String(l.fornecedor).replace(/\s+/g, ' ').trim()))].sort((a, b) => b.length - a.length);
  }
  SUGG = G;
  const L = [...G.values()]
    .filter(x => !ign.has(x.k) && ![...x.nomes].some(n => ign.has(n)))
    .filter(x => x.ult >= addM(today(), -UI.q.sugM || -6))
    .sort(by(x => x.ult, -1));
  return (
    `<p class="sm mut">Pessoas que receberam salário, férias, vale-transporte, ticket, ajuda de custo ou rescisão na Relação de pagamentos e ainda não estão ligadas a um funcionário. Os pagamentos da mesma chave PIX ficam juntos, mesmo com nomes diferentes na planilha. Cadastre com um clique: a chave PIX e os nomes ficam ligados ao funcionário.${can('pessoal.edit') ? ' Para quem já está cadastrado, use <b>Ligar chaves PIX</b>, no alto da tela.' : ''}</p><div class="row mb12"><select class="inp wauto" data-ch="sugM">${[
      [6, 'Pagos nos últimos 6 meses'],
      [3, 'Últimos 3 meses'],
      [12, 'Últimos 12 meses'],
      [60, 'Todo o histórico']
    ]
      .map(([a, c]) => `<option value="${a}"${+a === (+UI.q.sugM || 6) ? ' selected' : ''}>${c}</option>`)
      .join('')}</select></div>` +
    tbl(
      [
        [
          'Nome na planilha',
          x =>
            `<b>${esc(x.nomesL[0])}</b>${x.nomesL.length > 1 ? `<br><span class="sm mut">também: ${esc(x.nomesL.slice(1, 4).join(', '))}</span>` : ''}`
        ],
        ['Chave PIX', x => (x.chave ? esc(fmtChave(x.chave)) : '<span class="sm mut">sem chave</span>')],
        ['Pagamentos', x => num(x.n) + ' · ' + brl(x.tot), 'n'],
        [
          'Tipos',
          x =>
            `<span class="sm">${Object.entries(x.tipos)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([t, n]) => esc(t) + ' (' + n + ')')
              .join(', ')}</span>`
        ],
        ['Centro de custo mais recente', x => esc(x.cc || '')],
        ['Primeiro / último', x => fd(x.pri) + ' → ' + fd(x.ult)],
        ['Último salário', x => (x.sal ? brl(x.sal) : '—'), 'n'],
        [
          '',
          x =>
            can('pessoal.edit')
              ? `<button class="btn sm" data-act="sugCad" data-k="${esc(x.k)}">Cadastrar</button> <button class="btn s sm" data-act="sugIgn" data-k="${esc(x.k)}" title="Não é funcionário">Ignorar</button>`
              : ''
        ]
      ],
      L,
      'Nenhuma pessoa nova encontrada nos pagamentos' + (all('histpag').length ? '.' : ' — importe a Relação de pagamentos no Financeiro.')
    )
  );
}
A.sugM = (d, t) => {
  UI.q.sugM = +t.value;
  render();
};
A.sugCad = d => {
  if (!SUGG.size) sugHTML();
  const x = SUGG.get(d.k);
  if (!x) return;
  const ls = x.ls.slice().sort(by(l => l.dataPag || l.venc, -1)),
    u = ls[0] || {},
    sal = ls.find(l => /sal[aá]rio/i.test(l.descricao || ''));
  const nome = x.nomesL[0].toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  A.pessNovo({
    pre: JSON.stringify({
      nome,
      aliases: x.nomesL.join(', '),
      obraId: u.obraId || '',
      admissao: x.pri,
      admEstimada: true,
      pix: x.chave ? fmtChave(x.chave) : '',
      chavesPix: x.chave ? [x.chave] : [],
      experiencia: ''
    })
  });
  setTimeout(() => {
    const p = document.querySelector('#frm p.mut');
    if (p)
      p.textContent =
        'Dados puxados da Relação de pagamentos. A admissão sugerida é a data do primeiro pagamento encontrado: confirme a data real e desmarque “não confirmada”. Preencha CPF, função e salário' +
        (sal ? ' — o último pagamento de salário foi ' + brl(sal.valor) + ', mas pode ter sido parcial.' : '.');
  }, 40);
};
A.sugIgn = async d => {
  const c = clone(D.config.geral || {});
  c.id = 'geral';
  c.ignorarPess = [...new Set([...(c.ignorarPess || []), d.k])];
  await put('config', c, 'Ignorou sugestão de funcionário', 1);
  toast('Não será mais sugerido');
};
