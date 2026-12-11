# ObraGest — guia para o Claude Code

Sistema de gestão para construtora de obras públicas (obras, financeiro, compras, fornecedores, RH, almoxarifado, mestre de obras, segurança e ajuda). Interface toda em **português do Brasil**.

## Arquitetura

- **O código-fonte fica em `src/`; o `index.html` é gerado.** Nunca edite o `index.html` à mão: mude `src/` e rode `node build.mjs` (só Node.js, sem dependências).
  - `src/pagina.html` — o esqueleto da página (cabeçalho, menu, áreas da tela), com marcadores `@@css arquivo@@` e `@@js@@`.
  - `src/css/` — estilos: `cabecalho.css`, `base.css`, `componentes.css`, `responsivo.css` e `complementos.css` (painel, segurança, login, menu e categorias).
  - `src/js/` — 49 módulos, juntados na ordem de `src/modulos.txt` dentro de um único bloco `{ ... }`. **Todos dividem o mesmo escopo**: uma função ou constante de um módulo é vista pelos outros. A ordem importa só para código que roda na hora de carregar (por exemplo `const` usada no carregamento).
  - `src/tipos.js` — documentação dos tipos de dados (JSDoc); não entra no `index.html`.
- Cada função tem **uma versão só**: não reescreva uma função por cima de outra (`const _x=f; f=...`). Para acrescentar comportamento, mude a função original ou chame uma função auxiliar de dentro dela.
- Para achar onde algo está: `grep -n "nomeDaFuncao" src/js/*.js`.
- **Formatação:** os módulos seguem o Prettier com `.prettierrc.json` (linhas de até 140 caracteres, aspas simples). Depois de editar, rode `prettier --write "src/js/*.js"` e `node build.mjs`. O HTML dentro dos textos entre crases não é reformatado.
- **Estilos:** prefira classes no CSS a `style="..."` no JavaScript. Espaçamentos comuns já têm classe em `complementos.css` (`mb12`, `mt10`, `mt12`, `mt14`, `mt16`, `wauto`, títulos `h16` e `h19`).
- **Datas:** use sempre `addD`, `addM` e `diff` (`01-utilidades.js`). `addM` não pula mês: 31/01 + 1 mês = 28/02.
- Bibliotecas externas são carregadas sob demanda com `lib(URL)` a partir do `cdnjs.cloudflare.com` (XLSX, pdf.js, QR code) e do `cdn.jsdelivr.net` (ZXing para código de barras, Tesseract para ler texto de foto). Todas rodam no navegador.
- **Nenhum arquivo importado é enviado ao Claude.** A nota fiscal é lida no próprio navegador (`31e-leitura-nota.js`): XML por `parseNFe`; PDF pelo texto do pdf.js, todas as páginas (`lerDanfeTexto`: colunas separadas por tabulação e linhas por quebra; itens em tabela ancorados em NCM + CST + CFOP + unidade, com `valoresItem` achando o total que fecha com quantidade × unitário, mesmo com coluna de desconto no meio; itens rotulados `NCM:`/`CST:`/`CFOP:`; `codDesc` separa código e descrição e tira "Lote:… Val:…"; o total só vale se fechar com os itens, senão vai em `vNFLido` como aviso). Exemplos inventados dos layouts em `testes/danfe-*.txt`; nunca coloque nota real nos testes; foto ou PDF escaneado pelo código de barras/QR Code da chave de acesso (`codigoDaImagem`: `BarcodeDetector` do navegador ou ZXing) e pelo texto lido com Tesseract (`textoDaImagem`). O que não for lido fica para a pessoa completar; o total só é conferido quando os itens foram lidos. Planilhas (funcionários, pagamentos) são lidas pelo SheetJS, também no navegador. Não volte a usar `claude.use('sample')`.
- O arquivo roda como **artifact do Claude** (claude.ai). Os recursos da plataforma vêm de `window.claude.use(nome)`:
  - `db` — banco compartilhado em tempo real (coleções e documentos JSON);
  - `user` — quem está usando (`me()`, `profiles()`, `search()`), com `isOwner` e `canEdit`;
  - `assets` — envio de arquivos (`upload`), servidos em `/_blob/<id>`;
  - `downloads` — salvar arquivos (`save({filename,data})`);
  - Se `window.claude` não existir (arquivo aberto fora do Claude), roda em **modo local** com `localStorage`.
- Regras do banco declaradas no artifact: `usuarios` e `acessos` só o administrador escreve; `acessos/{self}` cada pessoa escreve o seu. O resto segue o padrão da plataforma (quem tem nível Contributor ou acima escreve). `data/users/<id>/` é privado de cada pessoa (usado para o PIN de bloqueio).

## Dados

- Todas as coleções estão em `COLS` (`src/js/02-dados.js`); os tipos estão em `src/tipos.js`. Cada coleção é assinada uma vez com `onSnapshot` em `boot()` e fica em memória em `D[colecao][id]`.
- Leitura: `all(c)`, `get(c,id)`. Escrita: **sempre** `put(c,obj,acao,quiet)` e `del(c,id)` — elas gravam no banco, registram na `auditoria` e (no `del`) guardam uma cópia na `lixeira`.
- `put` bloqueia novos registros em obra encerrada.
- `LANC()` junta `lancamentos` com as linhas compactas de `histpag` (relação de pagamentos importada da planilha).
- Configurações ficam em `D.config.geral`; use `cfg()` (mescla com `DEF`).

## Login com usuário e senha

- Coleção `contas` (um documento por usuário, id = usuário em minúsculas): `nome`, `perfis`, `obras`, `ativo`, `salt`, `hash` (PBKDF2-SHA256, 150.000 iterações), `trocar`, `senhaVer`, `tentativas`, `bloqueadoAte`, `ultimoAcesso`.
- Quando existe pelo menos uma conta ativa, o sistema exige login (`loginGate()`).
- **Sessão:** ao entrar, `sessaoSalvar` cria um token aleatório de 32 bytes que fica só no aparelho (`og.sess.tk`); a conta guarda apenas o SHA-256 dele em `sessoes` (no máximo 10, válidas por 30 dias). `sessao()` só aceita o token registrado; expira com 12 h sem uso, quando a senha muda (`senhaVer`) ou quando a pessoa sai (`sessaoEncerrar`). Trocar ou redefinir a senha limpa todas as sessões.
- **Não existe senha padrão.** Login novo e senha redefinida recebem uma senha provisória aleatória (`senhaProvisoria()`, 12 caracteres), mostrada uma única vez para quem criou (`senhaMostrar`) e nunca gravada; com `trocar:true` o sistema obriga a criar uma senha própria. 5 erros travam o usuário por 10 min.
- Nunca coloque senha, usuário de produção ou atalho de acesso no código. A cópia de segurança (`A.backup`) sai sem `hash`, `salt` e `sessoes`.
- O contato do suporte é configurado em Configurações (`cfg().suporteTel`); vazio, as telas não mostram contato. Use `SUP.tel`, `SUP.fmt`, `supTxt()` e `supLinha()`.
- Com login ativo, `me.id` vira `c_<usuario>` e os perfis vêm da conta (wrapper de `calcAcesso`). A Direção administra em **Usuários e senhas** (`VIEWS.contas`); a segunda aba, **Acessos pela conta Claude** (`VIEWS.admin`), fica fora do menu (`h:1` no `NAV`) e é aberta pela aba.

## Busca geral

- `src/js/37b-busca-geral.js`: botão **Buscar** no topo, Ctrl+K ou a tecla `/`. `buscaGeral(q)` procura em obras, pagamentos, fornecedores, funcionários, pedidos, notas, documentos e ferramentas, sempre com as mesmas permissões das telas (`can`, `noEscopo`, `podeVerL`), e `A.buscaIr` abre o item exato. Ignora o filtro de obra do topo e procura em todas as obras do escopo da pessoa.

## Importar funcionários de planilha

- `21b-importar-funcionarios.js`: botão **Importar planilha** em Funcionários (`A.impfAbrir`). Lê .xlsx/.xls (SheetJS) ou .csv; `impfLinhas(rows)` acha a linha de títulos (precisa de NOME) e mapeia as colunas por `IMPF_CAMPOS` (coluna sem título com "CARTEIRA ASSINADA" vira contrato); `impfPrever` monta a prévia: obra (`impfObra`, ESCRITÓRIO = sem obra; obra encerrada não é usada), contrato (`impfContrato`), função (`impfFuncao`; funções novas entram em `cfg().funcoes`), duplicados por nome ou CPF e férias (`impfFerias`).
- `21c-pix.js`: liga cada pagamento (`LANC()`) a quem recebeu. `quemRecebeu(l)` olha primeiro a chave PIX em `l.dadosBanc` (`chavesPix(txt)` normaliza CPF/CNPJ com ou sem pontos ou sem o zero da frente, telefone com 0 ou 55, e-mail, chave aleatória; ignora boleto e anotações) contra `idxPessoas()` (chaves e nomes de funcionários e fornecedores; chave ou nome repetido em duas pessoas não liga ninguém); se não houver chave, nome inteiro, nome e sobrenome, e só o primeiro nome quando a descrição é de pessoal (`RE_PESS`). Devolve `{tipo, id, por, chave}`; `POR_TXT` dá o rótulo da coluna "Ligado por" da ficha. Botão **Ligar chaves PIX** (`A.pixLigar`): `pixSugestoes()` aprende as chaves pelos pagamentos ligados pelo nome e grava em `f.chavesPix`, e daí os pagamentos com outro nome na planilha também entram. Use `quemRecebeu` (nunca comparar nomes à mão) em histórico, custo, categorias e sugestões de cadastro. Atenção: em `37-categorias-pagamento.js` a lista de todos os nomes chama `nomesTodosFunc()`, porque o bloco é um só escopo e um `nomesFunc` ali apagava o `nomesFunc(f)` de 21.
- **Férias limite** diz qual período aquisitivo está aberto; os anteriores ficam como já concedidos pelo campo `feriasQuitadasAte` do funcionário, que `feriasInfo` respeita.
- Cadastra com `salvarPess` (registra a admissão nas movimentações). Teste: `testes/funcionarios-exemplo.csv`.

## Exportação para o contador

- `20b-exportacao-contador.js`: botão **Exportar para o contador** no topo do Financeiro (ao lado do título) e também em Financeiro › Relatórios (`A.contadorAbrir`, `A.contadorGerar`; só `fin.edit` ou `admin`, conferido no `ACTP` e dentro das funções por `podeContador()`). É para a contabilidade (ECD): entram **todos** os pagamentos e recebimentos, não só compras; o SPED Fiscal continua só com as notas de compra.
- `contadorDados(mes, crit, cx)` lê `LANC()` (contas e linhas da relação de pagamentos) com `podeVerL`, `noEscopo` e o filtro `ccChave`; critério `pag` (data de cada baixa) ou `venc` (vencimento). Cada baixa de `l.pagamentos` vira uma linha (`contadorEventos`, código interno `id-1`, `id-2`…); conta antiga sem a lista vira uma baixa só. CPF/CNPJ por `l.cnpj` ou `quemRecebeu`.
- Abas (`contadorAbas`): Pagamentos, Recebimentos, Em aberto (vence no mês e não foi pago), Resumo (por categoria, por obra/centro de custo e totais, que fecham com a aba Pagamentos) e Pendências (pago sem comprovante, material sem nota, anexo que não baixou). A tela mostra a prévia e o aviso de LGPD (CPF e salários). Registra na auditoria.
- Com "Incluir notas e comprovantes", sai um .zip com a planilha e `Anexos/<categoria>/<código> - <tipo> - <nome>` (baixados de `/_blob/<id>`).
- O .xlsx e o .zip são montados sem biblioteca em `09b-arquivos-xlsx-zip.js` (`xlsxPlanilha(abas)`, `zipArquivos(arquivos)`): funcionam sem internet. Texto sempre entra como texto (nunca fórmula), datas como data (`dd/mm/aaaa`), valores como número, primeira linha fixa. Nomes de arquivo por `nomeArqSeguro`.

## Nota fiscal de compra e SPED

- **Lançar compra** (`31b-nota-fiscal.js`): `notaForm(r, file, edit)` no modelo da NF-e. Cabeçalho (fornecedor, CNPJ, IE, UF, modelo, número, série, chave, emissão, entrada, frete), dados do fornecedor para o SPED (município IBGE, endereço), itens em linhas (`NF_COLS`: código, descrição, NCM, CFOP da nota, unidade, quantidade, valor, desconto, total, CST/CSOSN; `NF_IMP`: origem, ICMS, ST, IPI, CFOP de entrada, tipo do item, CEST), totais (`totaisNota`) e anexos (PDF/foto, XML, boleto). Serve para XML, leitura pelo Claude, à mão (`A.notaNova`), pedido (`A.notaDoPedido`) e edição (`A.notaEdit`).
- `salvarNota` grava a nota (cabeçalho + `itens`), **um registro em `compras` por item** (é o que o SPED lê), completa o cadastro do fornecedor e cria o pagamento no Financeiro. Frete, seguro e outras despesas são rateados entre os itens (`ratear`).
- `problemasNota(h, itens)` diz o que falta para o SPED; é usado ao salvar (bloqueia), na tela da nota, nas Pendências de Compras (`pc:sped`) e na aba SPED. O cadastro incompleto do fornecedor não bloqueia o salvar, mas bloqueia o SPED.
- Ajudas: `chaveOk`/`chaveInfo` (chave de 44 dígitos), `cfopEntrada` (5xxx → 1xxx, 6xxx → 2xxx; uso e consumo x556, ST x407, ativo x551, padrão em Configurações), `cstSped` (CST com 3 dígitos; CSOSN vira 090), `codItemDe` (código do item no SPED), `numBR`.
- **SPED** (`31c-sped.js`): `validaSped(comp)` confere empresa (`empresaFaltaSped`), notas e itens; `geraSped(comp, G)` monta os blocos 0, B, C, D, E, G, H, K, 1 e 9 (0000, 0005, 0100, 0150, 0190, 0200, C100, C170, C190, E100, E110, 1010) e o arquivo sai em ISO-8859-1 (`latin1`). Versão do leiaute pelo ano (`LEIAUTE_ANO`: 2026 = 020, 2027 = 021). Entram as compras com nota pela **data de entrada**; o registro provisório de pedido sem nota (`origem: 'pedido'`) fica fora.
- **Filtro por centro de custo / obra** (`ccSel(chave, lista)` e `ccOk(chave, x)` em `37-categorias-pagamento.js`): valor `o:<obra>` ou `c:<centro de custo sem obra>`; está em Contas a pagar/receber (`finCC`), A avaliar (`avCC`), Documentos (`docCC`), Relação de pagamentos (`relCC`), Relatórios (exportação, `#relCCx`), Gestão de compras (`pedCC`), Compras lançadas (`notaCC`), Compras e pagamentos (`cpCC`), Compras histórico e NF (`histCC`, também na exportação) e Consulta de preços (`precoCC`). Lista nova de compras ou pagamentos deve ter o mesmo filtro.
- **Compra urgente sem cotação** (`A.compraUrgente`, `24-compras.js`): do cabeçalho de Compras (cria o pedido) ou de um pedido aberto; fornecedor cadastrado e motivo obrigatórios, sem limite de valor (pedido do cliente: autonomia do comprador); marca `semCotacao` no pedido e na conta e chama `comprarPedido` (o mesmo de "Finalizar sem a nota"). Aparece por 7 dias no painel (`urgentesHTML` em `13-painel.js`) e nas Pendências da Direção (`06-alertas.js`).
- **Cadeias entre perfis** (avisos em `06-alertas.js`; a Direção vê todos): Mestre pede material → `Compras · Novo pedido` (comprador) → cotação/aprovação/compra → conta em Contas a pagar e `Financeiro · Nova compra` (3 dias) → Mestre vê "Comprado" e confirma a chegada → se faltou ou veio com problema, `Compras · Recebimento` (comprador e engenheiro). Compra lançada pelo Compras → `Financeiro · Autorização` → devolvida: `Compras · Devolvida` com o motivo; conta de pedido cancelada no Financeiro: `Compras · Conta cancelada`. Pedido cancelado pede `motivoCanc` e o Mestre vê na tela dele (15 dias). Pedido de ferramenta → almoxarifado → "Comprar" vira pedido de compra; `sincPedFerr` (chamado em `setStatus` e no "Chegou" do Mestre) leva a situação da compra ao pedido de ferramenta. RDO do Mestre → aba Diário da obra (engenheiro e Direção), `Obras · Ocorrência no RDO` (3 dias) e `Obras · RDO` quando falta o RDO de ontem (só obras que já usam RDO; domingo não conta); o painel mostra o RDO de hoje de cada obra. Tudo isso está em `testes/integracao.py`.
- **Integração das telas**: nada é guardado pronto; painel, pendências e listas são recalculados a cada `render()` a partir de `D` (os caches usam `VER`, que sobe em todo `put`/`del`). O que precisa de cuidado são as ligações gravadas nos registros (`pedido.lancId`, `nota.lancIds`/`compraIds`, `lancamento.notaId`, `pagdocs.notaId`): ao apagar, `vinculosApagar` também sobe para o pedido (item ou conta de pedido levam o pedido), e `desligarDe` limpa o que fica. Fornecedor renomeado guarda o nome antigo em `aliases` (`salvarForn`), e `fornDe` procura nos apelidos.
- **Apagar** (`37c-apagar.js`): só `can('admin')` (`ACTP.apagar`). `btnApagar(col, id)` nas telas; `A.apagar` mostra a confirmação com `vinculosApagar` (pedido → contas e itens; compra → itens e contas que ela gerou; pagamento → outras parcelas; funcionário → EPI, treinamentos, ASO, ocorrências, férias), `bloqueioApagar` (obra com registros ligados não sai) e `apagarComVinculos` usa `del` (vai para a lixeira) e `desligarDe` limpa as referências que ficam. Linha da planilha (`l.hist`) vai para a lixeira como `histlinha` e `A.lxRest` a devolve ao mês.
- **Excluir RDO** (`A.delRDO`, `15-obras.js`): só `can('admin')` (administrador ou Direção; `ACTP.delRDO`), nunca em obra encerrada; pede motivo e confirmação e apaga com `delDefinitivo` (`02-dados.js`), que não passa pela lixeira e grava a auditoria.
- **Painel** (`13-painel.js`): o quadro `obrasGastosHTML()` mostra só obras "Em andamento" com o total gasto (pago + a pagar, `custoL`; Compras vê só materiais) e o avanço físico apenas quando há cronograma com avanço (> 0%); com 0% aparece em vermelho pequeno que é preciso criar o planejamento e o cronograma.
- **Compra só de fornecedor cadastrado**: `fornCadastrado(nome, cnpj)` (`32-fornecedores.js`; pelo CNPJ, ou pelo nome se o cadastro ainda não tem CNPJ) é exigido em `salvarNota`, na cotação escolhida (`A.cotar`), em "Comprado" do pedido (`A.avPed`), no item de compra (`A.editCompra`) e na importação de XML (`A.nfe`, que mostra "Cadastrar" com `fornPre(n)`). `fornUpsert` só completa cadastro existente, nunca cria. Na tela da compra, o quadro `#nfCad` cadastra o fornecedor (pede CNPJ/CPF válido e telefone) com `salvarForn` e libera o salvar.
- **Compras × pagamentos** (`31d-compra-pagamento.js`): uma compra (`notas`) liga os pagamentos dela: os que gerou (`lancIds`, `lancamento.notaId`) e os já existentes (`lancamento.notaId`, ou `pagdocs.notaId` para linhas da planilha, que `hpDados` leva para `LANC()`). Use `pagsDaNota(n)` e `notaDeL(l)`; `ligarPagNota(l, notaId, nf, arq)` liga conta ou linha da planilha. **Compra sem nota** (`n.semNota`, status "Aguardando nota fiscal"): `notaForm` com o campo `semNota` esconde chave, número, série e NCM/CFOP/CST, e `salvarNota` valida com `problemasSemNota`; a conta vai ao Financeiro como sempre (`autFin: 'pendente'`), o Financeiro vê os itens no pagamento (`notaItensHTML`) e o Compras coloca a nota com `A.notaPorNF` (lê XML/PDF/foto ou à mão, por cima dos itens já lançados). Fica fora do SPED (sem `nf`) e aparece em Pendências › "Compras esperando a nota fiscal" (`pendCompras().esperaNF`) e no aviso do SPED do mês. **Itens de um pagamento** (`A.itensPag`): `notaForm` com `r.lancLig` (`ligado`): sem seção de pagamento, não cria conta, `nota.ligada = 1`. **Juntar** (`A.juntarCompra`, `juntarNaNota`): de pagamento (`data-id`), compra (`data-nota`) ou item (`data-compra`); move itens, `compraIds`, pagamentos e anexos para a compra escolhida, redivide frete (`ratear`), refaz totais, atualiza o cabeçalho dos registros de `compras` e apaga a de origem; recusa CNPJ ou número de nota diferentes. Compras `ligada`/`juntada`/`semNota` podem fechar com total diferente dos pagamentos: a tela avisa, não bloqueia.
- Dados da empresa e do contador: `CFG_EMPRESA` e `CFG_CONTADOR` em `28-configuracoes-tela.js`.
- `testes/checa_sped.js` confere a estrutura de um arquivo do SPED (campos de cada registro, blocos, contagens e C190 = C100).
- Compras tem autonomia: `compras.aprovar` no perfil Comprador; aprova a própria cotação de qualquer valor. Acima da alçada grava `acimaAlcada` e a Direção recebe aviso por 7 dias.

## Categorias de pagamento e anexos

- Cada pagamento tem categoria `material`, `pessoal`, `outras` ou `socios` (retirada de sócios / pró-labore, fora do custo da empresa) (`catL(l)`): manual em `l.categoria`, ou automática (ligado a nota/pedido = material; pró-labore, retirada de sócios e pagamentos pessoais = socios; palavras de salário, benefícios e encargos = pessoal; palavras de material = material). A categoria `socios` só aparece nos totais quando tem pagamento.
- Cotação (`24-compras.js`): o pedido mostra o menor preço e a diferença de cada fornecedor; escolher um fornecedor mais caro exige o motivo; **Copiar pedido de cotação** (`msgCotacao`) monta a mensagem para WhatsApp ou e-mail.
- `podeVerL(l)`: Direção, Financeiro e Engenheiro (`v:fin`) veem tudo; Compras (`compras.edit`) vê só `material`. Use em toda lista de pagamentos nova.
- Anexos dos pagamentos da planilha (histórico compacto em `histpag`) ficam na coleção `pagdocs`, id `hp-<hash da linha>`, e são juntados em `LANC()`.
- Telas: Compras › Compras e pagamentos (`comprasPagHTML`), Obra › Compras e gastos (`OBRA_TABS.gastos`).
- Pendências (`14-pendencias.js` e `14b-pendencias-compras.js`): contas a pagar agrupadas pela descrição e compras agrupadas pelo material (primeira palavra do item), com grupos que abrem (`details[data-pk]`, estado em `UI.pendOpen`) e botão que leva ao item exato (`abrirLanc`, `pendPed`, `pendNota`, `pendLanc`). O Painel usa os mesmos dados (`pendCompras`).

## Perfis e permissões

- Tudo em `src/js/04-permissoes.js`: `PERFIS`, `PERM` (permissões por perfil), `NAV` (menu) e `ACTP` (ações conferidas no clique e no `data-ch` por `actOk`). **Toda ação que grava algo precisa de uma linha em `ACTP`** com a mesma permissão que mostra o botão; o `testes/seguranca.py` dispara todas as ações com perfis sem permissão e reprova se alguma gravar. "Ver como" (`UI.preview`) só vale com `ACC.admin`. Com login, quem não tem obra marcada nem "Vê todas as obras" não vê obra nenhuma (`escopo()`).
- **Fechado enquanto carrega:** só o modo local (arquivo aberto fora do Claude) tem acesso livre. No sistema publicado, enquanto o banco carrega (`mode` diferente de `'db'`) ou enquanto a coleção `contas` não chegou (`GOT`), `calcAcessoClaude`/`aplicarLogin` deixam a pessoa sem perfil nenhum e `can('admin')` é falso; se `contas` não chega ou dá erro, `loginGate` continua bloqueando (nunca cai no acesso da conta do Claude). O `testes/seguranca.py` confere isso com a lista de usuários atrasada e com erro.

- Perfis em `PERFIS`; permissões por perfil em `PERM` (strings separadas por espaço). Uma pessoa pode ter vários perfis — as permissões somam.
- `can('perm')` verifica. Telas: entrada em `NAV` com `p:'v:...'`. Ações sensíveis também são conferidas no clique pelo mapa `ACTP` (seção segurança): ao criar uma ação sensível nova, adicione-a lá.
- Engenheiro e mestre veem só as obras vinculadas (`escopo()`, `noEscopo()`, `fo()`).
- O mestre de obras vê apenas: Pedido de material, Pedido de ferramentas, Diário de obra (RDO) e Ajuda.

## Padrões de código

- **Telas:** `VIEWS.nome = () => html`; rota pelo `location.hash`. Use `head()`, `tabs()`, `tbl()`, `kpi()`, `pill()`.
- **Ações:** `A.nome = (dataset, el, ev) => {...}` disparadas por `data-act="nome"` (clique) ou `data-ch="nome"` (change). Busca: `data-q="chave"` grava em `UI.q`.
- **Formulários:** `openForm({title, sub, fields, obj, onSave, after, ok, done})`. Campo: `[chave, rótulo, tipo, opções, flags]`; tipos `text num money date sel area bool list anexo anexos hr`; flags `*` obrigatório, `w` largo, `b` opção em branco, `bB` "Corporativo (sem obra)", `E` começa em "Escolha…" (use `*E` para obrigar a escolher, como o funcionário em EPI, ASO e treinamento). `onSave` pode lançar uma string como mensagem de erro.
- **Segurança de HTML:** todo dado vindo do banco, de arquivos ou de usuários passa por `esc()` antes de entrar no HTML (`pill`, `fd` e os rótulos de formulário já escapam). Links externos só com `https://`.
- Alertas automáticos: função `alertas()` com `add(nivel, modulo, texto, sub, destinos, obraId, hash, idLanc)`.
- `render()` é chamado por `schedule()` após cada mudança; nunca assine o banco dentro de uma tela.

## Testes

Todos usam dados **inventados** (`testes/seed.js`, gerado por `testes/dados_teste.py`) e a plataforma simulada (`testes/mock.js`). Logins de teste: `dir`, `fin`, `comp`, `eng`, `mes` e `novo` (senha `Teste2026x`). Os dados de teste incluem pedidos de compra em vários estados, nota incompleta e compra a prazo esperando o Financeiro. Rodam sozinhos no GitHub Actions a cada envio (`.github/workflows/testes.yml`).

| Comando | O que confere |
| --- | --- |
| `node build.mjs /tmp/x.html && cmp index.html /tmp/x.html` | o `index.html` está igual ao que `src/` monta |
| `node testes/sintaxe.mjs index.html` | sintaxe do JavaScript |
| `python testes/unitarios.py` | 71 contas internas e a estrutura do .xlsx e do .zip gerados (lidos pelo Python com `zipfile` e `openpyxl`), inclusive leitura da planilha de funcionários e férias limite, inclusive chave de acesso, CFOP de entrada, CST, totais e rateio da nota, e a estrutura do arquivo do SPED; datas (`addM` sem pular mês), valores, saldo, férias da CLT, categorias de pagamento e cotação. Monta uma versão de teste com `node build.mjs <arquivo> --teste`, que expõe as funções em `window.__OG` (nunca publique essa versão) |
| `python testes/funcional.py index.html` | login e troca de senha, sessão inventada recusada, senha provisória aleatória, cópia de segurança sem senhas, menu de cada perfil, Compras só com materiais, compra por XML, parcelar, pagar parcial, renegociar, anexos, painel e liberação, busca geral, cotação, Compras aprovando e finalizando com a nota, nota à mão com vários itens, SPED do mês, importação de funcionários por planilha, regras de EPI, ASO, férias e nova versão de documento, exportação para o contador (linhas, totais, pagamento parcial, pendências, .zip) |
| `python testes/equivalencia.py index.html /tmp/a.json && python testes/compara.py testes/referencia.json /tmp/a.json` | nenhuma das 327 telas (5 perfis) mudou |
| `python testes/layout.py index.html` | nada cortado ou mais largo que a tela, em 7 tamanhos |
| `python testes/smoke.py index.html` | todas as telas abrem sem erro |
| `python testes/integracao.py index.html` | cada mudança aparece sozinha em todas as telas ligadas (painel, pendências, financeiro, compras, obra), sem recarregar, e os fluxos entre perfis: Mestre → Compras → Financeiro → Direção, devolução e cancelamento, ferramenta → almoxarifado → compra, RDO → Engenheiro e Direção |
| `python testes/seguranca.py index.html` | ataques: telas fora do perfil pelo endereço, todas as ações disparadas por perfis sem permissão (reprova se gravar), código injetado em todos os campos de texto, sessão inventada, força bruta, login bloqueado, "Ver como", lista de usuários demorando ou com erro (ninguém ganha permissão), exportação para o contador só por Financeiro e Direção e escala de privilégio pelo banco (limite conhecido). `SECOES=24` roda só as seções escolhidas |
| `python testes/imagens.py antes.html depois.html` | compara as telas como imagem, pixel a pixel (use ao mexer em estilo) |

Instalação: `pip install -r testes/requirements.txt && python -m playwright install chromium`. Os testes abrem o navegador no fuso de Brasília (`timezone_id`), então dão o mesmo resultado em qualquer máquina (ou defina `CHROME` com o caminho do Chrome).

**Mudou algo de propósito na tela?** O teste de equivalência vai acusar. Confira a diferença e, se estiver certa, gere a nova referência: `python testes/equivalencia.py index.html testes/referencia.json`.

## Publicar

O GitHub guarda o código; o sistema que a equipe usa hoje é um **artifact publicado no Claude** (o endereço não fica no repositório). Depois de mudar `src/`, rodar `node build.mjs` e os testes, peça ao Claude (no claude.ai) para publicar a nova versão do `index.html` no artifact. Os dados ficam no banco do artifact e não são afetados por publicar uma versão nova.

**Repositório público:** nunca envie dados reais (cópias de segurança `.json`, planilhas, notas fiscais, fotos de documentos), endereços internos, senhas ou chaves. O `.gitignore` já barra os casos comuns; veja `SECURITY.md` e `docs/CONFIGURACAO.md`.

## Plano futuro: hospedar na web (fora do Claude)

Hoje o sistema depende da plataforma de artifacts do Claude (`claude.use(...)`), só em `38-inicializacao.js` (e `put`/`del` em `02-dados.js`). A API do `db` é a mesma forma do Firestore (`collection(c).doc(id).set/delete`, `onSnapshot`), então o Firebase entra quase direto. Para hospedar num domínio próprio, cada peça precisa de um substituto:

| Hoje (artifact) | Na web |
|---|---|
| `db` (banco em tempo real) | Banco com regras no servidor (ex.: PostgreSQL via Supabase, ou Firebase) — **as permissões por perfil passam a ser aplicadas no servidor**, não só na tela |
| Login na coleção `contas` (senha conferida no navegador) | Autenticação no servidor (Supabase Auth / Firebase Auth ou backend próprio): senha nunca sai do servidor, recuperação por e-mail, verificação em duas etapas |
| `assets` (anexos) | Armazenamento de arquivos com acesso privado (ex.: Supabase Storage, S3) e links temporários |
| Leitura de nota (XML, PDF, foto) | Já roda no navegador, sem o Claude: não muda |
| `downloads` | Download direto do navegador (já feito: fora do Claude, `salvarArquivo` baixa pelo navegador) |
| `user` (conta do Claude) e a aba "Acessos pela conta Claude" | Substituídos pelo login próprio (`35-login.js`), que já existe |

Detalhes e lista de verificação em `docs/MIGRACAO-WEB.md`. Ordem sugerida: 1) escolher a hospedagem e o banco; 2) criar o esquema de tabelas a partir de `COLS` e migrar os dados exportando a cópia de segurança (Configurações › Exportar cópia completa; ela não leva as senhas, então cada pessoa recebe acesso novo no sistema web); 3) trocar `put`/`del`/`boot` para o novo banco; 4) mover login e permissões para o servidor (regras por linha/perfil); 5) HTTPS, cópias automáticas diárias, registro de acessos e LGPD (política de privacidade, base legal para dados de funcionários).
