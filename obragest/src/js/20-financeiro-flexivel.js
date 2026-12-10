// ================= FINANCEIRO FLEXÍVEL =================
// Cada conta guarda: valor (principal devido), valorPago (principal abatido), pagamentos[] (cada baixa com juros, desconto,
// valor final e comprovante), histVenc[] (reagendamentos), reneg[] (renegociações), boleto, nfArq e docs[] (outros anexos).
// arredonda para centavos, meio centavo para cima (1,005 → 1,01), sem o erro de ponto flutuante de 1.005 * 100
const r2 = n => {
  const v = +n || 0;
  return (Math.sign(v) * Math.round(+(Math.abs(v) * 100).toPrecision(15))) / 100 || 0;
};
const saldoL = l => r2((+l.valor || 0) - (+l.valorPago || 0));
const pagoFinal = l => (l.pagamentos && l.pagamentos.length ? sum(l.pagamentos, p => p.valorFinal) : +l.totalPago || +l.valorPago || 0);
const custoL = l => (+l.valor || 0) + (+l.jurosTotal || 0) - (+l.descontoTotal || 0);
function movsL(l) {
  // entradas/saídas de caixa: pagamentos já feitos na data em que ocorreram + saldo em aberto no vencimento
  if (l.cancelado) return [];
  const m = [];
  if (l.pagamentos && l.pagamentos.length) l.pagamentos.forEach(p => m.push([p.data, +p.valorFinal || 0]));
  else if (+l.valorPago > 0) m.push([l.dataPag || l.venc, +l.valorPago]);
  if (aberto(l)) m.push([l.venc, saldoL(l)]);
  return m;
}
function docsL(l) {
  const d = [];
  if (l.boleto && l.boleto.id) d.push(['Boleto', l.boleto]);
  if (l.nfArq && l.nfArq.id) d.push(['Nota fiscal', l.nfArq]);
  if (l.arq && l.arq.id) d.push(['Boleto / NF', l.arq]);
  (l.pagamentos || []).forEach((p, i) => {
    if (p.comprovante && p.comprovante.id) d.push(['Comprovante ' + fd(p.data), p.comprovante]);
  });
  (l.docs || []).forEach(x => d.push([x.tipo, x]));
  return d;
}
const temComprov = l =>
  (l.pagamentos || []).some(p => p.comprovante && p.comprovante.id) || (l.docs || []).some(x => /comprov/i.test(x.tipo));
const temNF = l =>
  !!(
    (l.nfArq && l.nfArq.id) ||
    (l.docs || []).some(x => /nota/i.test(x.tipo)) ||
    (l.arq && l.arq.id) ||
    (l.notaId &&
      (() => {
        const n = get('notas', l.notaId);
        return n && !n.semNota && ((n.arquivo && n.arquivo.id) || (n.arq && n.arq.id) || (n.xml && n.xml.id) || (n.xmlArq && n.xmlArq.id));
      })())
  );
const temBoleto = l => !!((l.boleto && l.boleto.id) || (l.docs || []).some(x => /boleto/i.test(x.tipo)) || (l.arq && l.arq.id));
// selos de documentos: o que falta vira botão para anexar
function docPills(l) {
  if (l.tipo === 'receber') return '';
  const pago = !aberto(l) || +l.valorPago > 0,
    pa = podeAnexar(l);
  const p = (ok, t, lv, tipo) =>
    ok
      ? `<span class="pill g" title="anexado">${t} ✓</span>`
      : pa
        ? `<button type="button" class="pill ${lv} pillbt" data-act="anexar" data-t="${tipo}" data-id="${esc(l.id)}" title="Anexar ${t}">+ ${t}</button>`
        : `<span class="pill ${lv}" title="falta">${t}</span>`;
  return `${l.hist ? '' : p(temBoleto(l), 'Boleto', 'n', 'Boleto') + ' '}${p(temNF(l), 'NF', 'y', 'Nota fiscal')} ${pago ? p(temComprov(l), 'Comprov.', 'y', 'Comprovante de pagamento') : ''}`;
}

const FPAGAR = [
  ['fornecedor', 'Destinatário', 'list', 'forn'],
  ['descricao', 'Descrição de compra', 'text', 0, '*'],
  ['obraId', 'Obra', 'sel', 'obra', 'bB'],
  ['cc', 'Centro de custo', 'sel', 'cc'],
  ['valor', 'Valor da conta (R$)', 'money', 0, '*'],
  ['venc', 'Vencimento (1ª parcela)', 'date', 0, '*'],
  ['forma', 'Forma de pagamento', 'sel', FORMAS],
  ['fonte', 'Fonte pagadora', 'sel', () => cfg().fontes],
  ['dadosBanc', 'Dados bancários (PIX, CPF/CNPJ, conta)', 'text', 0, 'w'],
  ['etapaId', 'Etapa da obra (opcional)', 'sel', 'etapa', 'b'],
  ['comprador', 'Quem comprou'],
  ['nf', 'Nº da nota fiscal'],
  ['boleto', 'Boleto (PDF ou imagem)', 'anexo'],
  ['nfArq', 'Nota fiscal (PDF ou imagem)', 'anexo'],
  ['obs', 'Observação', 'area']
];
const FPAGAR_ED = FPAGAR.map(f => (f[0] === 'venc' ? ['venc', 'Vencimento', 'date', 0, '*'] : f));

// ----- parcelamento na criação -----
const PARC_HTML = `<div class="fld w" style="border-top:1px solid var(--line);padding-top:12px"><span>Condição de pagamento</span>
 <div class="row" style="color:var(--ink);font-weight:500"><label class="chk fld" style="min-height:40px"><input type="radio" name="cond" value="1" checked> À vista (1 pagamento)</label><label class="chk fld" style="min-height:40px"><input type="radio" name="cond" value="n"> Parcelado / negociado</label></div>
 <div id="pCfg" hidden style="color:var(--ink);font-weight:400">
  <div class="row"><label class="fld">Parcelas<input type="number" id="pN" min="2" max="60" value="2" style="width:90px"></label><label class="fld">Intervalo<select id="pI"><option value="10">a cada 10 dias</option><option value="7">a cada 7 dias</option><option value="15">a cada 15 dias</option><option value="30" selected>a cada 30 dias</option><option value="m">mensal (mesmo dia)</option></select></label></div>
  <div class="row" style="margin:8px 0"><span class="sm mut">Atalhos:</span><button type="button" class="btn s sm" data-pre="5050">50% hoje + 50% em 10 dias</button><button type="button" class="btn s sm" data-pre="306090">30/60/90 dias</button><button type="button" class="btn s sm" data-pre="ent">Entrada 30% + 2× mensal</button></div>
  <div id="pTab"></div><p class="sm" id="pSum"></p></div></div>`;
function parcAfter(fm) {
  const cfgBox = fm.querySelector('#pCfg'),
    tab = fm.querySelector('#pTab'),
    sm = fm.querySelector('#pSum');
  const rows = () =>
    [...tab.querySelectorAll('[data-pr]')].map(r => ({
      venc: r.querySelector('input[type=date]').value,
      valor: +r.querySelector('input[type=number]').value || 0
    }));
  const soma = () => {
    const t = +fm.elements.valor.value || 0,
      s = r2(sum(rows(), p => p.valor)),
      df = r2(s - t);
    sm.innerHTML = `Soma das parcelas: <b>${brl(s)}</b> · valor da conta ${brl(t)}${Math.abs(df) >= 0.01 ? ` · <b class="${df > 0 ? 'r' : 'g'}">${df > 0 ? 'acréscimo (juros do parcelamento) de ' : 'desconto de '}${brl(Math.abs(df))}</b>` : ' ✓'}`;
  };
  const build = (pcts, datas) => {
    const t = +fm.elements.valor.value || 0,
      n = pcts.length;
    let acc = 0;
    tab.innerHTML = `<table class="tbl"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="n">Valor (R$)</th></tr></thead><tbody>${pcts
      .map((p, i) => {
        const v = i < n - 1 ? r2(t * p) : r2(t - acc);
        acc = r2(acc + v);
        return `<tr data-pr><td>${i + 1}/${n}</td><td><input type="date" class="inp wauto" value="${datas[i]}"></td><td class="n"><input type="number" step="0.01" class="inp" style="width:130px;text-align:right" value="${v.toFixed(2)}"></td></tr>`;
      })
      .join('')}</tbody></table>`;
    soma();
  };
  const gerar = () => {
    const n = clamp(+fm.querySelector('#pN').value || 2, 2, 60),
      iv = fm.querySelector('#pI').value,
      v0 = fm.elements.venc.value || today();
    build(
      Array(n).fill(1 / n),
      Array.from({ length: n }, (_, i) => (iv === 'm' ? addM(v0, i) : addD(v0, i * +iv)))
    );
  };
  fm.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'cond') {
      cfgBox.hidden = t.value !== 'n';
      if (t.value === 'n' && !tab.innerHTML) gerar();
    } else if (['pN', 'pI'].includes(t.id) || t.name === 'venc') {
      if (!cfgBox.hidden) gerar();
    } else if (t.name === 'valor' && !cfgBox.hidden) gerar();
  });
  tab.addEventListener('input', soma);
  fm.querySelectorAll('[data-pre]').forEach(
    b =>
      (b.onclick = () => {
        const p = b.dataset.pre,
          v0 = fm.elements.venc.value || today();
        if (p === '5050') {
          fm.elements.venc.value = today();
          fm.querySelector('#pN').value = 2;
          fm.querySelector('#pI').value = '10';
          build([0.5, 0.5], [today(), addD(today(), 10)]);
        }
        if (p === '306090') {
          fm.querySelector('#pN').value = 3;
          fm.querySelector('#pI').value = '30';
          build([1 / 3, 1 / 3, 1 / 3], [addD(v0, 30), addD(v0, 60), addD(v0, 90)]);
          fm.elements.venc.value = addD(v0, 30);
        }
        if (p === 'ent') {
          fm.querySelector('#pN').value = 3;
          fm.querySelector('#pI').value = 'm';
          build([0.3, 0.35, 0.35], [v0, addM(v0, 1), addM(v0, 2)]);
        }
      })
  );
  return () => (fm.querySelector('input[name=cond]:checked').value === 'n' ? rows() : null);
}
A.novoLanc = d => {
  const r = d.t === 'receber';
  const o = UI.obra && get('obras', UI.obra);
  let lerParc = () => null;
  openForm({
    title: r ? 'Nova conta a receber' : 'Nova conta a pagar',
    sub: r ? '' : `Acima de ${brl(cfg().alcada)} o pagamento precisa ser liberado pela Diretoria.`,
    fields: r ? FRECEBER : FPAGAR,
    extra: r ? '' : PARC_HTML,
    obj: {
      tipo: r ? 'receber' : 'pagar',
      obraId: UI.obra,
      cc: o ? o.cc : cfg().ccCorp[0],
      venc: d.dt || addD(today(), 15),
      forma: 'PIX',
      fonte: cfg().fontes[0],
      valorPago: 0,
      fornecedor: r && o ? o.orgao : '',
      ...(d.pre ? JSON.parse(d.pre) : {})
    },
    after: fm => {
      ccSync(fm);
      if (!r) lerParc = parcAfter(fm);
    },
    onSave: async l => {
      if (!can('fin.edit')) l.solicitacao = true;
      const ps = lerParc();
      if (!ps) return put('lancamentos', l);
      if (ps.some(p => !p.venc || !(p.valor > 0))) throw 'Confira as parcelas: todas precisam de data e valor maior que zero.';
      const g = uid(),
        n = ps.length,
        tot = r2(sum(ps, p => p.valor));
      for (let i = 0; i < n; i++) {
        const p = {
          ...clone(l),
          id: undefined,
          grupo: g,
          parcela: i + 1,
          parcelas: n,
          valorConta: +l.valor,
          valor: r2(ps[i].valor),
          venc: ps[i].venc,
          descricao: `${l.descricao} (${i + 1}/${n})`
        };
        if (i > 0) delete p.boleto;
        delete p.id;
        await put(
          'lancamentos',
          p,
          `Lançou parcela ${i + 1}/${n}` + (Math.abs(tot - l.valor) >= 0.01 ? ` (total negociado ${brl(tot)} × conta ${brl(l.valor)})` : '')
        );
      }
    },
    done: 'Conta lançada'
  });
};
A.editLanc = d => {
  const l = get('lancamentos', d.id);
  openForm({
    title: 'Editar conta',
    fields: l.tipo === 'receber' ? FRECEBER : FPAGAR_ED,
    obj: l,
    after: ccSync,
    onSave: n => {
      if (+n.valor !== +l.valor && n.aprovadoPor && +n.valor > cfg().alcada && n.aprovadoPor !== 'planilha') {
        n.aprovadoPor = '';
        n.aprovadoEm = '';
      }
      if (+n.valor < (+n.valorPago || 0)) throw 'O valor não pode ficar menor que o que já foi pago (' + brl(n.valorPago) + ').';
      return put('lancamentos', n);
    }
  });
};

// ----- registrar pagamento (total, parcial, com juros/desconto, reagendando o saldo) -----
A.baixa = async d => {
  const l = get('lancamentos', d.id);
  if (!l) return;
  if (l.tipo === 'pagar' && !precisaAprov(l) && !precisaAut(l) && !(await confirmaBancoAntesDePagar(l))) return;
  if (precisaAprov(l)) {
    toast('Precisa ser liberado pela Diretoria antes');
    return;
  }
  if (precisaAut(l)) {
    toast('Aguardando autorização do Financeiro');
    return;
  }
  const sd = saldoL(l),
    rec = l.tipo === 'receber';
  openForm({
    title: (rec ? 'Registrar recebimento — ' : 'Registrar pagamento — ') + l.descricao,
    sub: `Valor da conta ${brl(l.valor)} · já ${rec ? 'recebido' : 'pago'} ${brl(l.valorPago || 0)} · saldo ${brl(sd)} · vence ${fd(l.venc)}${diff(l.venc) < 0 ? ' (atrasado ' + -diff(l.venc) + ' d)' : ''}`,
    fields: [
      ['principal', 'Quanto da conta está sendo quitado (R$)', 'money', 0, '*'],
      ['juros', 'Juros / multa (R$)', 'money'],
      ['desconto', 'Desconto (R$)', 'money'],
      ['valorFinal', rec ? 'Valor final recebido (R$)' : 'Valor final pago (R$)', 'money', 0, '*'],
      ['dataPag', 'Data do pagamento', 'date', 0, '*'],
      ['forma', 'Forma', 'sel', FORMAS],
      ['fonte', 'Fonte pagadora', 'sel', () => cfg().fontes],
      ['comprovante', 'Comprovante de pagamento', 'anexo'],
      ['_r', 'Se sobrar saldo', 'hr'],
      [
        'restante',
        'O que fazer com o restante',
        'sel',
        [
          ['reagendar', 'Reagendar o restante para nova data'],
          ['manter', 'Manter no vencimento atual'],
          ['quitar', 'Dar o restante como desconto (conta quitada)']
        ]
      ],
      ['novaData', 'Nova data do restante', 'date'],
      ['obs', 'Observação da negociação', 'area']
    ],
    extra: `<div class="row mt12"><span class="sm mut">Atalhos:</span><button type="button" class="btn s sm" data-q="tudo">Pagar tudo hoje</button><button type="button" class="btn s sm" data-q="5050">50% hoje + 50% em 10 dias</button></div><p class="sm mt10" id="bxRes"></p>`,
    obj: {
      principal: sd,
      juros: 0,
      desconto: 0,
      valorFinal: sd,
      dataPag: today(),
      forma: l.forma || 'PIX',
      fonte: l.fonte || cfg().fontes[0],
      restante: 'reagendar',
      novaData: addD(today(), 10)
    },
    ok: 'Confirmar',
    after: fm => {
      const E = fm.elements,
        res = fm.querySelector('#bxRes');
      const show = () => {
        const p = +E.principal.value || 0,
          rest = r2(sd - p),
          box = E.novaData.closest('.fld'),
          box2 = E.restante.closest('.fld');
        box.hidden = !(rest > 0.005 && E.restante.value === 'reagendar');
        box2.hidden = !(rest > 0.005);
        res.innerHTML = `Quita <b>${brl(p)}</b> da conta${+E.juros.value ? ` + juros/multa <b class="r">${brl(E.juros.value)}</b>` : ''}${+E.desconto.value ? ` − desconto <b class="g">${brl(E.desconto.value)}</b>` : ''} = <b>${brl(E.valorFinal.value)}</b> ${rec ? 'recebido' : 'pago'}.${rest > 0.005 ? ` Restam <b>${brl(rest)}</b>${E.restante.value === 'reagendar' ? ' para ' + fd(E.novaData.value) : E.restante.value === 'quitar' ? ' que serão dados como desconto' : ' no vencimento ' + fd(l.venc)}.` : ''}`;
      };
      const calcF = () => {
        E.valorFinal.value = r2((+E.principal.value || 0) + (+E.juros.value || 0) - (+E.desconto.value || 0)).toFixed(2);
        show();
      };
      const calcJ = () => {
        const df = r2((+E.valorFinal.value || 0) - (+E.principal.value || 0));
        if (df >= 0) {
          E.juros.value = df.toFixed(2);
          E.desconto.value = '0';
        } else {
          E.juros.value = '0';
          E.desconto.value = (-df).toFixed(2);
        }
        show();
      };
      ['principal', 'juros', 'desconto'].forEach(k => E[k].addEventListener('input', calcF));
      E.valorFinal.addEventListener('input', calcJ);
      E.restante.addEventListener('change', show);
      E.novaData.addEventListener('input', show);
      fm.querySelectorAll('[data-q]').forEach(
        b =>
          (b.onclick = () => {
            if (b.dataset.q === 'tudo') E.principal.value = sd.toFixed(2);
            else {
              E.principal.value = r2(sd / 2).toFixed(2);
              E.restante.value = 'reagendar';
              E.novaData.value = addD(today(), 10);
            }
            E.dataPag.value = today();
            calcF();
          })
      );
      show();
    },
    onSave: async o => {
      const p = r2(o.principal),
        j = r2(o.juros),
        ds = r2(o.desconto),
        vf = r2(o.valorFinal);
      if (!(p > 0)) throw 'Informe quanto da conta está sendo quitado.';
      if (p > sd + 0.005) throw `O valor quitado não pode passar do saldo (${brl(sd)}). Use o campo de juros para o que foi pago a mais.`;
      if (Math.abs(vf - (p + j - ds)) > 0.009) throw 'O valor final precisa ser igual a: quitado + juros − desconto.';
      const n = clone(get('lancamentos', l.id)),
        rest = r2(sd - p);
      const pg = {
        data: o.dataPag,
        principal: p,
        juros: j,
        desconto: ds,
        valorFinal: vf,
        forma: o.forma,
        fonte: o.fonte,
        comprovante: o.comprovante || null,
        obs: o.obs || '',
        por: me.id
      };
      n.pagamentos = [...(n.pagamentos || []), pg];
      n.valorPago = r2((+n.valorPago || 0) + p);
      n.jurosTotal = r2((+n.jurosTotal || 0) + j);
      n.descontoTotal = r2((+n.descontoTotal || 0) + ds);
      n.totalPago = r2(sum(n.pagamentos, x => x.valorFinal));
      n.dataPag = o.dataPag;
      n.baixaPor = me.id;
      n.baixaEm = today();
      n.forma = o.forma;
      n.fonte = o.fonte;
      let acao = rest > 0.005 ? `Pagamento parcial de ${brl(vf)}` : `Quitou com ${brl(vf)}`;
      if (j) acao += ` (juros ${brl(j)})`;
      if (ds) acao += ` (desconto ${brl(ds)})`;
      if (rest > 0.005) {
        if (o.restante === 'reagendar') {
          if (!o.novaData) throw 'Informe a nova data do restante.';
          n.histVenc = [
            ...(n.histVenc || []),
            { de: n.venc, para: o.novaData, data: today(), por: me.id, motivo: o.obs || 'Pagamento parcial; restante reagendado' }
          ];
          n.venc = o.novaData;
          acao += `; saldo ${brl(rest)} para ${fd(o.novaData)}`;
        } else if (o.restante === 'quitar') {
          pg.quitouRestante = rest;
          n.descontoTotal = r2(n.descontoTotal + rest);
          n.valorPago = +n.valor;
          acao += `; restante ${brl(rest)} dado como desconto`;
        }
      }
      await put('lancamentos', n, acao);
    },
    done: 'Pagamento registrado'
  });
};

// ----- renegociar: novo valor, nova data ou dividir o saldo em parcelas -----
A.reneg = d => {
  const l = get('lancamentos', d.id),
    sd = saldoL(l);
  openForm({
    title: 'Renegociar — ' + l.descricao,
    sub: `Saldo atual ${brl(sd)} com vencimento em ${fd(l.venc)}. Pode mudar a data, o valor (acordo com o fornecedor) e dividir em parcelas.`,
    fields: [
      ['novoSaldo', 'Novo valor do saldo (R$)', 'money', 0, '*'],
      ['n', 'Dividir em quantas parcelas', 'num', 0, '*'],
      ['data1', 'Vencimento da 1ª', 'date', 0, '*'],
      ['intervalo', 'Intervalo entre parcelas (dias)', 'num'],
      ['motivo', 'Motivo / o que foi negociado', 'area', 0, '*']
    ],
    extra: `<p class="sm mt10" id="rnRes"></p>`,
    obj: { novoSaldo: sd, n: 1, data1: addD(l.venc > today() ? l.venc : today(), 10), intervalo: 10 },
    ok: 'Aplicar renegociação',
    after: fm => {
      const E = fm.elements,
        res = fm.querySelector('#rnRes');
      const show = () => {
        const ns = +E.novoSaldo.value || 0,
          n = Math.max(1, Math.round(+E.n.value || 1)),
          df = r2(ns - sd);
        res.innerHTML = `${n > 1 ? `${n} parcelas de ~${brl(ns / n)}, a cada ${+E.intervalo.value || 0} dias, a partir de ${fd(E.data1.value)}` : `Saldo de ${brl(ns)} para ${fd(E.data1.value)}`}${Math.abs(df) >= 0.01 ? ` · <b class="${df > 0 ? 'r' : 'g'}">${df > 0 ? 'acréscimo de ' : 'redução de '}${brl(Math.abs(df))}</b>` : ''}`;
      };
      fm.addEventListener('input', show);
      show();
    },
    onSave: async o => {
      const ns = r2(o.novoSaldo),
        n = Math.max(1, Math.min(60, Math.round(+o.n || 1))),
        iv = +o.intervalo || 0;
      if (!(ns > 0)) throw 'O novo saldo precisa ser maior que zero.';
      if (n > 1 && !(iv > 0)) throw 'Informe o intervalo entre as parcelas.';
      const base = clone(get('lancamentos', l.id)),
        vals = [];
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const v = i < n - 1 ? r2(ns / n) : r2(ns - acc);
        acc = r2(acc + v);
        vals.push(v);
      }
      const reg = { data: today(), por: me.id, saldoAnterior: sd, novoSaldo: ns, parcelas: n, motivo: o.motivo, vencAnterior: base.venc };
      base.valorOriginal = base.valorOriginal ?? base.valor;
      base.reneg = [...(base.reneg || []), reg];
      if (Math.abs(ns - sd) >= 0.01) {
        if (ns > sd) base.jurosNeg = r2((+base.jurosNeg || 0) + ns - sd);
        else base.descNeg = r2((+base.descNeg || 0) + sd - ns);
      }
      base.histVenc = [
        ...(base.histVenc || []),
        { de: base.venc, para: o.data1, data: today(), por: me.id, motivo: 'Renegociação: ' + o.motivo }
      ];
      base.valor = r2((+base.valorPago || 0) + vals[0]);
      base.venc = o.data1;
      const g = base.grupo || base.id;
      base.grupo = g;
      await put('lancamentos', base, `Renegociou: saldo ${brl(sd)} → ${brl(ns)} em ${n}x`);
      for (let i = 1; i < n; i++) {
        const p = {
          ...clone(base),
          valor: vals[i],
          valorPago: 0,
          pagamentos: [],
          totalPago: 0,
          jurosTotal: 0,
          descontoTotal: 0,
          dataPag: '',
          baixaPor: '',
          baixaEm: '',
          venc: addD(o.data1, i * iv),
          renegDe: l.id,
          reneg: [],
          histVenc: [],
          boleto: null,
          docs: [],
          descricao: `${l.descricao.replace(/ \(reneg\. \d+\/\d+\)$/, '')} (reneg. ${i + 1}/${n})`,
          valorOriginal: vals[i],
          jurosNeg: 0,
          descNeg: 0
        };
        delete p.id;
        await put('lancamentos', p, 'Parcela da renegociação');
      }
    },
    done: 'Renegociação aplicada'
  });
};

// ----- anexar documentos a qualquer momento -----
A.anexar = d => {
  if (!assets) {
    toast('Seu acesso não permite enviar arquivos aqui');
    return;
  }
  const l = getL(d.id);
  if (!l) return;
  if (!podeAnexar(l)) {
    toast('Seu acesso não permite anexar neste pagamento');
    return;
  }
  const pre = d.t || (!temNF(l) ? 'Nota fiscal' : (!aberto(l) || +l.valorPago) && !temComprov(l) ? 'Comprovante de pagamento' : 'Outro');
  // compra lançada sem nota: a nota entra na própria compra (com os dados do SPED), não como arquivo solto
  const nsn = notaDeL(l);
  if (pre === 'Nota fiscal' && nsn && nsn.semNota && (can('compras.nota') || can('compras.edit'))) {
    A.notaPorNF({ id: nsn.id });
    return;
  }
  openForm({
    title: 'Anexar ' + pre.toLowerCase(),
    sub: `${l.descricao} · ${l.fornecedor || ''} · ${brl(l.valor)} · ${fd(l.dataPag || l.venc)}`,
    fields: [
      ['tipo', 'Tipo de documento', 'sel', ['Nota fiscal', 'Comprovante de pagamento', 'Boleto', 'Contrato / acordo', 'Outro']],
      ['arquivos', 'Arquivo(s) — PDF ou foto', 'anexos'],
      ['nfNum', 'Número da nota fiscal (opcional)'],
      ['nome', 'Descrição (opcional)']
    ],
    obj: { tipo: pre, nfNum: l.nf || '' },
    ok: 'Anexar',
    onSave: async o => {
      const fs = o.arquivos || [];
      if (!fs.length) throw 'Escolha o arquivo.';
      const xs = fs.map(a => ({ tipo: o.tipo, id: a.id, nome: o.nome || a.nome, data: today(), por: me.id }));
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
        p.docs = [...(p.docs || []), ...xs];
        if (o.nfNum) p.nf = o.nfNum;
        await put('pagdocs', p, 'Anexou ' + o.tipo.toLowerCase() + ' em pagamento da planilha');
      } else {
        const n = clone(get('lancamentos', l.id));
        let rest = xs;
        const x = xs[0];
        if (o.tipo === 'Boleto' && !(n.boleto && n.boleto.id)) {
          n.boleto = { id: x.id, nome: x.nome };
          rest = xs.slice(1);
        } else if (o.tipo === 'Nota fiscal' && !(n.nfArq && n.nfArq.id)) {
          n.nfArq = { id: x.id, nome: x.nome };
          rest = xs.slice(1);
        } else if (
          o.tipo === 'Comprovante de pagamento' &&
          n.pagamentos &&
          n.pagamentos.length &&
          !n.pagamentos[n.pagamentos.length - 1].comprovante
        ) {
          n.pagamentos[n.pagamentos.length - 1].comprovante = { id: x.id, nome: x.nome };
          rest = xs.slice(1);
        }
        n.docs = [...(n.docs || []), ...rest];
        if (o.nfNum) n.nf = o.nfNum;
        await put('lancamentos', n, 'Anexou ' + o.tipo.toLowerCase());
      }
    },
    done: 'Documento anexado'
  });
};

// ----- detalhe da conta -----
A.verLanc = d => {
  const l = getL(d.id);
  if (!l) return;
  if (!podeVerL(l)) {
    toast('Seu acesso não inclui este pagamento');
    return;
  }
  const s = stL(l),
    sp = stPlan(l),
    ped = l.pedidoId && get('pedidos', l.pedidoId),
    real = !l.hist,
    ab = aberto(l),
    grp = l.grupo
      ? all('lancamentos')
          .filter(x => x.grupo === l.grupo && x.id !== l.id)
          .sort(by(x => x.venc))
      : [];
  const dc = docsL(l),
    nt = notaDeL(l);
  modal(`<h3>${esc(l.descricao)}</h3><p>${pill(sp, sp === 'PAGO' ? 'g' : sp === 'LIBERADO' ? '' : 'y')} ${pill(s, stLvl(s))} ${l.parcelas ? pill('Parcela ' + l.parcela + '/' + l.parcelas, 'n') : ''} ${l.reneg && l.reneg.length ? pill('Renegociada', 'y') : ''} ${l.hist ? pill('Histórico da planilha · ' + l.aba, 'n') : ''} ${l.semCotacao ? pill('Compra urgente sem cotação', 'y') : ''} ${precisaAprov(l) ? pill('Aguardando liberação da Diretoria', 'y') : ''} ${precisaAut(l) ? pill('Compra aguardando autorização do Financeiro', 'y') : l.autFin === 'ok' ? pill('Compra autorizada por ' + quem(l.autPor), 'g') : l.autFin === 'recusada' ? pill('Devolvida: ' + (l.autMotivo || ''), 'r') : ''} ${l.notaId && get('notas', l.notaId) ? `<a href="#" class="sm" data-act="notaVer" data-id="${esc(l.notaId)}">ver nota fiscal</a>` : ''}</p>
  <div class="kpis" style="margin:12px 0">${kpi('Valor da conta', brl(l.valorOriginal ?? l.valorConta ?? l.valor), l.valorOriginal != null && l.valorOriginal !== l.valor ? 'atual ' + brl(l.valor) : l.valorConta ? 'parcela ' + brl(l.valor) : '')}${kpi(l.tipo === 'receber' ? 'Recebido' : 'Valor final pago', brl(pagoFinal(l)), (+l.jurosTotal ? 'juros ' + brl(l.jurosTotal) + ' ' : '') + (+l.descontoTotal ? 'desc. ' + brl(l.descontoTotal) : ''), +l.jurosTotal ? 'y' : '')}${kpi('Saldo em aberto', brl(ab ? saldoL(l) : 0), ab ? 'vence ' + fd(l.venc) : '', ab && diff(l.venc) < 0 ? 'r' : '')}</div>
  ${tbl(
    [
      ['Campo', r => esc(r[0])],
      ['Valor', r => r[1]]
    ],
    [
      [l.tipo === 'receber' ? 'Contratante' : 'Destinatário', esc(l.fornecedor || '—')],
      ['Obra / centro de custo', esc(obraNome(l.obraId)) + ' · ' + esc(l.cc || '—')],
      ['Etapa', esc(get('etapas', l.etapaId)?.nome || '—')],
      ['Forma / fonte pagadora', esc(l.forma || '—') + ' · ' + esc(l.fonte || '—')],
      ['Dados bancários', esc(l.dadosBanc || '—')],
      ['Categoria', catPill(l, 1)],
      ['Nota fiscal nº', esc(l.nf || '—')],
      ['Quem comprou', esc(l.comprador || '—')],
      [
        'Origem',
        ped
          ? 'Pedido de compra: ' + esc(ped.item)
          : l.origem === 'planilha'
            ? 'Relação de pagamentos (planilha)' + (l.ccOrig && l.ccOrig !== l.cc ? ' — CC na planilha: ' + esc(l.ccOrig) : '')
            : esc(l.origem || 'Lançamento manual')
      ],
      ['Lançado por', esc(quem(l.criadoPor)) + ' em ' + fd(l.criado)],
      [
        'Liberado por',
        l.aprovadoPor
          ? l.aprovadoPor === 'planilha'
            ? 'LIBERADO na planilha'
            : esc(quem(l.aprovadoPor)) + ' em ' + fd(l.aprovadoEm)
          : +l.valor > cfg().alcada
            ? 'Pendente'
            : '—'
      ]
    ].filter(r => real || !/Lançado|Liberado|Etapa|Quem/.test(r[0]))
  )}
  ${nt ? notaItensHTML(nt) : ''}
  ${
    l.pagamentos && l.pagamentos.length
      ? `<h3 class="h16">Pagamentos</h3>${tbl(
          [
            ['Data', p => fd(p.data)],
            ['Quitado', p => brl(p.principal), 'n'],
            ['Juros/multa', p => (p.juros ? `<span class="r">${brl(p.juros)}</span>` : '—'), 'n'],
            [
              'Desconto',
              p => (p.desconto || p.quitouRestante ? `<span class="g">${brl((+p.desconto || 0) + (+p.quitouRestante || 0))}</span>` : '—'),
              'n'
            ],
            ['Valor final', p => `<b>${brl(p.valorFinal)}</b>`, 'n'],
            ['Forma', p => esc(p.forma || '') + ' · ' + esc(p.fonte || '')],
            ['Comprovante', p => anexo(p.comprovante) || '<span class="pill y">falta</span>'],
            ['Por', p => esc(quem(p.por)) + (p.obs ? '<br><span class="sm mut">' + esc(p.obs) + '</span>' : '')]
          ],
          l.pagamentos
        )}`
      : ''
  }
  ${
    (l.histVenc || []).length || (l.reneg || []).length
      ? `<h3 class="h16">Reagendamentos e renegociações</h3>${tbl(
          [
            ['Em', h => fd(h.data)],
            ['Vencimento', h => fd(h.de) + ' → ' + fd(h.para)],
            ['Motivo', h => esc(h.motivo || '')],
            ['Por', h => esc(quem(h.por))]
          ],
          l.histVenc || []
        )}`
      : ''
  }
  ${
    grp.length
      ? `<h3 class="h16">Outras parcelas desta conta</h3>${tbl(
          [
            ['Parcela', x => `<a href="#" data-act="verLanc" data-id="${esc(x.id)}">${esc(x.descricao)}</a>`],
            ['Vencimento', x => fd(x.venc)],
            ['Valor', x => brl(x.valor), 'n'],
            [
              'Status',
              x => {
                const t = stL(x);
                return pill(t, stLvl(t));
              }
            ]
          ],
          grp
        )}<p class="sm mut">Total da conta: ${brl(sum([l, ...grp], x => x.valor))} · pago ${brl(sum([l, ...grp], pagoFinal))}</p>`
      : ''
  }
  ${1 ? `<h3 class="h16">Documentos (nota fiscal e comprovante)</h3>${dc.length ? `<div class="row">${dc.map(([t, a]) => `<span class="pill n">${esc(t)}</span> ${anexo(a)}`).join(' &nbsp; ')}</div>` : '<p class="sm mut">Nenhum documento anexado.</p>'}` : ''}
  <div class="acts"><button class="btn s" data-act="close">Fechar</button>${btnApagar('lancamentos', l.id)}
  ${real && can('fin.edit') && !l.cancelado && ab && !+l.valorPago ? `<button class="btn d" data-act="cancLanc" data-id="${esc(l.id)}">Cancelar conta</button>` : ''}
  ${podeItens(l) ? (nt ? '' : `<button class="btn s" data-act="itensPag" data-id="${esc(l.id)}">Itens da compra</button>`) + `<button class="btn s" data-act="juntarCompra" data-id="${esc(l.id)}">Juntar a outra compra</button>` : ''}
  ${podeAnexar(l) ? `<button class="btn s" data-act="anexar" data-t="Nota fiscal" data-id="${esc(l.id)}">${nt && nt.semNota && (can('compras.nota') || can('compras.edit')) ? 'Colocar a nota fiscal' : 'Anexar nota fiscal'}</button><button class="btn s" data-act="anexar" data-t="Comprovante de pagamento" data-id="${esc(l.id)}">Anexar comprovante</button><button class="btn s" data-act="anexar" data-t="Outro" data-id="${esc(l.id)}">Outro documento</button>` : ''}${can('fin.edit') || can('fin.aprovar') ? `<button class="btn s" data-act="lancCat" data-id="${esc(l.id)}">Mudar categoria</button>` : ''}
  ${real && can('fin.edit') && ab ? `<button class="btn s" data-act="editLanc" data-id="${esc(l.id)}">Editar</button><button class="btn s" data-act="reneg" data-id="${esc(l.id)}">Renegociar / reagendar</button>` : ''}
  ${real && ab && !l.aprovadoPor && !l.cancelado && can('fin.aprovar') ? `<button class="btn o" data-act="aprovLanc" data-id="${esc(l.id)}">Liberar pagamento</button>` : ''}
  ${real && precisaAut(l) && (can('fin.edit') || can('fin.aprovar')) ? `<button class="btn s" data-act="recLanc" data-id="${esc(l.id)}">Devolver</button><button class="btn o" data-act="autLanc" data-id="${esc(l.id)}">Autorizar compra</button>` : ''}
  ${real && can('fin.edit') && ab && !precisaAprov(l) && !precisaAut(l) ? `<button class="btn" data-act="baixa" data-id="${esc(l.id)}">${l.tipo === 'receber' ? 'Registrar recebimento' : 'Registrar pagamento'}</button>` : ''}</div>`);
};
function tabelaLanc(ls, key = 'tl') {
  const lim = UI.q['lim' + key] || 300,
    mais = ls.length > lim;
  ls = ls.slice(0, lim);
  return (
    tbl(
      [
        ['Venc.', l => `<b>${fd(l.venc)}</b>${l.histVenc && l.histVenc.length ? '<br><span class="sm mut">reagendado</span>' : ''}`],
        [
          'Descrição',
          l =>
            `<a href="#" data-act="verLanc" data-id="${esc(l.id)}">${esc(l.descricao)}</a>${l.pedidoId ? ' <span class="pill n">pedido</span>' : ''}${l.solicitacao ? ' <span class="pill n">solicitação</span>' : ''} ${catPill(l)}<br><span class="sm mut">${esc(l.fornecedor || '')}${l.comprador ? ' · comprou: ' + esc(l.comprador) : ''}</span>`
        ],
        ['Obra / CC', l => `${esc(obraNome(l.obraId))}<br><span class="sm mut">${esc(l.cc || '')}</span>`],
        [
          'Valor',
          l =>
            brl(l.valor) +
            (aberto(l) && +l.valorPago ? `<br><span class="sm mut">saldo ${brl(saldoL(l))}</span>` : '') +
            (+l.jurosTotal ? `<br><span class="sm r">+ juros ${brl(l.jurosTotal)}</span>` : ''),
          'n'
        ],
        [
          'Status',
          l => {
            const s = stL(l);
            return pill(s, stLvl(s)) + (precisaAprov(l) ? ' ' + pill('liberação', 'y') : '');
          }
        ],
        ['Documentos', l => docPills(l) + (x => (x ? ' ' + x : ''))(itensPill(l))]
      ],
      ls,
      'Nenhum lançamento.'
    ) +
    (mais
      ? `<div class="acts" style="justify-content:center"><button class="btn s" data-act="maisL" data-k="${key}">Mostrar mais 300</button></div>`
      : '')
  );
}
A.maisL = d => {
  UI.q['lim' + d.k] = (UI.q['lim' + d.k] || 300) + 300;
  render();
};

// ----- aba Documentos -----
function docsHTML() {
  const f = UI.q.docF || 'semcomp',
    L0 = all('lancamentos').filter(l => l.tipo === 'pagar' && !l.cancelado && fo(l)),
    L = L0.filter(l => ccOk('docCC', l));
  const F = {
    semcomp: ['Pagos sem comprovante', l => +l.valorPago > 0 && !temComprov(l)],
    semnf: ['Sem nota fiscal', l => !temNF(l)],
    semb: ['A pagar sem boleto', l => aberto(l) && !temBoleto(l) && /boleto|dda/i.test(l.forma || '')],
    todos: ['Com documentos', l => docsL(l).length]
  };
  const rows = L.filter(F[f][1]).sort(by(l => l.dataPag || l.venc, -1));
  return (
    `<div class="row mb12">${Object.entries(F)
      .map(
        ([k, [t, fn]]) =>
          `<button class="btn ${k === f ? '' : 's'} sm" data-act="docF" data-k="${k}">${esc(t)} (${L.filter(fn).length})</button>`
      )
      .join(
        ''
      )}${ccSel('docCC', L0)}</div><p class="sm mut">Boleto e nota fiscal são anexados ao lançar a conta; o comprovante, ao registrar o pagamento. Dá para anexar depois pelo botão “Anexar documento” na conta.</p>` +
    tbl(
      [
        ['Data', l => fd(l.dataPag || l.venc)],
        [
          'Conta',
          l =>
            `<a href="#" data-act="verLanc" data-id="${esc(l.id)}"><b>${esc(l.descricao)}</b></a><br><span class="sm mut">${esc(l.fornecedor || '')} · ${esc(l.cc || '')}</span>`
        ],
        ['Valor', l => brl(pagoFinal(l) || l.valor), 'n'],
        [
          'Documentos',
          l =>
            docsL(l)
              .map(([t, a]) => `<span class="sm">${esc(t)}: ${anexo(a)}</span>`)
              .join('<br>') || docPills(l)
        ],
        [
          '',
          l =>
            assets && (can('fin.edit') || can('fin.solicitar'))
              ? `<button class="btn s sm" data-act="anexar" data-id="${esc(l.id)}">Anexar</button>`
              : ''
        ]
      ],
      rows.slice(0, 300),
      'Nada pendente aqui.'
    )
  );
}
A.docF = d => {
  UI.q.docF = d.k;
  render();
};
