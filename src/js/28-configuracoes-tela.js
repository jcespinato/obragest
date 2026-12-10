// ================= CONFIGURAÇÕES =================
// dados da empresa e do contador usados no SPED (0000, 0005 e 0100)
const CFG_EMPRESA = [
  ['empresa', 'Razão social', 'text', 0, 'w'],
  ['fantasia', 'Nome fantasia'],
  ['cnpj', 'CNPJ'],
  ['ie', 'Inscrição estadual'],
  ['im', 'Inscrição municipal'],
  ['uf', 'UF', 'sel', () => UFS, 'b'],
  ['codMun', 'Código IBGE do município (7 dígitos)'],
  ['cep', 'CEP'],
  ['endereco', 'Endereço (rua)', 'text', 0, 'w'],
  ['numero', 'Número'],
  ['complemento', 'Complemento'],
  ['bairro', 'Bairro'],
  ['fone', 'Telefone'],
  ['email', 'E-mail da empresa'],
  [
    'perfil',
    'Perfil no SPED (definido pela Secretaria da Fazenda)',
    'sel',
    [
      ['A', 'Perfil A'],
      ['B', 'Perfil B'],
      ['C', 'Perfil C']
    ]
  ],
  [
    'atividade',
    'Atividade no SPED',
    'sel',
    [
      ['1', 'Outros (construção, comércio, serviços)'],
      ['0', 'Industrial ou equiparado']
    ]
  ],
  [
    'cfopSufixo',
    'CFOP de entrada padrão dos materiais',
    'sel',
    [
      ['556', 'x.556 · uso e consumo'],
      ['128', 'x.128 · uso na prestação de serviço'],
      ['101', 'x.101 · industrialização'],
      ['949', 'x.949 · outra entrada']
    ]
  ],
  ['leiauteFixo', 'Versão do leiaute EFD (vazio = automática pelo ano)'],
  ['emailContab', 'E-mail do escritório contábil', 'text', 0, 'w']
];
const CFG_CONTADOR = [
  ['contNome', 'Nome do contador', 'text', 0, 'w'],
  ['contCpf', 'CPF do contador'],
  ['contCrc', 'CRC (ex.: ES-012345/O-1)'],
  ['contCnpj', 'CNPJ do escritório'],
  ['contCep', 'CEP'],
  ['contEnd', 'Endereço', 'text', 0, 'w'],
  ['contNum', 'Número'],
  ['contBairro', 'Bairro'],
  ['contCodMun', 'Código IBGE do município (vazio = o da empresa)'],
  ['contFone', 'Telefone'],
  ['contEmail', 'E-mail']
];
VIEWS.config = () => {
  const c = cfg(),
    ed = can('config');
  const permRows = [
    ['Funcionários', 'pessoal'],
    ['RH', 'rh'],
    ['Financeiro', 'fin'],
    ['Compras', 'compras'],
    ['Almoxarifado', 'almox'],
    ['Obras', 'obras']
  ];
  const desc = (p, m) => {
    const s = PERM[p].split(' ');
    if (!s.includes('v:' + m)) return '—';
    const ac = s.filter(x => x.startsWith(m === 'fin' ? 'fin.' : m + '.'));
    return ac.length
      ? ac
          .map(
            x =>
              ({
                'pessoal.edit': 'Acesso total',
                'pessoal.sal': 'Vê salários',
                'rh.edit': 'Acesso total',
                'rh.epi': 'Entrega EPI',
                'rh.ocorr': 'Ocorrências',
                'fin.edit': 'Acesso total',
                'fin.solicitar': 'Lança solicitação',
                'fin.aprovar': 'Aprova',
                'compras.edit': 'Acesso total',
                'compras.req': 'Cria requisição',
                'compras.aprovar': 'Aprova cotações (qualquer valor)',
                'compras.receber': 'Recebe itens',
                'almox.edit': 'Acesso total',
                'almox.uso': 'Registra uso',
                'almox.transf': 'Solicita transferência',
                'almox.entrada': 'Entrada de itens',
                'obras.edit': 'Cadastro e edital',
                'obras.etapas': 'Cronograma e medições',
                'obras.diario': 'Diário de obra'
              })[x] || x
          )
          .join(', ')
      : 'Visualiza';
  };
  return (
    head('Configurações', ed ? '' : 'Somente a Diretoria altera as configurações.') +
    `<div class="grid2"><form class="card frm" id="cfgF"><h2>Regras e alertas</h2><div class="grid">${[
      ['alcada', 'Alçada de aprovação (R$)', 'money'],
      ['diasBoleto', 'Avisar boletos com (dias)', 'num'],
      ['diasEPI', 'Avisar troca de EPI com (dias)', 'num'],
      ['diasTrein', 'Avisar reciclagem com (dias)', 'num'],
      ['diasASO', 'Avisar ASO com (dias)', 'num'],
      ['diasCompra', 'Avisar compra pendente com (dias)', 'num'],
      ['diasEmprestimo', 'Empréstimo longo após (dias)', 'num'],
      ['diasPrazoObra', 'Avisar fim de contrato com (dias)', 'num'],
      ['diasArquivo', 'Vencidos vão para “A avaliar” após (dias; 0 desliga)', 'num'],
      ['diasDocForn', 'Pedir documentos aos fornecedores a cada (dias)', 'num'],
      ['bloqueioMin', 'Bloquear a tela após (minutos sem uso; 0 desliga)', 'num'],
      ['diasBackup', 'Lembrar a cópia de segurança a cada (dias)', 'num'],
      ['segregacao', 'Quem lança uma conta não libera o próprio pagamento', 'bool'],
      ['encargos', 'Encargos sobre a folha para estimativa (%)', 'num'],
      ['bloqueioASO', 'Bloquear alocação em obra com ASO vencido', 'bool'],
      ['suporteTel', 'Telefone/WhatsApp do suporte, com DDD (vazio esconde o contato)']
    ]
      .map(f => fieldHTML(f, c[f[0]]))
      .join('')}</div>
  <h2 style="margin-top:18px">Empresa (SPED e etiquetas)</h2><p class="sm mut">Tudo aqui vai para o arquivo do SPED (registros 0000 e 0005). ${empresaFaltaSped().length ? '<span class="r">Falta: ' + esc(empresaFaltaSped().join(', ')) + '.</span>' : '<span class="g">Completo para o SPED.</span>'}</p><div class="grid">${CFG_EMPRESA.map(f => fieldHTML(f, c[f[0]])).join('')}</div>
  <h2 style="margin-top:18px">Contador responsável (SPED, registro 0100)</h2><div class="grid">${CFG_CONTADOR.map(f => fieldHTML(f, c[f[0]])).join('')}</div>
  <h2 style="margin-top:18px">Listas</h2><div class="grid">${fieldHTML(
    ['matrizTxt', 'Treinamentos obrigatórios por função (Função: NR-x, NR-y)', 'area', 0, 'w'],
    Object.entries(c.matriz)
      .map(([k, v]) => k + ': ' + v.join(', '))
      .join('\n')
  )}${fieldHTML(['ccTxt', 'Centros de custo corporativos (um por linha)', 'area', 0, 'w'], c.ccCorp.join('\n'))}${fieldHTML(
    ['epiTxt', 'Vida útil padrão do EPI (Tipo: dias)', 'area', 0, 'w'],
    Object.entries(c.vidaEPI)
      .map(([k, v]) => k + ': ' + v)
      .join('\n')
  )}</div>
  ${ed ? '<div class="acts"><button class="btn">Salvar configurações</button></div>' : ''}</form>
  <div><div class="card"><h2>Matriz de permissões</h2><p class="sm mut">Quem é Direção ou administrador pode usar “Ver como”, no topo, para conferir o que cada perfil enxerga. Direção e RH/Financeiro enxergam todas as obras; os demais usam o filtro de obra.</p>${tbl([['Perfil', p => `<b>${esc(PERFIS[p])}</b>`], ...permRows.map(([l, m]) => [l, p => esc(desc(p, m))])], Object.keys(PERFIS))}</div>
  <div class="card mt16"><h2>Dados</h2><p class="sm">${mode === 'db' ? 'Os dados ficam salvos no servidor e são compartilhados com todos que abrem este sistema.' : 'Modo local: os dados ficam só neste navegador.'}</p><div class="row"><button class="btn s" data-act="backup">Exportar cópia completa (JSON)</button></div></div></div></div>`
  );
};
document.addEventListener('submit', async e => {
  if (e.target.id !== 'cfgF') return;
  e.preventDefault();
  if (!can('config')) return;
  const fm = e.target,
    c = clone(D.config.geral || {});
  for (const k of ['alcada', 'diasBoleto', 'diasEPI', 'diasTrein', 'diasASO', 'diasCompra', 'diasEmprestimo', 'diasPrazoObra'])
    c[k] = +fm.elements[k].value || DEF[k];
  c.encargos = +fm.elements.encargos.value || 0;
  c.diasDocForn = +fm.elements.diasDocForn.value || DEF.diasDocForn;
  c.bloqueioMin = fm.elements.bloqueioMin.value === '' ? DEF.bloqueioMin : Math.max(0, +fm.elements.bloqueioMin.value || 0);
  c.diasBackup = +fm.elements.diasBackup.value || DEF.diasBackup;
  c.segregacao = fm.elements.segregacao.checked;
  c.diasArquivo = fm.elements.diasArquivo.value === '' ? DEF.diasArquivo : Math.max(0, Math.round(+fm.elements.diasArquivo.value) || 0);
  c.bloqueioASO = fm.elements.bloqueioASO.checked;
  c.suporteTel = String(fm.elements.suporteTel.value || '')
    .replace(/[^\d+()\s-]/g, '')
    .trim();
  for (const [k] of [...CFG_EMPRESA, ...CFG_CONTADOR]) if (fm.elements[k]) c[k] = fm.elements[k].value.trim();
  const kv = t =>
    Object.fromEntries(
      t
        .split('\n')
        .map(l => l.split(':'))
        .filter(p => p.length > 1 && p[0].trim())
        .map(([k, ...v]) => [k.trim(), v.join(':').trim()])
    );
  c.matriz = Object.fromEntries(
    Object.entries(kv(fm.elements.matrizTxt.value)).map(([k, v]) => [
      k,
      v
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    ])
  );
  c.funcoes = [...new Set([...Object.keys(c.matriz), ...DEF.funcoes])];
  c.ccCorp = fm.elements.ccTxt.value
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
  c.vidaEPI = Object.fromEntries(Object.entries(kv(fm.elements.epiTxt.value)).map(([k, v]) => [k, +v || 180]));
  c.id = 'geral';
  await put('config', c, 'Alterou configurações');
  toast('Configurações salvas');
});
A.backup = async () => {
  if (mode === 'db' && !can('config')) {
    toast('Somente a Direção gera cópia de segurança');
    return;
  }
  const data = { _app: 'ObraGest', _geradoEm: new Date().toISOString(), _por: me.name || me.id };
  COLS.forEach(c => (data[c] = all(c)));
  // a cópia não leva segredos de login: hash e salt das senhas, sessões abertas e travas de tentativa
  if (data.contas)
    data.contas = data.contas.map(({ hash, salt, iter, sessoes, tentativas, bloqueadoAte, ...resto }) => ({
      ...resto,
      senhaNaCopia: false
    }));
  await salvarArquivo('obragest-backup-' + today() + '.json', new Blob([JSON.stringify(data)], { type: 'application/json' }), () =>
    JSON.stringify(data)
  );
  try {
    const g = clone(D.config.geral || {});
    g.id = 'geral';
    g.ultimoBackup = { em: new Date().toISOString(), por: me.id };
    await put('config', g, '', 1);
  } catch (e) {}
  audit('Gerou cópia de segurança', 'config', { nome: 'Cópia de segurança' }, COLS.reduce((s, c) => s + all(c).length, 0) + ' registros');
};
