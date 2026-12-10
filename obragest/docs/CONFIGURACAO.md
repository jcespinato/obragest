# Configuração e credenciais

## Hoje: artifact do Claude (nenhuma credencial no código)

A versão atual é um único `index.html` publicado como artifact do Claude. Ela **não usa variáveis de ambiente nem chaves**:

| Recurso | De onde vem |
| --- | --- |
| Banco de dados | `window.claude.use('db')`, fornecido pela plataforma |
| Quem está usando | `window.claude.use('user')` |
| Anexos | `window.claude.use('assets')` |
| Downloads | `window.claude.use('downloads')` |

Aberto fora do Claude, o sistema roda em **modo local** (dados só no `localStorage` daquele navegador), útil para testar.

### Configurações feitas dentro do sistema (tela Configurações, só a Direção)

| Campo | Para que serve |
| --- | --- |
| Telefone/WhatsApp do suporte | Mostrado na Ajuda, na tela de login e no bloqueio de tela. Vazio = nenhum contato aparece. |
| Dados da empresa e do contador | Usados no arquivo do SPED. |
| Prazos de aviso, alçada, bloqueio de tela | Regras do dia a dia. |

Esses valores ficam no banco (`config/geral`), **nunca no código**.

### Primeiro acesso

Enquanto não existe nenhum login, o sistema usa a conta do Claude de quem abre o artifact (o dono é o administrador).
O dono entra em **Usuários e senhas › Novo login** e cria o próprio login com o perfil Direção; o sistema mostra uma senha
provisória **uma única vez**. A partir do primeiro login ativo, todo mundo precisa de usuário e senha. Não há senha padrão.

## Futuro: versão web (variáveis de ambiente)

O modelo está em `.env.example` (só nomes e textos de exemplo). Regras:

1. **Valores reais só no ambiente de hospedagem** (painel da Vercel, Netlify, Render, Supabase, Railway etc., na área
   "Environment variables" ou "Secrets"), ou num `.env` local que nunca é enviado ao Git.
2. **Separe o que é público do que é secreto.** O que vai para o navegador (por exemplo `SUPABASE_URL` e `SUPABASE_ANON_KEY`)
   é público por natureza, e a proteção depende das regras do banco (RLS). Tudo que dá acesso total (`SUPABASE_SERVICE_ROLE_KEY`,
   `DATABASE_URL`, `SESSION_SECRET`, `SMTP_PASSWORD`) fica **só no servidor**.
3. **Um conjunto de credenciais por ambiente** (desenvolvimento, homologação, produção). Nunca use as de produção para testar.
4. **Troque as credenciais** quando alguém sair da equipe ou se houver qualquer suspeita de vazamento.

| Variável | Onde fica | Para que serve |
| --- | --- | --- |
| `APP_URL` | servidor e navegador | Endereço público do sistema (links de e-mail, CORS) |
| `APP_ENV` | servidor | `development`, `staging` ou `production` |
| `DATABASE_URL` | **só servidor** | Conexão com o PostgreSQL |
| `SUPABASE_URL` | navegador | Endereço do projeto Supabase |
| `SUPABASE_ANON_KEY` | navegador | Chave pública; sem RLS, não protege nada |
| `SUPABASE_SERVICE_ROLE_KEY` | **só servidor** | Ignora as regras do banco; usar só em funções do servidor |
| `STORAGE_BUCKET` | servidor | Nome do bucket privado de anexos |
| `SESSION_SECRET` | **só servidor** | Assinatura de sessões (backend próprio) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | **só servidor** | Envio de e-mail (recuperação de senha, avisos) |
| `ADMIN_BOOTSTRAP_EMAIL` | **só servidor** | Opcional: e-mail que recebe o convite do primeiro administrador; apague depois de usar |

## Conexão futura com o banco

1. Crie o projeto do banco (por exemplo Supabase) e **ative RLS em todas as tabelas** antes de colocar qualquer dado.
2. Guarde o esquema (só estrutura, sem dados) em `db/esquema/*.sql` ou `supabase/migrations/*.sql`; o `.gitignore` libera
   só essas pastas para arquivos `.sql`.
3. Migre os dados a partir da cópia de segurança (Configurações › Exportar cópia completa). Ela **não leva senhas**:
   cada pessoa recebe um convite e cria a senha na versão web.
4. Faça a migração num computador seguro e apague o arquivo da cópia depois. Nunca coloque a cópia no repositório.
