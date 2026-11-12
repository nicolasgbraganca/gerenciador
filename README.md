# Pereira & Alem — Controle da loja

Aplicação interna para funcionários controlarem produtos em estoque, valores pagos, preços de venda, vendas e despesas.

## Preparar o Supabase

1. Em uma instalação nova, aplique as migrações SQL em `supabase/migrations/` em ordem cronológica. Se a migração inicial já foi aplicada, aplique apenas `20261111000100_acesso_interno.sql`.
2. No Supabase Auth, desative a criação pública de contas e cadastre uma conta para cada funcionário autorizado.
3. Faça login com uma dessas contas. Produtos, vendas, despesas e fotos exigem uma sessão autenticada.
4. Publique os arquivos estáticos em um host HTTPS. A chave `publishable` usada no navegador é pública por definição; o isolamento dos dados é feito pelas políticas RLS do banco.

O resultado mensal mostrado no painel é calculado como lucro bruto das vendas não anuladas menos despesas registradas no mês. O investimento em estoque soma o custo dos produtos ainda disponíveis.
