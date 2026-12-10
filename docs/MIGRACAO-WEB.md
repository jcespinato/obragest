# Levar o ObraGest para a web: o que muda e o que falta

O código já está separado para isso: a plataforma do Claude é usada só em `38-inicializacao.js` (`boot`) e em `put`/`del`
(`02-dados.js`). A API do banco tem a mesma forma do Firestore (`collection(c).doc(id).set/delete`, `onSnapshot`).

## Antes de colocar clientes no sistema

Se o sistema for usado por **várias empresas (clientes)**, cada uma precisa ficar isolada das outras **no banco**, não só na tela:

- [ ] Toda tabela com a coluna `empresa_id`, e regra RLS: a pessoa só lê e grava linhas da própria empresa.
- [ ] Anexos em pastas por empresa no armazenamento, com a mesma regra.
- [ ] Logins ligados a uma empresa; a Direção de uma empresa nunca administra outra.
- [ ] Teste automático que entra como empresa A e tenta ler, gravar e baixar dados da empresa B (deve falhar).
- [ ] Contrato e política de privacidade (LGPD): a construtora cliente é a controladora dos dados dos funcionários dela.

**Não coloque clientes na versão atual (artifact):** ela é feita para uma equipe só, que compartilha o mesmo banco.

## Lista de verificação de segurança (precisa de servidor)

Estes pontos foram levantados na auditoria e **não podem ser resolvidos só no navegador**:

- [ ] **Permissões no servidor.** Hoje `can()` e `ACTP` só escondem botões e conferem o clique. Criar regras por linha (RLS):
  - Compras lê só pagamentos de material; Engenheiro e Mestre só as obras vinculadas (salvo `todasObras`);
  - salários e dados pessoais só para RH, Financeiro e Direção; Auditoria e contas só para a Direção.
- [ ] **Autenticação no servidor.** Senha conferida e guardada só no servidor; recuperação por e-mail; verificação em duas
      etapas para Direção e Financeiro. A coleção `contas` (com `hash`/`salt`) deixa de ser lida pelo navegador.
- [ ] **Enviar a cada pessoa só o que ela pode ver** (consultas filtradas), em vez de todas as coleções.
- [ ] **Auditoria só de inserção**, gravada pelo servidor (ninguém apaga nem edita).
- [ ] **Pagamentos em transação** (baixa, parcial, renegociação): duas pessoas pagando ao mesmo tempo não podem se sobrescrever.
- [ ] **Anexos privados** com links temporários.
- [ ] **Bibliotecas servidas junto com o sistema**, com versões fixas e SRI:
  - pdf.js 4.2.67 ou mais novo (hoje 3.11.174 com `isEvalSupported: false`);
  - SheetJS 0.20.3 ou mais novo, baixado de `cdn.sheetjs.com` (a versão 0.18.5 do cdnjs tem CVE-2023-30533 e CVE-2024-22363);
  - ZXing, Tesseract e qrcode-generator com versão fixa.
- [ ] **Cabeçalhos HTTP:** Content-Security-Policy, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- [ ] **Cópias automáticas diárias** do banco, criptografadas, com teste de restauração.
- [ ] **LGPD:** política de privacidade, base legal para dados de funcionários, prazo de guarda e descarte.

## Já resolvido no código (pode ser reaproveitado)

- Sem senha padrão: senha provisória aleatória mostrada uma vez (`senhaProvisoria`, `senhaMostrar`).
- Sessão com token aleatório; o banco guarda só o SHA-256 (`sessaoSalvar`, `sessao`, `sessaoEncerrar`).
- Travamento após 5 senhas erradas, troca obrigatória no primeiro acesso, sessão expira com 12 h sem uso.
- Cópia de segurança sem `hash`, `salt` e `sessoes`.
- Arredondamento de centavos correto (`r2`: 1,005 → 1,01).
- Todo texto vindo de dados passa por `esc()` antes de entrar no HTML.
- Contato do suporte configurável (`cfg().suporteTel`), nada fixo no código.

## Ordem sugerida

1. Escolher hospedagem e banco (sugestão: Supabase — PostgreSQL, Auth, Storage e RLS).
2. Criar o esquema a partir de `COLS` (`02-dados.js`) e dos tipos em `src/tipos.js`; ativar RLS antes de importar dados.
3. Trocar `boot`, `put` e `del` pelo cliente do novo banco.
4. Mover login e permissões para o servidor; aposentar a aba "Acessos pela conta Claude".
5. HTTPS, cabeçalhos, cópias automáticas, registro de acessos e LGPD.
6. Rodar todos os testes de `testes/` contra a versão web antes de trocar a equipe de sistema.
