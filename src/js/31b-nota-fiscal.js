// ================= NOTA FISCAL DE COMPRA NO MODELO DA NF-e =================
// Cabeçalho (fornecedor, nota, datas, frete), vários itens em linhas (código, descrição, NCM, CFOP, unidade,
// quantidade, valor, CST e impostos), totais conferidos e anexos. Grava a nota, um registro de compra por item
// (o que o SPED usa) e o pagamento no Financeiro. Serve para lançar à mão, pelo XML ou pelo PDF/foto lido no navegador (31e-leitura-nota.js).

const MOD_NF = [
  ['55', 'NF-e (modelo 55)'],
  ['65', 'NFC-e (modelo 65, cupom)'],
  ['01', 'Nota em papel (modelo 1 ou 1A)'],
  ['1B', 'Nota avulsa (modelo 1B)']
];
const IND_FRT = [
  ['9', 'Sem frete'],
  ['0', 'Por conta do fornecedor (CIF)'],
  ['1', 'Por conta da empresa (FOB)'],
  ['2', 'Por conta de terceiros'],
  ['3', 'Transporte próprio do fornecedor'],
  ['4', 'Transporte próprio da empresa']
];
const TIPO_ITEM = [
  ['07', 'Material de uso e consumo'],
  ['08', 'Ativo imobilizado (máquina, ferramenta durável)'],
  ['01', 'Matéria-prima'],
  ['99', 'Outros']
];
const UF_COD = {
  11: 'RO',
  12: 'AC',
  13: 'AM',
  14: 'RR',
  15: 'PA',
  16: 'AP',
  17: 'TO',
  21: 'MA',
  22: 'PI',
  23: 'CE',
  24: 'RN',
  25: 'PB',
  26: 'PE',
  27: 'AL',
  28: 'SE',
  29: 'BA',
  31: 'MG',
  32: 'ES',
  33: 'RJ',
  35: 'SP',
  41: 'PR',
  42: 'SC',
  43: 'RS',
  50: 'MS',
  51: 'MT',
  52: 'GO',
  53: 'DF'
};
const soDig = s => String(s ?? '').replace(/\D/g, '');
// chave de acesso: 44 dígitos com dígito verificador (módulo 11)
function chaveOk(ch) {
  const c = soDig(ch);
  if (c.length !== 44) return false;
  let t = 0,
    p = 2;
  for (let i = 42; i >= 0; i--) {
    t += +c[i] * p;
    p = p === 9 ? 2 : p + 1;
  }
  const r = t % 11;
  return (r < 2 ? 0 : 11 - r) === +c[43];
}
function chaveInfo(ch) {
  const c = soDig(ch);
  if (c.length !== 44) return null;
  return {
    uf: UF_COD[+c.slice(0, 2)] || '',
    cnpj: c.slice(6, 20),
    modelo: c.slice(20, 22),
    serie: String(+c.slice(22, 25)),
    nf: String(+c.slice(25, 34))
  };
}
// cpfOk está em 33-seguranca.js e cnpjOk em 32-fornecedores.js
const docOk = s => (soDig(s).length === 14 ? cnpjOk(s) : soDig(s).length === 11 ? cpfOk(s) : false);
// número no formato brasileiro ou com ponto: "1.234,56" → 1234.56
const numBR = v => {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (!s) return 0;
  return +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0;
};
// CFOP de entrada a partir do CFOP do fornecedor: 5xxx → 1xxx (mesmo estado), 6xxx → 2xxx, 7xxx → 3xxx.
// Uso e consumo = x556; com substituição tributária = x407; ativo imobilizado = x551. Pode ser trocado em cada item.
function cfopEntrada(cfopNota, ufForn, tipoItem) {
  const c = soDig(cfopNota);
  if (/^[123]\d{3}$/.test(c)) return c;
  const pre = /^[567]/.test(c) ? { 5: '1', 6: '2', 7: '3' }[c[0]] : ufForn && cfg().uf && ufForn !== cfg().uf ? '2' : '1';
  const st = /^[56]40[1-5]$/.test(c);
  return pre + (tipoItem === '08' ? '551' : st ? '407' : cfg().cfopSufixo || '556');
}
// CST do ICMS com 3 dígitos (origem + CST). CSOSN de fornecedor do Simples (3 dígitos) vira origem + 90.
function cstSped(i) {
  const o = String(i.orig ?? '0').slice(0, 1) || '0',
    c = soDig(i.cst);
  if (c.length === 3) return o + '90';
  if (c.length === 2) return o + c;
  return '';
}
const r4 = n => Math.round((+n || 0) * 1e4) / 1e4;
const vItemDe = i => r2(+i.total || r2((+i.qtd || 0) * (+i.vUnit || 0)));
// valor da operação do item: produto − desconto + frete + seguro + outras + IPI + ICMS ST (é o que soma no total da nota)
const vOprItem = i =>
  r2(vItemDe(i) - (+i.desc || 0) + (+i.frete || 0) + (+i.seguro || 0) + (+i.outras || 0) + (+i.ipi || 0) + (+i.icmsSt || 0));
function totaisNota(itens, h) {
  const t = {
    vProd: r2(sum(itens, vItemDe)),
    vDesc: r2(sum(itens, i => +i.desc || 0)),
    vIpi: r2(sum(itens, i => +i.ipi || 0)),
    vSt: r2(sum(itens, i => +i.icmsSt || 0)),
    vBc: r2(sum(itens, i => +i.bcIcms || 0)),
    vIcms: r2(sum(itens, i => +i.icms || 0)),
    vFrete: r2(+h.vFrete || 0),
    vSeg: r2(+h.vSeg || 0),
    vOutro: r2(+h.vOutro || 0)
  };
  t.total = r2(t.vProd - t.vDesc + t.vFrete + t.vSeg + t.vOutro + t.vIpi + t.vSt);
  return t;
}
// divide frete, seguro e outras despesas da nota entre os itens, na proporção do valor de cada um (o resto do arredondamento vai no último)
function ratear(itens, h) {
  const base = sum(itens, vItemDe) || 1;
  for (const k of ['frete', 'seguro', 'outras']) {
    const tot = r2(+h[{ frete: 'vFrete', seguro: 'vSeg', outras: 'vOutro' }[k]] || 0);
    let acc = 0;
    itens.forEach((i, n) => {
      const v = n < itens.length - 1 ? r2((tot * vItemDe(i)) / base) : r2(tot - acc);
      i[k] = v;
      acc = r2(acc + v);
    });
  }
  return itens;
}
// código do item no SPED (registro 0200): o código do produto do fornecedor junto com o CNPJ dele, ou um código pela descrição
function codItemDe(i, cnpj) {
  if (i.codItem) return String(i.codItem).slice(0, 60);
  const cp = String(i.codigo || i.cprod || '').trim();
  if (cp) return (soDig(cnpj).slice(0, 8) + '-' + cp).slice(0, 60);
  let h = 0;
  for (const ch of normTxt(i.descricao)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'D' + h.toString(36).toUpperCase();
}
const unidSped = u =>
  String(u || 'UN')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9²³]/g, '')
    .slice(0, 6) || 'UN';

// o que falta numa nota para ela entrar no SPED; usado ao salvar, na tela da nota, nas pendências e no SPED
function problemasNota(h, itens) {
  const P = [],
    mod = h.modelo || '55',
    eletr = mod === '55' || mod === '65';
  if (!h.fornecedor) P.push('Fornecedor sem nome');
  if (!docOk(h.cnpj)) P.push('CNPJ do fornecedor inválido');
  if (!soDig(h.nf)) P.push('Sem número da nota');
  if (eletr && !chaveOk(h.chave))
    P.push(soDig(h.chave).length === 44 ? 'Chave de acesso com dígito errado' : 'Sem a chave de acesso (44 dígitos)');
  if (eletr && chaveOk(h.chave)) {
    const ci = chaveInfo(h.chave);
    if (soDig(h.cnpj) && ci.cnpj !== soDig(h.cnpj)) P.push('O CNPJ não é o mesmo da chave de acesso');
    if (soDig(h.nf) && ci.nf !== String(+soDig(h.nf))) P.push('O número da nota não é o mesmo da chave de acesso');
  }
  if (!h.data) P.push('Sem data de emissão');
  if (!h.dtEnt) P.push('Sem data de entrada');
  if (h.data && h.dtEnt && h.dtEnt < h.data) P.push('Data de entrada antes da emissão');
  if (!(itens || []).length) P.push('Nenhum item');
  (itens || []).forEach((i, k) => {
    const n = `Item ${k + 1}`,
      f = [];
    if (!String(i.descricao || '').trim()) f.push('descrição');
    if (!(+i.qtd > 0)) f.push('quantidade');
    if (!String(i.unid || '').trim()) f.push('unidade');
    if (!(vItemDe(i) > 0)) f.push('valor');
    if (mod === '55' && !/^\d{8}$/.test(soDig(i.ncm))) f.push('NCM (8 dígitos)');
    if (!/^[123]\d{3}$/.test(soDig(i.cfop || cfopEntrada(i.cfopNota, h.uf, i.tipoItem)))) f.push('CFOP');
    if (!cstSped(i)) f.push('CST/CSOSN');
    if (f.length) P.push(`${n} sem ${f.join(', ')}`);
  });
  const f = fornPorCnpj(h.cnpj);
  const fl = faltaSped(f || { cnpj: h.cnpj, ie: h.ie, uf: h.uf });
  if (fl.length && !(fl.length === 1 && fl[0] === 'sem cadastro')) P.push('Cadastro do fornecedor sem ' + fl.join(', '));
  return P;
}
const problemasDaNota = n => problemasNota(n, n.itens || []);

// ---------- formulário ----------
function catalogoItens() {
  const M = new Map();
  all('compras')
    .filter(c => c.descricao)
    .sort(by(c => c.data || ''))
    .forEach(c =>
      M.set(normTxt(c.descricao), {
        codigo: c.codigo || c.cprod || '',
        ncm: c.ncm || '',
        unid: c.unid || '',
        cst: c.cst || '',
        orig: c.orig || '0',
        tipoItem: c.tipoItem || '07',
        vUnit: +c.vUnit || 0,
        descricao: c.descricao
      })
    );
  return M;
}
const NF_COLS = [
  ['codigo', 'Código', 'text', 'nfc-cod'],
  ['descricao', 'Descrição do produto *', 'text', 'nfc-desc'],
  ['ncm', 'NCM', 'text', 'nfc-ncm'],
  ['cfopNota', 'CFOP da nota', 'text', 'nfc-cfop'],
  ['unid', 'Unid. *', 'text', 'nfc-un'],
  ['qtd', 'Qtd. *', 'num', 'nfc-n'],
  ['vUnit', 'Valor unit. *', 'num', 'nfc-n'],
  ['desc', 'Desconto', 'num', 'nfc-n'],
  ['total', 'Total', 'num', 'nfc-n'],
  ['cst', 'CST/CSOSN', 'text', 'nfc-cst']
];
const NF_IMP = [
  [
    'orig',
    'Origem',
    'sel',
    [
      ['0', '0 · Nacional'],
      ['1', '1 · Importado direto'],
      ['2', '2 · Importado no mercado interno'],
      ['3', '3 a 8 · Outras origens']
    ]
  ],
  ['bcIcms', 'Base ICMS', 'num'],
  ['aliqIcms', '% ICMS', 'num'],
  ['icms', 'Valor ICMS', 'num'],
  ['bcSt', 'Base ICMS ST', 'num'],
  ['icmsSt', 'ICMS ST', 'num'],
  ['ipi', 'IPI', 'num'],
  ['cfop', 'CFOP de entrada (SPED)', 'text'],
  ['tipoItem', 'Tipo do item (SPED)', 'sel', TIPO_ITEM],
  ['cest', 'CEST', 'text']
];
const nfVal = (k, v) =>
  v === undefined || v === null || v === '' || (v === 0 && k !== 'qtd')
    ? k === 'orig'
      ? '0'
      : k === 'tipoItem'
        ? '07'
        : ''
    : typeof v === 'number'
      ? String(v).replace('.', ',')
      : v;
function nfLinhaHTML(i, n) {
  const cel = ([k, , t, cl]) =>
    `<td><input class="inp ${cl}" data-f="${k}" ${t === 'num' ? 'inputmode="decimal"' : ''} ${k === 'descricao' ? 'list="dl_nfi"' : ''} value="${esc(k === 'total' ? nfVal('total', vItemDe(i)) : nfVal(k, i[k]))}" aria-label="${esc(NF_COLS.find(c => c[0] === k)[1].replace(' *', ''))} do item ${n + 1}"></td>`;
  const imp = NF_IMP.map(
    ([k, l, t, op]) =>
      `<label class="fld">${esc(l)}${
        t === 'sel'
          ? `<select class="inp" data-f="${k}">${op.map(([a, b]) => `<option value="${a}"${String(nfVal(k, i[k])) === a ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`
          : `<input class="inp" data-f="${k}" ${t === 'num' ? 'inputmode="decimal"' : ''} value="${esc(nfVal(k, i[k]))}"${k === 'cfop' ? ' placeholder="automático"' : ''}>`
      }</label>`
  ).join('');
  return `<tbody class="nfit" data-it><tr><td class="nfc-k">${n + 1}</td>${NF_COLS.map(cel).join('')}<td class="nfc-act"><button type="button" class="btn s sm" data-nf="imp" title="Impostos e dados do SPED deste item">Impostos</button><button type="button" class="btn s sm" data-nf="dup" title="Repetir este item">Repetir</button><button type="button" class="btn d sm" data-nf="del" title="Tirar este item">×</button></td></tr><tr class="nfimp" hidden><td></td><td colspan="${NF_COLS.length + 1}"><div class="nfimpg">${imp}</div></td></tr></tbody>`;
}
function nfLerItens(fm) {
  return [...fm.querySelectorAll('[data-it]')]
    .map(b => {
      const o = {};
      b.querySelectorAll('[data-f]').forEach(e => {
        const k = e.dataset.f,
          v = e.value.trim();
        o[k] = ['qtd', 'vUnit', 'desc', 'total', 'bcIcms', 'aliqIcms', 'icms', 'bcSt', 'icmsSt', 'ipi'].includes(k) ? numBR(v) : v;
      });
      o.qtd = r4(o.qtd);
      o.vUnit = r4(o.vUnit);
      o.total = r2(o.total || o.qtd * o.vUnit);
      return o;
    })
    .filter(o => o.descricao || o.qtd || o.vUnit || o.codigo);
}

A.notaNova = () => {
  modal(`<h3>Lançar compra</h3><p class="mut sm">Com o <b>XML</b> da NF-e tudo vem preenchido, inclusive os itens. Com o <b>PDF</b> ou a <b>foto</b>, o sistema lê a chave de acesso e o que conseguir da nota, e você confere e completa. Sem arquivo, preencha a nota à mão: cabeçalho, todos os itens em linhas e os totais.</p>
  <div class="row mt12"><label class="btn o">Escolher XML, PDF ou foto da nota<input type="file" id="nfFile" accept=".xml,.pdf,application/pdf,image/*" hidden></label><button class="btn s" id="nfManual">Preencher a nota à mão</button><button class="btn s" id="nfSemNota">Ainda sem nota fiscal</button></div>
  <p class="sm mut mt10"><b>Ainda sem nota fiscal?</b> Lance a compra com os itens e a forma de pagamento (à vista ou a prazo). O Financeiro recebe a conta com todos os itens, paga e anexa o comprovante; depois você coloca a nota fiscal na própria compra.</p><p id="nfMsg" class="sm mt12"></p><div class="acts"><button class="btn s" data-act="close">Cancelar</button></div>`);
  $('#nfManual').onclick = () => notaForm({ itens: [], origem: 'manual' }, null);
  $('#nfSemNota').onclick = () => notaForm({ itens: [], origem: 'manual', semNota: 1 }, null);
  $('#nfFile').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const msg = $('#nfMsg');
    try {
      const r = await lerNota(f, t => {
        msg.textContent = t;
      });
      notaForm(r, f);
    } catch (err) {
      msg.innerHTML = `<span class="r">${esc((err && err.message) || err)}</span>`;
    }
  };
};
// lança a nota de um pedido de compra (o item do pedido já vem na primeira linha)
A.notaDoPedido = d => {
  const p = get('pedidos', d.id);
  if (!p) return;
  const fx = fornDe(p.fornecedor, '');
  notaForm(
    {
      origem: 'manual',
      fornecedor: p.fornecedor || '',
      cnpj: soDig(fx && fx.cnpj),
      itens: [
        {
          descricao: p.item,
          qtd: +p.qtd || 1,
          unid: p.unid || 'UN',
          vUnit: r4((+p.total || 0) / (+p.qtd || 1)),
          total: +p.total || 0,
          tipoItem: p.tipoItem === 'ativo' ? '08' : '07'
        }
      ],
      pedidoId: p.id,
      obraId: p.obraId
    },
    null
  );
};

function notaForm(r, file, edit) {
  // CFOP que vem da nota (5xxx, 6xxx) fica em "CFOP da nota"; o de entrada é calculado
  const itens = ((r.itens || []).length ? r.itens : [{}, {}, {}]).map(i =>
      i.cfopNota !== undefined || !i.cfop || !/^[567]/.test(soDig(i.cfop)) ? i : { ...i, cfopNota: i.cfop, cfop: '' }
    ),
    ch = soDig(r.chave);
  const peds = all('pedidos')
    .filter(
      p => (!['Entregue na obra', 'Cancelado'].includes(p.status) || p.id === r.pedidoId) && !encerrada(p.obraId) && noEscopo(p.obraId)
    )
    .map(p => [p.id, `${p.item} · ${obraNome(p.obraId)} · ${p.status}`]);
  const forma =
    (r.forma && FORMAS.find(x => normTxt(x) === normTxt(r.forma))) || TPAG[r.tPag] || (r.dups && r.dups.length ? 'Boleto' : 'PIX');
  const obId = r.obraId || (UI.obra && !encerrada(UI.obra) ? UI.obra : ''),
    ob = obId ? get('obras', obId) : null;
  const fx = fornDe(r.fornecedor, r.cnpj) || {},
    e0 = r.emit || {};
  const fs = k => r[k] || e0[k] || fx[k] || '';
  const cat = catalogoItens();
  // ligado: itens de um pagamento que já existe no Financeiro (não cria conta a pagar nova)
  const ligado = !edit && !!r.lancLig,
    lg = ligado ? getL(r.lancLig) : null;
  let lerP = () => null;
  const pagar =
    edit || ligado
      ? []
      : [
          ['_c', 'Pagamento', 'hr'],
          ['valor', 'Valor total da nota (R$) — calculado pelos itens', 'money', 0, '*'],
          ['venc', 'Vencimento (1ª parcela)', 'date', 0, '*'],
          ['forma', 'Forma de pagamento', 'sel', FORMAS],
          ['fonte', 'Fonte pagadora', 'sel', () => cfg().fontes],
          ['jaPago', 'Já foi pago no ato da compra (só registrar)', 'bool', 0, 'w']
        ];
  const tot0 = totaisNota(itens, r);
  openForm({
    title: edit
      ? edit.semNota && !r.semNota
        ? 'Colocar a nota fiscal — ' + (edit.fornecedor || '')
        : edit.semNota
          ? 'Editar compra sem nota fiscal — ' + (edit.fornecedor || '')
          : 'Editar nota fiscal nº ' + (r.nf || 's/n')
      : ligado
        ? 'Itens do pagamento — ' + (lg.fornecedor || lg.descricao || '')
        : 'Lançar compra' + (r.nf ? ' — NF nº ' + r.nf : ''),
    sub: ligado
      ? `Pagamento de ${brl(r.vPag)} em ${fd(lg.dataPag || lg.venc)} (${lg.descricao}). Coloque aqui todos os produtos comprados neste pagamento, um por linha. O pagamento no Financeiro não muda. Se ainda não tiver a nota fiscal, deixe marcado “Ainda não tenho a nota fiscal” e coloque depois.`
      : (r.origem === 'ia' || r.origem === 'pdf' || r.origem === 'foto'
          ? 'Dados lidos do ' +
            (r.origem === 'foto' ? 'foto' : 'PDF') +
            ': confira cada campo e cada item antes de salvar e complete o que faltar. '
          : r.origem === 'xml'
            ? 'Dados lidos do XML da NF-e. '
            : edit
              ? ''
              : r.semNota
                ? 'Coloque quem vendeu, todos os itens comprados (um por linha) e a forma de pagamento. A nota fiscal fica pendente e é colocada depois na própria compra. '
                : 'Preencha como está na nota. Itens do mesmo fornecedor e da mesma nota ficam todos aqui, um por linha. ') +
        (edit
          ? edit.semNota && !r.semNota
            ? 'O pagamento já está no Financeiro; preencha os dados da nota que chegou. Os itens que já estavam na compra continuam aqui: confira e complete NCM, CFOP e CST.'
            : 'O pagamento já está no Financeiro; aqui você corrige os dados da nota e dos itens.'
          : 'Ao salvar, a compra é registrada e o pagamento vai para o Financeiro.') +
        fornAviso(r),
    fields: [
      ['_a', 'Fornecedor (emitente da nota)', 'hr'],
      ['fornecedor', 'Razão social do fornecedor', 'list', 'forn', '*w'],
      ['cnpj', 'CNPJ (ou CPF)', 'text'],
      ['ie', 'Inscrição estadual (ou ISENTO)'],
      ['uf', 'UF do fornecedor', 'sel', UFS, 'b'],
      ['_n', 'Nota fiscal', 'hr'],
      [
        'semNota',
        'Ainda não tenho a nota fiscal — o Compras coloca depois (o pagamento vai para o Financeiro do mesmo jeito)',
        'bool',
        0,
        'w'
      ],
      ['chave', 'Chave de acesso (44 dígitos) — preenche CNPJ, número e série sozinha', 'text', 0, 'w'],
      ['modelo', 'Modelo', 'sel', MOD_NF],
      ['nf', 'Número da nota'],
      ['serie', 'Série'],
      ['data', 'Data de emissão', 'date', 0, '*'],
      ['dtEnt', 'Data de entrada (chegada do material)', 'date', 0, '*'],
      ['indFrt', 'Frete', 'sel', IND_FRT],
      ['_b', 'Para onde vai a compra', 'hr'],
      ['obraId', 'Obra', 'sel', 'obra', 'bB'],
      ['cc', 'Centro de custo', 'sel', 'cc'],
      [
        'solicitante',
        'Quem pediu / solicitou',
        'list',
        () => [
          ...new Set([
            ...all('funcionarios')
              .filter(f => f.status !== 'Desligado')
              .map(f => f.nome),
            ...Object.values(NAMES).filter(Boolean)
          ])
        ]
      ],
      ['comprador', 'Quem comprou'],
      ['pedidoId', 'É de um pedido de compra? (opcional)', 'sel', peds, 'b'],
      ['descricao', 'Resumo da compra (vazio = feito pelos itens)', 'text', 0, 'w'],
      ['obs', 'Observações', 'area'],
      ...pagar,
      ['_d', 'Documentos', 'hr'],
      ...(file && !/\.xml$/i.test(file.name) ? [] : [['arquivo', 'Nota fiscal (PDF ou foto do DANFE)', 'anexo']]),
      ...(file && /\.xml$/i.test(file.name) ? [] : [['xmlArq', 'XML da NF-e (se tiver)', 'anexo']]),
      ['boleto', 'Boleto', 'anexo'],
      ['outros', 'Outros anexos (comprovante, orçamento…)', 'anexos']
    ],
    extra:
      `<div class="fld w nfsec" id="nfsForn"><span>Dados do fornecedor para o SPED</span><p class="sm mut" id="nfForn"></p>
      <div class="nfimpg">${[
        ['codMun', 'Código IBGE do município (7 dígitos)'],
        ['cidade', 'Cidade'],
        ['logradouro', 'Endereço (rua)'],
        ['numero', 'Número'],
        ['bairro', 'Bairro'],
        ['cep', 'CEP']
      ]
        .map(([k, l]) => `<label class="fld">${esc(l)}<input class="inp" data-fx="${k}" value="${esc(fs(k))}"></label>`)
        .join(
          ''
        )}</div><p class="sm mut">O código IBGE aparece no XML da nota e na consulta de municípios do IBGE. Fica salvo no cadastro do fornecedor.</p></div>
      <div class="fld w nfsec nfcad" id="nfCad" hidden><span>Fornecedor não cadastrado</span><p class="sm r" id="nfCadMsg"></p>${
        can('forn.edit')
          ? `<div class="nfimpg"><label class="fld">Telefone / WhatsApp<input class="inp" data-cf="telefone"></label><label class="fld">E-mail comercial<input class="inp" data-cf="email"></label><label class="fld">O que fornece<select class="inp" data-cf="segmento"><option value="">Escolha…</option>${SEGMENTOS.map(x => `<option>${esc(x)}</option>`).join('')}</select></label></div><p class="sm mut">O cadastro usa a razão social, o CNPJ, a inscrição estadual, a UF e o endereço desta tela. Depois complete os documentos em Fornecedores.</p><div class="row mt10"><button type="button" class="btn o sm" id="nfCadOk">Cadastrar fornecedor</button></div>`
          : ''
      }</div>
      <div class="fld w nfsec" id="nfsItens"><span>Itens da nota (${'um por linha'})</span>
      <div class="nfwrap"><table class="tbl nftab${r.semNota ? ' nfsimple' : ''}"><thead><tr><th>#</th>${NF_COLS.map(c => `<th>${esc(c[1])}</th>`).join('')}<th></th></tr></thead>${itens.map(nfLinhaHTML).join('')}</table></div>
      <datalist id="dl_nfi">${[...cat.values()]
        .slice(-300)
        .map(c => `<option value="${esc(c.descricao)}">`)
        .join('')}</datalist>
      <div class="row mt10"><button type="button" class="btn s sm" data-nf="add">+ Adicionar item</button><button type="button" class="btn s sm" data-nf="add5">+ 5 linhas</button><button type="button" class="btn s sm" data-nf="colar">Colar itens da planilha</button><button type="button" class="btn s sm" data-nf="igual">Repetir NCM, CFOP e CST da 1ª linha nas vazias</button></div>
      <div id="nfCola" hidden class="mt10"><textarea class="inp" id="nfColaT" style="width:100%;min-height:90px" placeholder="Cole aqui as linhas copiadas do Excel ou da planilha, nesta ordem: Código, Descrição, NCM, Unidade, Quantidade, Valor unitário"></textarea><button type="button" class="btn sm mt10" data-nf="colarOk">Adicionar estas linhas</button></div>
      <p class="sm mut">Digite a descrição: se o produto já foi comprado antes, código, NCM, unidade e CST vêm sozinhos. O CFOP de entrada do SPED é calculado pelo CFOP da nota (5xxx vira 1xxx; 6xxx vira 2xxx) e pode ser trocado em “Impostos”.</p></div>
      <div class="fld w nfsec" id="nfsTot"><span>Totais da nota</span><div class="nftot">
        <div><small>Produtos</small><b id="nfTP">${brl(tot0.vProd)}</b></div>
        <div><small>Descontos</small><b id="nfTD">${brl(tot0.vDesc)}</b></div>
        <label><small>Frete (R$)</small><input class="inp" id="nfFrete" inputmode="decimal" value="${esc(r.vFrete || '')}"></label>
        <label><small>Seguro (R$)</small><input class="inp" id="nfSeg" inputmode="decimal" value="${esc(r.vSeg || '')}"></label>
        <label><small>Outras despesas (R$)</small><input class="inp" id="nfOutro" inputmode="decimal" value="${esc(r.vOutro || '')}"></label>
        <div><small>IPI</small><b id="nfTI">${brl(tot0.vIpi)}</b></div>
        <div><small>ICMS ST</small><b id="nfTS">${brl(tot0.vSt)}</b></div>
        <div class="nftotal"><small>Total da nota</small><b id="nfTT">${brl(tot0.total)}</b></div>
      </div><p class="sm" id="nfConf"></p></div>` +
      (file ? `<p class="sm">Arquivo da nota que fica guardado: <b>${esc(file.name)}</b></p>` : '') +
      (r.obsLeitura || r.obsIA ? `<p class="sm mut">${esc(r.obsLeitura || 'Observação da leitura: ' + r.obsIA)}</p>` : '') +
      (edit || ligado
        ? ''
        : PARC_HTML.replace('À vista (1 pagamento)', 'À vista / um vencimento').replace('Parcelado / negociado', 'A prazo / parcelado')),
    obj: {
      fornecedor: r.fornecedor || '',
      cnpj: fmtCnpj(r.cnpj || ''),
      ie: fs('ie'),
      uf: fs('uf'),
      modelo: r.modelo || (ch && chaveInfo(ch) ? chaveInfo(ch).modelo : '55'),
      nf: r.nf || '',
      serie: r.serie || '',
      data: r.data || today(),
      dtEnt: r.dtEnt || r.dtSaiEnt || r.data || today(),
      indFrt: r.indFrt ?? '9',
      chave: ch,
      semNota: !!r.semNota,
      valor: tot0.total || '',
      venc: (r.dups && r.dups[0] && r.dups[0].venc) || r.data || today(),
      forma,
      fonte: cfg().fontes[0],
      descricao: r.descricao || '',
      comprador: r.comprador || me.name || '',
      solicitante: r.solicitante || '',
      obraId: obId,
      cc: r.cc || (ob ? ob.cc : cfg().ccCorp[0]),
      pedidoId: r.pedidoId || '',
      obs: r.obs || '',
      arquivo: r.arquivo || null,
      xmlArq: r.xmlArq || null,
      boleto: r.boleto || null,
      outros: r.outros || []
    },
    ok: edit ? (edit.semNota && !r.semNota ? 'Salvar a nota fiscal' : 'Salvar') : ligado ? 'Salvar itens' : 'Registrar compra',
    after: fm => {
      fm.closest('.box').classList.add('wide');
      // ordem da nota: fornecedor → dados do fornecedor → nota → itens → totais → destino → pagamento → documentos
      const lb = id => fm.querySelector('#f_' + id).closest('label');
      lb('uf').after($('#nfCad'), $('#nfsForn'));
      lb('indFrt').after($('#nfsItens'), $('#nfsTot'));
      if (!edit && fm.querySelector('#pCfg')) lb('jaPago').after(fm.querySelector('#pCfg').closest('.fld'));
      // compra ainda sem nota: esconde o que só a nota traz (chave, série, NCM, CFOP, CST) e os campos deixam de ser obrigatórios
      const txt = (k, t) => (lb(k).firstChild.nodeValue = t);
      const modoNota = () => {
        const sn = fm.elements.namedItem('semNota').checked;
        ['chave', 'modelo', 'nf', 'serie', 'indFrt', 'xmlArq', 'arquivo'].forEach(k => fm.querySelector('#f_' + k) && (lb(k).hidden = sn));
        $('#nfsForn').hidden = sn;
        txt('cnpj', sn ? 'CNPJ (ou CPF)' : 'CNPJ (ou CPF) *');
        txt('nf', 'Número da nota *');
        fm.querySelector('.nftab').classList.toggle('nfsimple', sn);
        fm.querySelector('[data-nf="igual"]').hidden = sn;
        txt('data', sn ? 'Data da compra' : 'Data de emissão');
        $('#nfsItens > span').textContent = sn ? 'Itens comprados (um por linha)' : 'Itens da nota (um por linha)';
        $('#nfsTot > span').textContent = sn ? 'Totais da compra' : 'Totais da nota';
        txt('dtEnt', sn ? 'Data de chegada do material' : 'Data de entrada (chegada do material)');
      };
      fm.elements.namedItem('semNota').addEventListener('change', modoNota);
      modoNota();
      ccSync(fm);
      if (!edit && !ligado) lerP = parcAfter(fm);
      const E = n => fm.elements.namedItem(n),
        tab = fm.querySelector('.nftab');
      const totais = () => {
        const it = nfLerItens(fm),
          t = totaisNota(it, { vFrete: numBR($('#nfFrete').value), vSeg: numBR($('#nfSeg').value), vOutro: numBR($('#nfOutro').value) });
        $('#nfTP').textContent = brl(t.vProd);
        $('#nfTD').textContent = brl(t.vDesc);
        $('#nfTI').textContent = brl(t.vIpi);
        $('#nfTS').textContent = brl(t.vSt);
        $('#nfTT').textContent = brl(t.total);
        const doc = +r.vNF || 0;
        $('#nfConf').innerHTML =
          ligado && it.length && Math.abs((+r.vPag || 0) - t.total) >= 0.01
            ? `<span class="y">Os itens somam ${brl(t.total)} e o pagamento foi de ${brl(r.vPag)}. Se o resto da nota foi pago em outro pagamento, salve e depois use “Juntar a outra compra” no outro pagamento.</span>`
            : doc && Math.abs(doc - t.total) >= 0.01
              ? `<span class="r">O total calculado (${brl(t.total)}) não bate com o total da nota (${brl(doc)}). Confira itens, frete e impostos.</span>`
              : it.length
                ? `<span class="g">${it.length} ite${it.length > 1 ? 'ns' : 'm'} · total ${brl(t.total)}</span>`
                : '';
        if (!edit && E('valor')) {
          E('valor').value = t.total ? t.total.toFixed(2) : '';
          E('valor').dispatchEvent(new Event('input', { bubbles: true }));
        }
        return t;
      };
      const renum = () => tab.querySelectorAll('[data-it]').forEach((b, k) => (b.querySelector('.nfc-k').textContent = k + 1));
      const addLinha = (i = {}) => {
        tab.insertAdjacentHTML('beforeend', nfLinhaHTML(i, tab.querySelectorAll('[data-it]').length));
        renum();
      };
      tab.addEventListener('input', e => {
        const t = e.target,
          b = t.closest('[data-it]');
        if (!b) return;
        const g = k => b.querySelector(`[data-f="${k}"]`);
        if (['qtd', 'vUnit'].includes(t.dataset.f)) {
          const v = r2(numBR(g('qtd').value) * numBR(g('vUnit').value));
          g('total').value = v ? v.toFixed(2).replace('.', ',') : '';
        } else if (t.dataset.f === 'total' && numBR(g('qtd').value) > 0)
          g('vUnit').value = String(r4(numBR(t.value) / numBR(g('qtd').value)) || '').replace('.', ',');
        totais();
      });
      tab.addEventListener('change', e => {
        const t = e.target;
        if (t.dataset.f !== 'descricao') return;
        const c = cat.get(normTxt(t.value)),
          b = t.closest('[data-it]');
        if (!c) return;
        for (const k of ['codigo', 'ncm', 'unid', 'cst', 'orig', 'tipoItem']) {
          const el = b.querySelector(`[data-f="${k}"]`);
          if ((el && !el.value.trim()) || (el && k === 'orig' && el.value === '0') || (el && k === 'tipoItem' && el.value === '07'))
            el.value = c[k] || el.value;
        }
        const vu = b.querySelector('[data-f="vUnit"]');
        if (!vu.value && c.vUnit) vu.placeholder = 'último: ' + num(c.vUnit, 2);
      });
      fm.addEventListener('click', e => {
        const bt = e.target.closest('[data-nf]');
        if (!bt) return;
        const a = bt.dataset.nf,
          b = bt.closest('[data-it]');
        if (a === 'add') addLinha();
        if (a === 'add5') for (let k = 0; k < 5; k++) addLinha();
        if (a === 'del' && b) {
          b.remove();
          renum();
          totais();
        }
        if (a === 'dup' && b) {
          const o = {};
          b.querySelectorAll('[data-f]').forEach(x => (o[x.dataset.f] = x.value));
          o.qtd = numBR(o.qtd);
          o.vUnit = numBR(o.vUnit);
          o.total = numBR(o.total);
          b.insertAdjacentHTML('afterend', nfLinhaHTML(o, 0));
          renum();
          totais();
        }
        if (a === 'imp' && b) b.querySelector('.nfimp').hidden = !b.querySelector('.nfimp').hidden;
        if (a === 'colar') $('#nfCola').hidden = !$('#nfCola').hidden;
        if (a === 'colarOk') {
          const L = $('#nfColaT')
            .value.split(/\r?\n/)
            .map(l => l.split(/\t|;/).map(s => s.trim()))
            .filter(c => c.some(Boolean));
          // tira linhas vazias antes de colar
          tab.querySelectorAll('[data-it]').forEach(x => {
            if (![...x.querySelectorAll('[data-f]')].some(i => i.value.trim() && !['orig', 'tipoItem'].includes(i.dataset.f))) x.remove();
          });
          for (const [codigo, descricao, ncm, unid, qtd, vUnit] of L) {
            const q = numBR(qtd),
              v = numBR(vUnit),
              c = cat.get(normTxt(descricao)) || {};
            addLinha({
              codigo: codigo || c.codigo,
              descricao,
              ncm: ncm || c.ncm,
              unid: unid || c.unid,
              qtd: q,
              vUnit: v,
              total: r2(q * v),
              cst: c.cst,
              orig: c.orig,
              tipoItem: c.tipoItem
            });
          }
          $('#nfColaT').value = '';
          $('#nfCola').hidden = true;
          totais();
          toast(L.length + ' linha(s) adicionada(s)');
        }
        if (a === 'igual') {
          const bs = [...tab.querySelectorAll('[data-it]')];
          if (!bs.length) return;
          for (const k of ['ncm', 'cfopNota', 'cst', 'unid'])
            bs.slice(1).forEach(x => {
              const el = x.querySelector(`[data-f="${k}"]`);
              if (!el.value.trim()) el.value = bs[0].querySelector(`[data-f="${k}"]`).value;
            });
        }
      });
      ['nfFrete', 'nfSeg', 'nfOutro'].forEach(id => $('#' + id).addEventListener('input', totais));
      // fornecedor e CNPJ puxam o cadastro; a chave de acesso preenche CNPJ, número, série e modelo
      const fornInfo = () => {
        const f = fornDe(E('fornecedor').value, E('cnpj').value),
          d = soDig(E('cnpj').value);
        const el = $('#nfForn'),
          fl = faltaSped(f || { cnpj: d, ie: E('ie').value, uf: E('uf').value });
        el.innerHTML = !d
          ? ''
          : !docOk(d)
            ? '<span class="r">CNPJ/CPF inválido: confira os números.</span>'
            : f
              ? fl.length
                ? `<span class="y">Cadastro de ${esc(f.nome)} sem ${esc(fl.join(', '))}: preencha abaixo.</span>`
                : `<span class="g">Cadastro de ${esc(f.nome)} completo para o SPED.</span>`
              : '';
        // compra só de fornecedor cadastrado: sem cadastro, aparece o quadro para cadastrar antes de salvar
        const nome = E('fornecedor').value.trim(),
          ok = fornCadastrado(nome, d);
        $('#nfCad').hidden = !!ok || !(nome || d);
        $('#nfCadMsg').textContent = ok ? '' : msgFornFalta(nome, d);
        $('#fok').disabled = !ok;
        $('#fok').title = ok ? '' : 'Cadastre o fornecedor antes de salvar a compra';
        if (f) {
          for (const k of ['ie', 'uf']) if (!E(k).value && f[k]) E(k).value = f[k];
          fm.querySelectorAll('[data-fx]').forEach(x => {
            if (!x.value && f[x.dataset.fx]) x.value = f[x.dataset.fx];
          });
        }
      };
      const cadBt = fm.querySelector('#nfCadOk');
      if (cadBt)
        cadBt.onclick = async () => {
          const nome = E('fornecedor').value.trim(),
            d = soDig(E('cnpj').value);
          const cf = k => (fm.querySelector(`[data-cf="${k}"]`) || {}).value || '';
          try {
            if (!nome) throw 'Preencha a razão social do fornecedor.';
            if (!d) throw 'Preencha o CNPJ (ou CPF) do fornecedor: é obrigatório no cadastro.';
            if (!docOk(d)) throw 'CNPJ/CPF inválido: confira os números.';
            if (!cf('telefone').trim()) throw 'Preencha o telefone do fornecedor.';
            cadBt.disabled = true;
            const fx = {};
            fm.querySelectorAll('[data-fx]').forEach(x => x.value.trim() && (fx[x.dataset.fx] = x.value.trim()));
            const seg = cf('segmento');
            await salvarForn({
              nome,
              cnpj: d,
              ie: E('ie').value.trim(),
              uf: E('uf').value,
              ...fx,
              telefone: cf('telefone').trim(),
              email: cf('email').trim(),
              ...(seg ? { ['seg_' + SEGMENTOS.indexOf(seg)]: true } : {}),
              status: 'Ativo',
              origemCad: 'cadastro na compra'
            });
            toast('Fornecedor cadastrado');
            fornInfo();
          } catch (e) {
            $('#nfCadMsg').textContent = String((e && e.message) || e);
          } finally {
            cadBt.disabled = false;
          }
        };
      E('fornecedor').addEventListener('input', fornInfo);
      E('fornecedor').addEventListener('change', () => {
        const f = fornDe(E('fornecedor').value, '');
        if (f && !E('cnpj').value) E('cnpj').value = fmtCnpj(f.cnpj);
        fornInfo();
      });
      E('cnpj').addEventListener('change', () => {
        const f = fornPorCnpj(E('cnpj').value);
        if (f && !E('fornecedor').value) E('fornecedor').value = f.nome;
        E('cnpj').value = fmtCnpj(E('cnpj').value);
        fornInfo();
      });
      E('chave').addEventListener('input', () => {
        const c = soDig(E('chave').value),
          ci = chaveInfo(c);
        if (!ci) return;
        if (!chaveOk(c)) {
          toast('Chave de acesso com dígito verificador errado: confira os 44 números.');
          return;
        }
        if (!soDig(E('cnpj').value)) {
          E('cnpj').value = fmtCnpj(ci.cnpj);
          E('cnpj').dispatchEvent(new Event('change'));
        }
        if (!E('nf').value) E('nf').value = ci.nf;
        if (!E('serie').value) E('serie').value = ci.serie;
        if (!E('uf').value && ci.uf) E('uf').value = ci.uf;
        if (['55', '65'].includes(ci.modelo)) E('modelo').value = ci.modelo;
      });
      const pe = E('pedidoId');
      pe.addEventListener('change', () => {
        const p = get('pedidos', pe.value);
        if (!p) return;
        E('obraId').value = p.obraId;
        const o = get('obras', p.obraId);
        if (o) E('cc').value = o.cc;
        if (p.solicitante) E('solicitante').value = quem(p.solicitante);
      });
      fornInfo();
      totais();
    },
    onSave: o => {
      const fm = $('#frm');
      o.vFrete = numBR($('#nfFrete').value);
      o.vSeg = numBR($('#nfSeg').value);
      o.vOutro = numBR($('#nfOutro').value);
      o.fx = {};
      fm.querySelectorAll('[data-fx]').forEach(x => (o.fx[x.dataset.fx] = x.value.trim()));
      return salvarNota(o, r, file, edit ? null : lerP(), nfLerItens(fm), edit);
    },
    done: edit
      ? edit.semNota && !r.semNota
        ? 'Nota fiscal colocada na compra'
        : 'Compra salva'
      : ligado
        ? 'Itens ligados ao pagamento'
        : r.semNota
          ? 'Compra registrada e enviada ao Financeiro (a nota fiscal fica pendente)'
          : 'Compra registrada e enviada ao Financeiro'
  });
}

async function salvarNota(o, r, file, ps, itensForm, edit) {
  const sem = !!o.semNota,
    ligado = !edit && !!r.lancLig;
  if (sem) {
    o.chave = '';
    o.serie = '';
  }
  const chave = soDig(o.chave),
    cnpj = soDig(o.cnpj),
    outras = all('notas').filter(n => !edit || n.id !== edit.id);
  if (chave.length === 44 && outras.some(n => n.chave === chave)) throw 'Esta nota já foi lançada (mesma chave de acesso).';
  if (!edit && chave.length === 44 && all('compras').some(c => c.chave === chave))
    throw 'Esta nota já está no histórico de compras (importada pelo XML).';
  if (
    soDig(o.nf) &&
    outras.some(
      n => soDig(n.cnpj) === cnpj && String(+soDig(n.nf)) === String(+soDig(o.nf)) && String(n.serie || '') === String(o.serie || '')
    )
  )
    throw `A nota nº ${o.nf} deste fornecedor já foi lançada.`;
  if (!fornCadastrado(o.fornecedor, cnpj)) throw msgFornFalta(o.fornecedor, cnpj);
  if (o.obraId && encerrada(o.obraId) && (!edit || o.obraId !== edit.obraId)) throw 'A obra escolhida está encerrada.';
  if (ps && ps.some(p => !p.venc || !(p.valor > 0))) throw 'Confira as parcelas: todas precisam de data e valor.';
  const itens = ratear(
    itensForm.map(i => ({
      ...i,
      ncm: soDig(i.ncm),
      cfopNota: soDig(i.cfopNota),
      cst: soDig(i.cst),
      unid: unidSped(i.unid),
      tipoItem: i.tipoItem || '07'
    })),
    o
  );
  itens.forEach(i => {
    i.cfop = soDig(i.cfop) || cfopEntrada(i.cfopNota, o.uf, i.tipoItem);
    if (!i.aliqIcms && +i.bcIcms > 0 && +i.icms > 0) i.aliqIcms = r2((+i.icms / +i.bcIcms) * 100);
  });
  const H = { ...o, cnpj, chave, modelo: o.modelo || '55' };
  // o cadastro incompleto do fornecedor não impede salvar: aparece nas pendências e no SPED.
  // Sem a nota, basta saber o que foi comprado: o resto vem quando a nota chegar.
  const P = sem ? problemasSemNota(H, itens) : problemasNota(H, itens).filter(p => !/^Cadastro do fornecedor/.test(p));
  if (P.length)
    throw (
      (sem ? 'Falta para registrar a compra: ' : 'Falta para a nota ficar completa (e entrar no SPED): ') +
      P.slice(0, 6).join('; ') +
      (P.length > 6 ? `; e mais ${P.length - 6}.` : '.')
    );
  const T = totaisNota(itens, o);
  if (+r.vNF > 0 && Math.abs(+r.vNF - T.total) >= 0.01)
    throw `O total calculado (${brl(T.total)}) não bate com o total da nota (${brl(+r.vNF)}). Confira itens, frete e impostos.`;
  // arquivo escolhido no começo (XML, PDF ou foto)
  let arq = o.arquivo && o.arquivo.id ? o.arquivo : null,
    xmlArq = o.xmlArq && o.xmlArq.id ? o.xmlArq : null;
  if (file && assets) {
    try {
      const isX = /\.xml$/i.test(file.name);
      const up = await assets.upload(isX ? new Blob([await file.text()], { type: 'text/plain' }) : file);
      if (isX) xmlArq = { id: up.id, nome: file.name };
      else arq = { id: up.id, nome: file.name };
    } catch (e) {}
  }
  // cadastro do fornecedor (já existe: é obrigatório): completa o que falta e atualiza o que a pessoa corrigiu
  const fx = o.fx || {},
    emit = { ...(r.emit || {}), ie: o.ie, uf: o.uf, ...Object.fromEntries(Object.entries(fx).filter(([k, v]) => v)) };
  await fornUpsert(o.fornecedor, cnpj, emit);
  const fc = fornCadastrado(o.fornecedor, cnpj);
  if (fc) {
    const n = clone(fc);
    let mud = 0;
    for (const [k, v] of Object.entries({ ie: o.ie, uf: o.uf, ...fx }))
      if (v && String(n[k] || '') !== String(v)) {
        n[k] = v;
        mud = 1;
      }
    if (mud) await put('fornecedores', n, 'Atualizou cadastro do fornecedor pela nota', 1);
  }
  const ob = get('obras', o.obraId),
    cc = o.cc || (ob && ob.cc) || cfg().ccCorp[0];
  const desc =
    String(o.descricao || '').trim() ||
    itens[0].descricao + (itens.length > 1 ? ` e mais ${itens.length - 1} ite${itens.length > 2 ? 'ns' : 'm'}` : '');
  const indPgto = edit
    ? edit.indPgto || '1'
    : ligado
      ? (lg => ((lg.dataPag || lg.venc || '') > o.data ? '1' : '0'))(getL(r.lancLig))
      : o.jaPago
        ? '0'
        : ps && ps.length > 1
          ? '1'
          : o.venc && o.venc > o.data
            ? '1'
            : '0';
  const cab = {
    fornecedor: o.fornecedor,
    cnpj,
    ie: o.ie || '',
    uf: o.uf || '',
    modelo: H.modelo,
    nf: soDig(o.nf),
    serie: o.serie || '',
    chave,
    data: o.data,
    dtEnt: o.dtEnt,
    indFrt: o.indFrt || '9',
    indPgto,
    vProd: T.vProd,
    vDesc: T.vDesc,
    vFrete: T.vFrete,
    vSeg: T.vSeg,
    vOutro: T.vOutro,
    vIpi: T.vIpi,
    vSt: T.vSt,
    vBc: T.vBc,
    vIcms: T.vIcms,
    total: T.total
  };
  const nota = {
    ...(edit ? clone(edit) : {}),
    ...cab,
    itens,
    obraId: o.obraId || '',
    cc,
    solicitante: o.solicitante || '',
    comprador: o.comprador || '',
    descricao: desc,
    obs: o.obs || '',
    forma: edit ? edit.forma : o.forma,
    fonte: edit ? edit.fonte : o.fonte,
    pedidoId: o.pedidoId || '',
    origem: edit ? edit.origem : r.origem || 'manual',
    arquivo: arq,
    xmlArq,
    boleto: o.boleto || null,
    outros: o.outros || [],
    condicao: edit
      ? edit.condicao
      : ligado
        ? 'Pagamento já lançado'
        : o.jaPago
          ? 'Pago no ato'
          : ps && ps.length > 1
            ? `A prazo (${ps.length}x)`
            : indPgto === '1'
              ? 'A prazo'
              : 'À vista',
    semNota: sem ? 1 : 0,
    ligada: edit ? edit.ligada || 0 : ligado ? 1 : 0,
    ...(edit && edit.semNota && !sem ? { nfEm: today(), nfPor: me.id } : {}),
    status:
      edit && edit.status === 'Devolvida pelo Financeiro'
        ? edit.status
        : sem
          ? 'Aguardando nota fiscal'
          : o.solicitante && (o.obraId || o.cc)
            ? 'Classificada'
            : 'A classificar'
  };
  // pagamento: na edição só ajusta o valor se ele ainda estiver todo em aberto e num lançamento só
  // (compra que chegou sem nota, itens de pagamento já lançado e compras juntadas podem fechar diferente: avisa na tela)
  if (edit && !edit.semNota && !edit.ligada && !edit.juntada && Math.abs((+edit.total || 0) - T.total) >= 0.01) {
    const ls = (edit.lancIds || []).map(i => get('lancamentos', i)).filter(Boolean);
    if (ls.length !== 1 || +ls[0].valorPago > 0 || ls[0].cancelado)
      throw `O total mudou de ${brl(edit.total)} para ${brl(T.total)}, mas o pagamento já foi parcelado ou pago. Ajuste o pagamento no Financeiro antes, ou corrija os itens para fechar com ${brl(edit.total)}.`;
  }
  const N = await put(
    'notas',
    nota,
    edit
      ? edit.semNota && !sem
        ? 'Colocou a nota fiscal ' + (o.nf || 's/n') + ' na compra'
        : 'Editou compra / nota fiscal ' + (o.nf || 's/n')
      : sem
        ? 'Lançou compra sem nota fiscal'
        : 'Lançou compra com NF ' + (o.nf || 's/n')
  );
  // itens: um registro de compra por item, com tudo o que o SPED precisa
  const velhas = edit ? (edit.compraIds || []).map(i => get('compras', i)).filter(Boolean) : [],
    cIds = [];
  for (let k = 0; k < itens.length; k++) {
    const i = itens[k];
    const c = await put(
      'compras',
      {
        ...(velhas[k] ? { id: velhas[k].id, criado: velhas[k].criado, criadoPor: velhas[k].criadoPor } : {}),
        ...cab,
        data: o.data,
        dtEnt: o.dtEnt,
        obraId: o.obraId || '',
        cc,
        fornecedor: o.fornecedor,
        ufForn: o.uf || '',
        ieForn: o.ie || '',
        descricao: i.descricao,
        codigo: i.codigo || '',
        cprod: i.codigo || '',
        codItem: codItemDe(i, cnpj),
        ncm: i.ncm,
        cest: i.cest || '',
        cfopNota: i.cfopNota || '',
        cfop: i.cfop,
        orig: i.orig || '0',
        cst: i.cst,
        tipoItem: i.tipoItem,
        qtd: +i.qtd || 0,
        unid: i.unid,
        vUnit: +i.vUnit || 0,
        total: vItemDe(i),
        desc: +i.desc || 0,
        frete: +i.frete || 0,
        seguro: +i.seguro || 0,
        outras: +i.outras || 0,
        bcIcms: +i.bcIcms || 0,
        aliqIcms: +i.aliqIcms || 0,
        icms: +i.icms || 0,
        bcSt: +i.bcSt || 0,
        icmsSt: +i.icmsSt || 0,
        ipi: +i.ipi || 0,
        pis: +i.pis || 0,
        cofins: +i.cofins || 0,
        notaId: N.id,
        pedidoId: o.pedidoId || '',
        xml: xmlArq,
        origem: 'nota'
      },
      0,
      1
    );
    cIds.push(c.id);
  }
  for (const c of velhas.slice(itens.length)) await del('compras', c.id);
  // a compra do pedido que estava esperando a nota (sem itens fiscais) é trocada por esta nota
  if (o.pedidoId)
    for (const c of all('compras').filter(c => c.pedidoId === o.pedidoId && c.origem === 'pedido' && !c.notaId)) await del('compras', c.id);
  const p = o.pedidoId && get('pedidos', o.pedidoId),
    lIds = edit ? edit.lancIds || [] : [],
    nm = sem ? `Compra sem NF — ${desc}` : `NF ${o.nf || 's/n'} — ${desc}`;
  if (ligado) {
    // itens de um pagamento que já existe: liga o pagamento a esta compra, sem conta nova
    await ligarPagNota(getL(r.lancLig), N.id, soDig(o.nf), arq);
    if (!getL(r.lancLig).hist) lIds.push(r.lancLig);
  } else if (edit) {
    for (const l of pagsDaNota(edit).filter(x => x.hist)) await ligarPagNota(l, N.id, soDig(o.nf), arq);
    for (const id of lIds) {
      const l = get('lancamentos', id);
      if (!l) continue;
      const x = clone(l);
      if (!sem && /^Compra sem NF — /.test(x.descricao || '')) x.descricao = x.descricao.replace(/^Compra sem NF/, 'NF ' + (o.nf || 's/n'));
      Object.assign(x, {
        obraId: o.obraId || '',
        cc,
        solicitanteNome: o.solicitante || '',
        comprador: o.comprador || '',
        nf: soDig(o.nf),
        fornecedor: o.fornecedor
      });
      if (arq && !(x.nfArq && x.nfArq.id)) x.nfArq = arq;
      if (o.boleto && !(x.boleto && x.boleto.id) && aberto(x)) x.boleto = o.boleto;
      if (lIds.length === 1 && !(+x.valorPago > 0) && !edit.ligada && Math.abs((+x.valor || 0) - T.total) >= 0.01) x.valor = T.total;
      await put('lancamentos', x, 0, 1);
    }
  } else {
    const base = {
      tipo: 'pagar',
      fornecedor: o.fornecedor,
      obraId: o.obraId || '',
      cc,
      forma: o.forma,
      fonte: o.fonte,
      nf: soDig(o.nf),
      nfArq: arq,
      comprador: o.comprador || '',
      solicitanteNome: o.solicitante || '',
      notaId: N.id,
      origem: 'compra',
      valorPago: 0,
      autFin: 'pendente',
      pedidoId: o.pedidoId || ''
    };
    if (p && p.lancId && get('lancamentos', p.lancId)) {
      const l = clone(get('lancamentos', p.lancId));
      l.nf = soDig(o.nf) || l.nf;
      l.nfArq = arq || l.nfArq;
      l.notaId = N.id;
      if (o.boleto) l.boleto = o.boleto;
      await put('lancamentos', l, 'Nota vinculada ao pagamento do pedido');
      lIds.push(l.id);
    } else if (o.jaPago) {
      const v = T.total;
      const l = await put(
        'lancamentos',
        {
          ...base,
          descricao: nm,
          valor: v,
          venc: o.data,
          boleto: o.boleto || null,
          valorPago: v,
          dataPag: o.data,
          totalPago: v,
          pagamentos: [
            {
              data: o.data,
              principal: v,
              juros: 0,
              desconto: 0,
              valorFinal: v,
              forma: o.forma,
              fonte: o.fonte,
              obs: 'Pago no ato da compra',
              por: me.id
            }
          ],
          baixaPor: me.id,
          baixaEm: today()
        },
        'Compra paga no ato — enviada ao Financeiro'
      );
      lIds.push(l.id);
    } else {
      const lista = ps && ps.length ? ps : [{ venc: o.venc, valor: T.total }],
        g = lista.length > 1 ? uid() : '';
      for (let k = 0; k < lista.length; k++) {
        const l = await put(
          'lancamentos',
          {
            ...base,
            descricao: nm + (lista.length > 1 ? ` (${k + 1}/${lista.length})` : ''),
            valor: r2(lista[k].valor),
            venc: lista[k].venc,
            boleto: k === 0 ? o.boleto || null : null,
            ...(g ? { grupo: g, parcela: k + 1, parcelas: lista.length, valorConta: T.total } : {})
          },
          'Compra enviada ao Financeiro'
        );
        lIds.push(l.id);
      }
    }
  }
  const n2 = clone(get('notas', N.id));
  n2.lancIds = [...new Set(lIds)];
  n2.compraIds = cIds;
  await put('notas', n2, 0, 1);
  if (!edit && !ligado && p && !['Comprado', 'Em transporte', 'Entregue na obra'].includes(p.status))
    await setStatus(p, 'Comprado', { lancId: lIds[0], fornecedor: o.fornecedor, total: T.total, compradoEm: o.data });
}

A.notaEdit = d => {
  const n = get('notas', d.id);
  if (!n) return;
  if (!(can('compras.edit') || n.criadoPor === me.id)) return toast('Seu acesso não permite editar esta compra');
  const itens = (n.itens || []).map(i => ({ ...i, codigo: i.codigo || i.cprod || '' }));
  const f = fornPorCnpj(n.cnpj) || {};
  notaForm({ ...n, itens, ie: n.ie || f.ie || '', uf: n.uf || f.uf || '', origem: n.origem, vNF: 0 }, null, n);
};
