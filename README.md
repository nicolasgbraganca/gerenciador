# Pereira & Alem — Controle da loja

Aplicação web interna para a equipe da loja **Pereira & Alem** controlar estoque, vendas e despesas. O foco é operacional: saber o que está disponível, quanto foi investido, quanto entrou no mês e qual foi o resultado após as despesas.

> Projeto estático (sem build e sem dependências pagas). O front-end é HTML/CSS/JS puro e o backend usa Supabase.

## Visão geral

O sistema permite:

- **Autenticação de funcionários** (login por e-mail/senha via Supabase Auth).
- **Cadastro de produtos** com nome, custo, preço de venda, descrição e fotos.
- **Edição e exclusão** de produtos ainda em estoque.
- **Registro de venda** com preço final (confirmando o lucro no momento da venda).
- **Anulação de venda** (a venda fica marcada no histórico e o produto volta ao estoque).
- **Registro e edição de despesas** (custos da loja além da compra dos produtos).
- **Dashboard mensal** com indicadores de estoque e resultado financeiro.
- **Histórico de vendas** e **lista de despesas** com exportação para CSV.
- **Otimização de imagens no navegador** antes do upload (redimensionamento/compressão) para economizar armazenamento.

## Stack

| Camada | Tecnologia |
|---|---|
| Interface | HTML5, CSS3, JavaScript (ES6+) |
| Backend | [Supabase](https://supabase.com) (Auth, Postgres, Storage, RPC) |
| Banco | PostgreSQL (Supabase) com RLS (Row Level Security) |
| Hospedagem | Qualquer host de arquivos estáticos via HTTPS (ex.: Netlify, Vercel, GitHub Pages, Cloudflare Pages, Nginx) |

Não há framework, bundler, `npm` ou etapa de build.

## Estrutura do projeto

```text
.
├── index.html                          # Página única (login + telas do app)
├── style.css                           # Estilos, layout e responsividade
├── logica.js                           # Estado, autenticação, consultas Supabase, UI e ações
├── README.md                           # Este documento
├── .gitignore
└── supabase/
    └── migrations/
        ├── 20261101000100_melhorias_controle_loja.sql  # Base: despesas/config, RLS, RPCs, bucket
        └── 20261111000100_acesso_interno.sql            # Fecha acessos anônimos (app interno)
        └── 20261214000100_indices_desempenho.sql        # Índices para consultas do painel
```

### Responsabilidade dos arquivos

- **`index.html`**: estrutura da SPA (tela de login, sidebar, dashboard, produtos, vendas, despesas e modais).
- **`style.css`**: tema visual, componentes (cards, tabela, botões, modais, toasts), layout com sidebar fixa e regras responsivas.
- **`logica.js`**: toda a lógica do app — cliente Supabase, sessão/auth, carregamento de dados, renderização, validações, upload de imagens, exportação CSV e ações de negócio.

## Funcionalidades em detalhe

### 1. Login / sessão

- Login com e-mail e senha (`supabase.auth.signInWithPassword`).
- A sessão ativa é verificada ao carregar a página.
- O app escuta `onAuthStateChange`: login, logout e expiração de sessão são tratados automaticamente.
- Em caso de sessão expirada, o usuário é levado de volta à tela de login.

### 2. Dashboard

Exibe um resumo do mês atual e do estoque:

- **Produtos à venda**: quantidade de produtos com `vendido = false`.
- **Vendas neste mês**: quantidade de vendas não anuladas no mês.
- **Investimento em estoque**: soma do `custo` dos produtos ainda disponíveis.
- **Entradas neste mês**: soma do `preco_venda` das vendas não anuladas no mês.
- **Lucro bruto neste mês**: soma do `lucro` das vendas não anuladas no mês.
- **Despesas neste mês**: soma das despesas com data no mês.
- **Resultado após despesas registradas**: `lucro bruto do mês - despesas do mês`.

Também mostra os **produtos recentes** disponíveis.

### 3. Produtos

- Listagem em cards com foto, nome, preço, custo, lucro previsto e descrição.
- Busca por nome/descrição (filtro no cliente).
- Cadastro com: nome, custo, preço de venda, descrição e uma ou mais fotos.
- Edição de produto (pode manter as fotos existentes ou enviar novas).
- Exclusão de produto.
- Atalho para marcar como vendido.

Validações no cadastro/edição:
- nome, custo e preço são obrigatórios;
- custo não pode ser negativo;
- preço deve ser maior que zero;
- pelo menos uma foto é exigida no cadastro;
- o app alerta quando o preço fica abaixo do custo (exige confirmação).

### 4. Vendas

- Registro de venda a partir de um produto em estoque, informando o **preço final**.
- O lucro é calculado no banco: `preco_venda - custo`.
- Histórico com data, produto, custo, valor de venda, lucro e status.
- Vendas anuladas permanecem no histórico (marcadas como "ANULADA").
- **Anular venda**: marca a venda como anulada e devolve o produto ao estoque.
- Exportação do histórico para CSV.

### 5. Despesas

- Cadastro de despesa com descrição, valor e data.
- Edição de despesa.
- Listagem por data (mais recente primeiro).
- Exportação para CSV.

## Modelo de dados (esperado pelo app)

As migrações em `supabase/migrations/` definem/ajustam o schema. O front-end espera, essencialmente, os campos abaixo.

### `produtos`

| Campo | Tipo esperado | Uso |
|---|---|---|
| `id` | UUID (ou identificador único) | Identificação do produto |
| `nome` | texto | Nome |
| `custo` | numérico | Valor pago pelo produto |
| `preco` | numérico | Preço de venda sugerido |
| `descricao` | texto | Descrição/observações |
| `fotos` | array/lista de textos | Caminhos no Storage (ou referências) |
| `vendido` | boolean | Se já foi vendido |
| `criado_em` | timestamp | Ordenação/exibição |

### `vendas`

| Campo | Tipo esperado | Uso |
|---|---|---|
| `id` | UUID/inteiro (o app trata como texto ao anular) | Identificação da venda |
| `produto_id` | referência ao produto | Vínculo com o produto |
| `nome_produto` | texto | Snapshot do nome no momento da venda |
| `custo` | numérico | Snapshot do custo |
| `preco_sugerido` | numérico | Preço do produto na época |
| `preco_venda` | numérico | Preço final praticado |
| `lucro` | numérico | `preco_venda - custo` |
| `vendido_em` | timestamp | Data/hora da venda |
| `anulada` | boolean | Se a venda foi anulada |

### `despesas`

| Campo | Tipo esperado | Uso |
|---|---|---|
| `id` | bigint/identificador | Identificação |
| `descricao` | texto | Descrição da despesa |
| `valor` | numérico (> 0) | Valor |
| `data` | date | Data da despesa |
| `criado_em` | timestamptz | Auditoria/criação |

## Regras de negócio no banco (RPC)

As operações sensíveis são feitas por funções no Postgres (chamadas via `supabase.rpc`):

### `registrar_venda(p_produto_id uuid, p_preco_venda numeric)`

- exige usuário autenticado;
- valida o preço;
- bloqueia o produto (`FOR UPDATE`) para evitar condição de corrida;
- só vende produto existente e ainda não vendido;
- insere o registro em `vendas` (com snapshot de nome/custo/preço sugerido e lucro calculado);
- marca o produto como `vendido = true`;
- executa tudo na mesma transação.

### `anular_venda(p_venda_id text)`

- exige usuário autenticado;
- localiza a venda pelo id (comparação em texto para tolerar id UUID/inteiro conforme o schema);
- bloqueia a venda (`FOR UPDATE`);
- impede anular venda inexistente ou já anulada;
- marca a venda como `anulada = true`;
- devolve o produto ao estoque (`vendido = false`).

> Por isso, o front não faz "venda" com vários updates soltos: a consistência fica no banco.

## Segurança

O projeto foi desenhado para **uso interno** (equipe da loja).

- **Auth**: apenas usuários autenticados acessam os dados operacionais.
- **RLS (Row Level Security)** habilitado nas tabelas.
- **Políticas**: a migração `20261111000100_acesso_interno.sql` remove acessos anônimos antigos (catálogo/propostas públicos) e mantém leitura/escrita para o papel `authenticated`.
- **Storage**: bucket `imagens-loja` privado (`public = false`), com leitura/gravação de objetos restrita a usuários autenticados. O app gera URL assinada para exibir fotos.
- **Chave publishable**: a chave `sb_publishable_...` fica no front-end por natureza (ela é pública). **A segurança não depende de esconder essa chave**, e sim do RLS + políticas + autenticação.
- **XSS básico**: o app escapa HTML ao renderizar dados (`escapeHTML`) e valida referências de imagem (`safeImage`).

### Importante

- Desative o cadastro público no Supabase Auth (Signups desabilitados).
- Cadastre manualmente apenas as contas da equipe.
- Não use a `service_role` key no front-end.

## Configuração do Supabase

### 1. Criar projeto

Crie um projeto no [Supabase](https://supabase.com) e anote:

- **Project URL** (ex.: `https://xxxx.supabase.co`)
- **Publishable/anon key** (chave pública)

### 2. Aplicar migrações (em ordem)

Execute os arquivos de `supabase/migrations/` no SQL Editor do Supabase, **em ordem cronológica**:

1. `20261101000100_melhorias_controle_loja.sql`
2. `20261111000100_acesso_interno.sql`
3. `20261214000100_indices_desempenho.sql`

Notas:
- Em instalação nova, aplique todas em ordem.
- Se o projeto já existia com a versão que tinha catálogo/propostas públicos, aplique pelo menos a partir de `20261111000100_acesso_interno.sql` para fechar o acesso anônimo.
- A migração de índices (`20261214000100_indices_desempenho.sql`) é segura para reaplicar (`IF NOT EXISTS`).
- Revise o schema remoto antes de aplicar a primeira migração se o seu banco tiver histórico diferente (a própria migração traz essa observação).

### 3. Configurar Auth

No painel do Supabase (Authentication > Providers/Settings):

- desative **Allow new users to sign up** (cadastro público);
- crie os usuários da equipe manualmente (e-mail + senha).

### 4. Bucket de imagens

A migração base provisiona o bucket `imagens-loja`. Confira no Storage:

- bucket: `imagens-loja`
- acesso público: **não** (privado; o app usa signed URL)
- tipos permitidos: `image/jpeg`, `image/png`, `image/webp`, `image/gif`
- limite: 10 MB (no bucket; o app também otimiza antes do envio)

### 5. Configurar o front-end

No arquivo `logica.js`, ajuste as constantes para o seu projeto:

```js
const SUPABASE_URL = 'https://SEU-PROJETO.supabase.co'
const SUPABASE_KEY = 'SUA_PUBLISHABLE_KEY'
```

Use apenas a chave publishable/anon. Nunca coloque a service role no código do navegador.

## Executar localmente

Como é um site estático, basta servir os arquivos por HTTP.

Exemplos:

```bash
# Python
python3 -m http.server 8000

# ou Node (se tiver npx)
npx serve .
```

Depois abra `http://localhost:8000`.

> Dica: evite abrir como `file://` diretamente; servir por HTTP evita problemas de origem/CORS e se aproxima do ambiente real.

## Publicação (deploy)

1. Configure `SUPABASE_URL` e `SUPABASE_KEY` em `logica.js`.
2. Publique os arquivos estáticos (`index.html`, `style.css`, `logica.js`) em um host HTTPS.
3. Garanta que as migrações foram aplicadas no Supabase.
4. Teste login, cadastro de produto com foto, venda, anulação e despesa.

## Uso do sistema

1. **Entrar**: informe e-mail e senha de uma conta de funcionário.
2. **Cadastrar produto**: em Dashboard ou Produtos, clique em “+ Novo Produto”, preencha os campos e adicione fotos.
3. **Editar/excluir**: use os botões no card do produto.
4. **Registrar venda**: clique em “✅ Vendido”, confirme o preço final.
5. **Anular venda**: na aba Vendas, clique em “Anular” (o produto volta ao estoque).
6. **Lançar despesa**: na aba Despesas, clique em “+ Nova despesa”.
7. **Exportar**: use “⬇ Exportar CSV” em Vendas ou Despesas.

## Cálculos financeiros

- **Lucro previsto (produto)** = `preco - custo`.
- **Lucro da venda** = `preco_venda - custo` (calculado no banco).
- **Entradas do mês** = soma de `preco_venda` das vendas não anuladas no mês.
- **Lucro bruto do mês** = soma de `lucro` das vendas não anuladas no mês.
- **Despesas do mês** = soma de `valor` das despesas do mês.
- **Resultado do mês** = `lucro bruto do mês - despesas do mês`.
- **Investimento em estoque** = soma de `custo` dos produtos ainda disponíveis (`vendido = false`).

## Imagens

- O app aceita imagens (`jpg`, `png`, `webp`, `gif`).
- Antes do upload, imagens (exceto GIF) são redimensionadas (máx. 1600px no maior lado) e comprimidas no navegador via `canvas`.
- Os arquivos são enviados ao bucket `imagens-loja` no Supabase Storage.
- O banco guarda a referência/caminho da imagem; a exibição usa URL assinada (bucket privado).

## Observações sobre migrações / legado

- A migração `20261101000100_melhorias_controle_loja.sql` cria estruturas de uma fase anterior que incluía catálogo/propostas (`propostas`, `configuracoes_loja`) e políticas públicas.
- A migração `20261111000100_acesso_interno.sql` **revoga esse acesso público** e deixa o sistema interno (apenas autenticado). A interface atual não usa `propostas` nem `configuracoes_loja`.
- `anular_venda` foi ajustada para aceitar id em texto, tolerando schemas onde `vendas.id` seja UUID ou inteiro.

## Solução de problemas

- **“E-mail ou senha incorretos”**: confirme o usuário no Supabase Auth e se o cadastro público não está bloqueando o fluxo esperado.
- **Erro ao carregar/salvar despesas ou vendas**: verifique se as migrações foram aplicadas (tabelas, coluna `anulada`, RPCs e grants).
- **“Não foi possível registrar/anular a venda…”**: confira se as funções RPC `registrar_venda`/`anular_venda` existem e têm `grant execute` para `authenticated`.
- **Fotos não aparecem/enviam**: confira o bucket `imagens-loja`, políticas de Storage e se o usuário está autenticado.
- **Sessão expira e volta ao login**: comportamento esperado; basta entrar novamente.
- **Dados não aparecem**: confirme `SUPABASE_URL`/`SUPABASE_KEY`, RLS/policies e se está logado com usuário válido.

## Limitações conhecidas / próximos passos possíveis

- O front-end é um único arquivo JS (simples de manter no tamanho atual, mas pode ser modularizado se crescer).
- Não há paginação/filtro por período nas listas (as consultas já têm índices).
- Não há testes automatizados.
- Não há controle de perfis/papéis (qualquer usuário autenticado tem acesso operacional).
- Para maior robustez, pode-se adicionar confirmação de exclusão com mais contexto, auditoria e relatórios por período.

## Licença

Uso interno do projeto Pereira & Alem (defina uma licença se for distribuir).
