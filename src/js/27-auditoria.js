// ================= AUDITORIA =================
VIEWS.auditoria = () => {
  if (!can('v:aud')) return noAccess();
  const q = (UI.q.aud || '').toLowerCase();
  const L = all('auditoria')
    .filter(
      a =>
        (verTudoFin() || !['lancamentos', 'pagdocs', 'histpag', 'rhmovs', 'ferias', 'funcionarios'].includes(a.col)) &&
        (can('pessoal.sal') || !['rhmovs', 'ferias'].includes(a.col))
    )
    .filter(a => !q || (a.acao + a.ref + (COLN[a.col] || '') + quem(a.uid)).toLowerCase().includes(q))
    .sort(by(a => a.ts, -1))
    .slice(0, 400);
  return (
    head(
      'Trilha de auditoria',
      'Quem alterou o quê e quando. Registros não podem ser editados pela tela.',
      `<input type="search" id="qAud" data-q="aud" placeholder="Filtrar" value="${esc(UI.q.aud || '')}"><button class="btn s" data-act="expAud">Exportar</button>`
    ) +
    tbl(
      [
        [
          'Quando',
          a => {
            const d = new Date(a.ts);
            return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
          }
        ],
        [
          'Usuário',
          a =>
            `${esc(quem(a.uid))}<br><span class="sm mut">${esc(
              String(a.perfil || '')
                .split(',')
                .map(p => PERFIS[p] || p)
                .join(' + ')
            )}</span>`
        ],
        ['Ação', a => esc(a.acao)],
        ['Registro', a => `<span class="pill n">${esc(COLN[a.col] || a.col)}</span> ${esc(a.ref)}`]
      ],
      L,
      'Nenhum registro ainda.'
    )
  );
};
A.expAud = () =>
  exportar(
    'auditoria',
    all('auditoria')
      .filter(
        a =>
          (verTudoFin() || !['lancamentos', 'pagdocs', 'histpag', 'rhmovs', 'ferias', 'funcionarios'].includes(a.col)) &&
          (can('pessoal.sal') || !['rhmovs', 'ferias'].includes(a.col))
      )
      .sort(by(a => a.ts))
      .map(a => ({
        Quando: new Date(a.ts).toLocaleString('pt-BR'),
        Usuário: quem(a.uid),
        Perfil: String(a.perfil || '')
          .split(',')
          .map(p => PERFIS[p] || p)
          .join(' + '),
        Ação: a.acao,
        Registro: (COLN[a.col] || a.col) + ': ' + a.ref
      }))
  );
