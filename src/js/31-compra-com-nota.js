// ================= COMPRA COM NOTA FISCAL (XML, PDF ou foto — lidos no navegador, sem inteligência artificial) =================
const PDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  PDFW_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const TPAG = {
  '01': 'Dinheiro',
  '02': 'Cheque',
  '03': 'Cartão',
  '04': 'Cartão',
  15: 'Boleto',
  16: 'Transferência',
  17: 'PIX',
  18: 'Transferência'
};
const precisaAut = l => l.autFin === 'pendente' && !l.cancelado;
async function lerNota(f, st) {
  const nome = f.name.toLowerCase();
  if (nome.endsWith('.xml') || /xml/.test(f.type)) {
    st('Lendo o XML…');
    const n = parseNFe(await f.text());
    n.origem = 'xml';
    n.vNF = n.vNF || sum(n.itens, i => i.total);
    return n;
  }
  // PDF e foto: leitura no próprio navegador (31e-leitura-nota.js), sem enviar o arquivo para fora
  return lerNotaLocal(f, st);
}
function notasHTML() {
  const f = UI.q.notaF || 'todas',
    q = (UI.q.notas || '').toLowerCase();
  const finSt = n => {
    const ls = pagsDaNota(n);
    if (!ls.length) return pill('—', 'n');
    if (ls.some(l => l.autFin === 'recusada')) return pill('Devolvida pelo Financeiro', 'r');
    if (ls.some(precisaAut)) return pill('Aguardando Financeiro', 'y');
    if (ls.every(l => !aberto(l))) return pill('Paga', 'g');
    return pill('Autorizada · a pagar', '');
  };
  const N0 = all('notas').filter(n => !n.obraId || fo(n));
  const L = N0.filter(n => ccOk('notaCC', n))
    .filter(
      n =>
        f === 'todas' ||
        (f === 'classificar'
          ? n.status === 'A classificar'
          : f === 'aut'
            ? (n.lancIds || []).some(i => {
                const l = get('lancamentos', i);
                return l && precisaAut(l);
              })
            : f === 'dev'
              ? n.status === 'Devolvida pelo Financeiro'
              : f === 'semnota'
                ? n.semNota
                : true)
    )
    .filter(
      n =>
        !q || (n.fornecedor + ' ' + n.nf + ' ' + n.descricao + ' ' + (n.solicitante || '') + ' ' + (n.cc || '')).toLowerCase().includes(q)
    )
    .sort(by(n => n.data + (n.criado || ''), -1));
  return (
    `<div class="row mb12"><select class="inp wauto" data-ch="notaF">${[
      ['todas', 'Todas'],
      ['classificar', 'Faltam dados (a classificar)'],
      ['aut', 'Aguardando o Financeiro'],
      ['semnota', 'Esperando a nota fiscal'],
      ['dev', 'Devolvidas pelo Financeiro']
    ]
      .map(([a, c]) => `<option value="${a}"${a === f ? ' selected' : ''}>${c}</option>`)
      .join(
        ''
      )}</select><input type="search" id="qNotas" data-q="notas" placeholder="Fornecedor, NF, item, quem pediu" value="${esc(UI.q.notas || '')}">${ccSel('notaCC', N0)}${can('compras.nota') ? '<button class="btn o" data-act="notaNova">Lançar compra</button>' : ''}</div><p class="sm mut">Compras já feitas, com a nota fiscal ou ainda sem ela. Cada uma guarda os itens, a nota (XML/PDF), o boleto e os anexos, e gera as contas a pagar que o Financeiro autoriza e paga. A compra lançada sem nota fica “Esperando a nota fiscal” até o Compras colocar a nota.</p>` +
    tbl(
      [
        ['Data', n => fd(n.data)],
        [
          'Compra',
          n =>
            `<a href="#" data-act="notaVer" data-id="${esc(n.id)}"><b>${esc(n.fornecedor)}</b></a><br><span class="sm mut">${n.semNota ? 'sem nota fiscal ainda' : 'NF ' + esc(n.nf || 's/n')} · ${esc(n.descricao || '')}</span>`
        ],
        ['Obra / CC', n => esc(n.obraId ? obraNome(n.obraId) : '') + '<br><span class="sm mut">' + esc(n.cc || '') + '</span>'],
        ['Pediu / comprou', n => esc(n.solicitante || '—') + '<br><span class="sm mut">' + esc(n.comprador || '') + '</span>'],
        ['Total', n => brl(n.total), 'n'],
        ['Pagamento', n => esc(n.condicao || '')],
        [
          'Dados',
          n =>
            n.semNota
              ? pill('Esperando a nota fiscal', 'y')
              : pill(
                  n.status === 'Classificada' ? 'Completo' : n.status,
                  n.status === 'Classificada' ? 'g' : n.status === 'A classificar' ? 'y' : 'r'
                )
        ],
        ['Financeiro', finSt],
        [
          'Arquivos',
          n =>
            arqNota(n)
              .map(([t, a]) => `<span class="sm">${esc(t)}: ${anexo(a)}</span>`)
              .join('<br>') || '—'
        ]
      ],
      L,
      'Nenhuma compra com nota lançada ainda.'
    )
  );
}
const arqNota = n =>
  [
    n.arquivo && n.arquivo.id && ['Nota', n.arquivo],
    n.boleto && n.boleto.id && ['Boleto', n.boleto],
    ...(n.outros || []).map(x => ['Anexo', x])
  ].filter(Boolean);
A.notaF = (d, t) => {
  UI.q.notaF = t.value;
  render();
};
A.notaVer = d => {
  const n = get('notas', d.id);
  if (!n) return;
  const ls = pagsDaNota(n),
    pode = can('compras.edit') || n.criadoPor === me.id,
    tp = r2(sum(ls, l => (l.cancelado ? 0 : +l.valor || 0)));
  modal(`<h3>${esc(n.fornecedor)} — ${n.semNota ? 'compra sem nota fiscal ainda' : 'NF ' + esc(n.nf || 's/n')}</h3><p class="mut">${fd(n.data)} · ${brl(n.total)} · ${esc(n.condicao || '')} ${n.semNota ? pill('Esperando a nota fiscal', 'y') : pill(n.status === 'Classificada' ? 'Dados completos' : n.status, n.status === 'Classificada' ? 'g' : 'y')}${n.juntada ? ' ' + pill('compras juntadas', 'n') : ''}${n.origem === 'ia' || n.origem === 'pdf' || n.origem === 'foto' ? ' ' + pill(n.origem === 'foto' ? 'lida da foto' : 'lida do PDF', 'n') : n.origem === 'xml' ? ' ' + pill('lida do XML', 'n') : ''}</p>${n.recusa ? `<p class="r sm"><b>Devolvida pelo Financeiro:</b> ${esc(n.recusa)}</p>` : ''}
  ${tbl(
    [
      ['Campo', x => esc(x[0])],
      ['', x => x[1]]
    ],
    [
      ['Obra / centro de custo', esc(n.obraId ? obraNome(n.obraId) : '—') + ' · ' + esc(n.cc || '—')],
      ['Quem pediu', esc(n.solicitante || '—')],
      ['Quem comprou', esc(n.comprador || '—')],
      ['Lançada por', esc(quem(n.criadoPor)) + ' em ' + fd((n.criado || '').slice(0, 10))],
      ['Fornecedor', esc(fmtCnpj(n.cnpj) || '—') + (n.ie ? ' · IE ' + esc(n.ie) : '') + (n.uf ? ' · ' + esc(n.uf) : '')],
      [
        'Nota',
        esc((MOD_NF.find(m => m[0] === (n.modelo || '55')) || ['', 'NF-e'])[1]) +
          ` · nº ${esc(n.nf || 's/n')}${n.serie ? ' série ' + esc(n.serie) : ''}<br><span class="sm">emissão ${fd(n.data)} · entrada ${fd(n.dtEnt || n.data)}${n.chave ? ' · chave ' + esc(n.chave) : ''}</span>`
      ],
      [
        'Totais',
        `produtos ${brl(n.vProd ?? n.total)}${+n.vDesc ? ' · desconto ' + brl(n.vDesc) : ''}${+n.vFrete ? ' · frete ' + brl(n.vFrete) : ''}${+n.vSeg ? ' · seguro ' + brl(n.vSeg) : ''}${+n.vOutro ? ' · outras ' + brl(n.vOutro) : ''}${+n.vIpi ? ' · IPI ' + brl(n.vIpi) : ''}${+n.vSt ? ' · ICMS ST ' + brl(n.vSt) : ''} · <b>total ${brl(n.total)}</b>`
      ],
      [
        'SPED',
        n.semNota
          ? pill('Entra no SPED quando a nota fiscal for colocada', 'y')
          : (P => (P.length ? P.map(p => `<span class="pill r">${esc(p)}</span>`).join(' ') : pill('Pronta para o SPED', 'g')))(
              problemasDaNota(n)
            )
      ],
      ['Pedido de compra', n.pedidoId && get('pedidos', n.pedidoId) ? esc(get('pedidos', n.pedidoId).item) : '—'],
      ['Observações', esc(n.obs || '—')],
      [
        'Arquivos',
        arqNota(n)
          .map(([t, a]) => esc(t) + ': ' + anexo(a))
          .join('<br>') || '—'
      ]
    ]
  )}
  <h3 class="h16">Itens (${(n.itens || []).length})</h3><div class="nfwrap">${tbl(
    [
      ['Código', i => esc(i.codigo || i.cprod || '')],
      ['Item', i => esc(i.descricao)],
      ['NCM', i => esc(i.ncm || '')],
      ['CFOP', i => esc((i.cfopNota ? i.cfopNota + ' → ' : '') + (i.cfop || ''))],
      ['CST', i => esc(i.cst || '')],
      ['Qtd.', i => num(i.qtd, 2) + ' ' + esc(i.unid || ''), 'n'],
      ['Unit.', i => brl(i.vUnit), 'n'],
      ['Total', i => brl(vItemDe(i)), 'n']
    ],
    n.itens || []
  )}</div>
  <h3 class="h16">No Financeiro</h3>${tbl(
    [
      ['Vencimento', l => fd(l.dataPag && !aberto(l) ? l.dataPag : l.venc)],
      [
        'Conta',
        l => `<a href="#" data-act="verLanc" data-id="${esc(l.id)}">${esc(l.descricao)}</a>${l.hist ? ' ' + pill('planilha', 'n') : ''}`
      ],
      ['Valor', l => brl(l.valor), 'n'],
      [
        'Situação',
        l =>
          precisaAut(l)
            ? pill('Aguardando autorização', 'y')
            : l.autFin === 'recusada'
              ? pill('Devolvida', 'r')
              : pill(stL(l), stLvl(stL(l)))
      ]
    ],
    ls,
    'Sem lançamento.'
  )}${ls.length && Math.abs(tp - (+n.total || 0)) >= 0.01 ? `<p class="sm y">Os pagamentos somam ${brl(tp)} e os itens da compra ${brl(n.total)}. Se falta um pagamento desta nota, abra ele e use “Juntar a outra compra”.</p>` : ''}
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('notas', n.id, 'Apagar compra')}${podeJuntar() ? `<button class="btn s" data-act="juntarCompra" data-nota="${esc(n.id)}">Juntar a outra compra</button>` : ''}${pode ? `<button class="btn${n.semNota ? ' s' : ''}" data-act="notaEdit" data-id="${esc(n.id)}">${n.semNota ? 'Editar itens' : 'Editar nota e itens'}</button>` : ''}${pode && n.semNota ? `<button class="btn o" data-act="notaPorNF" data-id="${esc(n.id)}">Colocar a nota fiscal</button>` : ''}</div>`);
};
A.autLanc = async d => {
  const l = get('lancamentos', d.id);
  const grp = l.notaId ? all('lancamentos').filter(x => x.notaId === l.notaId && precisaAut(x)) : [l];
  for (const x of grp) {
    const n = clone(x);
    n.autFin = 'ok';
    n.autPor = me.id;
    n.autEm = today();
    await put('lancamentos', n, 'Autorizou compra');
  }
  closeModal();
  toast(grp.length > 1 ? `Compra autorizada (${grp.length} parcelas)` : 'Compra autorizada');
};
A.recLanc = d => {
  const l = get('lancamentos', d.id);
  openForm({
    title: 'Devolver compra ao comprador',
    sub: l.descricao,
    fields: [['motivo', 'Motivo (quem lançou vai ver)', 'area', 0, '*']],
    obj: {},
    ok: 'Devolver',
    onSave: async r => {
      const grp = l.notaId ? all('lancamentos').filter(x => x.notaId === l.notaId && precisaAut(x)) : [l];
      for (const x of grp) {
        const n = clone(x);
        n.autFin = 'recusada';
        n.autMotivo = r.motivo;
        n.autPor = me.id;
        n.cancelado = !(+n.valorPago > 0);
        await put('lancamentos', n, 'Devolveu compra: ' + r.motivo);
      }
      if (l.notaId && get('notas', l.notaId)) {
        const nt = clone(get('notas', l.notaId));
        nt.recusa = r.motivo;
        nt.status = 'Devolvida pelo Financeiro';
        await put('notas', nt, 0, 1);
      }
    },
    done: 'Compra devolvida'
  });
};
function autBanner() {
  if (!(can('fin.edit') || can('fin.aprovar'))) return '';
  const L = all('lancamentos').filter(l => precisaAut(l) && fo(l));
  if (!L.length) return '';
  const g = {};
  L.forEach(l => {
    const k = l.notaId || l.id;
    (g[k] = g[k] || []).push(l);
  });
  return `<div class="card" style="border-color:var(--y);background:var(--yb);margin-bottom:16px"><h2>Compras aguardando sua autorização (${Object.keys(g).length})</h2><p class="sm">Lançadas por quem comprou, com a nota fiscal. Autorize para virar conta a pagar, ou devolva com o motivo.</p>${tbl(
    [
      ['Data', x => fd((get('notas', x[0].notaId) || {}).data || (x[0].criado || '').slice(0, 10))],
      [
        'Compra',
        x =>
          `<a href="#" data-act="verLanc" data-id="${esc(x[0].id)}"><b>${esc(x[0].fornecedor || '')}</b></a><br><span class="sm mut">${esc(String(x[0].descricao).replace(/ \(\d+\/\d+\)$/, ''))}</span>`
      ],
      ['Obra / CC', x => esc(obraNome(x[0].obraId)) + '<br><span class="sm mut">' + esc(x[0].cc || '') + '</span>'],
      [
        'Pagamento',
        x => {
          const s = x.slice().sort(by(l => l.venc));
          return x[0].valorPago > 0
            ? 'já pago no ato'
            : x.length > 1
              ? `${x.length} parcelas · 1ª em ${fd(s[0].venc)}`
              : 'vence ' + fd(s[0].venc);
        }
      ],
      ['Valor', x => brl(sum(x, l => l.valor)), 'n'],
      ['Lançada por', x => esc(quem(x[0].criadoPor))],
      [
        '',
        x =>
          `<button class="btn o sm" data-act="autLanc" data-id="${esc(x[0].id)}">Autorizar</button> <button class="btn s sm" data-act="recLanc" data-id="${esc(x[0].id)}">Devolver</button>`
      ]
    ],
    Object.values(g)
  )}</div>`;
}
