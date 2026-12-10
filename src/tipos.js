// Tipos dos dados do ObraGest (documentação em JSDoc; este arquivo NÃO entra no index.html).
// Cada coleção do banco é um conjunto de documentos { id, ... }. Campos comuns gravados por put():
//   upd (data ISO da última alteração), updBy (quem alterou), criado (data ISO), criadoPor (quem criou).
// Identidades: id da conta do Claude, ou 'c_<usuario>' quando o login com usuário e senha está ativo.

/** @typedef {'diretoria'|'engenheiro'|'mestre'|'rh'|'financeiro'|'comprador'|'almoxarife'} Perfil */
/** @typedef {{id:string, nome:string}} Anexo  Arquivo enviado (servido em /_blob/<id>) */

/**
 * obras — a obra é o centro de custo de tudo.
 * @typedef {Object} Obra
 * @property {string} id
 * @property {string} nome
 * @property {string} cc            Centro de custo exibido
 * @property {string} [orgao]       Contratante
 * @property {string} [modalidade]
 * @property {string} [processo]
 * @property {number} [valor]       Valor contratado (R$)
 * @property {string} [inicio]      AAAA-MM-DD
 * @property {string} [fim]         AAAA-MM-DD
 * @property {'Em andamento'|'Paralisada'|'Concluída'|'Encerrada'} status  Encerrada = só consulta
 * @property {boolean} [importada]  Criada a partir da planilha de pagamentos
 */

/**
 * lancamentos — contas a pagar e a receber.
 * @typedef {Object} Lancamento
 * @property {string} id
 * @property {'pagar'|'receber'} tipo
 * @property {string} descricao     Tipo do gasto (SALÁRIO, CIMENTO, RESTAURANTE…)
 * @property {string} [fornecedor]  Destinatário ou contratante
 * @property {string} [cnpj]
 * @property {number} valor
 * @property {number} [valorPago]   Principal já quitado
 * @property {string} venc          AAAA-MM-DD
 * @property {string} [dataPag]
 * @property {string} [obraId]      Vazio = corporativo
 * @property {string} [cc]
 * @property {'material'|'pessoal'|'outras'|'socios'|''} [categoria]  Vazio = automática (catL)
 * @property {string} [notaId]      Compra com nota que gerou a conta
 * @property {string} [pedidoId]
 * @property {'pendente'|'ok'|'recusada'} [autFin]  Compra a prazo aguardando o Financeiro
 * @property {string} [aprovadoPor] Liberação acima da alçada
 * @property {boolean} [cancelado]
 * @property {Anexo} [boleto]
 * @property {Anexo} [nfArq]
 * @property {Pagamento[]} [pagamentos]
 * @property {{tipo:string,id:string,nome:string,data:string,por:string}[]} [docs]
 * @property {number} [parcela]  @property {number} [parcelas]  @property {string} [grupo]
 * @property {string} [dadosBanc]
 * @property {'planilha'|'manual'|'nota'|'pedido'|string} [origem]
 * @property {boolean} [semCotacao]  Compra urgente sem cotação (aparece 7 dias no painel)
 */
/**
 * @typedef {Object} Pagamento  Um pagamento (parcial ou total) dentro de um lançamento
 * @property {string} data
 * @property {number} principal
 * @property {number} [juros]
 * @property {number} [desconto]
 * @property {number} valorFinal
 * @property {string} [forma]
 * @property {string} [fonte]
 * @property {Anexo} [comprovante]
 * @property {string} por
 */

/**
 * histpag — relação de pagamentos importada da planilha, compacta: um documento por mês.
 * Cada linha: [hash, data, destinatário, descrição, cc original, valor, forma, fonte, dados bancários, aba].
 * LANC() transforma cada linha num Lancamento pago com id 'h-<mês>-<índice>' e hist:1.
 * @typedef {{id:string, rows:Array<[string,string,string,string,string,number,string,string,string,string]>}} HistPag
 */
/**
 * pagdocs — anexos e categoria das linhas de histpag. id = 'hp-<hash da linha>'.
 * @typedef {{id:string, lancId:string, hh:string, docs:Array, nf?:string, categoria?:string}} PagDocs
 */

/**
 * notas — compra com nota fiscal (XML, PDF ou foto). Gera lançamentos com notaId.
 * @typedef {Object} Nota
 * @property {string} id  @property {string} fornecedor  @property {string} [cnpj]
 * @property {string} [nf]  @property {string} [serie]  @property {string} [chave]
 * @property {string} data  @property {number} total
 * @property {{descricao:string,qtd:number,unid:string,vUnit:number,total:number}[]} itens
 * @property {string} [obraId]  @property {Anexo} [arquivo]  @property {Anexo} [boleto]
 * @property {string[]} [lancIds]    Pagamentos gerados por esta compra  @property {string[]} [compraIds]  Itens em `compras`
 * @property {boolean} [semNota]     Compra lançada antes da nota (status "Aguardando nota fiscal")
 * @property {1} [ligada]            Itens lançados a partir de um pagamento que já existia
 * @property {boolean} [juntada]     Recebeu itens de outra compra (Juntar)
 */

/**
 * fornecedores
 * @typedef {Object} Fornecedor
 * @property {string} id  @property {string} nome  @property {string} [fantasia]  @property {string} [cnpj]
 * @property {string} [ie]  @property {string} [codMun]  IBGE, 7 dígitos (SPED)
 * @property {string[]} [segmentos]  Centro comercial
 * @property {string[]} [formas]     Formas de pagamento aceitas
 * @property {string} [aliases]     Nomes antigos, separados por vírgula (fornDe procura neles)
 * @property {'Sim'|'Não'|'Em análise'} [fatura]
 * @property {string} [banco]  @property {boolean} [bancoPend]  Dados bancários alterados, falta confirmar por telefone
 * @property {Object<string,{validade?:string,arquivo?:Anexo,ok?:boolean}>} [docs]
 * @property {'Ativo'|'Inativo'|'Bloqueado'} [status]
 */

/**
 * contas — login com usuário e senha (id = usuário em minúsculas).
 * @typedef {Object} Conta
 * @property {string} id  @property {string} nome  @property {Perfil[]} perfis  @property {string[]} obras
 * @property {boolean} [todasObras]  Trabalha no escritório: vê todas as obras
 * @property {boolean} ativo  @property {string} salt  @property {string} hash  PBKDF2-SHA256
 * @property {number} iter  @property {boolean} trocar  Obriga a criar senha no próximo acesso
 * @property {number} senhaVer  Muda a cada troca: derruba sessões antigas
 * @property {boolean} [senhaFraca]  @property {number} [tentativas]  @property {number} [bloqueadoAte]
 * @property {string} [ultimoAcesso]  @property {string} [senhaEm]  @property {string} [criadoPorNome]
 * @property {Object<string,{criado:number}>} [sessoes]  Sessões abertas: chave = SHA-256 do token guardado no aparelho
 *   (o token em si nunca é gravado no banco). Senha trocada ou redefinida limpa todas.
 */

/**
 * usuarios — perfis por conta do Claude (modelo anterior ao login com senha; id = id do Claude).
 * @typedef {{id:string, uid:string, perfis:Perfil[], obras:string[], ativo:boolean, funcId?:string}} Usuario
 */

/**
 * Demais coleções (todas com id):
 * - config        { geral: configurações (alçada, prazos de aviso, mapaCC, ultimoBackup, bloqueioMin, suporteTel…) }
 * - acessos       último acesso por conta do Claude
 * - pedidos       requisições de compra (item, qtd, unid, obraId, status, cotacoes, total, lancId,
 *                 semCotacao e motivoUrgencia na compra urgente, motivoCanc no cancelamento, acimaAlcada)
 * - pedferr       pedidos de ferramenta das obras
 * - compras       itens comprados (histórico e NF, base do SPED)
 * - sped          arquivos SPED gerados por competência
 * - etapas        cronograma da obra (peso, avanço, orçado)
 * - orcamentos    planilha orçamentária (um documento por obra, itens e versões)
 * - diario        RDO (clima, equipe, atividades, fotos com legenda)
 * - medicoes      medições da obra
 * - documentos    arquivo de obras (editais, projetos, licenças), com versões
 * - funcionarios  cadastro de pessoal (cpf, função, obra, salário, status)
 * - rhmovs        movimentações de pessoal  · ferias
 * - epis · treinamentos · asos · ocorrencias   segurança do trabalho
 * - ativos        ferramentas e máquinas (código PAT, local, status)
 * - movs          movimentações de ativos  · manut  manutenções
 * - auditoria     quem fez o quê e quando (ts, uid, perfil, acao, col, ref)
 * - lixeira       cópia de tudo o que foi excluído (col, docId, dados), para restaurar
 * - chamados      chamados de ajuda (protocolo, assunto, status)
 * Dados privados por pessoa: data/users/<id do Claude>/seguranca (PIN de bloqueio).
 */
export {};
