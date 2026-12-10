// ================= SPED FISCAL (EFD ICMS/IPI) DAS COMPRAS =================
// Gera o arquivo do mês com as notas de entrada, no leiaute oficial: blocos 0, B, C, D, E, G, H, K, 1 e 9.
// Registros com dados: 0000, 0005, 0100, 0150, 0190, 0200 · C100, C170, C190 · E100, E110 · 1010.
// Antes de gerar, confere a empresa, o contador, cada fornecedor, cada nota e cada item (validaSped).
// O arquivo vai para o escritório contábil, que junta com as vendas (se houver) e transmite pelo PVA.

// versão do leiaute pelo ano da competência (registro 0000); Configurações pode forçar outra
const LEIAUTE_ANO = { 2023: '017', 2024: '018', 2025: '019', 2026: '020', 2027: '021' };
const leiauteDe = comp => cfg().leiauteFixo || LEIAUTE_ANO[+String(comp).slice(0, 4)] || cfg().leiaute || '020';
const UNID_NOME = {
  UN: 'Unidade',
  UND: 'Unidade',
  PC: 'Peça',
  PCT: 'Pacote',
  CX: 'Caixa',
  KG: 'Quilograma',
  G: 'Grama',
  T: 'Tonelada',
  TON: 'Tonelada',
  M: 'Metro',
  M2: 'Metro quadrado',
  'M²': 'Metro quadrado',
  M3: 'Metro cúbico',
  'M³': 'Metro cúbico',
  L: 'Litro',
  LT: 'Litro',
  ML: 'Mililitro',
  SC: 'Saco',
  BR: 'Barra',
  RL: 'Rolo',
  GL: 'Galão',
  LATA: 'Lata',
  MIL: 'Milheiro',
  MILH: 'Milheiro',
  JG: 'Jogo',
  PAR: 'Par',
  KIT: 'Kit',
  CJ: 'Conjunto',
  FD: 'Fardo',
  BD: 'Balde',
  TB: 'Tubo',
  FL: 'Folha',
  CH: 'Chapa',
  VB: 'Verba',
  SV: 'Serviço',
  H: 'Hora',
  DZ: 'Dúzia'
};
// compras do mês que entram no SPED: com nota fiscal, pela data de entrada (o registro provisório de pedido sem nota fica fora)
const spedCompras = comp =>
  all('compras').filter(c => c.origem !== 'pedido' && soDig(c.nf) && String(c.dtEnt || c.data || '').startsWith(comp));
function spedNotas(C) {
  const G = new Map();
  for (const c of C) {
    const k = [soDig(c.cnpj), c.modelo || '55', c.serie || '', String(+soDig(c.nf))].join('|');
    if (!G.has(k)) G.set(k, []);
    G.get(k).push(c);
  }
  return [...G.values()].map(it => {
    const n = it[0].notaId && get('notas', it[0].notaId);
    const h = {
      notaId: n ? n.id : '',
      fornecedor: (n && n.fornecedor) || it[0].fornecedor,
      cnpj: soDig((n && n.cnpj) || it[0].cnpj),
      ie: (n && n.ie) || it[0].ieForn || '',
      uf: (n && n.uf) || it[0].ufForn || '',
      modelo: (n && n.modelo) || it[0].modelo || '55',
      serie: (n && n.serie) ?? it[0].serie ?? '',
      nf: soDig((n && n.nf) || it[0].nf),
      chave: soDig((n && n.chave) || it[0].chave),
      data: (n && n.data) || it[0].data,
      dtEnt: (n && n.dtEnt) || it[0].dtEnt || it[0].data,
      indFrt: (n && n.indFrt) || it[0].indFrt || '9',
      indPgto: (n && n.indPgto) || it[0].indPgto || '1'
    };
    return {
      h,
      it: it.map(i => ({
        ...i,
        cfop: soDig(i.cfop && /^[123]/.test(soDig(i.cfop)) ? i.cfop : cfopEntrada(i.cfopNota || i.cfop, h.uf, i.tipoItem))
      }))
    };
  });
}
// o que falta na empresa e no contador para o arquivo
function empresaFaltaSped() {
  const c = cfg(),
    F = [];
  if (!c.empresa) F.push('razão social');
  if (!cnpjOk(c.cnpj)) F.push('CNPJ válido');
  if (!c.uf) F.push('UF');
  if (!soDig(c.ie)) F.push('inscrição estadual');
  if (!/^\d{7}$/.test(soDig(c.codMun))) F.push('código IBGE do município');
  if (!/^\d{8}$/.test(soDig(c.cep))) F.push('CEP');
  if (!c.endereco) F.push('endereço');
  if (!c.bairro) F.push('bairro');
  if (!c.contNome) F.push('nome do contador');
  if (!cpfOk(c.contCpf)) F.push('CPF do contador');
  if (!c.contCrc) F.push('CRC do contador');
  if (!/^\d{7}$/.test(soDig(c.contCodMun || c.codMun))) F.push('município do contador');
  return F;
}
function validaSped(comp) {
  const C = spedCompras(comp),
    G = spedNotas(C),
    notas = [];
  for (const g of G) {
    const P = problemasNota(g.h, g.it);
    if (P.length) notas.push({ g, P });
  }
  return { C, G, notas, empresa: empresaFaltaSped() };
}

const sTxt = s =>
  String(s ?? '')
    .replace(/[|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const sV = n => (Math.round((+n || 0) * 100) / 100).toFixed(2).replace('.', ',');
const sQ = n => String(Math.round((+n || 0) * 1e5) / 1e5).replace('.', ',');
const sD = s => (s ? String(s).slice(8, 10) + String(s).slice(5, 7) + String(s).slice(0, 4) : '');
// um item já pronto para o SPED: CST com 3 dígitos, alíquota e valor da operação
function spedItem(i) {
  const cst = cstSped(i),
    bc = +i.bcIcms || 0,
    icms = +i.icms || 0,
    aliq = +i.aliqIcms || (bc > 0 ? r2((icms / bc) * 100) : 0);
  return { ...i, cstS: cst, aliq: icms > 0 ? aliq : 0, bc: icms > 0 ? bc : 0, icmsV: icms, vItem: vItemDe(i), vOpr: vOprItem(i) };
}
function geraSped(comp, G) {
  const c = cfg(),
    [y, m] = comp.split('-'),
    ini = `01${m}${y}`,
    fim = `${pad(new Date(+y, +m, 0).getDate())}${m}${y}`,
    L = [],
    cnt = {};
  const add = a => {
    L.push('|' + a.map(sTxt).join('|') + '|');
    cnt[a[0]] = (cnt[a[0]] || 0) + 1;
  };
  const bloco = (abre, fecha, corpo) => {
    const n0 = L.length;
    abre();
    corpo();
    add([fecha, String(L.length - n0 + 1)]);
  };
  const notas = G.map(g => ({ h: g.h, it: g.it.map(spedItem) }));
  const itens = notas.flatMap(n => n.it.map(i => ({ ...i, codS: codItemDe(i, n.h.cnpj) })));
  // ---------- bloco 0 ----------
  bloco(
    () =>
      add([
        '0000',
        leiauteDe(comp),
        '0',
        ini,
        fim,
        c.empresa,
        soDig(c.cnpj),
        '',
        c.uf,
        soDig(c.ie),
        soDig(c.codMun),
        soDig(c.im),
        '',
        c.perfil || 'A',
        c.atividade || '1'
      ]),
    '0990',
    () => {
      add(['0001', '0']);
      add([
        '0005',
        c.fantasia || '',
        soDig(c.cep),
        c.endereco,
        c.numero || 'S/N',
        c.complemento || '',
        c.bairro,
        soDig(c.fone),
        '',
        c.email || ''
      ]);
      add([
        '0100',
        c.contNome,
        soDig(c.contCpf),
        c.contCrc,
        soDig(c.contCnpj),
        soDig(c.contCep),
        c.contEnd || '',
        c.contNum || '',
        c.contCompl || '',
        c.contBairro || '',
        soDig(c.contFone),
        '',
        c.contEmail || c.emailContab || '',
        soDig(c.contCodMun || c.codMun)
      ]);
      const parts = new Map();
      notas.forEach(n => parts.set(n.h.cnpj, n.h));
      for (const [d, h] of parts) {
        const f = fornPorCnpj(d) || {},
          ie = String(f.ie || h.ie || '');
        add([
          '0150',
          d,
          String(f.nome || h.fornecedor || '').slice(0, 100),
          '01058',
          d.length === 14 ? d : '',
          d.length === 11 ? d : '',
          /isent/i.test(ie) ? '' : soDig(ie),
          soDig(f.codMun),
          '',
          String(f.logradouro || '').slice(0, 60),
          String(f.numero || 'S/N').slice(0, 10),
          String(f.complemento || '').slice(0, 60),
          String(f.bairro || '').slice(0, 60)
        ]);
      }
      const unids = [...new Set(itens.map(i => unidSped(i.unid)))].sort();
      unids.forEach(u => add(['0190', u, UNID_NOME[u] || u]));
      const prods = new Map();
      itens.forEach(i => prods.has(i.codS) || prods.set(i.codS, i));
      for (const [cod, i] of prods)
        add([
          '0200',
          cod,
          String(i.descricao || '').slice(0, 250),
          '',
          '',
          unidSped(i.unid),
          i.tipoItem || '07',
          soDig(i.ncm),
          '',
          soDig(i.ncm).slice(0, 2),
          '',
          '',
          soDig(i.cest)
        ]);
    }
  );
  // ---------- bloco B (só para o DF; sem dados) ----------
  bloco(
    () => add(['B001', '1']),
    'B990',
    () => {}
  );
  // ---------- bloco C: notas de entrada ----------
  let credito = 0;
  bloco(
    () => add(['C001', notas.length ? '0' : '1']),
    'C990',
    () => {
      for (const n of notas) {
        const h = n.h,
          it = n.it,
          S = f => r2(sum(it, f));
        const vDoc = S(i => i.vOpr);
        add([
          'C100',
          '0',
          '1',
          h.cnpj,
          h.modelo,
          '00',
          h.serie,
          h.nf,
          ['55', '65'].includes(h.modelo) ? h.chave : '',
          sD(h.data),
          sD(h.dtEnt),
          sV(vDoc),
          h.indPgto,
          sV(S(i => +i.desc || 0)),
          sV(0),
          sV(S(i => i.vItem)),
          h.indFrt,
          sV(S(i => +i.frete || 0)),
          sV(S(i => +i.seguro || 0)),
          sV(S(i => +i.outras || 0)),
          sV(S(i => i.bc)),
          sV(S(i => i.icmsV)),
          sV(S(i => +i.bcSt || 0)),
          sV(S(i => +i.icmsSt || 0)),
          sV(S(i => +i.ipi || 0)),
          sV(S(i => +i.pis || 0)),
          sV(S(i => +i.cofins || 0)),
          sV(0),
          sV(0)
        ]);
        if (h.modelo !== '65')
          it.forEach((i, k) =>
            add([
              'C170',
              String(k + 1),
              codItemDe(i, h.cnpj),
              String(i.descricao || '').slice(0, 250),
              sQ(i.qtd || 1),
              unidSped(i.unid),
              sV(i.vItem),
              sV(i.desc),
              '0',
              i.cstS,
              i.cfop,
              '',
              sV(i.bc),
              sV(i.aliq),
              sV(i.icmsV),
              sV(i.bcSt),
              '',
              sV(i.icmsSt),
              '',
              +i.ipi > 0 ? i.cstIpi || '49' : '',
              '',
              +i.ipi > 0 ? sV(i.bcIpi || i.vItem) : '',
              '',
              +i.ipi > 0 ? sV(i.ipi) : '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              '',
              sV(0)
            ])
          );
        // C190: um por CST + CFOP + alíquota, somando o valor da operação (bate com o total da nota)
        const A = new Map();
        for (const i of it) {
          const k = [i.cstS, i.cfop, sV(i.aliq)].join('|');
          const a = A.get(k) || { cst: i.cstS, cfop: i.cfop, aliq: i.aliq, opr: 0, bc: 0, icms: 0, bcSt: 0, st: 0, ipi: 0 };
          a.opr = r2(a.opr + i.vOpr);
          a.bc = r2(a.bc + i.bc);
          a.icms = r2(a.icms + i.icmsV);
          a.bcSt = r2(a.bcSt + (+i.bcSt || 0));
          a.st = r2(a.st + (+i.icmsSt || 0));
          a.ipi = r2(a.ipi + (+i.ipi || 0));
          A.set(k, a);
        }
        for (const a of A.values()) {
          add(['C190', a.cst, a.cfop, sV(a.aliq), sV(a.opr), sV(a.bc), sV(a.icms), sV(a.bcSt), sV(a.st), sV(0), sV(a.ipi), '']);
          credito = r2(credito + a.icms);
        }
      }
    }
  );
  // ---------- bloco D (transporte e comunicação; sem dados) ----------
  bloco(
    () => add(['D001', '1']),
    'D990',
    () => {}
  );
  // ---------- bloco E: apuração do ICMS (só as entradas; o contador junta as saídas) ----------
  bloco(
    () => add(['E001', '0']),
    'E990',
    () => {
      add(['E100', ini, fim]);
      add(['E110', sV(0), sV(0), sV(0), sV(0), sV(credito), sV(0), sV(0), sV(0), sV(0), sV(0), sV(0), sV(0), sV(credito), sV(0)]);
    }
  );
  bloco(
    () => add(['G001', '1']),
    'G990',
    () => {}
  );
  bloco(
    () => add(['H001', '1']),
    'H990',
    () => {}
  );
  bloco(
    () => add(['K001', '1']),
    'K990',
    () => {}
  );
  bloco(
    () => add(['1001', '0']),
    '1990',
    () => add(['1010', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N'])
  );
  // ---------- bloco 9: quantos registros de cada tipo ----------
  const n9 = L.length;
  add(['9001', '0']);
  const regs = Object.keys(cnt).concat(['9900', '9990', '9999']);
  const q9900 = regs.length;
  regs.forEach(r => add(['9900', r, String(r === '9900' ? q9900 : r === '9990' || r === '9999' ? 1 : cnt[r])]));
  add(['9990', String(L.length - n9 + 2)]);
  add(['9999', String(L.length + 1)]);
  return L.join('\r\n') + '\r\n';
}
// o PVA lê o arquivo em ISO-8859-1 (Latin-1)
function latin1(txt) {
  const b = new Uint8Array(txt.length);
  for (let i = 0; i < txt.length; i++) {
    const c = txt.charCodeAt(i);
    b[i] = c < 256 ? c : 63;
  }
  return b;
}
function spedHTML(comp) {
  const V = validaSped(comp),
    H = all('sped').sort(by(s => s.competencia, -1)),
    ok = !V.notas.length && !V.empresa.length && V.G.length,
    ed = can('compras.edit');
  const lista = V.notas.map(x => ({
    nome: `NF ${x.g.h.nf || 's/n'} · ${x.g.h.fornecedor || ''}`,
    data: x.g.h.dtEnt || x.g.h.data,
    P: x.P,
    notaId: x.g.h.notaId,
    compraId: x.g.it[0].id
  }));
  return (
    `<div class="card"><h2>Gerar SPED Fiscal (EFD ICMS/IPI) do mês</h2><div class="row"><label class="fld">Competência (mês de entrada das notas)<input type="month" class="inp" value="${esc(comp)}" data-ch="spedComp"></label><span class="mut sm">${V.G.length} nota(s), ${V.C.length} ite${V.C.length === 1 ? 'm' : 'ns'} · leiaute ${esc(leiauteDe(comp))}</span></div>
    <h3 class="mt14">Conferência antes de gerar</h3>
    ${V.empresa.length ? `<p class="r"><b>Dados da empresa e do contador:</b> falta ${esc(V.empresa.join(', '))}. ${can('config') ? '<a href="#config">Completar em Configurações</a>' : 'Peça à Direção para completar em Configurações.'}</p>` : '<p class="g">Dados da empresa e do contador completos.</p>'}
    ${
      lista.length
        ? `<p class="r"><b>${lista.length} nota(s) com dados faltando:</b></p>` +
          tbl(
            [
              ['Nota', x => `<b>${esc(x.nome)}</b><br><span class="sm mut">entrada ${fd(x.data)}</span>`],
              ['O que falta', x => x.P.map(p => `<span class="pill r">${esc(p)}</span>`).join(' ')],
              [
                '',
                x =>
                  ed
                    ? x.notaId
                      ? `<button class="btn s sm" data-act="notaEdit" data-id="${esc(x.notaId)}">Corrigir</button>`
                      : `<button class="btn s sm" data-act="editCompra" data-id="${esc(x.compraId)}">Corrigir</button>`
                    : ''
              ]
            ],
            lista
          )
        : V.G.length
          ? '<p class="g"><b>Todas as notas completas.</b></p>'
          : '<p class="mut">Nenhuma nota com entrada nesta competência.</p>'
    }
    ${(E =>
      E.length
        ? `<p class="y"><b>${E.length} compra(s) deste mês ainda sem nota fiscal</b> (${brl(sum(E, n => +n.total || 0))}): só entram no SPED depois que o Compras colocar a nota. ${E.slice(
            0,
            6
          )
            .map(n => `<a href="#" data-act="notaVer" data-id="${esc(n.id)}">${esc(n.fornecedor || '—')} ${fd(n.data)}</a>`)
            .join(' · ')}${E.length > 6 ? ' e mais ' + (E.length - 6) : ''}</p>`
        : '')(all('notas').filter(n => n.semNota && String(n.dtEnt || n.data || '').startsWith(comp)))}
    <div class="acts"><button class="btn" data-act="gerSped" ${!ok || !ed ? 'disabled' : ''}>Gerar SPED do mês</button></div>${!ed ? '<p class="sm y">Só quem lança compras pode gerar o SPED.</p>' : !V.G.length ? '<p class="sm y">O botão fica liberado quando houver notas com entrada nesta competência. Escolha outro mês acima ou lance as notas em Compras.</p>' : !ok ? '<p class="sm y">O botão fica liberado depois de completar o que está em vermelho acima.</p>' : ''}
    <p class="sm mut">O arquivo sai no leiaute oficial (blocos 0, B, C, D, E, G, H, K, 1 e 9) com as notas de entrada do mês: participantes, unidades, produtos, notas, itens e o resumo por CST, CFOP e alíquota. O escritório contábil confere, junta com as saídas (se houver) e transmite pelo programa da Receita (PVA). CSOSN de fornecedor do Simples sai como CST 090; confirme com a contabilidade.</p></div>
    <h2 class="h19">Arquivos gerados</h2>` +
    tbl(
      [
        ['Competência', s => esc(s.competencia)],
        ['Gerado em', s => fd(s.gerado) + ' por ' + esc(quem(s.uid))],
        ['Notas / itens', s => num(s.notas) + ' / ' + num(s.itens), 'n'],
        ['Status', s => pill(s.status, s.status === 'Aceito pela contabilidade' ? 'g' : s.status === 'Enviado' ? 'y' : '')],
        [
          '',
          s =>
            `<button class="btn s sm" data-act="baixSped" data-id="${esc(s.id)}">Baixar</button> ${ed ? `<button class="btn s sm" data-act="stSped" data-id="${esc(s.id)}">Status</button>` : ''}`
        ]
      ],
      H,
      'Nenhum arquivo gerado ainda.'
    )
  );
}
A.gerSped = async () => {
  const comp = UI.q.spedComp || addM(today(), -1).slice(0, 7),
    V = validaSped(comp);
  if (V.notas.length || V.empresa.length || !V.G.length) {
    toast('Complete os dados que faltam antes de gerar o SPED.');
    return;
  }
  const txt = geraSped(comp, V.G);
  await put(
    'sped',
    {
      competencia: comp,
      gerado: today(),
      uid: me.id,
      notas: V.G.length,
      itens: V.C.length,
      status: 'Gerado',
      leiaute: leiauteDe(comp),
      txt
    },
    'Gerou SPED ' + comp
  );
  await salvarArquivo(`SPED-EFD-${comp}.txt`, new Blob([latin1(txt)], { type: 'text/plain;charset=iso-8859-1' }), txt);
};
A.baixSped = d => {
  const s = get('sped', d.id);
  salvarArquivo(`SPED-EFD-${s.competencia}.txt`, new Blob([latin1(s.txt)], { type: 'text/plain;charset=iso-8859-1' }), s.txt);
};
