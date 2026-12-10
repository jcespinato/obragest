// ================= configuração =================
const DEF = {
  alcada: 5000,
  diasEPI: 15,
  diasTrein: 30,
  diasASO: 30,
  diasBoleto: 7,
  diasEmprestimo: 30,
  diasPrazoObra: 60,
  diasArquivo: 90,
  diasDocForn: 90,
  bloqueioMin: 15,
  diasBackup: 7,
  segregacao: true,
  diasCompra: 7,
  bloqueioASO: true,
  funcoes: [
    'Engenheiro civil',
    'Mestre de obras',
    'Encarregado',
    'Pedreiro',
    'Servente',
    'Carpinteiro',
    'Armador',
    'Eletricista',
    'Encanador',
    'Operador de máquinas',
    'Almoxarife',
    'Técnico de segurança'
  ],
  matriz: {
    'Engenheiro civil': ['NR-18', 'NR-35'],
    'Mestre de obras': ['NR-18', 'NR-35'],
    Encarregado: ['NR-18', 'NR-35'],
    Pedreiro: ['NR-18'],
    Servente: ['NR-18'],
    Carpinteiro: ['NR-18', 'NR-35'],
    Armador: ['NR-18', 'NR-35'],
    Eletricista: ['NR-10', 'NR-18', 'NR-35'],
    Encanador: ['NR-18'],
    'Operador de máquinas': ['NR-12', 'NR-18'],
    Almoxarife: ['NR-18'],
    'Técnico de segurança': ['NR-18', 'NR-33', 'NR-35']
  },
  ccCorp: ['Escritório'],
  encargos: 0,
  vidaEPI: {
    Capacete: 730,
    Botina: 180,
    Luva: 30,
    Óculos: 180,
    'Protetor auricular': 90,
    'Cinto paraquedista': 365,
    'Máscara PFF2': 15,
    Uniforme: 180
  },
  valTrein: { 'NR-18': 24, 'NR-35': 24, 'NR-10': 24, 'NR-33': 12, 'NR-12': 24, 'NR-06': 12, 'Brigada de incêndio': 12 },
  fontes: ['Conta principal', 'Caixa'],
  mapaCC: {},
  empresa: '',
  cnpj: '',
  uf: '',
  ie: '',
  codMun: '',
  leiaute: '020',
  perfil: 'A',
  atividade: '1',
  cfopSufixo: '556',
  emailContab: '',
  suporteTel: '' // telefone/WhatsApp do suporte; vazio esconde os botões de contato
};
const cfg = () => ({ ...DEF, ...(D.config.geral || {}) });
const TREIN = ['NR-18', 'NR-35', 'NR-10', 'NR-33', 'NR-12', 'NR-06', 'Brigada de incêndio'];
const EPIS = () => Object.keys(cfg().vidaEPI);
const MODAL = ['Concorrência', 'Pregão', 'Diálogo competitivo', 'Concurso', 'Leilão', 'Dispensa', 'Inexigibilidade', 'RDC'];
const PSTAT = ['Solicitado', 'Em cotação', 'Aprovado', 'Comprado', 'Em transporte', 'Entregue na obra', 'Cancelado'];
