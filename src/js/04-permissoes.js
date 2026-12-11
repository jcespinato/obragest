// ================= PERMISSÕES =================
// Tudo sobre quem pode o quê fica aqui: perfis, permissões por perfil (PERM), menu (NAV) e ações conferidas no clique (ACTP).
const PERFIS = {
  diretoria: 'Direção',
  engenheiro: 'Engenheiro',
  mestre: 'Mestre de obras',
  rh: 'RH',
  financeiro: 'Financeiro',
  comprador: 'Compras',
  almoxarife: 'Almoxarifado'
};
const GLOBAIS = ['diretoria', 'rh', 'financeiro', 'comprador', 'almoxarife'];
const PERM = {
  diretoria:
    'v:aud v:seg v:forn forn.edit v:arq arq.edit compras.nota v:painel v:pessoal pessoal.sal v:rh v:fin v:compras v:almox v:obras fin.aprovar compras.aprovar obras.edit obras.etapas config',
  engenheiro:
    'v:forn v:arq arq.edit compras.nota v:painel v:pessoal v:rh v:fin v:compras v:almox v:obras fin.solicitar compras.req almox.transf obras.etapas obras.diario',
  mestre: 'mestre.mat mestre.ferr mestre.rdo obras.diario',
  rh: 'v:arq v:painel v:pessoal pessoal.edit pessoal.sal v:rh v:obras rh.edit rh.epi rh.ocorr',
  financeiro: 'v:forn forn.edit v:arq arq.edit v:painel v:pessoal pessoal.sal v:fin v:obras fin.edit fin.solicitar',
  comprador:
    'v:forn forn.edit v:arq arq.edit compras.nota v:painel v:compras v:almox v:obras compras.edit compras.req compras.aprovar almox.entrada',
  almoxarife:
    'v:forn v:arq compras.nota v:painel v:rh v:compras v:almox v:obras rh.epi compras.receber almox.edit almox.uso almox.transf almox.entrada'
};
const UI = { preview: '', perfil: LS.get('og.perfil', 'diretoria'), obra: LS.get('og.obra', ''), tab: LS.get('og.tab', {}), q: {} };
if (!PERFIS[UI.perfil]) UI.perfil = 'diretoria';
// ----- acesso: em modo compartilhado, cada pessoa tem um ou mais perfis (usuarios/<id>); as permissões somam -----
const ACC = { ready: false, roles: [], admin: false, owner: false, obras: [], nome: '' };
// acesso final = acesso pela conta do Claude, depois o login com usuário e senha (quando ativo)
function calcAcesso() {
  calcAcessoClaude();
  aplicarLogin();
}
function calcAcessoClaude() {
  if (mode !== 'db') {
    // só o arquivo aberto fora do Claude (modo local, uma pessoa no próprio computador) tem acesso livre;
    // enquanto o sistema publicado carrega (ou se o banco não abriu), ninguém tem permissão nenhuma
    ACC.ready = true;
    ACC.roles = mode === 'local' ? [UI.perfil] : [];
    ACC.admin = mode === 'local';
    ACC.obras = [];
    return;
  }
  ACC.admin = !!ACC.userAdmin;
  const u = me.id && me.id !== 'local' ? D.usuarios[me.id] : null,
    ativo = u && u.ativo !== false;
  ACC.roles = ativo ? (u.perfis || []).filter(p => PERFIS[p]) : [];
  if (!ACC.roles.length && ACC.owner && !(u && u.ativo === false)) ACC.roles = ['diretoria'];
  ACC.obras = ativo ? u.obras || [] : [];
  ACC.ready = ACC.idOk;
}
// "Ver como" só vale para quem pode usá-lo (administrador / Direção), mesmo se alguém mexer no seletor pelo console
const ROLES = () => (mode === 'db' && UI.preview && ACC.admin && PERFIS[UI.preview] ? [UI.preview] : ACC.roles);
const can = a =>
  a === 'admin'
    ? mode === 'local' || (mode === 'db' && (ACC.admin || ROLES().includes('diretoria')))
    : ROLES().some(r => (PERM[r] || '').split(' ').includes(a));
const rolesLabel = () =>
  ROLES()
    .map(r => PERFIS[r])
    .join(' + ') || 'Sem perfil';
function escopo() {
  const R = ROLES();
  if (mode === 'local' || (mode === 'db' && ((UI.preview && ACC.admin) || R.some(r => GLOBAIS.includes(r))))) return null;
  if (mode !== 'db') return []; // carregando: nenhuma obra
  // com login: sem obra marcada e sem "Vê todas as obras", a pessoa não vê obra nenhuma (antes via todas)
  if (me.conta) return ACC.todasObras ? null : ACC.obras;
  return ACC.obras.length ? ACC.obras : null;
}
const noEscopo = id => {
  const s = escopo();
  return !s || !id || s.includes(id);
};
const fo = r => (!UI.obra || r.obraId === UI.obra) && noEscopo(r.obraId);
// ----- menu: cada aba aparece para quem tem a permissão p (sem p = todos) -----
const NAV = [
  { k: 'painel', l: 'Painel', p: 'v:painel' },
  { k: 'pendencias', l: 'Pendências', p: 'v:painel' },
  { k: 'material', l: 'Pedido de material', p: 'mestre.mat' },
  { k: 'ferramentas', l: 'Pedido de ferramentas', p: 'mestre.ferr' },
  { k: 'rdo', l: 'Diário de obra (RDO)', p: 'mestre.rdo' },
  { k: 'obras', l: 'Obras', p: 'v:obras' },
  { k: 'arquivo', l: 'Arquivo de obras', p: 'v:arq' },
  { k: 'pessoal', l: 'Funcionários', p: 'v:pessoal' },
  { k: 'rh', l: 'RH · Seg. do trabalho', p: 'v:rh' },
  { k: 'financeiro', l: 'Financeiro', p: 'v:fin' },
  { k: 'compras', l: 'Compras', p: 'v:compras' },
  { k: 'fornecedores', l: 'Fornecedores', p: 'v:forn' },
  { k: 'almoxarifado', l: 'Almoxarifado', p: 'v:almox' },
  { k: 'campo', l: 'Modo canteiro', p: 'v:painel' },
  { k: 'auditoria', l: 'Auditoria', p: 'v:aud' },
  { k: 'config', l: 'Configurações', p: 'v:painel' },
  { k: 'seguranca', l: 'Proteção do sistema', p: 'v:seg' },
  { k: 'contas', l: 'Usuários e senhas', p: 'admin' },
  { k: 'admin', l: 'Acessos pela conta Claude', p: 'admin', h: 1 },
  { k: 'ajuda', l: 'Ajuda' }
];
// ----- quem pode executar cada ação sensível (verificado também no clique, não só no botão) -----
const ACTP = {
  aprovLanc: 'fin.aprovar',
  baixa: 'fin.edit',
  editLanc: 'fin.edit',
  cancLanc: 'fin.edit',
  reneg: 'fin.edit',
  autLanc: ['fin.edit', 'fin.aprovar'],
  recLanc: ['fin.edit', 'fin.aprovar'],
  aprovPed: 'compras.aprovar',
  admEdit: 'admin',
  admIgn: 'admin',
  encerrarObra: 'obras.edit',
  reabrirObra: 'obras.edit',
  arqDel: 'arq.edit',
  fornNovo: 'forn.edit',
  fornEdit: 'forn.edit',
  fornDocs: 'forn.edit',
  pessDeslig: 'pessoal.edit',
  backup: 'config',
  lxRest: 'v:seg',
  lxApagar: 'admin',
  lxLimpar: 'admin',
  fornBancoOk: ['fin.edit', 'fin.aprovar'],
  chStatus: ['v:seg', 'admin'],
  expAud: 'v:aud',
  contaNova: 'admin',
  contaEdit: 'admin',
  contaReset: 'admin',
  // excluir RDO: só o administrador e a Direção
  delRDO: 'admin',
  compraUrgente: ['compras.edit', 'admin'],
  // apagar qualquer registro (vai para a Lixeira): só o administrador e a Direção
  apagar: 'admin',
  // As ações abaixo seguem a mesma permissão que mostra o botão na tela. Conferir no clique impede que
  // alguém dispare a ação criando o botão pelo console do navegador.
  // obras, cronograma, medições, documentos e RDO
  novaObra: 'obras.edit',
  editObra: 'obras.edit',
  novaEtapa: 'obras.etapas',
  editEtapa: 'obras.etapas',
  novaMed: 'obras.etapas',
  novaVersao: 'obras.etapas',
  impOrc: ['obras.edit', 'obras.etapas'],
  statusMed: ['obras.etapas', 'fin.edit'],
  novoDoc: ['obras.edit', 'obras.etapas'],
  novoDiario: 'obras.diario',
  editDiario: 'obras.diario',
  mRdo: ['mestre.rdo', 'obras.diario'],
  mRdoEd: ['mestre.rdo', 'obras.diario'],
  campoAvanco: 'obras.etapas',
  // funcionários e RH
  novoFunc: ['pessoal.edit', 'rh.edit'],
  editFunc: ['pessoal.edit', 'rh.edit'],
  pessNovo: ['pessoal.edit', 'rh.edit'],
  pessEdit: ['pessoal.edit', 'rh.edit'],
  pessAfast: 'pessoal.edit',
  pessFerias: 'pessoal.edit',
  pessDoc: 'pessoal.edit',
  sugCad: 'pessoal.edit',
  sugIgn: 'pessoal.edit',
  impfAbrir: 'pessoal.edit',
  pixLigar: 'pessoal.edit',
  pessPagar: 'fin.solicitar',
  novoEPI: 'rh.epi',
  epiFicha: 'rh.epi',
  novaOcorr: 'rh.ocorr',
  novoASO: ['rh.edit', 'rh.ocorr'],
  novoTrein: ['rh.edit', 'rh.ocorr'],
  campoAcesso: 'v:rh',
  // financeiro
  novoLanc: 'fin.solicitar',
  anexar: ['fin.edit', 'fin.solicitar', 'compras.edit', 'fin.aprovar'],
  ofx: 'fin.edit',
  ofxOk: 'fin.edit',
  impPag: ['fin.edit', 'config'],
  impGo: ['fin.edit', 'config'],
  impVelho: ['fin.edit', 'config'],
  impDest: ['fin.edit', 'config'],
  impAba: ['fin.edit', 'config'],
  itensPag: ['compras.nota', 'compras.edit', 'fin.edit'],
  juntarCompra: ['compras.nota', 'compras.edit', 'fin.edit'],
  // compras e notas
  novoPed: 'compras.req',
  cancPed: ['compras.edit', 'compras.req'],
  cotar: 'compras.edit',
  pedirCot: 'compras.edit',
  editCompra: 'compras.edit',
  avPed: ['compras.edit', 'compras.receber', 'almox.entrada'],
  notaNova: 'compras.nota',
  notaDoPedido: 'compras.nota',
  nfe: 'compras.edit',
  stSped: 'compras.edit',
  fornSugCad: 'forn.edit',
  fornSugIgn: 'forn.edit',
  fornPedir: 'forn.edit',
  // almoxarifado e ferramentas
  novoAtivo: 'almox.edit',
  editAtivo: 'almox.edit',
  novaManut: 'almox.edit',
  checkin: 'almox.edit',
  checkout: 'almox.edit',
  transf: 'almox.transf',
  inv: ['almox.edit', 'almox.transf'],
  pfAtender: ['almox.edit', 'almox.transf'],
  pfComprar: ['almox.edit', 'almox.transf'],
  pfRecusar: ['almox.edit', 'almox.transf'],
  campoAtv: 'almox.uso',
  // área do mestre de obras
  mPedir: 'mestre.mat',
  mChegou: 'mestre.mat',
  mFerr: 'mestre.ferr',
  mFerrOk: 'mestre.ferr',
  // arquivo de obras
  arqNovo: 'arq.edit',
  arqEdit: 'arq.edit',
  arqVersao: 'arq.edit',
  // ver e exportar: só quem enxerga a tela de origem
  verFunc: ['v:rh', 'v:pessoal'],
  pessFicha: 'v:pessoal',
  pessExp: 'v:pessoal',
  fornVer: 'v:forn',
  notaVer: ['v:compras', 'v:fin', 'compras.nota'],
  verAtivo: ['v:almox', 'almox.uso'],
  expAtv: 'v:almox',
  baixQR: 'v:almox',
  verRDO: ['obras.diario', 'v:obras'],
  arqVers: 'v:arq',
  relExp: 'v:fin',
  relExpMes: 'v:fin',
  relNav: 'v:fin',
  relMes: 'v:fin',
  relF: 'v:fin',
  expHist: 'v:compras',
  expOrc: 'v:obras',
  baixSped: 'v:compras',
  // exportação para o contador: só Financeiro e Direção
  contadorAbrir: ['fin.edit', 'admin'],
  contadorGerar: ['fin.edit', 'admin']
};
