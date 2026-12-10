// ================= RH =================
A.novoFunc = () => A.pessNovo();
A.editFunc = d => A.pessEdit(d);
A.verFunc = d => {
  const f = get('funcionarios', d.id),
    k = conf(f),
    ed = can('rh.edit'),
    ep = can('rh.epi');
  const epH = all('epis')
      .filter(e => e.funcId === f.id)
      .sort(by(e => e.entrega, -1)),
    trH = all('treinamentos')
      .filter(t => t.funcId === f.id)
      .sort(by(t => t.data, -1)),
    asH = all('asos')
      .filter(a => a.funcId === f.id)
      .sort(by(a => a.data, -1)),
    oc = all('ocorrencias')
      .filter(o => o.funcId === f.id)
      .sort(by(o => o.data, -1));
  modal(`<h3>${esc(f.nome)}</h3><p class="mut sm">${esc(f.funcao)} · ${esc(obraNome(f.obraId))} · admitido em ${fd(f.admissao)} · ${esc(f.status)}</p>
  <div class="big ${k.liberado ? 'g' : 'r'}" style="font-size:24px;padding:14px;margin:12px 0">${k.liberado ? 'Acesso ao canteiro liberado' : 'Acesso ao canteiro bloqueado'}</div>${k.mot.length ? `<p class="sm r">${k.mot.map(esc).join(' · ')}</p>` : ''}${k.ck.length ? `<p class="sm"><b>Checklist de admissão pendente:</b> ${k.ck.map(esc).join(', ')}</p>` : ''}
  <h3 class="h16">EPIs</h3>${tbl(
    [
      ['EPI', e => esc(e.tipo) + ' <span class="sm mut">CA ' + esc(e.ca || '—') + '</span>'],
      ['Entrega', e => fd(e.entrega)],
      ['Troca', e => `${fd(e.troca)} ${pill(dl(diff(e.troca)), lvl(diff(e.troca), cfg().diasEPI))}`],
      ['Ficha NR-6', e => fichaEpiHTML(e)]
    ],
    epH,
    'Nenhum EPI entregue.'
  )}
  <h3 class="h16">Treinamentos <span class="sm mut">obrigatórios: ${esc((cfg().matriz[f.funcao] || []).join(', ') || 'nenhum')}</span></h3>${tbl(
    [
      ['Treinamento', t => esc(t.tipo)],
      ['Realizado', t => fd(t.data)],
      ['Validade', t => `${fd(t.validade)} ${pill(dl(diff(t.validade)), lvl(diff(t.validade), cfg().diasTrein))}`],
      ['Certificado', t => anexo(t.cert) || '—']
    ],
    trH,
    'Nenhum treinamento.'
  )}
  <h3 class="h16">ASO</h3>${tbl(
    [
      ['Tipo', a => esc(a.tipo)],
      ['Data', a => fd(a.data)],
      ['Resultado', a => pill(a.resultado, a.resultado === 'Apto' ? 'g' : 'r')],
      [
        'Validade',
        a => (a.tipo === 'Demissional' ? '—' : `${fd(a.validade)} ${pill(dl(diff(a.validade)), lvl(diff(a.validade), cfg().diasASO))}`)
      ]
    ],
    asH,
    'Nenhum ASO.'
  )}
  ${
    oc.length
      ? `<h3 class="h16">Ocorrências, férias e afastamentos</h3>${tbl(
          [
            ['Data', o => fd(o.data)],
            ['Tipo', o => esc(o.tipo)],
            ['Descrição', o => esc(o.descricao)]
          ],
          oc
        )}`
      : ''
  }
  <p class="sm mut">Histórico de obras: ${(f.hist || []).map(h => esc(obraNome(h.obraId)) + ' (desde ' + fd(h.desde) + ')').join(' → ') || '—'}</p>
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('funcionarios', f.id, 'Apagar funcionário')}${can('v:pessoal') ? `<button class="btn s" data-act="pessFicha" data-id="${esc(f.id)}">Ficha administrativa</button>` : ''}${can('rh.ocorr') ? `<button class="btn s" data-act="novaOcorr" data-f="${esc(f.id)}">Ocorrência</button>` : ''}${ep ? `<button class="btn s" data-act="novoEPI" data-f="${esc(f.id)}">Entregar EPI</button>` : ''}${ed ? `<button class="btn s" data-act="novoTrein" data-f="${esc(f.id)}">Treinamento</button><button class="btn s" data-act="novoASO" data-f="${esc(f.id)}">ASO</button><button class="btn" data-act="editFunc" data-id="${esc(f.id)}">Editar</button>` : ''}</div>`);
};
A.novoEPI = d =>
  openForm({
    title: 'Entrega de EPI',
    sub: 'A ficha de EPI assinada é obrigatória pela NR-6.',
    fields: [
      ['funcId', 'Funcionário', 'sel', 'func', '*E'],
      ['tipo', 'EPI', 'sel', EPIS],
      ['ca', 'Nº do CA (Certificado de Aprovação)', 0, 0, '*'],
      ['entrega', 'Data de entrega', 'date', 0, '*'],
      ['vida', 'Vida útil (dias)', 'num'],
      ['qtd', 'Quantidade', 'num'],
      ['assinado', 'Funcionário assinou a ficha de EPI', 'bool'],
      ['assinNome', 'Nome digitado pelo funcionário (assinatura)'],
      ['fichaArq', 'Foto ou PDF da ficha de EPI assinada pelo funcionário', 'anexo', 0, 'w']
    ],
    obj: { funcId: d.f || '', tipo: 'Capacete', entrega: today(), qtd: 1, vida: '' },
    after: fm => {
      const s = () => {
        if (!fm.elements.vida.dataset.t) fm.elements.vida.value = cfg().vidaEPI[fm.elements.tipo.value] || 180;
      };
      fm.elements.tipo.onchange = s;
      fm.elements.vida.oninput = () => (fm.elements.vida.dataset.t = 1);
      s();
    },
    onSave: o => {
      if (!o.funcId) throw 'Escolha o funcionário.';
      o.vida = +o.vida || cfg().vidaEPI[o.tipo] || 180;
      o.troca = addD(o.entrega, o.vida);
      if (!o.assinado || !o.assinNome)
        throw 'A NR-6 exige a ficha assinada: marque que o funcionário assinou e digite o nome dele como assinatura.';
      const f = get('funcionarios', o.funcId);
      o.obraId = f?.obraId;
      return put('epis', o, 'Entregou EPI');
    }
  });
// ficha de EPI: assinada e com a foto do documento assinado; sem a foto, botão para enviar depois
function fichaEpiHTML(e, nome) {
  const ass = e.assinado ? pill('Assinada' + (nome && e.assinNome ? ' · ' + e.assinNome : ''), 'g') : pill('Sem assinatura', 'r');
  if (e.fichaArq && e.fichaArq.id) return ass + ' ' + anexo({ ...e.fichaArq, nome: 'ver ficha assinada' });
  return (
    ass +
    (can('rh.epi') && assets
      ? ` <button type="button" class="pill y pillbt" data-act="epiFicha" data-id="${esc(e.id)}" title="Enviar a foto da ficha assinada">+ Foto da ficha</button>`
      : ' ' + pill('sem foto da ficha', 'y'))
  );
}
A.epiFicha = d => {
  const e = get('epis', d.id);
  if (!e || !can('rh.epi')) return;
  openForm({
    title: 'Ficha de EPI assinada',
    sub: `${funcNome(e.funcId)} · ${e.tipo} · CA ${e.ca || '—'} · entregue em ${fd(e.entrega)}. Tire uma foto legível da ficha assinada pelo funcionário (ou envie o PDF escaneado).`,
    fields: [['fichaArq', 'Foto ou PDF da ficha assinada', 'anexo', 0, 'w']],
    obj: { fichaArq: e.fichaArq || null },
    ok: 'Salvar',
    onSave: o => {
      if (!(o.fichaArq && o.fichaArq.id)) throw 'Escolha a foto ou o PDF da ficha assinada.';
      return put('epis', { ...clone(e), fichaArq: o.fichaArq }, 'Anexou a ficha de EPI assinada');
    },
    done: 'Ficha assinada anexada'
  });
};
A.novoTrein = d =>
  openForm({
    title: 'Registrar treinamento',
    fields: [
      ['funcId', 'Funcionário', 'sel', 'func', '*E'],
      ['tipo', 'Treinamento', 'sel', TREIN],
      ['data', 'Data de realização', 'date', 0, '*'],
      ['validade', 'Validade', 'date'],
      ['carga', 'Carga horária (h)', 'num'],
      ['instrutor', 'Instrutor / empresa'],
      ['cert', 'Certificado', 'anexo']
    ],
    obj: { funcId: d.f || '', tipo: 'NR-35', data: today() },
    after: fm => {
      const s = () => {
        fm.elements.validade.value = addM(fm.elements.data.value || today(), cfg().valTrein[fm.elements.tipo.value] || 24);
      };
      fm.elements.tipo.onchange = s;
      fm.elements.data.onchange = s;
      s();
    },
    onSave: o => {
      if (!o.funcId) throw 'Escolha o funcionário.';
      o.validade = o.validade || addM(o.data, cfg().valTrein[o.tipo] || 24);
      o.obraId = get('funcionarios', o.funcId)?.obraId;
      return put('treinamentos', o);
    }
  });
A.novoASO = d =>
  openForm({
    title: 'Registrar ASO',
    sub: 'Validade calculada pelo risco da função: anual (normal) ou semestral (insalubre).',
    fields: [
      ['funcId', 'Funcionário', 'sel', 'func', '*E'],
      ['tipo', 'Tipo', 'sel', ['Admissional', 'Periódico', 'Mudança de função', 'Retorno ao trabalho', 'Demissional']],
      ['data', 'Data do exame', 'date', 0, '*'],
      ['resultado', 'Resultado', 'sel', ['Apto', 'Inapto']],
      ['medico', 'Médico / clínica (CRM)', 0, 0, '*'],
      ['arq', 'ASO digitalizado', 'anexo']
    ],
    obj: { funcId: d.f || '', tipo: 'Periódico', data: today(), resultado: 'Apto' },
    onSave: o => {
      if (!o.funcId) throw 'Escolha o funcionário.';
      if (assets && !(o.arq && o.arq.id)) throw 'Anexe o ASO digitalizado (foto ou PDF do exame).';
      const f = get('funcionarios', o.funcId);
      o.validade = addM(o.data, f?.risco === 'insalubre' ? 6 : 12);
      o.obraId = f?.obraId;
      return put('asos', o);
    }
  });
A.novaOcorr = d =>
  openForm({
    title: 'Registrar ocorrência',
    fields: [
      ['funcId', 'Funcionário', 'sel', 'func', '*E'],
      ['tipo', 'Tipo', 'sel', ['Ocorrência', 'Advertência', 'Suspensão', 'Acidente / incidente', 'Afastamento']],
      ['data', 'Data / início', 'date', 0, '*'],
      ['fim', 'Fim (férias/afastamento)', 'date'],
      ['descricao', 'Descrição', 'area', 0, '*']
    ],
    obj: { funcId: d.f || '', tipo: 'Ocorrência', data: today() },
    onSave: o => {
      o.obraId = get('funcionarios', o.funcId)?.obraId;
      return put('ocorrencias', o);
    }
  });
function tabelaFunc(fs) {
  return tbl(
    [
      ['', f => dot(conf(f).liberado ? 'g' : 'r')],
      [
        'Funcionário',
        f =>
          `<a href="#" data-act="verFunc" data-id="${esc(f.id)}"><b>${esc(f.nome)}</b></a><br><span class="sm mut">${esc(f.funcao)}</span>`
      ],
      ['Obra', f => esc(obraNome(f.obraId))],
      [
        'ASO',
        f => {
          const k = conf(f);
          return k.aso ? pill(fd(k.aso.validade), lvl(k.asoD, cfg().diasASO)) : pill('Sem ASO', 'r');
        }
      ],
      [
        'Treinamentos',
        f => {
          const k = conf(f);
          return k.falta.length ? pill(k.falta.join(', '), 'r') : pill('Em dia', 'g');
        }
      ],
      [
        'EPI',
        f => {
          const k = conf(f),
            v = k.epis.filter(e => e.d <= cfg().diasEPI);
          return !k.epis.length
            ? pill('Nenhum', 'r')
            : v.length
              ? pill(v.map(e => e.tipo).join(', '), v.some(e => e.d < 0) ? 'r' : 'y')
              : pill('Em dia', 'g');
        }
      ],
      ['Situação', f => pill(f.status, f.status === 'Ativo' ? '' : 'n')]
    ],
    fs.sort(by(f => f.nome)),
    'Nenhum funcionário.'
  );
}
VIEWS.rh = () => {
  if (!can('v:rh')) return noAccess();
  const fs = all('funcionarios').filter(f => fo(f) && f.status !== 'Desligado'),
    q = (UI.q.rh || '').toLowerCase();
  const T = tabs('rh', [
    ['func', 'Funcionários'],
    ['pend', 'Pendências por obra'],
    ['epi', 'EPI'],
    ['trein', 'Treinamentos'],
    ['aso', 'ASO'],
    ['matriz', 'Matriz por função'],
    ['acesso', 'Controle de acesso'],
    ['ocorr', 'Ocorrências'],
    ['deslig', 'Desligados']
  ]);
  const bt = `${can('rh.epi') ? '<button class="btn s" data-act="novoEPI">Entregar EPI</button>' : ''}${can('rh.edit') ? '<button class="btn" data-act="novoFunc">Admitir funcionário</button>' : ''}`;
  let b = '';
  if (T.cur === 'func')
    b =
      `<input type="search" id="qRh" data-q="rh" placeholder="Buscar por nome, CPF ou função" value="${esc(UI.q.rh || '')}" class="mb12">` +
      tabelaFunc(fs.filter(f => !q || (f.nome + f.cpf + f.funcao).toLowerCase().includes(q)));
  if (T.cur === 'pend') {
    const obs = [...new Set(fs.map(f => f.obraId || ''))];
    b = tbl(
      [
        ['Obra', id => esc(id ? obraNome(id) : 'Sem alocação')],
        ['Funcionários', id => num(fs.filter(f => (f.obraId || '') === id).length), 'n'],
        [
          'EPI vencendo (30 d)',
          id => {
            const n = fs.filter(f => (f.obraId || '') === id && conf(f).epis.some(e => e.d <= 30)).length;
            return pill(n, n ? 'y' : 'g');
          },
          'n'
        ],
        [
          'ASO vencendo (30 d)',
          id => {
            const n = fs.filter(f => (f.obraId || '') === id && (conf(f).asoD ?? -1) <= 30).length;
            return pill(n, n ? 'y' : 'g');
          },
          'n'
        ],
        [
          'Treinamento pendente',
          id => {
            const n = fs.filter(f => (f.obraId || '') === id && conf(f).falta.length).length;
            return pill(n, n ? 'r' : 'g');
          },
          'n'
        ],
        [
          'Bloqueados no canteiro',
          id => {
            const n = fs.filter(f => (f.obraId || '') === id && !conf(f).liberado).length;
            return pill(n, n ? 'r' : 'g');
          },
          'n'
        ]
      ],
      obs
    );
  }
  if (T.cur === 'epi')
    b = tbl(
      [
        ['Funcionário', e => esc(funcNome(e.funcId))],
        ['EPI', e => esc(e.tipo) + ' <span class="sm mut">CA ' + esc(e.ca || '—') + '</span>'],
        ['Entrega', e => fd(e.entrega)],
        ['Troca prevista', e => `${fd(e.troca)} ${pill(dl(diff(e.troca)), lvl(diff(e.troca), cfg().diasEPI))}`],
        ['Ficha NR-6', e => fichaEpiHTML(e, 1)],
        ...(podeApagar() ? [['', e => btnApagar('epis', e.id, 'Apagar', 1)]] : [])
      ],
      all('epis')
        .filter(e => fo(get('funcionarios', e.funcId) || {}))
        .sort(by(e => e.troca)),
      'Nenhuma entrega de EPI registrada.'
    );
  if (T.cur === 'trein')
    b =
      `<div class="row mb12">${can('rh.edit') ? '<button class="btn" data-act="novoTrein">Registrar treinamento</button>' : ''}</div>` +
      tbl(
        [
          ['Funcionário', t => esc(funcNome(t.funcId))],
          ['Treinamento', t => esc(t.tipo)],
          ['Realizado', t => fd(t.data)],
          ['Validade', t => `${fd(t.validade)} ${pill(dl(diff(t.validade)), lvl(diff(t.validade), cfg().diasTrein))}`],
          ['Certificado', t => anexo(t.cert) || '—'],
          ...(podeApagar() ? [['', t => btnApagar('treinamentos', t.id, 'Apagar', 1)]] : [])
        ],
        all('treinamentos')
          .filter(t => fo(get('funcionarios', t.funcId) || {}))
          .sort(by(t => t.validade)),
        'Nenhum treinamento.'
      );
  if (T.cur === 'aso')
    b =
      `<div class="row mb12">${can('rh.edit') ? '<button class="btn" data-act="novoASO">Registrar ASO</button>' : ''}</div>` +
      tbl(
        [
          ['Funcionário', a => esc(funcNome(a.funcId))],
          ['Tipo', a => esc(a.tipo)],
          ['Data', a => fd(a.data)],
          ['Resultado', a => pill(a.resultado, a.resultado === 'Apto' ? 'g' : 'r')],
          [
            'Validade',
            a => (a.tipo === 'Demissional' ? '—' : `${fd(a.validade)} ${pill(dl(diff(a.validade)), lvl(diff(a.validade), cfg().diasASO))}`)
          ],
          ...(podeApagar() ? [['', a => btnApagar('asos', a.id, 'Apagar', 1)]] : [])
        ],
        all('asos')
          .filter(a => fo(get('funcionarios', a.funcId) || {}))
          .sort(by(a => a.validade)),
        'Nenhum ASO.'
      );
  if (T.cur === 'matriz') {
    const m = cfg().matriz;
    b =
      `<p class="mut sm">Treinamentos obrigatórios por função (edite em Configurações). ✓ = válido · ✗ = pendente ou vencido.</p>` +
      tbl(
        [
          ['Funcionário', f => `<b>${esc(f.nome)}</b><br><span class="sm mut">${esc(f.funcao)}</span>`],
          ...TREIN.map(t => [
            t,
            f => {
              const req = (m[f.funcao] || []).includes(t),
                ok = conf(f).trs.some(x => x.tipo === t && x.d >= 0);
              return req ? (ok ? pill('✓', 'g') : pill('✗', 'r')) : ok ? pill('✓', 'n') : '<span class="mut">·</span>';
            }
          ])
        ],
        fs.sort(by(f => f.funcao + f.nome))
      );
  }
  if (T.cur === 'acesso') {
    const qa = (UI.q.acesso || '').toLowerCase(),
      hit = qa.length > 1 ? fs.filter(f => (f.nome + ' ' + f.cpf).toLowerCase().includes(qa)) : [];
    b =
      `<div class="card"><h2>Catraca virtual</h2><p class="mut sm">Digite o nome ou CPF (ou use um leitor de crachá/QR que digite o código). A entrada é bloqueada automaticamente se ASO, treinamento obrigatório ou EPI estiverem vencidos.</p><input type="search" class="inp" id="qAc" data-q="acesso" placeholder="Nome ou CPF" value="${esc(UI.q.acesso || '')}" style="width:min(100%,460px)">
    ${
      hit
        .slice(0, 3)
        .map(f => {
          const k = conf(f);
          return `<div class="mt14"><div class="big ${k.liberado ? 'g' : 'r'}">${k.liberado ? 'LIBERADO' : 'BLOQUEADO'}</div><p><b>${esc(f.nome)}</b> · ${esc(f.funcao)} · ${esc(obraNome(f.obraId))}</p>${k.mot.length ? `<p class="r sm">${k.mot.map(esc).join(' · ')}</p>` : ''}</div>`;
        })
        .join('') || (qa.length > 1 ? '<p class="mut">Ninguém encontrado.</p>' : '')
    }</div>
    <h2 class="h19">Bloqueados hoje</h2>` +
      tbl(
        [
          ['Funcionário', f => `<b>${esc(f.nome)}</b>`],
          ['Obra', f => esc(obraNome(f.obraId))],
          ['Motivos', f => conf(f).mot.map(esc).join(' · ')]
        ],
        fs.filter(f => !conf(f).liberado),
        'Ninguém bloqueado.'
      );
  }
  if (T.cur === 'ocorr')
    b =
      `<div class="row mb12">${can('rh.ocorr') ? '<button class="btn" data-act="novaOcorr">Registrar ocorrência</button>' : ''}</div>` +
      tbl(
        [
          ['Data', o => fd(o.data) + (o.fim ? ' → ' + fd(o.fim) : '')],
          ['Funcionário', o => esc(funcNome(o.funcId))],
          ['Tipo', o => pill(o.tipo, /Advert|Susp|Acid/.test(o.tipo) ? 'r' : '')],
          ['Descrição', o => esc(o.descricao)],
          ...(podeApagar() ? [['', o => btnApagar('ocorrencias', o.id, 'Apagar', 1)]] : [])
        ],
        all('ocorrencias')
          .filter(fo)
          .sort(by(o => o.data, -1)),
        'Nenhuma ocorrência registrada.'
      );
  if (T.cur === 'deslig') b = tabelaFunc(all('funcionarios').filter(f => f.status === 'Desligado'));
  return head('RH', `${fs.length} funcionários ativos · ${fs.filter(f => !conf(f).liberado).length} com acesso bloqueado`, bt) + T.html + b;
};
