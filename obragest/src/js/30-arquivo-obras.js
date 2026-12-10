// ================= ARQUIVO DE OBRAS =================
const CAT_ARQ = [
  'Edital e anexos',
  'Proposta e habilitação',
  'Contrato e aditivos',
  'Ordem de serviço',
  'Projetos',
  'Planilha orçamentária e cronograma',
  'ART / RRT',
  'Licenças e alvarás',
  'Medições e boletins',
  'Relatórios e diário de obra',
  'Fotos',
  'Ofícios, atas e notificações',
  'Termos de recebimento',
  'Garantias e seguros',
  'As built',
  'Outros'
];
const MAPCAT = {
  Edital: 'Edital e anexos',
  Contrato: 'Contrato e aditivos',
  Aditivo: 'Contrato e aditivos',
  'Ordem de serviço': 'Ordem de serviço',
  'ART/RRT': 'ART / RRT',
  Licença: 'Licenças e alvarás',
  Alvará: 'Licenças e alvarás',
  'Planilha orçamentária': 'Planilha orçamentária e cronograma',
  'Garantia contratual': 'Garantias e seguros',
  Outro: 'Outros'
};
const catDoc = d => d.categoria || MAPCAT[d.tipo] || 'Outros';
const arqsDoc = d => [...(d.arquivo && d.arquivo.id ? [d.arquivo] : []), ...(d.arquivos || [])];
const FARQ = () => [
  ['obraId', 'Obra (vazio = documento geral da empresa)', 'sel', 'obraTodas', 'bB'],
  ['categoria', 'Categoria', 'sel', CAT_ARQ],
  ['nome', 'Nome do documento', 'text', 0, '*w'],
  ['numero', 'Número / referência (ex.: Edital 014/2026, Prancha E-03)'],
  ['dataDoc', 'Data do documento', 'date'],
  ['validade', 'Validade (licenças, alvarás, seguros…)', 'date'],
  ['arquivos', 'Arquivos (pode escolher vários)', 'anexos', 0, 'w'],
  ['link', 'Link externo (Google Drive, OneDrive…) — começa com https://', 'text', 0, 'w'],
  ['tags', 'Palavras-chave (separe com vírgula)', 'text', 0, 'w'],
  ['descricao', 'Descrição / observações', 'area']
];
async function salvarArq(o) {
  if (o.link && !/^https:\/\//i.test(o.link)) throw 'O link precisa começar com https://';
  if (!arqsDoc(o).length && !o.link) throw 'Anexe pelo menos um arquivo ou informe um link.';
  o.tipo = o.categoria;
  return put('documentos', o, get('documentos', o.id) ? 'Editou documento do arquivo' : 'Arquivou documento');
}
A.arqNovo = d =>
  openForm({
    title: 'Adicionar ao arquivo',
    sub: assets
      ? 'Pode anexar vários arquivos de uma vez. Para arquivos muito grandes (projetos em DWG, por exemplo), guarde o link da pasta na nuvem.'
      : 'Seu acesso não permite enviar arquivos aqui: informe o link de onde o documento está guardado.',
    fields: FARQ(),
    obj: { obraId: d.o || '', categoria: 'Edital e anexos', versao: 1, arquivos: [] },
    onSave: salvarArq,
    done: 'Documento arquivado'
  });
A.arqEdit = d =>
  openForm({
    title: 'Editar documento',
    fields: FARQ(),
    obj: { ...clone(get('documentos', d.id)), categoria: catDoc(get('documentos', d.id)) },
    onSave: salvarArq
  });
A.arqVersao = d => {
  const old = get('documentos', d.id);
  openForm({
    title: 'Nova versão — ' + old.nome,
    sub: 'A versão anterior continua guardada.',
    fields: FARQ(),
    obj: { ...clone(old), id: undefined, versao: (+old.versao || 1) + 1, arquivos: [], arquivo: null, categoria: catDoc(old) },
    onSave: o => {
      delete o.id;
      if (!arqsDoc(o).length && (o.link || '') === (old.link || '')) throw 'Anexe o arquivo da nova versão ou informe o link novo.';
      return salvarArq(o);
    },
    done: 'Nova versão arquivada'
  });
};
A.arqVers = d => {
  const x = get('documentos', d.id),
    vs = all('documentos')
      .filter(v => v.obraId === x.obraId && catDoc(v) === catDoc(x) && normTxt(v.nome) === normTxt(x.nome))
      .sort(by(v => +v.versao || 1, -1));
  modal(
    `<h3>Versões — ${esc(x.nome)}</h3>${tbl(
      [
        ['Versão', v => 'v' + esc(v.versao || 1)],
        ['Enviado', v => fd((v.criado || '').slice(0, 10)) + ' · ' + esc(quem(v.criadoPor))],
        [
          'Arquivos',
          v =>
            arqsDoc(v)
              .map(a => anexo(a))
              .join('<br>') ||
            (v.link && /^https:\/\//i.test(v.link) ? `<a href="${esc(v.link)}" target="_blank" rel="noopener">abrir link ↗</a>` : '—')
        ],
        ['', v => (can('arq.edit') ? `<button class="btn d sm" data-act="arqDel" data-id="${esc(v.id)}">Excluir</button>` : '')]
      ],
      vs
    )}<div class="acts"><button class="btn s" data-act="close">Fechar</button></div>`
  );
};
A.arqDel = async d => {
  const x = get('documentos', d.id);
  if (!(await ask('Excluir “' + x.nome + '” v' + (x.versao || 1) + ' do arquivo?', 'Excluir', 1))) return;
  await del('documentos', d.id);
  toast('Documento excluído');
};
A.arqF = (d, t) => {
  UI.q[d.k] = t.value;
  render();
};
function arquivoHTML(obraId) {
  const fobra = obraId || UI.q.arqObra || '',
    fcat = UI.q.arqCat || '',
    q = (UI.q.arq || '').toLowerCase();
  const L = all('documentos').filter(
    d => noEscopo(d.obraId) && (obraId ? d.obraId === obraId : (!fobra || d.obraId === fobra) && (!UI.obra || d.obraId === UI.obra))
  );
  const grp = {};
  L.forEach(d => {
    const k = d.obraId + '|' + catDoc(d) + '|' + normTxt(d.nome);
    (grp[k] = grp[k] || []).push(d);
  });
  let docs = Object.values(grp).map(v => {
    v.sort(by(d => +d.versao || 1, -1));
    return { ...v[0], _ant: v.length - 1 };
  });
  docs = docs.filter(
    d =>
      (!fcat || catDoc(d) === fcat) &&
      (!q ||
        (d.nome + ' ' + (d.numero || '') + ' ' + (d.descricao || '') + ' ' + (d.tags || '') + ' ' + obraNome(d.obraId) + ' ' + catDoc(d))
          .toLowerCase()
          .includes(q))
  );
  const venc = docs.filter(d => d.validade && diff(d.validade) <= 30),
    porObra = {};
  docs.forEach(d => (porObra[d.obraId || ''] = porObra[d.obraId || ''] || []).push(d));
  const ctl = `<div class="row mb12">${
    obraId
      ? ''
      : `<select class="inp wauto" data-ch="arqF" data-k="arqObra"><option value="">Todas as obras</option>${OPT.obraTodas()
          .map(([a, b]) => `<option value="${esc(a)}"${a === fobra ? ' selected' : ''}>${esc(b)}</option>`)
          .join('')}</select>`
  }<select class="inp wauto" data-ch="arqF" data-k="arqCat"><option value="">Todas as categorias</option>${CAT_ARQ.map(c => `<option${c === fcat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select><input type="search" id="qArq" data-q="arq" placeholder="Buscar nome, número ou palavra-chave" value="${esc(UI.q.arq || '')}">${can('arq.edit') ? `<button class="btn" data-act="arqNovo" data-o="${esc(obraId || fobra || '')}">Adicionar documento</button>` : ''}</div>`;
  const tab = ds =>
    tbl(
      [
        [
          'Documento',
          d =>
            `<b>${esc(d.nome)}</b>${d.numero ? '<br><span class="sm mut">' + esc(d.numero) + '</span>' : ''}${d.descricao ? '<br><span class="sm">' + esc(String(d.descricao).slice(0, 160)) + '</span>' : ''}${d.tags ? '<br><span class="sm mut">' + esc(d.tags) + '</span>' : ''}`
        ],
        ['Categoria', d => pill(catDoc(d), 'n')],
        ['Data', d => fd(d.dataDoc || (d.criado || '').slice(0, 10))],
        ['Validade', d => (d.validade ? pill(fd(d.validade) + ' · ' + dl(diff(d.validade)), lvl(diff(d.validade), 30)) : '—')],
        [
          'Arquivos',
          d =>
            [
              ...arqsDoc(d).map(a => anexo(a)),
              ...(d.link && /^https:\/\//i.test(d.link) ? [`<a href="${esc(d.link)}" target="_blank" rel="noopener">abrir link ↗</a>`] : [])
            ].join('<br>') || '—'
        ],
        [
          'Versão',
          d =>
            'v' +
            esc(d.versao || 1) +
            (d._ant
              ? ` <a href="#" class="sm" data-act="arqVers" data-id="${esc(d.id)}">(+${d._ant} anterior${d._ant > 1 ? 'es' : ''})</a>`
              : '')
        ],
        [
          '',
          d =>
            can('arq.edit')
              ? `<button class="btn s sm" data-act="arqVersao" data-id="${esc(d.id)}">Nova versão</button> <button class="btn s sm" data-act="arqEdit" data-id="${esc(d.id)}">Editar</button>`
              : ''
        ]
      ],
      ds.sort(by(d => pad(CAT_ARQ.indexOf(catDoc(d)), 2) + normTxt(d.nome))),
      'Nenhum documento.'
    );
  if (!L.length)
    return (
      ctl +
      `<div class="empty">Nenhum documento arquivado${obraId ? ' nesta obra' : ''} ainda. Guarde aqui editais, contratos, projetos, ARTs, licenças, medições e fotos — fica tudo fácil de achar, mesmo depois da obra encerrada.</div>`
    );
  return (
    ctl +
    (venc.length
      ? `<p class="sm"><b class="${venc.some(d => diff(d.validade) < 0) ? 'r' : ''}">${venc.length} documento(s) vencido(s) ou vencendo em 30 dias.</b></p>`
      : '') +
    (obraId
      ? tab(docs)
      : Object.keys(porObra)
          .sort(by(id => (encerrada(id) ? '1' : '0') + obraNome(id)))
          .map(
            id =>
              `<h2 style="font-size:19px;margin:18px 0 8px">${esc(id ? obraNome(id) : 'Documentos gerais da empresa')}${encerrada(id) ? ' ' + pill('encerrada', 'r') : ''} <span class="pill n">${porObra[id].length}</span></h2>` +
              tab(porObra[id])
          )
          .join('') || '<div class="empty">Nada encontrado com esses filtros.</div>')
  );
}
VIEWS.arquivo = () => {
  if (!can('v:arq')) return noAccess();
  return (
    head(
      'Arquivo de obras',
      `${num(all('documentos').length)} documentos guardados: editais, contratos, projetos, ARTs, licenças, medições e fotos`
    ) + arquivoHTML()
  );
};
