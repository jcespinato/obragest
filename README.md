# ObraGest

Sistema de gestão para construtoras: obras e arquivo de documentos, financeiro (contas a pagar e a receber, parcelamento,
pagamentos parciais, renegociação, relação de pagamentos), compras com nota fiscal (XML, PDF ou foto, lidos no próprio
navegador), cotação, fornecedores e SPED, funcionários e RH, segurança do trabalho, almoxarifado, área do mestre de obras
com RDO, auditoria, login com usuário e senha e central de ajuda. Interface em português do Brasil.

## Estrutura

| Pasta / arquivo | O que tem |
| --- | --- |
| `src/` | Código-fonte: `pagina.html` (esqueleto), `css/`, `js/` (49 módulos, na ordem de `modulos.txt`) e `tipos.js` (tipos dos dados) |
| `index.html` | Gerado a partir de `src/` com `node build.mjs`. Não edite à mão. |
| `build.mjs` | Monta o `index.html` (só Node.js, sem dependências) |
| `testes/` | Testes automáticos com dados **inventados** e a plataforma simulada |
| `docs/` | Configuração, credenciais e plano para hospedar na web |
| `CLAUDE.md` | Guia técnico detalhado (arquitetura, dados, padrões de código, testes) |
| `SECURITY.md` | Política de segurança e limites conhecidos |

## Como rodar

```bash
node build.mjs            # gera o index.html
```

Abra o `index.html` no navegador: fora do Claude ele roda em **modo local** (dados só naquele navegador), bom para testar.
A versão em uso roda como artifact do Claude, que fornece banco, anexos e downloads (veja `docs/CONFIGURACAO.md`).

## Testes

```bash
pip install -r testes/requirements.txt
python -m playwright install chromium
node testes/sintaxe.mjs index.html
python testes/unitarios.py
python testes/funcional.py index.html
python testes/integracao.py index.html
```

A lista completa está no `CLAUDE.md`. Tudo roda sozinho no GitHub Actions a cada envio.

## Segurança

- Nenhuma senha, chave, endereço interno ou dado real fica no repositório. Credenciais da futura versão web ficam só no
  ambiente de hospedagem (modelo em `.env.example`).
- Não existe usuário nem senha padrão: cada login recebe uma senha provisória aleatória, mostrada uma vez.
- Leia `SECURITY.md` antes de contribuir e para saber como avisar sobre uma falha.

## Licença

Ainda não foi escolhida uma licença. Sem licença, todos os direitos ficam reservados aos autores: o código pode ser lido,
mas não pode ser copiado, modificado ou redistribuído sem autorização.
