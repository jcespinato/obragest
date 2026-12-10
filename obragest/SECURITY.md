# Segurança do ObraGest

## Como avisar sobre uma falha

Encontrou uma falha de segurança? **Não abra uma issue pública.** Use o aviso privado do GitHub
(aba **Security › Report a vulnerability** deste repositório) ou fale diretamente com os mantenedores.
Descreva o problema, como reproduzir e o impacto. Responderemos assim que possível.

## O que este repositório NÃO contém (e nunca deve conter)

- Senhas, tokens, chaves de API, certificados ou arquivos `.env` com valores.
- Endereço do sistema em uso, endereços internos ou de banco de produção.
- Dados reais: funcionários, CPFs, salários, fornecedores, pagamentos, notas fiscais, cópias de segurança.

Todos os dados dos testes (`testes/`) são **inventados**. Os logins de teste (`dir`, `fin`, `comp`, `eng`, `mes`, `novo`,
senha `Teste2026x`) existem só no banco simulado dos testes (`testes/seed.js`) e não valem em nenhum sistema real.

**Não existe usuário nem senha padrão no código.** Cada login novo, e cada senha redefinida, recebe uma senha provisória
aleatória mostrada uma única vez para quem criou; a pessoa cria a própria senha no primeiro acesso.

## Antes de cada envio (checklist)

1. `git status` e `git diff --cached`: só código, documentação e exemplos inventados.
2. Nenhum `.env`, `.json` de cópia de segurança, planilha, PDF, foto de documento ou arquivo do SPED.
3. Procure segredos: `git grep -nIiE "senha *[:=]|password|token|api[_-]?key|secret|BEGIN .*PRIVATE"`.
4. Rode os testes (veja `CLAUDE.md`).

Se uma credencial for enviada por engano, **trocar a credencial é obrigatório** (apagar o commit não basta: o histórico e as
cópias de terceiros continuam com ela). Depois, limpe o histórico (por exemplo com `git filter-repo`).

## Testes de ataque

`testes/seguranca.py` roda a cada envio no GitHub Actions e tenta, com cada perfil: abrir telas de outro perfil pelo endereço;
disparar todas as ações do sistema (criando o botão pelo console) e ver se algo é gravado; injetar HTML/JavaScript em todos os
campos de texto e abrir todas as telas; entrar com sessão inventada, token de outra pessoa ou token de quem já saiu; força bruta
de senha; login bloqueado; usar "Ver como" sem ser Direção; e ver obras sem ter obra marcada.

## Limites conhecidos da versão atual (artifact do Claude)

A versão atual roda inteira no navegador, num banco compartilhado da plataforma do Claude. Por isso:

| Ponto | Situação hoje | Como resolver |
| --- | --- | --- |
| Permissões por perfil | Toda ação que grava, mostra ou exporta dados é conferida no clique (`ACTP`), testada por `testes/seguranca.py`; mas quem já tem acesso de escrita ao banco do artifact pode gravar direto pelo console do navegador | Regras no servidor (RLS) na versão web |
| Login | Senha com PBKDF2 (150 mil iterações), sessão com token aleatório cujo hash fica na conta; a conferência ainda é feita no navegador, e o hash da senha é legível por quem lê a coleção `contas` | Autenticação no servidor (Supabase Auth, Firebase Auth ou backend próprio) |
| Dados enviados a cada pessoa | Todas as coleções vão para todo navegador com acesso; a tela filtra | Consultas filtradas no servidor |
| Auditoria | Gravada pelo navegador; pode ser apagada por quem escreve no banco | Tabela só de inserção, gravada pelo servidor |
| Pagamentos simultâneos | Duas pessoas pagando a mesma conta ao mesmo tempo podem sobrescrever uma à outra | Transação no servidor |
| Bibliotecas externas (CDN) | Carregadas sob demanda, sem SRI. pdf.js 3.11.174 roda com `isEvalSupported: false` (mitiga CVE-2024-4367). SheetJS 0.18.5 tem CVE-2023-30533 e CVE-2024-22363 (ler planilha maliciosa) | Atualizar o pdf.js para 4.2.67 ou mais novo; trocar o SheetJS pela versão 0.20.3 ou mais nova (distribuída só em `cdn.sheetjs.com`), de preferência servida junto com o sistema, com SRI |

Detalhes e ordem de trabalho: `docs/MIGRACAO-WEB.md`.
