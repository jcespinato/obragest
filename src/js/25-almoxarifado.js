// ================= ALMOXARIFADO =================
function novoPat(off = 0) {
  const n = all('ativos').map(a => +String(a.codigo || '').replace(/\D/g, '') || 0);
  return 'PAT-' + pad(Math.max(0, ...n) + 1 + off, 4);
}
const FATIVO = [
  ['codigo', 'Código patrimonial', 'text', 0, '*'],
  ['nome', 'Descrição', 'text', 0, '*'],
  ['categoria', 'Categoria', 'sel', ['Ferramenta', 'Máquina', 'Equipamento', 'Veículo', 'Andaime / escora']],
  ['local', 'Localização atual', 'sel', 'local'],
  ['aquisicao', 'Data de aquisição', 'date'],
  ['valor', 'Valor de aquisição', 'money'],
  ['fornecedor', 'Fornecedor', 'list', 'forn'],
  ['status', 'Situação', 'sel', ['Disponível', 'Em manutenção', 'Baixado']],
  ['_m', 'Manutenção preventiva', 'hr'],
  ['horimetro', 'Horímetro / km atual', 'num'],
  ['intervaloH', 'Preventiva a cada (h ou km)', 'num'],
  ['ultManutH', 'Horímetro na última preventiva', 'num'],
  ['intervaloDias', 'Ou a cada (dias)', 'num'],
  ['ultManutData', 'Data da última preventiva', 'date'],
  ['foto', 'Foto', 'anexo']
];
A.novoAtivo = () =>
  openForm({
    title: 'Cadastrar ativo',
    fields: FATIVO,
    obj: { codigo: novoPat(), categoria: 'Ferramenta', local: 'deposito', status: 'Disponível', aquisicao: today() },
    onSave: o => put('ativos', o)
  });
A.editAtivo = d => openForm({ title: 'Editar ativo', fields: FATIVO, obj: get('ativos', d.id), onSave: o => put('ativos', o) });
A.verAtivo = async d => {
  const a = get('ativos', d.id),
    mv = all('movs')
      .filter(m => m.ativoId === a.id)
      .sort(by(m => m.data + m.criado, -1)),
    mt = all('manut')
      .filter(m => m.ativoId === a.id)
      .sort(by(m => m.data, -1)),
    ms = manutStatus(a);
  modal(`<h3>${esc(a.codigo)} · ${esc(a.nome)}</h3><p class="mut">${esc(a.categoria)} · ${esc(ativosLocal(a.local))} · ${a.respId ? 'com ' + esc(funcNome(a.respId)) + ' desde ' + fd(a.retirada) : esc(a.status)}${ms ? ' · preventiva: ' + esc(ms.txt) : ''}</p>
  <div class="row" style="align-items:center;gap:16px"><div class="lbl" id="qrBox"><span class="qr mut sm">Gerando QR…</span><div><b style="font-size:18px">${esc(a.codigo)}</b><br>${esc(a.nome)}<br><small>${esc(cfg().empresa || 'ObraGest')}</small></div></div>${a.foto ? anexo(a.foto) : ''}</div>
  <h3 class="h16">Linha do tempo</h3>${tbl(
    [
      ['Data', m => fd(m.data)],
      ['Movimento', m => esc(m.tipo)],
      ['De → para', m => esc(ativosLocal(m.de)) + ' → ' + esc(ativosLocal(m.para))],
      ['Pessoa', m => esc(m.resp ? funcNome(m.resp) : m.solicitante || '—') + (m.assin ? ' ' + pill('assinado', 'g') : '')]
    ],
    mv,
    'Sem movimentações.'
  )}
  <h3 class="h16">Manutenções e custo de operação: ${brl(sum(mt, m => m.custo))}</h3>${tbl(
    [
      ['Data', m => fd(m.data)],
      ['Tipo', m => esc(m.tipo)],
      ['Descrição', m => esc(m.descricao)],
      ['Custo', m => brl(m.custo), 'n']
    ],
    mt,
    'Nenhuma manutenção.'
  )}
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('ativos', a.id, 'Apagar')}<button class="btn s" data-act="baixQR" data-id="${esc(a.id)}">Baixar etiqueta</button>${can('almox.edit') ? `<button class="btn s" data-act="novaManut" data-id="${esc(a.id)}">Manutenção / abastecimento</button><button class="btn s" data-act="editAtivo" data-id="${esc(a.id)}">Editar</button>` : ''}${can('almox.transf') ? `<button class="btn s" data-act="transf" data-id="${esc(a.id)}">Transferir</button>` : ''}${can('almox.uso') || can('almox.edit') ? (a.respId ? `<button class="btn" data-act="checkin" data-id="${esc(a.id)}">Registrar devolução</button>` : `<button class="btn" data-act="checkout" data-id="${esc(a.id)}">Registrar retirada</button>`) : ''}</div>`);
  try {
    await lib(QR_URL);
    const q = qrcode(0, 'M');
    q.addData('OBRAGEST:' + a.codigo);
    q.make();
    const b = $('#qrBox .qr');
    if (b) {
      b.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2 });
      b.classList.remove('mut');
    }
  } catch (e) {
    const b = $('#qrBox .qr');
    if (b) b.textContent = 'QR indisponível';
  }
};
A.baixQR = async d => {
  const a = get('ativos', d.id);
  try {
    await lib(QR_URL);
    const q = qrcode(0, 'M');
    q.addData('OBRAGEST:' + a.codigo);
    q.make();
    const svg = q.createSvgTag({ cellSize: 6, margin: 3 }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    await salvarArquivo(`etiqueta-${a.codigo}.svg`, new Blob([svg], { type: 'image/svg+xml' }), a.codigo);
  } catch (e) {
    toast('Não foi possível gerar a etiqueta');
  }
};
A.checkout = d => {
  const a = get('ativos', d.id);
  openForm({
    title: 'Retirada — ' + a.nome,
    sub: 'Check-out com assinatura do funcionário responsável.',
    fields: [
      ['resp', 'Funcionário', 'sel', 'func'],
      ['data', 'Data', 'date', 0, '*'],
      ['assin', 'Funcionário confirmou a retirada', 'bool'],
      ['assinNome', 'Nome digitado pelo funcionário']
    ],
    obj: { data: today() },
    ok: 'Registrar retirada',
    onSave: async r => {
      if (!r.resp) throw 'Escolha o funcionário.';
      if (!r.assin || !r.assinNome) throw 'A retirada precisa da confirmação e do nome do funcionário.';
      await put('movs', { ativoId: a.id, tipo: 'Retirada', data: r.data, de: a.local, para: a.local, resp: r.resp, assin: r.assinNome });
      const n = clone(a);
      n.respId = r.resp;
      n.retirada = r.data;
      await put('ativos', n, 'Retirada');
    }
  });
};
A.checkin = async d => {
  const a = get('ativos', d.id);
  if (!(await ask(`Confirmar devolução de ${a.nome} por ${funcNome(a.respId)}?`, 'Confirmar devolução'))) return;
  await put('movs', { ativoId: a.id, tipo: 'Devolução', data: today(), de: a.local, para: a.local, resp: a.respId });
  const n = clone(a);
  n.respId = '';
  n.retirada = '';
  await put('ativos', n, 'Devolução');
  toast('Devolução registrada');
};
A.transf = d => {
  const a = get('ativos', d.id);
  openForm({
    title: 'Transferir — ' + a.nome,
    fields: [
      ['para', 'Destino', 'sel', 'local'],
      ['data', 'Data de saída', 'date', 0, '*'],
      ['solicitante', 'Quem solicitou', 'text', 0, '*'],
      ['autorizou', 'Quem autorizou', 'text', 0, '*'],
      ['retorno', 'Previsão de retorno', 'date']
    ],
    obj: { data: today(), solicitante: '', para: a.local === 'deposito' ? (OPT.obra()[0] || [''])[0] : 'deposito' },
    ok: 'Transferir',
    onSave: async r => {
      if (r.para === a.local) throw 'O destino é o local atual.';
      await put('movs', {
        ativoId: a.id,
        tipo: 'Transferência',
        data: r.data,
        de: a.local,
        para: r.para,
        solicitante: r.solicitante,
        autorizou: r.autorizou,
        retorno: r.retorno
      });
      const n = clone(a);
      n.local = r.para;
      n.desde = r.data;
      await put('ativos', n, 'Transferiu para ' + ativosLocal(r.para));
    }
  });
};
A.novaManut = d => {
  const a = get('ativos', d.id);
  openForm({
    title: 'Manutenção — ' + a.nome,
    sub: 'Custos entram automaticamente em Contas a pagar.',
    fields: [
      ['tipo', 'Tipo', 'sel', ['Preventiva', 'Corretiva', 'Abastecimento', 'Pneus (troca/rodízio)']],
      ['data', 'Data', 'date', 0, '*'],
      ['horimetro', 'Horímetro / km no momento', 'num'],
      ['litros', 'Litros (abastecimento)', 'num'],
      ['custo', 'Custo (R$)', 'money'],
      ['fornecedor', 'Oficina / fornecedor', 'list', 'forn'],
      ['venc', 'Vencimento do pagamento', 'date'],
      ['descricao', 'Descrição do serviço', 'area', 0, '*']
    ],
    obj: { tipo: 'Preventiva', data: today(), horimetro: a.horimetro, venc: addD(today(), 15) },
    onSave: async m => {
      m.ativoId = a.id;
      const n = clone(a);
      if (+m.horimetro) n.horimetro = +m.horimetro;
      if (m.tipo === 'Preventiva') {
        n.ultManutH = +m.horimetro || n.horimetro || 0;
        n.ultManutData = m.data;
      }
      if (+m.custo > 0) {
        const ob = get('obras', a.local);
        const l = await put('lancamentos', {
          tipo: 'pagar',
          obraId: ob ? ob.id : '',
          cc: ob ? ob.cc : cfg().ccCorp[2] || cfg().ccCorp[0],
          fornecedor: m.fornecedor,
          descricao: `${m.tipo} — ${a.codigo} ${a.nome}`,
          valor: +m.custo,
          venc: m.venc || m.data,
          forma: 'Boleto',
          valorPago: 0,
          origem: 'manutencao'
        });
        m.lancId = l.id;
      }
      await put('manut', m);
      await put('ativos', n, 'Atualizou manutenção');
    }
  });
};
function tabelaAtivos(as) {
  return tbl(
    [
      ['Código', a => `<a href="#" data-act="verAtivo" data-id="${esc(a.id)}"><b>${esc(a.codigo)}</b></a>`],
      ['Ativo', a => `${esc(a.nome)}<br><span class="sm mut">${esc(a.categoria)}</span>`],
      ['Local', a => esc(ativosLocal(a.local))],
      [
        'Com quem',
        a =>
          a.respId
            ? `${esc(funcNome(a.respId))}<br><span class="sm mut">desde ${fd(a.retirada)}</span>`
            : '<span class="mut">no local</span>'
      ],
      [
        'Preventiva',
        a => {
          const m = manutStatus(a);
          return m ? pill(m.txt, m.lvl) : '—';
        }
      ],
      ['Situação', a => pill(a.status, a.status === 'Disponível' ? 'g' : a.status === 'Baixado' ? 'n' : 'y')]
    ],
    as.sort(by(a => a.codigo)),
    'Nenhum ativo neste local.'
  );
}
VIEWS.almoxarifado = () => {
  if (!can('v:almox')) return noAccess();
  const AT = all('ativos').filter(a => a.status !== 'Baixado' && (!UI.obra || a.local === UI.obra)),
    q = (UI.q.alm || '').toLowerCase();
  const T = tabs('almox', [
    ['pedobras', 'Pedidos das obras'],
    ['ativos', 'Ativos'],
    ['emp', 'Empréstimos'],
    ['manut', 'Manutenção e frota'],
    ['inv', 'Inventário'],
    ['ind', 'Indicadores'],
    ['mov', 'Movimentações']
  ]);
  let b = '';
  if (T.cur === 'pedobras') b = pedObrasHTML();
  if (T.cur === 'ativos')
    b =
      `<div class="row mb12"><input type="search" id="qAlm" data-q="alm" placeholder="Buscar código ou descrição" value="${esc(UI.q.alm || '')}"><button class="btn s" data-act="expAtv">Exportar</button></div>` +
      tabelaAtivos(AT.filter(a => !q || (a.codigo + ' ' + a.nome).toLowerCase().includes(q)));
  if (T.cur === 'emp')
    b = tbl(
      [
        ['Ativo', a => `<a href="#" data-act="verAtivo" data-id="${esc(a.id)}"><b>${esc(a.codigo)}</b></a> ${esc(a.nome)}`],
        ['Com', a => esc(funcNome(a.respId))],
        ['Local', a => esc(ativosLocal(a.local))],
        [
          'Retirado em',
          a => {
            const d = -diff(a.retirada);
            return fd(a.retirada) + ' ' + pill(d + ' dias', d > cfg().diasEmprestimo ? 'y' : 'g');
          }
        ],
        [
          '',
          a =>
            can('almox.uso') || can('almox.edit')
              ? `<button class="btn s sm" data-act="checkin" data-id="${esc(a.id)}">Devolução</button>`
              : ''
        ]
      ],
      AT.filter(a => a.respId).sort(by(a => a.retirada)),
      'Nenhum item emprestado no momento.'
    );
  if (T.cur === 'manut') {
    const M = all('manut')
      .filter(m => AT.some(a => a.id === m.ativoId))
      .sort(by(m => m.data, -1));
    const pr = AT.filter(a => manutStatus(a)).sort(by(a => ({ r: 0, y: 1, g: 2 })[manutStatus(a).lvl]));
    b =
      `<div class="grid2"><div class="card"><h2>Agenda de preventivas</h2>${tbl(
        [
          ['Ativo', a => `<a href="#" data-act="verAtivo" data-id="${esc(a.id)}">${esc(a.codigo)}</a> ${esc(a.nome)}`],
          [
            'Situação',
            a => {
              const m = manutStatus(a);
              return pill(m.txt, m.lvl);
            }
          ]
        ],
        pr,
        'Nenhum ativo com preventiva programada.'
      )}</div>
    <div class="card"><h2>Custo de operação por equipamento</h2>${tbl(
      [
        ['Ativo', a => esc(a.codigo + ' ' + a.nome)],
        [
          'Combustível',
          a => {
            const l = all('manut').filter(m => m.ativoId === a.id && m.tipo === 'Abastecimento');
            return l.length ? num(sum(l, m => m.litros)) + ' L' : '—';
          },
          'n'
        ],
        [
          'Custo total',
          a =>
            brl(
              sum(
                all('manut').filter(m => m.ativoId === a.id),
                m => m.custo
              )
            ),
          'n'
        ],
        ['Valor do bem', a => brl(a.valor), 'n']
      ],
      AT.filter(a => all('manut').some(m => m.ativoId === a.id)).sort(
        by(
          a =>
            sum(
              all('manut').filter(m => m.ativoId === a.id),
              m => m.custo
            ),
          -1
        )
      ),
      'Sem custos registrados.'
    )}<p class="sm mut">Quando o custo acumulado se aproxima do valor do bem, avalie reposição em vez de conserto.</p></div></div><h2 class="h19">Histórico</h2>` +
      tbl(
        [
          ['Data', m => fd(m.data)],
          ['Ativo', m => esc((get('ativos', m.ativoId) || {}).codigo + ' ' + ((get('ativos', m.ativoId) || {}).nome || ''))],
          ['Tipo', m => pill(m.tipo, m.tipo === 'Corretiva' ? 'r' : '')],
          ['Descrição', m => esc(m.descricao)],
          ['Custo', m => brl(m.custo), 'n']
        ],
        M,
        'Nenhuma manutenção.'
      );
  }
  if (T.cur === 'inv') {
    b = `<div class="card"><h2>Inventário físico</h2><p class="mut sm">Escolha o local e leia as etiquetas com o leitor (ou digite os códigos, um por linha). O sistema aponta o que falta, o que sobra e o que não está cadastrado.</p><div class="frm"><div class="grid"><label class="fld">Local conferido<select id="invL">${OPT.local()
      .map(([a, c]) => `<option value="${esc(a)}"${a === (UI.obra || 'deposito') ? ' selected' : ''}>${esc(c)}</option>`)
      .join(
        ''
      )}</select></label><label class="fld w">Códigos lidos<textarea id="invT" placeholder="PAT-0001&#10;PAT-0002"></textarea></label></div></div><div class="acts"><button class="btn" data-act="inv">Conferir</button></div><div id="invRes"></div></div>`;
  }
  if (T.cur === 'ind') {
    const dep = AT.filter(a => a.local === 'deposito' && !a.respId),
      ocioso = dep.filter(a => {
        const s = a.desde || a.aquisicao;
        return s && -diff(s) > 30;
      });
    const porLocal = OPT.local()
      .map(([id, n]) => ({
        n,
        q: AT.filter(a => a.local === id).length,
        v: sum(
          AT.filter(a => a.local === id),
          a => a.valor
        )
      }))
      .filter(x => x.q);
    b = `<div class="kpis">${kpi('Ativos em uso', num(AT.filter(a => a.local !== 'deposito' || a.respId).length), 'de ' + AT.length)}${kpi('Taxa de utilização', num(pct(AT.filter(a => a.local !== 'deposito' || a.respId).length, AT.length), 0) + '%', 'em obra ou emprestados')}${kpi('Parados há +30 dias', num(ocioso.length), brlk(sum(ocioso, a => a.valor)) + ' imobilizados', ocioso.length ? 'y' : '')}${kpi('Valor do patrimônio', brlk(sum(AT, a => a.valor)))}</div>
    <div class="grid2"><div class="card"><h2>Ativos por local</h2>${porLocal.map(x => `<div class="bars" style="margin-bottom:8px"><span><b>${esc(x.n)}</b><em>${x.q} itens · ${brlk(x.v)}</em></span>${bar(pct(x.q, AT.length))}</div>`).join('')}</div><div class="card"><h2>Parados no depósito</h2><p class="sm mut">Candidatos a venda, aluguel para terceiros ou a evitar nova compra.</p>${tbl(
      [
        ['Ativo', a => esc(a.codigo + ' ' + a.nome)],
        ['Parado desde', a => fd(a.desde || a.aquisicao)]
      ],
      ocioso,
      'Nenhum ativo parado.'
    )}</div></div>`;
  }
  if (T.cur === 'mov')
    b = tbl(
      [
        ['Data', m => fd(m.data)],
        ['Ativo', m => esc(((get('ativos', m.ativoId) || {}).codigo || '') + ' ' + ((get('ativos', m.ativoId) || {}).nome || ''))],
        ['Tipo', m => esc(m.tipo)],
        ['De → para', m => esc(ativosLocal(m.de)) + ' → ' + esc(ativosLocal(m.para))],
        ['Solicitou / autorizou', m => esc(m.solicitante || funcNome(m.resp)) + (m.autorizou ? ' / ' + esc(m.autorizou) : '')],
        ['Retorno previsto', m => fd(m.retorno)]
      ],
      all('movs')
        .filter(m => !UI.obra || m.de === UI.obra || m.para === UI.obra)
        .sort(by(m => m.data + (m.criado || ''), -1))
        .slice(0, 200),
      'Nenhuma movimentação.'
    );
  return (
    head(
      'Almoxarifado',
      `${AT.length} ativos · ${AT.filter(a => a.respId).length} emprestados`,
      can('almox.edit') ? '<button class="btn" data-act="novoAtivo">Cadastrar ativo</button>' : ''
    ) +
    T.html +
    b
  );
};
A.expAtv = () =>
  exportar(
    'ativos',
    all('ativos').map(a => ({
      Código: a.codigo,
      Descrição: a.nome,
      Categoria: a.categoria,
      Local: ativosLocal(a.local),
      'Com quem': a.respId ? funcNome(a.respId) : '',
      Situação: a.status,
      Aquisição: fd(a.aquisicao),
      Valor: +a.valor || 0,
      Fornecedor: a.fornecedor || ''
    }))
  );
A.inv = () => {
  const L = $('#invL').value,
    cods = [
      ...new Set(
        $('#invT')
          .value.split(/[\s,;]+/)
          .map(s =>
            s
              .replace(/^OBRAGEST:/i, '')
              .trim()
              .toUpperCase()
          )
          .filter(Boolean)
      )
    ];
  const esp = all('ativos').filter(a => a.local === L && a.status !== 'Baixado'),
    porCod = c => all('ativos').find(a => String(a.codigo).toUpperCase() === c);
  const falta = esp.filter(a => !cods.includes(String(a.codigo).toUpperCase())),
    sobra = cods.map(porCod).filter(a => a && a.local !== L),
    nc = cods.filter(c => !porCod(c));
  $('#invRes').innerHTML =
    `<div class="kpis mt14">${kpi('Conferidos', num(cods.length - nc.length - sobra.length), 'de ' + esp.length + ' esperados', '')}${kpi('Faltando', num(falta.length), '', falta.length ? 'r' : '')}${kpi('Fora do local cadastrado', num(sobra.length), '', sobra.length ? 'y' : '')}${kpi('Não cadastrados', num(nc.length), '', nc.length ? 'y' : '')}</div>` +
    (falta.length
      ? '<h3>Faltando</h3>' +
        tbl(
          [
            ['Código', a => esc(a.codigo)],
            ['Ativo', a => esc(a.nome)],
            ['Com quem', a => (a.respId ? esc(funcNome(a.respId)) : '—')]
          ],
          falta
        )
      : '') +
    (sobra.length
      ? '<h3>Encontrados aqui, mas cadastrados em outro local</h3>' +
        tbl(
          [
            ['Código', a => esc(a.codigo)],
            ['Ativo', a => esc(a.nome)],
            ['Cadastrado em', a => esc(ativosLocal(a.local))]
          ],
          sobra
        ) +
        (can('almox.edit')
          ? `<div class="acts"><button class="btn s" id="invFix">Corrigir localização dos ${sobra.length}</button></div>`
          : '')
      : '') +
    (nc.length ? `<p class="sm">Códigos não cadastrados: ${nc.map(esc).join(', ')}</p>` : '');
  const fx = $('#invFix');
  if (fx)
    fx.onclick = async () => {
      for (const a of sobra) {
        await put('movs', { ativoId: a.id, tipo: 'Ajuste de inventário', data: today(), de: a.local, para: L });
        const n = clone(a);
        n.local = L;
        n.desde = today();
        await put('ativos', n, 'Ajuste de inventário');
      }
      toast('Localizações corrigidas');
      A.inv();
    };
};

// ----- pedidos de ferramentas vindos das obras -----
function pedObrasHTML() {
  const P = all('pedferr').filter(fo),
    ab = P.filter(p => ['Solicitado', 'Separado'].includes(p.status)).sort(by(p => p.dataNec)),
    out = P.filter(p => !['Solicitado', 'Separado'].includes(p.status))
      .sort(by(p => p.upd || '', -1))
      .slice(0, 30);
  const ed = can('almox.edit') || can('almox.transf');
  return (
    `<p class="sm mut">Pedidos feitos pelos mestres de obras. Ao atender, escolha quais itens vão: a transferência para a obra é registrada sozinha. Se não tiver no almoxarifado, mande para Compras.</p>` +
    tbl(
      [
        ['Obra', p => `<b>${esc(obraNome(p.obraId))}</b>`],
        ['Ferramenta', p => esc(p.item) + ' × ' + num(p.qtd) + (p.obs ? '<br><span class="sm mut">' + esc(p.obs) + '</span>' : '')],
        ['Precisa até', p => fd(p.dataNec) + ' ' + pill(dl(diff(p.dataNec)).replace('vence', 'prazo'), lvl(diff(p.dataNec), 1))],
        ['Usar até', p => fd(p.ate)],
        ['Pedido por', p => esc(quem(p.solicitante))],
        [
          '',
          p =>
            ed
              ? `<button class="btn sm" data-act="pfAtender" data-id="${esc(p.id)}">Atender</button> <button class="btn s sm" data-act="pfComprar" data-id="${esc(p.id)}">Comprar</button> <button class="btn d sm" data-act="pfRecusar" data-id="${esc(p.id)}">Recusar</button>`
              : ''
        ]
      ],
      ab,
      'Nenhum pedido de ferramenta aguardando.'
    ) +
    (out.length
      ? '<h2 class="h19">Atendidos recentemente</h2>' +
        tbl(
          [
            ['Obra', p => esc(obraNome(p.obraId))],
            ['Ferramenta', p => esc(p.item) + ' × ' + num(p.qtd)],
            ['Situação', p => pill(p.status, p.status === 'Recebido' ? 'g' : p.status === 'Recusado' ? 'r' : '')],
            [
              'Itens enviados',
              p => (p.ativoIds || []).map(i => esc((get('ativos', i) || {}).codigo || '')).join(', ') || esc(p.motivo || '')
            ]
          ],
          out
        )
      : '')
  );
}
A.pfAtender = d => {
  const p = get('pedferr', d.id),
    tk = normTxt(p.item)
      .split(' ')
      .filter(t => t.length > 2);
  const disp = all('ativos')
    .filter(a => a.status !== 'Baixado' && a.local !== p.obraId && !a.respId)
    .map(a => ({ a, s: tk.filter(t => normTxt(a.nome).includes(t)).length }))
    .sort((x, y) => y.s - x.s || (x.a.codigo > y.a.codigo ? 1 : -1))
    .slice(0, 40);
  if (!disp.length) {
    toast('Nada disponível no almoxarifado ou em outras obras — use “Comprar”');
    return;
  }
  openForm({
    title: `Atender: ${p.item} × ${p.qtd} → ${obraNome(p.obraId)}`,
    sub: 'Marque os itens que vão para a obra (os mais parecidos com o pedido aparecem primeiro).',
    fields: [
      ...disp.map(({ a }) => ['a_' + a.id, `${a.codigo} · ${a.nome} — ${ativosLocal(a.local)}`, 'bool', 0, 'w']),
      ['autorizou', 'Quem autorizou', 'text', 0, '*'],
      ['data', 'Data de saída', 'date', 0, '*']
    ],
    obj: { data: today(), autorizou: me.name || '' },
    ok: 'Enviar para a obra',
    onSave: async r => {
      const sel = disp.filter(({ a }) => r['a_' + a.id]).map(x => x.a);
      if (!sel.length) throw 'Marque pelo menos um item.';
      for (const a of sel) {
        await put('movs', {
          ativoId: a.id,
          tipo: 'Transferência',
          data: r.data,
          de: a.local,
          para: p.obraId,
          solicitante: quem(p.solicitante),
          autorizou: r.autorizou,
          retorno: p.ate || '',
          pedferrId: p.id
        });
        const n = clone(a);
        n.local = p.obraId;
        n.desde = r.data;
        await put('ativos', n, 'Enviado para ' + obraNome(p.obraId));
      }
      const n = clone(p);
      n.status = 'Enviado';
      n.ativoIds = sel.map(a => a.id);
      n.enviadoEm = r.data;
      n.hist = [...(n.hist || []), { s: 'Enviado', d: r.data, u: me.id }];
      await put('pedferr', n, 'Atendeu pedido de ferramenta');
    },
    done: 'Enviado para a obra'
  });
};
A.pfComprar = async d => {
  const p = get('pedferr', d.id);
  if (!(await ask(`Mandar “${p.item} × ${p.qtd}” para Compras?`, 'Enviar para Compras'))) return;
  const ped = await put(
    'pedidos',
    {
      obraId: p.obraId,
      item: p.item,
      qtd: +p.qtd || 1,
      unid: 'un',
      dataNec: p.dataNec,
      tipoItem: 'ativo',
      status: 'Solicitado',
      cc: get('obras', p.obraId)?.cc,
      cotacoes: [],
      justif: 'Pedido de ferramenta da obra' + (p.obs ? ': ' + p.obs : ''),
      hist: [{ s: 'Solicitado', d: today(), u: me.id }],
      solicitante: p.solicitante
    },
    'Ferramenta enviada para compra'
  );
  const n = clone(p);
  n.status = 'Encaminhado para compra';
  n.pedidoId = ped.id;
  n.hist = [...(n.hist || []), { s: 'Encaminhado para compra', d: today(), u: me.id }];
  await put('pedferr', n, 'Encaminhou para compra');
  toast('Enviado para Compras');
};
A.pfRecusar = d => {
  const p = get('pedferr', d.id);
  openForm({
    title: 'Recusar pedido — ' + p.item,
    fields: [['motivo', 'Motivo (o mestre vai ver)', 'area', 0, '*']],
    obj: {},
    ok: 'Recusar',
    onSave: async r => {
      const n = clone(p);
      n.status = 'Recusado';
      n.motivo = r.motivo;
      n.hist = [...(n.hist || []), { s: 'Recusado', d: today(), u: me.id }];
      await put('pedferr', n, 'Recusou pedido de ferramenta');
    }
  });
};
