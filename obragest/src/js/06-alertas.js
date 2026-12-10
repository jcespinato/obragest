// ================= alertas automáticos =================
function alertas() {
  const A = [],
    c = cfg();
  const add = (nivel, mod, txt, sub, dest, obraId, go, lid) => A.push({ nivel, mod, txt, sub, dest, obraId, go, lid });
  for (const f of all('funcionarios').filter(f => f.status !== 'Desligado')) {
    const k = conf(f),
      go = 'rh';
    k.epis.forEach(e => {
      if (e.d <= c.diasEPI)
        add(e.d < 0 ? 'r' : 'y', 'RH · EPI', `Troca de ${e.tipo} — ${f.nome}`, dl(e.d), ['almoxarife', 'rh'], f.obraId, go);
    });
    k.trs.forEach(t => {
      if (t.d <= c.diasTrein)
        add(t.d < 0 ? 'r' : 'y', 'RH · Treinamento', `${t.tipo} — ${f.nome}`, 'Reciclagem: ' + dl(t.d), ['rh', 'engenheiro'], f.obraId, go);
    });
    if (k.aso && k.asoD <= c.diasASO)
      add(k.asoD < 0 ? 'r' : 'y', 'RH · ASO', `ASO periódico — ${f.nome}`, dl(k.asoD), ['rh'], f.obraId, go);
    if (!k.aso) add('r', 'RH · ASO', `Sem ASO registrado — ${f.nome}`, 'Funcionário não pode entrar no canteiro', ['rh'], f.obraId, go);
    k.falta
      .filter(t => !k.trs.some(x => x.tipo === t))
      .forEach(t =>
        add('y', 'RH · Treinamento', `${t} obrigatório para ${f.funcao} — ${f.nome}`, 'Nunca realizado', ['rh', 'engenheiro'], f.obraId, go)
      );
    const fe = feriasInfo(f);
    if (fe && fe.p && fe.d <= 60)
      add(
        fe.d < 0 ? 'r' : 'y',
        'Funcionários · Férias',
        `Férias ${fe.d < 0 ? 'vencidas' : 'vencendo'} — ${f.nome}`,
        `${fe.p.saldo} dias do período ${fd(fe.p.ini)}–${fd(fe.p.fim)} · conceder até ${fd(fe.p.limite)}`,
        ['rh', 'diretoria'],
        f.obraId,
        'pessoal'
      );
    const ex = experInfo(f);
    if (ex && ex.d <= 7)
      add(
        'y',
        'Funcionários · Experiência',
        `Contrato de experiência vence em ${ex.d} d — ${f.nome}`,
        `Decidir até ${fd(ex.prox)}: prorrogar, efetivar ou encerrar`,
        ['rh', 'engenheiro'],
        f.obraId,
        'pessoal'
      );
    if (f.status !== 'Desligado' && k.ck.length)
      add('y', 'RH · Admissão', `Admissão incompleta — ${f.nome}`, k.ck.join(', '), ['rh'], f.obraId, go);
  }
  for (const l of all('lancamentos').filter(aberto)) {
    if (arquivado(l)) continue;
    const d = diff(l.venc),
      o = l.obraId;
    if (l.tipo === 'pagar') {
      if (precisaAprov(l))
        add(
          'y',
          'Financeiro · Aprovação',
          `Aprovar pagamento: ${l.descricao}`,
          `${brl(l.valor)} acima da alçada de ${brl(c.alcada)}`,
          ['diretoria'],
          o,
          'financeiro',
          l.id
        );
      if (d < 0)
        add(
          'r',
          'Financeiro',
          `Pagamento em atraso: ${l.descricao}`,
          `${brl(l.valor)} · ${dl(d)}`,
          ['financeiro', 'diretoria'],
          o,
          'financeiro',
          l.id
        );
      else if (d <= c.diasBoleto)
        add(
          d <= 1 ? 'r' : 'y',
          'Financeiro',
          `Boleto ${d === 0 ? 'vence hoje' : `a vencer em ${d} d`}: ${l.descricao}`,
          `${brl(l.valor)} · ${l.fornecedor || ''}`,
          ['financeiro'],
          o,
          'financeiro',
          l.id
        );
    } else if (d < 0)
      add(
        'y',
        'Financeiro · Receber',
        `Recebimento atrasado: ${l.descricao}`,
        `${brl(l.valor)} · ${dl(d)}`,
        ['financeiro', 'diretoria'],
        o,
        'financeiro',
        l.id
      );
  }
  for (const l of all('lancamentos').filter(precisaAut))
    add(
      'y',
      'Financeiro · Autorização',
      `Autorizar compra: ${l.fornecedor || ''} — ${brl(l.valor)}`,
      `${l.descricao} · lançada por ${quem(l.criadoPor)}`,
      ['financeiro', 'diretoria'],
      l.obraId,
      'financeiro'
    );
  // Compras → Financeiro: conta de pedido comprado (sem passar pela autorização) avisa o Financeiro nos 3 primeiros dias
  for (const l of all('lancamentos').filter(
    l => l.tipo === 'pagar' && l.origem === 'pedido' && aberto(l) && !l.cancelado && l.criado && diff(String(l.criado).slice(0, 10)) >= -3
  ))
    add(
      'y',
      'Financeiro · Nova compra',
      `Nova compra lançada pelo Compras: ${l.descricao}`,
      `${brl(l.valor)} · ${l.fornecedor || ''} · vence ${fd(l.venc)}${l.semCotacao ? ' · urgente sem cotação' : ''}`,
      ['financeiro'],
      l.obraId,
      'financeiro',
      l.id
    );
  // Financeiro → Compras: compra devolvida pelo Financeiro
  for (const n of all('notas').filter(n => n.status === 'Devolvida pelo Financeiro'))
    add(
      'r',
      'Compras · Devolvida',
      `Compra devolvida pelo Financeiro: ${n.fornecedor || ''} ${n.semNota ? '' : 'NF ' + (n.nf || 's/n')}`,
      n.recusa || 'Veja o motivo e corrija a compra',
      ['comprador'],
      n.obraId,
      'compras'
    );
  for (const n of all('notas').filter(n => n.status === 'A classificar'))
    add(
      'y',
      'Compras · Nota',
      `Completar dados da compra: ${n.fornecedor} NF ${n.nf || 's/n'}`,
      'Falta obra/centro de custo ou quem pediu',
      ['comprador'],
      n.obraId,
      'compras'
    );
  for (const p of all('pedidos')) {
    // Obra → Compras: material que chegou faltando ou com problema (7 dias)
    if (
      p.status === 'Entregue na obra' &&
      p.entregaEm &&
      diff(p.entregaEm) >= -7 &&
      ((+p.qtdRec && +p.qtdRec < +p.qtd) || String(p.obsReceb || '').trim())
    )
      add(
        'y',
        'Compras · Recebimento',
        `Recebimento com observação: ${p.item}`,
        `${obraNome(p.obraId)} · ${p.obsReceb || ''} (${quem(p.recebidoPor)})`,
        ['comprador', 'engenheiro'],
        p.obraId,
        'compras'
      );
    if (['Entregue na obra', 'Cancelado'].includes(p.status) || encerrada(p.obraId)) continue;
    const d = diff(p.dataNec);
    // Obra → Compras: pedido novo ainda sem cotação (quando a data ainda não aperta; perto da data vale o aviso abaixo)
    if (p.status === 'Solicitado' && !(p.cotacoes || []).length && !(d != null && d <= c.diasCompra))
      add(
        'y',
        'Compras · Novo pedido',
        `Novo pedido da obra: ${p.item}`,
        `${num(p.qtd, 2)} ${p.unid || ''} · ${obraNome(p.obraId)} · pedido por ${quem(p.solicitante || p.criadoPor)} · precisa até ${fd(p.dataNec)}`,
        ['comprador'],
        p.obraId,
        'compras'
      );
    // Financeiro → Compras: a conta do pedido comprado foi cancelada no Financeiro
    {
      const l = p.lancId && get('lancamentos', p.lancId);
      if (l && l.cancelado && ['Comprado', 'Em transporte'].includes(p.status))
        add(
          'r',
          'Compras · Conta cancelada',
          `Conta do pedido cancelada no Financeiro: ${p.item}`,
          `${obraNome(p.obraId)} · ${brl(l.valor)} · confira com o Financeiro`,
          ['comprador'],
          p.obraId,
          'compras'
        );
    }
    if (['Solicitado', 'Em cotação', 'Aprovado'].includes(p.status) && d != null && d <= c.diasCompra)
      add(
        d < 0 ? 'r' : 'y',
        'Compras',
        `${p.item} — necessário ${d < 0 ? 'há ' + -d + ' d' : 'em ' + d + ' d'}`,
        `Ainda ${p.status.toLowerCase()} · ${obraNome(p.obraId)}`,
        ['comprador', 'engenheiro'],
        p.obraId,
        'compras'
      );
    // compra urgente sem cotação: a Direção é avisada por 7 dias
    if (p.semCotacao && p.aprovadoEm && diff(p.aprovadoEm) >= -7 && p.status !== 'Cancelado')
      add(
        'y',
        'Compras · Sem cotação',
        `Compra urgente sem cotação: ${p.item}`,
        `${brl(p.total)} · ${p.fornecedor || ''} · ${quem(p.aprovadoPor)} em ${fd(p.aprovadoEm)} · motivo: ${p.motivoUrgencia || '—'}`,
        ['diretoria'],
        p.obraId,
        'compras'
      );
    // Compras aprova as próprias cotações; a Direção só é avisada (por 7 dias) quando a compra passa da alçada
    if (p.acimaAlcada && p.aprovadoEm && diff(p.aprovadoEm) >= -7 && p.status !== 'Cancelado')
      add(
        'y',
        'Compras · Acima da alçada',
        `Compra aprovada por Compras: ${p.item}`,
        `${brl(p.total)} · aprovada em ${fd(p.aprovadoEm)} por ${quem(p.aprovadoPor)}`,
        ['diretoria'],
        p.obraId,
        'compras'
      );
  }
  for (const a of all('ativos').filter(a => a.status !== 'Baixado')) {
    if (a.respId && a.retirada) {
      const d = -diff(a.retirada);
      if (d > c.diasEmprestimo)
        add(
          'y',
          'Almoxarifado',
          `${a.nome} emprestado há ${d} dias`,
          `Com ${funcNome(a.respId)} · sem devolução`,
          ['almoxarife'],
          a.local,
          'almoxarifado'
        );
    }
    const m = manutStatus(a);
    if (m && m.lvl !== 'g')
      add(m.lvl, 'Almoxarifado · Manutenção', `Manutenção preventiva — ${a.nome}`, m.txt, ['almoxarife'], a.local, 'almoxarifado');
  }
  for (const o of all('obras').filter(o => o.status !== 'Concluída' && o.status !== 'Encerrada')) {
    const d = diff(o.fim);
    if (d != null && d <= c.diasPrazoObra)
      add(
        d < 0 ? 'r' : 'y',
        'Obras',
        `Prazo contratual ${d < 0 ? 'vencido' : 'acabando'}: ${o.nome}`,
        d < 0 ? `venceu há ${-d} d — aditivo necessário` : `${d} dias restantes — avaliar aditivo`,
        ['diretoria'],
        o.id,
        'obra-' + o.id
      );
    for (const e of all('etapas').filter(e => e.obraId === o.id && +e.orcado > 0)) {
      const g = gastoEtapa(e);
      if (g > +e.orcado)
        add(
          'r',
          'Obras · Custo',
          `Gasto acima do orçado: ${e.nome}`,
          `${o.nome} · ${brl(g)} de ${brl(e.orcado)} (+${num(pct(g - e.orcado, e.orcado), 0)}%)`,
          ['diretoria', 'engenheiro'],
          o.id,
          'obra-' + o.id
        );
    }
    const k = ind(o);
    if (k.fin > k.fis + 10 && k.real > 0)
      add(
        'y',
        'Obras · Custo',
        `Gasto à frente do avanço físico: ${o.nome}`,
        `Financeiro ${num(k.fin, 0)}% × físico ${num(k.fis, 0)}%`,
        ['diretoria', 'engenheiro'],
        o.id,
        'obra-' + o.id
      );
  }
  // Obra → Engenheiro e Direção: diário de obra (RDO) que faltou e ocorrências registradas no RDO
  {
    const ontem = addD(today(), -1),
      domingo = pd(ontem).getDay() === 0;
    for (const o of all('obras').filter(o => (o.status || 'Em andamento') === 'Em andamento')) {
      const R = all('diario').filter(r => r.obraId === o.id && !r.auto);
      if (R.length && !domingo && !R.some(r => r.data === ontem) && R.some(r => r.data < ontem))
        add(
          'y',
          'Obras · RDO',
          `RDO de ${fd(ontem)} não registrado: ${o.nome}`,
          `Último RDO em ${fd(
            R.map(r => r.data)
              .sort()
              .pop()
          )}`,
          ['engenheiro', 'diretoria'],
          o.id,
          'obra-' + o.id
        );
      for (const r of R.filter(
        r =>
          diff(r.data) >= -3 &&
          String(r.ocorrencias || '').trim() &&
          !/^(-|—|nenhuma?\.?|sem ocorr[eê]ncias?\.?)$/i.test(String(r.ocorrencias).trim())
      ))
        add(
          'y',
          'Obras · Ocorrência no RDO',
          `Ocorrência no RDO de ${fd(r.data)}: ${o.nome}`,
          String(r.ocorrencias).slice(0, 160),
          ['engenheiro', 'diretoria'],
          o.id,
          'obra-' + o.id
        );
    }
  }
  for (const p of all('pedferr').filter(p => p.status === 'Solicitado')) {
    const d = diff(p.dataNec);
    add(
      d != null && d < 0 ? 'r' : 'y',
      'Almoxarifado · Pedido da obra',
      `Ferramenta pedida: ${p.item} × ${p.qtd}`,
      `${obraNome(p.obraId)} · precisa ${d < 0 ? 'desde ' + fd(p.dataNec) : 'até ' + fd(p.dataNec)}`,
      ['almoxarife'],
      p.obraId,
      'almoxarifado'
    );
  }
  {
    const FS = all('fornecedores')
        .filter(f => (f.status || 'Ativo') === 'Ativo')
        .map(f => ({ f, s: fornDocs(f) })),
      v = FS.filter(x => x.s.venc.length),
      a = FS.filter(x => !x.s.venc.length && (x.s.atrasada || x.s.vencendo.length)),
      nm = l =>
        l
          .slice(0, 3)
          .map(x => x.f.nome)
          .join(', ') + (l.length > 3 ? '…' : '');
    if (v.length)
      add(
        'r',
        'Fornecedores · Documentação',
        `${v.length} fornecedor(es) com certidão vencida`,
        nm(v),
        ['comprador', 'financeiro'],
        '',
        'fornecedores'
      );
    if (a.length)
      add(
        'y',
        'Fornecedores · Documentação',
        `Pedir atualização de documentos a ${a.length} fornecedor(es)`,
        `A cada ${cfg().diasDocForn || 90} dias · ` + nm(a),
        ['comprador', 'financeiro'],
        '',
        'fornecedores'
      );
  }
  for (const dc of all('documentos').filter(x => x.validade)) {
    const d = diff(dc.validade);
    if (d <= 30)
      add(
        d < 0 ? 'r' : 'y',
        'Obras · Documentos',
        `${dc.tipo}: ${dc.nome}`,
        `${obraNome(dc.obraId)} · ${dl(d)}`,
        ['diretoria', 'engenheiro'],
        dc.obraId,
        dc.obraId ? 'obra-' + dc.obraId : 'obras'
      );
  }
  try {
    segAlertas(add);
  } catch (e) {
    console.warn(e);
  }
  return A.sort(by(a => (a.nivel === 'r' ? 0 : 1)));
}
function manutStatus(a) {
  if (+a.intervaloH > 0) {
    const uso = (+a.horimetro || 0) - (+a.ultManutH || 0),
      rest = +a.intervaloH - uso;
    return {
      lvl: rest < 0 ? 'r' : rest <= a.intervaloH * 0.1 ? 'y' : 'g',
      txt: rest < 0 ? `passou ${num(-rest)} h do intervalo` : `faltam ${num(rest)} h (a cada ${num(a.intervaloH)} h)`
    };
  }
  if (+a.intervaloDias > 0 && a.ultManutData) {
    const prox = addD(a.ultManutData, +a.intervaloDias),
      d = diff(prox);
    return { lvl: d < 0 ? 'r' : d <= 15 ? 'y' : 'g', txt: dl(d) };
  }
  return null;
}
let ALS = [];
const myAlerts = () => ALS.filter(a => (ROLES().includes('diretoria') || a.dest.some(d => ROLES().includes(d))) && fo(a));
