// ================= OBRA ENCERRADA =================
function pendObra(id) {
  return {
    ped: all('pedidos').filter(p => p.obraId === id && !['Entregue na obra', 'Cancelado'].includes(p.status)),
    pf: all('pedferr').filter(p => p.obraId === id && ['Solicitado', 'Separado'].includes(p.status)),
    pag: all('lancamentos').filter(l => l.obraId === id && l.tipo === 'pagar' && aberto(l)),
    rec: all('lancamentos').filter(l => l.obraId === id && l.tipo === 'receber' && aberto(l)),
    atv: all('ativos').filter(a => a.local === id && a.status !== 'Baixado'),
    func: all('funcionarios').filter(f => f.obraId === id && f.status !== 'Desligado')
  };
}
A.encerrarObra = d => {
  const o = get('obras', d.id),
    p = pendObra(o.id),
    li = (n, t) => (n ? `<li>${t}</li>` : '');
  const pend =
    li(p.ped.length, `${p.ped.length} pedido(s) de compra em aberto`) +
    li(p.pf.length, `${p.pf.length} pedido(s) de ferramenta aguardando`) +
    li(p.pag.length, `${p.pag.length} conta(s) a pagar em aberto (${brl(sum(p.pag, saldoL))}) — continuam podendo ser pagas`) +
    li(p.rec.length, `${p.rec.length} valor(es) a receber (${brl(sum(p.rec, saldoL))}) — continuam podendo ser recebidos`) +
    li(p.atv.length, `${p.atv.length} ferramenta(s) ou máquina(s) ainda na obra`) +
    li(p.func.length, `${p.func.length} funcionário(s) alocado(s) na obra`);
  openForm({
    title: 'Encerrar obra — ' + o.nome,
    sub: 'A obra fica só para consulta e histórico: ninguém consegue fazer pedidos, lançar contas novas, registrar diário, medição ou mexer no cronograma dela. Contas que já existem continuam podendo ser pagas e recebidas, e o arquivo de documentos continua aberto. Dá para reabrir depois.',
    fields: [
      ['data', 'Data de encerramento', 'date', 0, '*'],
      [
        'motivo',
        'Situação',
        'sel',
        ['Obra concluída e entregue', 'Recebimento definitivo assinado', 'Contrato encerrado sem conclusão', 'Contrato rescindido', 'Outro']
      ],
      ['obs', 'Observações', 'area'],
      ...(p.ped.length || p.pf.length ? [['cancPed', 'Cancelar os pedidos de compra e de ferramenta em aberto', 'bool', 0, 'w']] : []),
      ...(p.atv.length ? [['devAtv', 'Devolver as ferramentas e máquinas ao depósito central', 'bool', 0, 'w']] : []),
      ...(p.func.length ? [['libFunc', 'Tirar os funcionários da obra (ficam sem obra, para realocar)', 'bool', 0, 'w']] : [])
    ],
    extra: pend
      ? `<div class="tip" style="margin-top:12px;display:block"><b>Pendências desta obra:</b><ul style="margin:6px 0 0 18px;padding:0">${pend}</ul></div>`
      : '<p class="sm g mt10">Nenhuma pendência encontrada.</p>',
    obj: { data: today(), motivo: 'Obra concluída e entregue', cancPed: true, devAtv: true, libFunc: true },
    ok: 'Encerrar obra',
    onSave: async r => {
      if (r.cancPed) {
        for (const x of p.ped) {
          const n = clone(x);
          n.status = 'Cancelado';
          n.motivo = 'Obra encerrada';
          n.hist = [...(n.hist || []), { s: 'Cancelado', d: today(), u: me.id }];
          await put('pedidos', n, 'Cancelado: obra encerrada');
        }
        for (const x of p.pf) {
          const n = clone(x);
          n.status = 'Recusado';
          n.motivo = 'Obra encerrada';
          await put('pedferr', n, 'Cancelado: obra encerrada');
        }
      }
      if (r.devAtv)
        for (const a of p.atv) {
          await put('movs', {
            ativoId: a.id,
            tipo: 'Devolução (obra encerrada)',
            data: r.data,
            de: o.id,
            para: 'deposito',
            solicitante: quem(me.id),
            autorizou: quem(me.id)
          });
          const n = clone(a);
          n.local = 'deposito';
          n.desde = r.data;
          n.respId = '';
          n.retirada = '';
          await put('ativos', n, 'Voltou ao depósito: obra encerrada');
        }
      if (r.libFunc)
        for (const f of p.func) {
          const n = clone(f);
          n.obraId = '';
          await put('funcionarios', n, 'Saiu da obra encerrada');
          await regMov(n, 'Transferência', `${o.nome} → sem obra (obra encerrada)`);
        }
      const n = clone(get('obras', o.id));
      n.statusAnterior = n.status;
      n.status = 'Encerrada';
      n.encerrada = { data: r.data, motivo: r.motivo, obs: r.obs || '', por: me.id };
      await put('obras', n, 'Encerrou a obra');
    },
    done: 'Obra encerrada'
  });
};
A.reabrirObra = async d => {
  const o = get('obras', d.id);
  if (!(await ask('Reabrir a obra ' + o.nome + '? Ela volta a aceitar pedidos e lançamentos.', 'Reabrir obra'))) return;
  const n = clone(o);
  n.status = n.statusAnterior && n.statusAnterior !== 'Encerrada' ? n.statusAnterior : 'Em andamento';
  n.histEnc = [...(n.histEnc || []), { ...(n.encerrada || {}), reaberta: today(), reabertaPor: me.id }];
  delete n.encerrada;
  await put('obras', n, 'Reabriu a obra');
  toast('Obra reaberta');
};
