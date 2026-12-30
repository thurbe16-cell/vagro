# VAgro

Gestão rural: lavoura, gado de leite, gado de corte, financeiro, estoque, máquinas, tarefas e relatórios em PDF.

## Colocar no ar
1. No Supabase, criar o projeto `VAgro` (região São Paulo) e aplicar, nesta ordem, `supabase/migrations/001_vagro.sql` e `002_copia_semanal.sql` (cópia de segurança todo domingo).
2. Publicar a função `supabase/functions/ativar-acesso` com a verificação de JWT desligada: ela mesma confere o código de ativação. As chaves novas do Supabase não são JWT, por isso a verificação da plataforma não serve aqui.
3. Preencher `public/config.js` com o endereço do projeto e a chave pública (publishable).
4. `npm install`, `npx vite build`, compactar o conteúdo de `dist` em um .zip e enviar no Cloudflare Pages, projeto `vagro` (Create deployment). Endereço oficial: https://vagro.pages.dev
5. Gerar o código do primeiro acesso no editor SQL: `select privado.novo_codigo('consultor@exemplo.com', 'admin');`
   O código vale 7 dias e serve uma vez. O consultor escolhe a própria senha em "Primeiro acesso".

Nunca coloque a chave secreta (service role) no app.

## Testes
- `node testes/banco.mjs`: regras, integrações e permissões do banco.
- `npx vite build --mode previa && node testes/telas.mjs`: telas em computador, tablet e celular, e os fluxos principais.
- `node testes/api-real.mjs`: versão final contra Postgres e PostgREST locais.

## Regras que valem a pena conhecer
- Compra de insumo sai do caixa na compra, mas só vira custo quando é usada. Assim nada conta duas vezes.
- Registros gerados por outro módulo guardam a origem e só mudam por ela.
- Nada é apagado: tudo vai para a lixeira e fica no histórico.
