// ================= IMPORTAÇÃO DA RELAÇÃO DE PAGAMENTOS =================
let IMP = null;
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const hashS = s => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const m = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let p = m[0];
    m[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = m[j];
      m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = t;
    }
  }
  return m[b.length];
}
const ccKey = s => normTxt(s).replace(/^consocio/, 'consorcio');
function lerPlanilha(wb) {
  const out = [],
    abas = [];
  for (const nome of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true });
    let tc = -1;
    for (const r of rows) {
      const i = r.findIndex(v => typeof v === 'string' && /valor total/i.test(v));
      if (i >= 0) {
        tc = i;
        break;
      }
    }
    if (tc < 5) {
      abas.push({ nome, n: 0, ok: false, motivo: 'sem blocos de dia' });
      continue;
    }
    const c = { dt: tc - 9, dest: tc - 9, desc: tc - 5, cc: tc - 4, val: tc - 3, st: tc - 2, fp: tc - 1, fonte: tc, banco: tc + 1 };
    const parseD = v => {
      if (typeof v === 'number' && v > 20000 && v < 80000) {
        const p = XLSX.SSF.parse_date_code(v);
        return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
      }
      if (v instanceof Date) return ymd(v);
      const m = String(v || '').match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
      if (m) {
        let y = +m[3];
        if (y < 100) y += 2000;
        return `${y}-${pad(+m[2])}-${pad(+m[1])}`;
      }
      return null;
    };
    const blocos = [];
    let cur = null,
      lin = [];
    rows.forEach((r, i) => {
      const t = r[c.fonte];
      if (typeof t === 'string' && /valor total/i.test(t)) {
        cur = { d: parseD(r[c.dt]), i };
        blocos.push(cur);
        return;
      }
      if (i === 0) return;
      const v = r[c.val],
        dest = r[c.dest],
        desc = r[c.desc];
      if (typeof v !== 'number' || !(v > 0)) return;
      if ((dest == null || String(dest).trim() === '-' || String(dest).trim() === '') && !desc) return;
      lin.push({
        b: cur,
        linha: i + 1,
        dest: String(dest ?? '').trim(),
        desc: String(desc ?? '').trim(),
        cc: String(r[c.cc] ?? '').trim(),
        valor: Math.round(v * 100) / 100,
        st: String(r[c.st] ?? '')
          .trim()
          .toUpperCase(),
        forma: String(r[c.fp] ?? '').trim(),
        fonte: String(r[c.fonte] ?? '').trim(),
        banco: r[c.banco] == null ? '' : String(typeof r[c.banco] === 'number' ? Math.round(r[c.banco]) : r[c.banco]).trim()
      });
    });
    // mês predominante da aba, para corrigir datas digitadas com ano/mês errado
    const cnt = {};
    blocos.forEach(b => {
      if (b.d) {
        const k = b.d.slice(0, 7);
        cnt[k] = (cnt[k] || 0) + 1;
      }
    });
    const nm = normTxt(nome).match(/^\d+\s*-?\s*([a-z]+)\s*(\d{4})?/);
    let moda = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (nm && MESES[nm[1].slice(0, 3)] && nm[2]) moda = nm[2] + '-' + pad(MESES[nm[1].slice(0, 3)]);
    let corr = 0,
      prev = null;
    blocos.forEach(b => {
      if (nm && moda && b.d && b.d.slice(0, 7) !== moda) {
        const dd = +b.d.slice(8, 10),
          ult = new Date(+moda.slice(0, 4), +moda.slice(5, 7), 0).getDate();
        if (dd <= ult) {
          b.d = moda + '-' + b.d.slice(8, 10);
          corr++;
          b.cor = 1;
        }
      }
      if (!b.d) {
        b.d = prev || (moda ? moda + '-01' : null);
        corr++;
        b.cor = 1;
      }
      prev = b.d;
    });
    const ls = lin
      .filter(l => (l.b && l.b.d) || moda)
      .map(l => ({ ...l, data: (l.b && l.b.d) || moda + '-01', corr: !l.b || l.b.cor, aba: nome }));
    out.push(...ls);
    abas.push({
      nome,
      n: ls.length,
      total: sum(ls, l => l.valor),
      corr: ls.length ? corr : 0,
      ok: true,
      mensal: /^\s*\d/.test(nome),
      de: ls.length ? ls.map(l => l.data).sort()[0] : '',
      ate: ls.length
        ? ls
            .map(l => l.data)
            .sort()
            .pop()
        : ''
    });
  }
  const occ = {};
  out.forEach(l => {
    const k = [l.data, normTxt(l.dest), normTxt(l.desc), ccKey(l.cc), l.valor.toFixed(2)].join('|');
    occ[k] = (occ[k] || 0) + 1;
    l.key = 'pl-' + hashS(k + '#' + occ[k]);
  });
  return { linhas: out, abas };
}
function grupoCC(linhas) {
  const g = [];
  for (const l of linhas) {
    const k = ccKey(l.cc) || '(vazio)';
    let x = g.find(x => x.keys.includes(k));
    if (!x) x = g.find(x => x.keys.some(y => y.length >= 8 && k.length >= 8 && lev(y, k) <= 1));
    if (!x) {
      x = { keys: [k], nomes: {}, n: 0, total: 0, ult: '' };
      g.push(x);
    }
    if (!x.keys.includes(k)) x.keys.push(k);
    x.nomes[l.cc || '(sem centro de custo)'] = (x.nomes[l.cc || '(sem centro de custo)'] || 0) + 1;
    x.n++;
    x.total += l.valor;
    if (l.data > x.ult) x.ult = l.data;
  }
  g.forEach(x => {
    x.nome = Object.entries(x.nomes).sort((a, b) => b[1] - a[1])[0][0];
    const ex = all('obras').find(o => x.keys.includes(ccKey(o.nome)) || x.keys.includes(ccKey(o.cc))),
      m = cfg().mapaCC || {},
      prev = x.keys.map(k => m[k]).find(Boolean);
    x.dest =
      prev ||
      (ex ? ex.id : /escrit|^\(vazio\)$/.test(x.keys[0]) ? 'corp:' + (x.keys[0] === '(vazio)' ? 'Sem centro de custo' : x.nome) : 'nova');
  });
  return g.sort((a, b) => b.total - a.total);
}
function importHTML() {
  if (!can('fin.edit') && !can('config')) return '<div class="empty">Somente o Financeiro ou a Diretoria importam a planilha.</div>';
  const h = all('histpag'),
    nh = sum(h, x => (x.rows || []).length);
  let b = `<div class="card"><h2>Importar a Relação de pagamentos (Excel)</h2><p class="mut">Lê as abas mensais com blocos por dia (“VALOR TOTAL >”) e as colunas Destinatário, Descrição de compra, Centro de custo, Valor, Status, Forma de pagamento, Fonte pagadora e Dados bancários. Pode importar de novo sempre que a planilha mudar: nada é duplicado.</p>
  ${
    h.length
      ? `<p class="sm">Já importado: <b>${num(nh)}</b> pagamentos em ${h.length} meses (${esc(h.map(x => x.id).sort()[0])} a ${esc(
          h
            .map(x => x.id)
            .sort()
            .pop()
        )}).</p>`
      : ''
  }
  <label class="btn">Escolher planilha (.xlsx)<input type="file" accept=".xlsx,.xls" hidden data-ch="impPag"></label> <span id="impMsg" class="sm mut"></span></div>`;
  if (!IMP) return b;
  const { linhas, abas, grupos } = IMP,
    sel = linhas.filter(l => IMP.abasOn[l.aba]);
  const pend = sel.filter(l => l.st !== 'PAGO'),
    velho = pend.filter(l => diff(l.data) < -60);
  const opts = x => [
    ['nova', 'Criar obra “' + x.nome + '”'],
    ...all('obras')
      .sort(by(o => o.nome))
      .map(o => [o.id, 'Obra: ' + o.nome]),
    ...[...new Set([...cfg().ccCorp, 'Escritório', 'Sem centro de custo', x.nome])].map(c => ['corp:' + c, 'Corporativo: ' + c])
  ];
  b += `<div class="card mt16"><h2>1. Abas encontradas</h2>${tbl(
    [
      [
        'Importar',
        a =>
          a.ok && a.n
            ? `<input type="checkbox" data-ch="impAba" data-a="${esc(a.nome)}"${IMP.abasOn[a.nome] ? ' checked' : ''} style="width:22px;height:22px">`
            : ''
      ],
      ['Aba', a => `<b>${esc(a.nome)}</b>${a.ok && !a.mensal && a.n ? ' <span class="pill y">não parece mensal</span>' : ''}`],
      ['Pagamentos', a => (a.ok ? num(a.n) : '<span class="mut">' + esc(a.motivo) + '</span>'), 'n'],
      ['Período', a => (a.n ? fd(a.de) + ' → ' + fd(a.ate) : '')],
      ['Total', a => (a.n ? brl(a.total) : ''), 'n'],
      ['Datas corrigidas', a => (a.corr ? pill(a.corr + ' dias', 'y') : '')]
    ],
    abas
  )}
  <p class="sm mut">“Datas corrigidas”: blocos de dia com ano ou mês diferente da aba (por exemplo 07.01.2024 dentro de “01 - JAN 2025”) foram ajustados para o mês da aba.</p></div>
  <div class="card mt16"><h2>2. Centros de custo → obras</h2><p class="sm mut">Nomes parecidos foram agrupados (ex.: “Obra Centro Norte” e “Obra Centro Nort”). Escolha para onde vai cada um; dá para mudar depois reimportando.</p>${tbl(
    [
      [
        'Na planilha',
        x =>
          Object.keys(x.nomes)
            .map(n => `<b>${esc(n)}</b> <span class="sm mut">${x.nomes[n]}×</span>`)
            .join('<br>')
      ],
      ['Pagamentos', x => num(x.n), 'n'],
      ['Total', x => brl(x.total), 'n'],
      ['Último pagamento', x => fd(x.ult)],
      [
        'Destino',
        x =>
          `<select class="inp" style="width:auto;max-width:300px" data-ch="impDest" data-i="${grupos.indexOf(x)}">${opts(x)
            .map(([v, l]) => `<option value="${esc(v)}"${v === x.dest ? ' selected' : ''}>${esc(l)}</option>`)
            .join('')}</select>`
      ]
    ],
    grupos
  )}
  <p class="sm mut">Obras novas sem pagamento nos últimos 90 dias entram como “Concluída”; as demais, “Em andamento”. Complete depois os dados do edital de cada uma.</p></div>
  <div class="card mt16"><h2>3. Conferir e importar</h2><div class="kpis">${kpi('Pagamentos', num(sel.length), brl(sum(sel, l => l.valor)))}${kpi('Pagos', num(sel.length - pend.length), 'vão para o histórico')}${kpi('Pendentes / liberados', num(pend.length), brl(sum(pend, l => l.valor)), pend.length ? 'y' : '')}${kpi('Obras a criar', num(grupos.filter(x => x.dest === 'nova').length))}</div>
  ${velho.length ? `<label class="fld chk"><input type="checkbox" id="impVelho"${IMP.velho ? ' checked' : ''} data-ch="impVelho"> Tratar como pagos os ${velho.length} pendentes com mais de 60 dias (${brl(sum(velho, l => l.valor))}) — provavelmente foram pagos e o status não foi atualizado</label>` : ''}
  <div class="acts"><button class="btn o" data-act="impGo" id="impGo">Importar ${num(sel.length)} pagamentos</button></div><div id="impProg"></div></div>`;
  return b;
}
A.impPag = async (d, t) => {
  const f = t.files[0];
  t.value = '';
  if (!f) return;
  const msg = $('#impMsg');
  if (msg) msg.textContent = 'Lendo ' + f.name + '…';
  try {
    await lib(XLSX_URL);
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const r = lerPlanilha(wb);
    if (!r.linhas.length) throw new Error('Nenhum pagamento encontrado no formato esperado.');
    IMP = { ...r, arquivo: f.name, abasOn: Object.fromEntries(r.abas.map(a => [a.nome, a.ok && a.n && a.mensal])), velho: false };
    IMP.grupos = grupoCC(r.linhas.filter(l => IMP.abasOn[l.aba]));
    render();
  } catch (e) {
    if (msg) msg.textContent = 'Não foi possível ler: ' + e.message;
    else toast(e.message);
  }
};
A.impAba = (d, t) => {
  IMP.abasOn[d.a] = t.checked;
  const old = IMP.grupos;
  IMP.grupos = grupoCC(IMP.linhas.filter(l => IMP.abasOn[l.aba]));
  IMP.grupos.forEach(g => {
    const o = old.find(x => x.keys.some(k => g.keys.includes(k)));
    if (o) g.dest = o.dest;
  });
  render();
};
A.impDest = (d, t) => {
  IMP.grupos[+d.i].dest = t.value;
  render();
};
A.impVelho = (d, t) => {
  IMP.velho = t.checked;
};
A.impGo = async (d, btn) => {
  if (!IMP) return;
  btn.disabled = true;
  const prog = m => {
    const p = $('#impProg');
    if (p) p.innerHTML = `<p class="sm"><b>${esc(m)}</b></p>`;
  };
  try {
    const sel = IMP.linhas.filter(l => IMP.abasOn[l.aba]),
      c = clone(D.config.geral || {});
    c.id = 'geral';
    c.mapaCC = { ...(c.mapaCC || {}) };
    c.ccCorp = [...(c.ccCorp || DEF.ccCorp)];
    c.fontes = [...new Set([...(c.fontes || DEF.fontes), ...sel.map(l => l.fonte).filter(Boolean)])];
    prog('Criando obras…');
    let n = all('obras').length;
    for (const g of IMP.grupos) {
      let dest = g.dest;
      if (dest === 'nova') {
        const pri = sel
          .filter(l => g.keys.includes(ccKey(l.cc) || '(vazio)'))
          .map(l => l.data)
          .sort()[0];
        const o = await put(
          'obras',
          {
            nome: g.nome,
            orgao: '(completar)',
            cc: g.nome,
            status: diff(g.ult) < -90 ? 'Concluída' : 'Em andamento',
            inicio: pri || today(),
            valor: 0,
            importada: true
          },
          'Criou obra pela planilha de pagamentos'
        );
        dest = o.id;
        g.dest = o.id;
        n++;
      }
      if (dest.startsWith('corp:') && !c.ccCorp.includes(dest.slice(5))) c.ccCorp.push(dest.slice(5));
      g.keys.forEach(k => (c.mapaCC[k] = dest));
    }
    await put('config', c, 'Mapeou centros de custo da planilha', 1);
    prog('Gravando pendentes e liberados…');
    const abertos = {};
    all('lancamentos')
      .filter(l => l.origem === 'planilha')
      .forEach(l => (abertos[l.id] = l));
    const meses = {};
    let nAb = 0,
      nPg = 0;
    for (const l of sel) {
      const pago = l.st === 'PAGO' || (IMP.velho && diff(l.data) < -60),
        dst = ccDestino(l.cc),
        ex = abertos[l.key];
      const forma =
        { DDA: 'DDA', PIX: 'PIX', BOLETO: 'Boleto', ASSINATURA: 'Assinatura', 'CONTA E AGENCIA': 'Conta e agência' }[
          normTxt(l.forma).toUpperCase()
        ] || l.forma;
      if (pago) {
        if (ex) {
          if (aberto(ex)) {
            const n2 = clone(ex);
            const sd = saldoL(n2);
            n2.pagamentos = [
              ...(n2.pagamentos || []),
              {
                data: l.data,
                principal: sd,
                juros: 0,
                desconto: 0,
                valorFinal: sd,
                forma: n2.forma,
                fonte: n2.fonte,
                obs: 'PAGO na planilha',
                por: me.id
              }
            ];
            n2.totalPago = r2(sum(n2.pagamentos, p => p.valorFinal));
            n2.valorPago = n2.valor;
            n2.dataPag = l.data;
            n2.baixaPor = me.id;
            n2.baixaEm = today();
            await put('lancamentos', n2, 'Pago na planilha', 1);
            nPg++;
          }
          continue;
        }
        const m = l.data.slice(0, 7);
        (meses[m] = meses[m] || []).push([
          l.key,
          l.data,
          l.dest,
          l.desc,
          l.cc,
          l.valor,
          forma,
          l.fonte,
          l.banco === '*' ? '' : l.banco,
          l.aba
        ]);
      } else {
        if (ex && !aberto(ex)) continue;
        const o = {
          ...(ex ? clone(ex) : {}),
          id: l.key,
          tipo: 'pagar',
          origem: 'planilha',
          obraId: dst.obraId,
          cc: dst.cc,
          fornecedor: l.dest,
          descricao: l.desc || '(sem descrição)',
          valor: l.valor,
          venc: l.data,
          forma,
          fonte: l.fonte,
          dadosBanc: l.banco === '*' ? '' : l.banco,
          valorPago: ex ? ex.valorPago || 0 : 0,
          aba: l.aba
        };
        if (l.st === 'LIBERADO') {
          o.liberado = true;
          o.aprovadoPor = o.aprovadoPor || 'planilha';
          o.aprovadoEm = o.aprovadoEm || l.data;
        }
        await put('lancamentos', o, 0, 1);
        nAb++;
      }
    }
    const ks = Object.keys(meses).sort();
    let i = 0;
    for (const m of ks) {
      prog(`Gravando histórico ${++i}/${ks.length} (${m})…`);
      await put('histpag', { id: m, rows: meses[m], arquivo: IMP.arquivo, importado: today() }, 0, 1);
    }
    audit('Importou Relação de pagamentos', 'histpag', { nome: IMP.arquivo }, `${sel.length} pagamentos, ${ks.length} meses`);
    toast(`Importados ${num(sel.length)} pagamentos`);
    IMP = null;
    UI.tab.financeiro = 'relacao';
    UI.q.relMes = ks.length ? ks[ks.length - 1] : today().slice(0, 7);
    LS.set('og.tab', UI.tab);
    render();
  } catch (e) {
    prog('Falhou: ' + (e.message || e));
    btn.disabled = false;
  }
};
