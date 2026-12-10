// ================= dados =================
const COLS = [
  'config',
  'usuarios',
  'acessos',
  'pedferr',
  'notas',
  'histpag',
  'rhmovs',
  'ferias',
  'obras',
  'etapas',
  'orcamentos',
  'diario',
  'medicoes',
  'documentos',
  'funcionarios',
  'epis',
  'treinamentos',
  'asos',
  'ocorrencias',
  'lancamentos',
  'pedidos',
  'compras',
  'fornecedores',
  'sped',
  'ativos',
  'movs',
  'manut',
  'auditoria',
  'lixeira',
  'chamados',
  'contas',
  'pagdocs'
];
const D = {};
COLS.forEach(c => (D[c] = {}));
let VER = 0;
let db = null,
  mode = 'loading',
  me = { id: 'local' },
  userNS = null,
  assets = null,
  downloads = null;
const NAMES = {};
const all = c => Object.values(D[c]);
const get = (c, id) => D[c][id];
function saveLocal() {
  if (!db) LS.set('og.data', D);
}
async function put(c, o, acao, quiet) {
  o.id = o.id || uid();
  const novo = !D[c][o.id];
  if (
    !['obras', 'auditoria', 'documentos', 'acessos', 'usuarios'].includes(c) &&
    o.obraId &&
    encerrada(o.obraId) &&
    o.origem !== 'planilha' &&
    !(!novo && ['lancamentos', 'compras', 'notas', 'funcionarios', 'rhmovs'].includes(c))
  )
    throw new Error('A obra “' + obraNome(o.obraId) + '” está encerrada: só consulta.');
  o.upd = new Date().toISOString();
  o.updBy = me.id;
  if (novo) {
    o.criado = o.upd;
    o.criadoPor = me.id;
  }
  D[c][o.id] = o;
  schedule();
  if (db) await db.collection(c).doc(o.id).set(clone(o));
  else saveLocal();
  if (c !== 'auditoria' && !quiet) audit(acao || (novo ? 'Criou' : 'Alterou'), c, o);
  return o;
}
async function del(c, id) {
  const o = D[c][id];
  if (o && !['auditoria', 'lixeira', 'acessos'].includes(c)) {
    try {
      await put(
        'lixeira',
        {
          id: 'lx_' + uid(),
          col: c,
          docId: id,
          ref: String(rotulo(c, o)).slice(0, 120),
          dados: clone(o),
          em: new Date().toISOString(),
          por: me.id
        },
        0,
        1
      );
    } catch (e) {
      console.warn('lixeira', e);
    }
  }
  delete D[c][id];
  schedule();
  if (db) await db.collection(c).doc(id).delete();
  else saveLocal();
  if (o && c !== 'lixeira') audit('Excluiu', c, o);
}
// exclusão definitiva: não passa pela lixeira (não dá para restaurar); fica só o registro na auditoria de quem excluiu, quando e por quê
async function delDefinitivo(c, id, acao, extra) {
  const o = D[c][id];
  if (!o) return;
  delete D[c][id];
  schedule();
  if (db) await db.collection(c).doc(id).delete();
  else saveLocal();
  audit(acao || 'Excluiu definitivamente', c, o, extra);
}
const COLN = {
  obras: 'Obra',
  etapas: 'Etapa',
  orcamentos: 'Planilha orçamentária',
  histpag: 'Relação de pagamentos (histórico)',
  rhmovs: 'Movimentação de pessoal',
  ferias: 'Férias',
  usuarios: 'Acesso de usuário',
  acessos: 'Pedido de acesso',
  pedferr: 'Pedido de ferramenta',
  notas: 'Nota de compra',
  diario: 'Diário de obra',
  medicoes: 'Medição',
  documentos: 'Documento',
  funcionarios: 'Funcionário',
  epis: 'EPI',
  treinamentos: 'Treinamento',
  asos: 'ASO',
  ocorrencias: 'Ocorrência',
  lancamentos: 'Lançamento',
  pedidos: 'Pedido de compra',
  compras: 'Compra (NF)',
  fornecedores: 'Fornecedor',
  sped: 'SPED',
  ativos: 'Ativo',
  movs: 'Movimentação',
  manut: 'Manutenção',
  config: 'Configurações',
  histlinha: 'Pagamento da planilha'
};
function rotulo(c, o) {
  return o.nome || o.descricao || o.item || o.tipo || o.codigo || o.competencia || o.data || o.id;
}
function audit(acao, c, o, extra) {
  put(
    'auditoria',
    {
      ts: new Date().toISOString(),
      uid: me.id,
      perfil: ROLES().join(','),
      acao,
      col: c,
      ref: String(rotulo(c, o)).slice(0, 90) + (extra ? ' — ' + extra : '')
    },
    0,
    1
  ).catch(() => {});
}
