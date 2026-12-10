// ================= CENTRAL DE AJUDA =================
const FAQ = [
  [
    'Geral',
    'Quem fica sabendo do quê?',
    'Os avisos aparecem em Pendências e no número do menu, para quem precisa agir, e a Direção vê todos. Pedido de material do mestre avisa o Compras. Compra feita avisa o Financeiro, e a compra lançada com nota espera a autorização dele. Compra devolvida ou conta cancelada pelo Financeiro avisa o Compras. Material que chegou faltando avisa o Compras e o engenheiro. O mestre acompanha cada pedido na tela dele, inclusive os cancelados com o motivo. Ocorrência no RDO e RDO que faltou avisam o engenheiro e a Direção, e o painel mostra se cada obra já tem o RDO de hoje.',
    'diretoria engenheiro comprador financeiro mestre'
  ],
  [
    'Geral',
    'Lancei algo errado (ou de teste). Como apago?',
    'O administrador e a Direção têm o botão vermelho Apagar em pedidos, pagamentos (inclusive os da planilha), compras lançadas, itens de compra, fornecedores, funcionários, EPIs, treinamentos, ASOs, ocorrências, etapas, medições, ferramentas e obras. Sempre aparece uma mensagem de confirmação mostrando o que vai junto (por exemplo, a conta a pagar e o item de um pedido comprado); dá para desmarcar o que deve ficar. O que é apagado vai para a Lixeira, em Proteção do sistema, e pode ser restaurado. Obra só é apagada sem nada ligado a ela; senão, encerre a obra. O RDO tem exclusão própria e definitiva.',
    'diretoria'
  ],
  [
    'Funcionários / RH',
    'Onde coloco a foto da ficha de EPI assinada?',
    'Na entrega do EPI, no campo “Foto ou PDF da ficha de EPI assinada pelo funcionário”: no celular dá para tirar a foto na hora. Se a entrega já foi registrada sem a foto, abra RH › EPI e toque em “+ Foto da ficha” na linha da entrega. Com a foto enviada, a lista mostra “ver ficha assinada”.',
    'rh almoxarife diretoria'
  ],
  [
    'Financeiro',
    'Como vejo só as compras e os pagamentos de uma obra ou de um centro de custo?',
    'Todas as listas de compras e de pagamentos têm o filtro “Todos os centros de custo / obras”: Contas a pagar e a receber, A avaliar, Documentos, Relação de pagamentos, Relatórios, Gestão de compras, Compras lançadas, Compras e pagamentos, Compras (histórico e NF) e Consulta de preços. Escolha a obra (vem tudo dela) ou um centro de custo sem obra, como o escritório. A exportação respeita o filtro.',
    'financeiro diretoria comprador engenheiro'
  ],
  [
    'Compras',
    'Preciso comprar um item barato com urgência e não deu tempo de cotar. O que faço?',
    'Em Compras, toque em Compra urgente (sem cotação), ou abra o pedido e toque em Comprar sem cotação (urgente). Informe a obra e o item (se não houver pedido), o fornecedor (precisa estar cadastrado), o valor pago, o motivo da urgência e o pagamento. A compra vai direto para o Financeiro, sem limite de valor, e aparece no painel por 7 dias como compra urgente sem cotação. Quando a nota chegar, lance pelo pedido.',
    'comprador diretoria financeiro engenheiro'
  ],
  [
    'Obras',
    'Posso excluir um RDO?',
    'Só o administrador do sistema e a Direção. Abra o RDO e toque em Excluir RDO: é preciso escrever o motivo e marcar que tem certeza. A exclusão é definitiva: o RDO não vai para a lixeira e não tem como voltar atrás. Fica registrado na Auditoria quem excluiu, quando e por quê. Para corrigir um RDO, prefira Editar. Em obra encerrada o RDO fica só para consulta.',
    'diretoria engenheiro mestre'
  ],
  [
    'Compras',
    'Posso lançar compra de um fornecedor que não está cadastrado?',
    'Não. Toda compra, nota fiscal e importação de XML exige o fornecedor cadastrado em Fornecedores (pelo CNPJ). Se ele não estiver, a tela da compra mostra o quadro “Fornecedor não cadastrado” e o botão Salvar fica travado: quem é do Compras, do Financeiro ou da Direção cadastra ali mesmo, com razão social, CNPJ, telefone e o que fornece (o endereço e a inscrição estadual da nota já entram no cadastro), e depois salva a compra. Quem não pode cadastrar fornecedor precisa pedir a uma dessas pessoas. Na cotação dá para registrar preços de qualquer empresa, mas a escolhida precisa estar cadastrada.',
    'comprador almoxarife diretoria financeiro engenheiro'
  ],
  [
    'Funcionários / RH',
    'Como o sistema sabe que um pagamento foi para um funcionário?',
    'Pela chave PIX que foi paga, e não só pelo nome, porque a planilha de pagamentos muitas vezes tem só o primeiro nome. Cadastre o PIX ou o CPF na ficha da pessoa, ou clique em Ligar chaves PIX em Funcionários: o sistema olha os pagamentos que já estão no nome completo, mostra a chave PIX de cada um e, ao confirmar, guarda essas chaves. Daí em diante todo pagamento para aquela chave entra no histórico da pessoa, com qualquer nome que estiver na planilha. Na ficha, a coluna Ligado por mostra se foi pela chave PIX ou pelo nome; "só o primeiro nome" é o caso a conferir.',
    'diretoria rh financeiro'
  ],
  [
    'Funcionários / RH',
    'Como cadastro vários funcionários de uma vez?',
    'Em Funcionários, clique em Importar planilha e escolha o arquivo (.xlsx, .xls ou .csv). A planilha precisa de uma linha de títulos com NOME e ENTRADA; também entende FUNÇÃO, OBRA, FÉRIAS LIMITE, CONTRATO, CPF, NASCIMENTO, TELEFONE, SALÁRIO e PIX. Antes de gravar aparece uma prévia: confira a obra de cada pessoa e os avisos. Quem já está cadastrado não é repetido. Se precisar, baixe a planilha modelo na mesma tela.',
    'diretoria rh financeiro'
  ],
  [
    'Compras',
    'Comprei a prazo e ainda não tenho a nota fiscal. Como lanço?',
    'Em Compras, clique em Lançar compra e depois em Ainda sem nota fiscal. Coloque quem vendeu, todos os itens (um por linha, ou cole da planilha) e a forma de pagamento, à vista ou a prazo. Ao salvar, o Financeiro recebe a conta com todos os itens, autoriza, paga e anexa o comprovante. A compra fica em Pendências como “Esperando a nota fiscal”; quando a nota chegar, abra a compra e toque em Colocar a nota fiscal (com o XML, o PDF, a foto ou à mão). Só depois disso ela entra no SPED.',
    'comprador almoxarife diretoria financeiro engenheiro'
  ],
  [
    'Compras',
    'Um pagamento foi de vários materiais. Como coloco cada produto?',
    'Em Compras › Compras e pagamentos, toque em “+ Itens” no pagamento (ou abra o pagamento e toque em Itens da compra). Aparece a mesma lista da nota fiscal: um produto por linha, com quantidade e valor, ou cole da planilha. O pagamento no Financeiro não muda; os itens ficam ligados a ele. Serve também para pagamentos da planilha.',
    'comprador almoxarife diretoria financeiro engenheiro'
  ],
  [
    'Compras',
    'Um produto foi pago separado, mas veio na mesma nota de outra compra. O que faço?',
    'Abra o pagamento (ou a compra) e toque em Juntar a outra compra. Escolha a compra da mesma nota: aparecem primeiro as do mesmo fornecedor, e compras de outro CNPJ não aparecem. Os itens, os pagamentos e os anexos passam para essa compra, que fica com uma nota fiscal só. Em Compras (histórico e NF) cada item também tem o botão Juntar.',
    'comprador almoxarife diretoria financeiro engenheiro'
  ],
  [
    'Compras',
    'Como lanço uma nota fiscal com vários itens?',
    'Em Compras, clique em Lançar compra. Com o XML tudo vem preenchido. Sem arquivo, clique em Preencher a nota à mão: preencha o fornecedor e a nota (a chave de acesso já completa CNPJ, número e série) e digite os itens, um por linha, com código, descrição, NCM, CFOP, unidade, quantidade, valor e CST. Use + Adicionar item, Repetir, ou Colar itens da planilha para trazer várias linhas de uma vez. Anexe o PDF ou a foto da nota no fim.',
    'comprador almoxarife diretoria financeiro engenheiro'
  ],
  [
    'Compras',
    'O que precisa estar preenchido para gerar o SPED?',
    'Em cada nota: fornecedor com CNPJ, inscrição estadual, UF, município (código IBGE) e endereço; número, série, chave de acesso (NF-e), datas de emissão e de entrada; e, em cada item, descrição, NCM, CFOP, unidade, quantidade, valor e CST. Na empresa (Configurações): razão social, CNPJ, inscrição estadual, endereço, código IBGE e os dados do contador. O que faltar aparece em Pendências e na aba SPED, com o botão Corrigir.',
    'comprador almoxarife diretoria financeiro'
  ],
  [
    'Compras',
    'Compras pode aprovar a própria cotação?',
    'Sim. Compras aprova a cotação de qualquer valor e finaliza a compra lançando a nota fiscal no pedido. Quando passa da alçada definida em Configurações, a Direção recebe um aviso por 7 dias.',
    'comprador diretoria'
  ],
  [
    'Acesso',
    'Como acho rápido uma obra, um pagamento ou um fornecedor?',
    'Clique em Buscar, no alto da tela, ou aperte Ctrl+K. Digite um nome, uma descrição, CPF, CNPJ, número da nota ou um valor (por exemplo 1.500,00). Clique no resultado para abrir o item. A busca mostra só o que o seu perfil pode ver.',
    'diretoria financeiro rh comprador almoxarife engenheiro'
  ],
  [
    'Acesso',
    'Como eu entro no sistema?',
    'Cada pessoa entra com a própria conta, pelo link do ObraGest que a empresa compartilhou. No primeiro acesso, o pedido fica aguardando até o administrador definir o seu perfil.',
    '*'
  ],
  [
    'Acesso',
    'Por que não vejo algumas abas?',
    'As abas dependem do seu perfil (RH, Financeiro, Compras, Almoxarifado, Engenheiro, Direção ou Mestre de obras). Uma pessoa pode ter mais de um perfil e as permissões se somam. Se precisar de outro acesso, peça à Direção.',
    '*'
  ],
  [
    'Acesso',
    'Como dou acesso a um novo funcionário?',
    'Em Usuários e senhas, clique em Novo login, digite o nome e o usuário e marque os perfis. Para engenheiro e mestre de obras, marque também as obras em que a pessoa trabalha. O sistema mostra uma senha provisória uma única vez; passe para a pessoa de forma reservada. No primeiro acesso, ela cria a própria senha.',
    'diretoria'
  ],
  [
    'Acesso',
    'Alguém saiu da empresa. O que faço?',
    'Em Usuários e senhas, clique em Editar no login da pessoa e bloqueie o acesso no mesmo dia. Tudo o que ela fez continua registrado na Auditoria.',
    'diretoria rh'
  ],
  [
    'Mestre de obras',
    'Como peço material para a obra?',
    'Abra Pedido de material, escolha a obra e informe o item, a quantidade e para quando precisa. Compras recebe na hora e você acompanha o andamento. Quando o material chegar, toque em “Chegou na obra”.',
    'mestre engenheiro'
  ],
  [
    'Mestre de obras',
    'Como peço ferramentas?',
    'Abra Pedido de ferramentas. O almoxarifado vê se tem a ferramenta no depósito ou em outra obra e manda; se não tiver, o pedido segue para Compras.',
    'mestre engenheiro almoxarife'
  ],
  [
    'Mestre de obras',
    'Como preencho o diário de obra (RDO)?',
    'Abra Diário de obra (RDO) e registre o dia: clima, equipe, atividades, ocorrências e fotos. Dá para gerar o texto do RDO pronto para enviar.',
    'mestre engenheiro'
  ],
  [
    'Financeiro',
    'Como lanço uma conta parcelada?',
    'Em Financeiro, clique em Nova conta, informe o valor e escolha o parcelamento. Ajuste a data e o valor de cada parcela, se precisar. Anexe o boleto e a nota fiscal.',
    'financeiro diretoria'
  ],
  [
    'Financeiro',
    'Paguei só uma parte. Como registro?',
    'Abra a conta e clique em Registrar pagamento. Informe o valor pago agora, os juros ou multa e o desconto, se houver. O restante continua em aberto ou pode ser renegociado.',
    'financeiro'
  ],
  [
    'Financeiro',
    'Como renegocio uma conta?',
    'Abra a conta e clique em Renegociar. Informe o novo saldo, o número de parcelas, o intervalo entre elas e a primeira data. O histórico da negociação fica guardado.',
    'financeiro'
  ],
  [
    'Financeiro',
    'Por que um pagamento pede liberação?',
    'Contas acima da alçada definida em Configurações só podem ser pagas depois que a Direção libera. Pela regra de segurança, quem lançou a conta não libera o próprio pagamento quando há outra pessoa na Direção.',
    'financeiro diretoria'
  ],
  [
    'Financeiro',
    'O que são os vencidos “a avaliar”?',
    'Contas vencidas há mais de 90 dias saem das pendências e ficam guardadas na área “A avaliar”, para revisão sem atrapalhar os avisos do dia a dia.',
    'financeiro diretoria'
  ],
  [
    'Financeiro',
    'Onde vejo a relação de pagamentos da planilha?',
    'Em Financeiro, aba Relação de pagamentos, no mesmo formato da planilha: mês a mês e dia a dia.',
    'financeiro diretoria'
  ],
  [
    'Financeiro',
    'Apareceu o aviso “dados bancários alterados”. E agora?',
    'Ligue para o fornecedor no telefone que já estava no cadastro (não no número que veio no e-mail, no WhatsApp ou no boleto novo) e confirme os dados. Depois, na ficha do fornecedor, clique em “Confirmei por telefone”. A confirmação deve ser feita por outra pessoa, não por quem alterou os dados.',
    'financeiro diretoria comprador'
  ],
  [
    'Compras',
    'Como registro uma compra com nota fiscal?',
    'Em Compras, clique em Lançar compra e envie o XML (melhor opção: vem tudo, com os itens), o PDF ou a foto da nota. A leitura é feita no próprio navegador, sem enviar a nota para ninguém: do PDF saem fornecedor, chave, itens e valores; da foto, a chave de acesso pelo código de barras e o que der para ler do texto. Confira e complete o que faltar. Complete o centro de custo, quem pediu e a forma de pagamento. Se for a prazo, a compra vai na hora para o Financeiro autorizar.',
    'comprador engenheiro almoxarife diretoria'
  ],
  [
    'Compras',
    'A nota tem vários materiais. Preciso lançar item por item?',
    'Não. A nota inteira entra de uma vez, com todos os itens, ligada ao fornecedor.',
    'comprador'
  ],
  [
    'Fornecedores',
    'Como cadastro um fornecedor?',
    'Em Fornecedores, clique em Novo fornecedor e preencha CNPJ, razão social, endereço com código IBGE, inscrição estadual, centro comercial, onde atende, formas de pagamento e se fatura para a empresa. Ao lançar uma nota em XML de um fornecedor novo, o cadastro é criado sozinho.',
    'comprador financeiro'
  ],
  [
    'Fornecedores',
    'Como funciona a documentação a cada 3 meses?',
    'Na aba Documentação de Fornecedores, o sistema avisa a cada 90 dias. Use “Pedir documentos” para gerar a mensagem para o fornecedor e “Atualizar” para anexar as certidões com a validade.',
    'comprador financeiro'
  ],
  [
    'Compras',
    'Como gero o SPED?',
    'Em Compras, aba SPED Fiscal, escolha o mês, resolva as pendências que o sistema apontar e gere o arquivo. Ele é um rascunho para o contador conferir antes de transmitir.',
    'comprador financeiro'
  ],
  [
    'Obras',
    'Como encerro uma obra?',
    'Abra a obra e clique em Encerrar obra. Ela fica só para consulta, sem pedidos nem lançamentos novos. A Direção pode reabrir se precisar.',
    'diretoria engenheiro'
  ],
  [
    'Obras',
    'Onde guardo editais, projetos e documentos da obra?',
    'No Arquivo de obras. Envie com o tipo, a versão e a validade; tudo fica fácil de achar por obra.',
    '*'
  ],
  [
    'Funcionários',
    'Como admito um funcionário?',
    'Em Funcionários, clique em Admitir e preencha os dados pessoais, a função, a obra e o salário. O checklist de admissão (exame, contrato, EPI e integração) aparece nas pendências até ser concluído.',
    'rh diretoria'
  ],
  [
    'Funcionários',
    'Como registro férias ou desligamento?',
    'Abra o funcionário e use Férias ou Desligar. O valor vai para o Financeiro como conta a pagar.',
    'rh'
  ],
  [
    'Almoxarifado',
    'Como controlo as ferramentas?',
    'No Almoxarifado, cada ferramenta tem código e etiqueta com QR. Registre empréstimo, devolução, transferência entre obras e manutenção.',
    'almoxarife'
  ],
  [
    'Segurança',
    'A tela bloqueou sozinha. Por quê?',
    'Depois de alguns minutos sem uso, o ObraGest bloqueia a tela para ninguém ver os dados no seu computador. Se você criou um PIN, digite-o para voltar; se não, clique em Continuar.',
    '*'
  ],
  [
    'Segurança',
    'Como crio um PIN de bloqueio?',
    'Aqui em Ajuda, aba Minha segurança, clique em Criar PIN. É recomendado em computadores compartilhados, no escritório ou no canteiro.',
    '*'
  ],
  [
    'Segurança',
    'Apaguei algo sem querer. Dá para recuperar?',
    'Sim. Tudo o que é excluído vai para a Lixeira (Proteção do sistema › Lixeira) e a Direção pode restaurar.',
    '*'
  ],
  [
    'Geral',
    'Como exporto dados para o Excel?',
    'Use os botões Exportar das telas. Planilhas com dados de funcionários têm dados pessoais: guarde em local seguro e apague quando não precisar mais.',
    '*'
  ],
  ['Geral', 'O sistema funciona no celular?', 'Sim, pelo navegador do celular. O Modo canteiro foi feito para usar na obra.', '*']
];
const ajudaMsg = (extra = '') =>
  `Olá! Preciso de ajuda com o ObraGest.${me.name ? ' Sou ' + me.name : ''}${ROLES().length ? ' (' + rolesLabel() + ')' : ''}.${extra ? '\n' + extra : ''}`;
function ajudaContatoHTML() {
  if (!SUP.tel)
    return `<div class="ajh"><div><h2>Central de ajuda</h2><p>Dúvidas sobre o ObraGest? Procure as respostas abaixo ou abra um chamado. ${can('config') ? 'Para mostrar aqui o telefone do suporte, preencha o campo em Configurações.' : 'Se precisar, fale com a Direção ou com o administrador do sistema.'}</p></div></div>`;
  return `<div class="ajh"><div><h2>Central de ajuda</h2><p>Dúvidas sobre o ObraGest? Ligue ou mande mensagem para o suporte.</p><a class="tel" href="tel:${SUP.tel}">${SUP.fmt}</a></div>
  <div class="row"><a class="btn lig" href="tel:${SUP.tel}">Ligar</a><a class="btn wa" href="${esc(waLink(ajudaMsg()))}" target="_blank" rel="noopener">WhatsApp</a><button class="btn s" data-act="ajCopiar">Copiar número</button></div></div>`;
}
A.ajCopiar = async () => {
  if (!SUP.tel) return;
  try {
    await navigator.clipboard.writeText(SUP.fmt);
    toast('Número copiado: ' + SUP.fmt);
  } catch (e) {
    toast(SUP.fmt);
  }
};
const MODS_AJ = [
  'Acesso e perfis',
  'Pedido de material',
  'Pedido de ferramentas',
  'Diário de obra (RDO)',
  'Obras',
  'Financeiro',
  'Compras',
  'Fornecedores',
  'Funcionários / RH',
  'Almoxarifado',
  'Segurança',
  'Outro'
];
A.ajChamado = () =>
  openForm({
    title: 'Abrir chamado de ajuda',
    sub: 'Descreva a dúvida ou o problema. O chamado fica registrado e você pode mandar pelo WhatsApp do suporte.',
    fields: [
      ['assunto', 'Assunto', 'text', 0, '*w'],
      ['modulo', 'Onde está a dúvida', 'sel', MODS_AJ],
      ['prioridade', 'Prioridade', 'sel', ['Normal', 'Urgente — está me impedindo de trabalhar']],
      ['descricao', 'Descreva o que aconteceu', 'area', 0, '*'],
      ['print', 'Print da tela (opcional)', 'anexo']
    ],
    obj: { modulo: 'Outro', prioridade: 'Normal' },
    ok: 'Registrar chamado',
    onSave: async r => {
      const dia = today().replace(/-/g, ''),
        n = all('chamados').filter(c => String(c.protocolo || '').includes(dia)).length + 1;
      r.protocolo = `AJ-${dia}-${String(n).padStart(3, '0')}`;
      r.status = 'Aberto';
      r.uid = me.id;
      r.data = today();
      const c = await put('chamados', r, 'Abriu chamado de ajuda');
      setTimeout(() => ajudaEnviado(c), 50);
    },
    done: 'Chamado registrado'
  });
function ajudaEnviado(c) {
  const txt = ajudaMsg(
    `Chamado ${c.protocolo} — ${c.assunto}${c.prioridade && c.prioridade !== 'Normal' ? ' (URGENTE)' : ''}\nOnde: ${c.modulo}\n${String(c.descricao || '').slice(0, 600)}`
  );
  modal(
    `<h3>Chamado ${esc(c.protocolo)} registrado</h3>${SUP.tel ? `<p>Para ser atendido mais rápido, mande o chamado para o suporte pelo WhatsApp ou ligue para <b>${SUP.fmt}</b>.</p>` : '<p>O chamado fica registrado na lista de chamados.</p>'}<div class="acts"><button class="btn s" data-act="close">Fechar</button>${SUP.tel ? `<a class="btn s" href="tel:${SUP.tel}">Ligar</a><a class="btn" href="${esc(waLink(txt))}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>` : ''}</div>`
  );
}
A.chStatus = d => {
  const c = get('chamados', d.id);
  if (!c) return;
  openForm({
    title: 'Chamado ' + c.protocolo,
    sub: c.assunto,
    fields: [
      ['status', 'Situação', 'sel', ['Aberto', 'Em atendimento', 'Resolvido']],
      ['resposta', 'Resposta / solução', 'area']
    ],
    obj: c,
    onSave: r => {
      if (r.status === 'Resolvido' && !r.resolvidoEm) r.resolvidoEm = today();
      return put('chamados', r, 'Atualizou chamado de ajuda');
    }
  });
};
A.chVer = d => {
  const c = get('chamados', d.id);
  if (!c) return;
  // cada pessoa vê só os próprios chamados; quem cuida da segurança ou administra vê todos
  if (!(can('v:seg') || ACC.admin || c.uid === me.id)) return toast('Seu acesso não permite esta ação');
  modal(
    `<h3>Chamado ${esc(c.protocolo)}</h3><p>${pill(c.status, c.status === 'Resolvido' ? 'g' : c.status === 'Aberto' ? 'y' : '')} ${c.prioridade && c.prioridade !== 'Normal' ? pill('Urgente', 'r') : ''}</p>${tbl(
      [
        ['', r => esc(r[0])],
        ['', r => r[1]]
      ],
      [
        ['Assunto', esc(c.assunto)],
        ['Onde', esc(c.modulo || '—')],
        ['Aberto por', esc(quem(c.uid)) + ' · ' + fd(c.data)],
        ['Descrição', esc(c.descricao || '').replace(/\n/g, '<br>')],
        ['Print', anexo(c.print) || '—'],
        ['Resposta', esc(c.resposta || '—').replace(/\n/g, '<br>')]
      ]
    )}<div class="acts"><button class="btn s" data-act="close">Fechar</button>${can('v:seg') || ACC.admin ? `<button class="btn s" data-act="chStatus" data-id="${esc(c.id)}">Atualizar situação</button>` : ''}${SUP.tel ? `<a class="btn" href="${esc(waLink(ajudaMsg('Sobre o chamado ' + c.protocolo + ' — ' + c.assunto)))}" target="_blank" rel="noopener">WhatsApp do suporte</a>` : ''}</div>`
  );
};
VIEWS.ajuda = () => {
  const adm = can('v:seg') || ACC.admin,
    T = tabs('ajuda', [
      ['inicio', 'Dúvidas frequentes'],
      ['chamados', adm ? 'Chamados' : 'Meus chamados'],
      ['seg', 'Minha segurança']
    ]),
    R = ROLES();
  let b = '';
  if (T.cur === 'inicio') {
    const q = normTxt(UI.q.ajuda || ''),
      rel = f => f[3] === '*' || f[3].split(' ').some(r => R.includes(r));
    const L = FAQ.filter(f => !q || normTxt(f.join(' ')).includes(q)).sort(by(f => (rel(f) ? 0 : 1)));
    b = `<div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))"><div class="card faq"><h2>Dúvidas frequentes</h2><input type="search" id="qAj" data-q="ajuda" placeholder="Procure: parcelar, PIN, nota fiscal, RDO…" value="${esc(UI.q.ajuda || '')}" style="margin:6px 0 8px">
      ${L.length ? L.map((f, i) => `<details${q && i < 2 ? ' open' : ''}><summary>${esc(f[1])}<span class="mod">${esc(f[0])}</span></summary><div class="ans"><p>${esc(f[2])}</p></div></details>`).join('') : `<p class="mut">Nada encontrado para “${esc(UI.q.ajuda)}”. Abra um chamado${SUP.tel ? ' ou ligue para ' + SUP.fmt : ''}.</p>`}</div>
      <div><div class="card" style="margin-bottom:16px"><h2>Não achou a resposta?</h2><p class="sm">Registre um chamado com a descrição do problema (e um print, se puder). Ele recebe um número de protocolo e pode ser enviado direto pelo WhatsApp do suporte.</p><button class="btn" data-act="ajChamado">Abrir chamado</button></div>
      <div class="card"><h2>O que o seu perfil faz</h2>${R.length ? R.map(r => `<p style="margin:0 0 10px"><b>${esc(PERFIS[r])}</b><br><span class="sm">${esc(ROLE_DESC[r] || '')}</span></p>`).join('') : '<p class="sm mut">Seu perfil ainda não foi definido.</p>'}</div></div></div>`;
  } else if (T.cur === 'chamados') {
    const L = all('chamados')
      .filter(c => adm || c.uid === me.id)
      .sort(by(c => (c.status === 'Resolvido' ? '1' : '0') + (c.data || ''), -1));
    b =
      `<div class="row mb12"><button class="btn" data-act="ajChamado">Abrir chamado</button></div>` +
      tbl(
        [
          [
            'Protocolo',
            c =>
              `<a href="#" data-act="chVer" data-id="${esc(c.id)}"><b>${esc(c.protocolo)}</b></a><br><span class="sm mut">${fd(c.data)}</span>`
          ],
          ['Assunto', c => esc(c.assunto) + '<br><span class="sm mut">' + esc(c.modulo || '') + '</span>'],
          ...(adm ? [['Aberto por', c => esc(quem(c.uid))]] : []),
          [
            'Situação',
            c =>
              pill(c.status, c.status === 'Resolvido' ? 'g' : c.status === 'Aberto' ? 'y' : '') +
              (c.prioridade && c.prioridade !== 'Normal' ? ' ' + pill('Urgente', 'r') : '')
          ],
          ['', c => (adm ? `<button class="btn s sm" data-act="chStatus" data-id="${esc(c.id)}">Atualizar</button>` : '')]
        ],
        L,
        'Nenhum chamado registrado.'
      );
  } else if (me.conta) {
    const c = D.contas[me.conta] || {},
      m = +cfg().bloqueioMin;
    b = `<div class="grid2"><div class="card"><h2>Sua senha</h2><p class="sm">Você entra como <b>${esc(c.nome || me.conta)}</b> (usuário <b>${esc(me.conta)}</b>).${c.senhaEm ? ' Senha trocada em ' + fd(c.senhaEm.slice(0, 10)) + '.' : ''} ${m > 0 ? `Depois de <b>${m} minutos</b> sem uso, a tela bloqueia e pede a sua senha.` : ''}</p><div class="row"><button class="btn" data-act="trocarSenha">Trocar senha</button><button class="btn s" data-act="segLockNow">Bloquear agora</button><button class="btn s" data-act="sair">Sair</button></div></div>
      <div class="card"><h2>Dicas rápidas</h2><ol style="margin:0;padding-left:20px;line-height:1.6"><li>Não conte sua senha a ninguém, nem a colegas.</li><li>Em computador ou celular de outra pessoa, clique em Sair ao terminar.</li><li>Troca de banco ou PIX de fornecedor: confirme sempre por telefone, no número já cadastrado.</li><li>Esqueceu a senha? A Direção redefine em Logins e senhas.</li>${SUP.tel ? `<li>Dúvidas: <a href="tel:${SUP.tel}">${SUP.fmt}</a>.</li>` : ''}</ol></div></div>`;
  } else {
    const tem = SEG.pin && SEG.pin.hash,
      m = +cfg().bloqueioMin;
    b = `<div class="grid2"><div class="card"><h2>PIN de bloqueio</h2><p class="sm">${m > 0 ? `Depois de <b>${m} minutos</b> sem uso, o ObraGest bloqueia a tela.` : 'O bloqueio automático está desligado pela Direção.'} Com um PIN, só você destrava. Ele fica guardado só para você, cifrado — nem a Direção vê.</p><p>${tem ? pill('PIN criado', 'g') : pill('Sem PIN', 'y')}</p><div class="row"><button class="btn" data-act="segPin">${tem ? 'Trocar PIN' : 'Criar PIN'}</button>${tem ? '<button class="btn d" data-act="segPinDel">Remover PIN</button>' : ''}<button class="btn s" data-act="segLockNow">Bloquear agora</button></div></div>
      <div class="card"><h2>Dicas rápidas</h2><ol style="margin:0;padding-left:20px;line-height:1.6"><li>Não empreste sua conta nem deixe o sistema aberto em computador de outra pessoa.</li><li>Troca de banco ou PIX de fornecedor: confirme sempre por telefone, no número já cadastrado.</li><li>Desconfie de pedidos urgentes de pagamento por mensagem.</li><li>Não mande dados de funcionários em grupos de WhatsApp.</li><li>${SUP.tel ? `Na dúvida, ligue para o suporte: <a href="tel:${SUP.tel}">${SUP.fmt}</a>.` : 'Na dúvida, fale com a Direção antes de agir.'}</li></ol></div></div>`;
  }
  return head('Ajuda', 'Dúvidas, chamados e contato com o suporte') + ajudaContatoHTML() + T.html + b;
};
segInit();
