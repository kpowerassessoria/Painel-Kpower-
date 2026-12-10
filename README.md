# Painel Operacional KPower — versão Vercel + Supabase

Port fiel do painel do Muse ("Painel Operacional KPower"): o mesmo
código React da tela (App.tsx), o mesmo tema (theme.css, fonte Archivo,
âmbar #D99C27, brilho âmbar permanente, giro 360° do menu em 0,95s,
cards subindo 10px com zoom 1.06), o mesmo gráfico Growth Rate em
Recharts com as quantidades reais por mês e o mesmo Kanban com arrastar
pelo mouse. A única coisa que muda é a origem dos dados: em vez do
banco interno do Muse, tudo é lido e escrito ao vivo nas tabelas do
Supabase criadas pelo `schema.sql` (1 cliente Felipe Lopes, 4 tarefas,
3 recargas de R$ 620, 6 follow-ups, prospecção 1.255 no total, 4
campanhas, 2 da equipe, 14 logs). Nenhum cliente, valor ou data foi
inventado.

## O que precisa estar pronto antes

1. **Supabase** — projeto "Painel Kpower" já criado, com o `schema.sql`
   já rodado (tabelas + dados) e o `fix-permissoes.sql` já rodado
   (permissão de leitura/escrita para usuários logados).
2. **Login por e-mail no Supabase** — em **Authentication → Providers
   → Email**, deixe o e-mail ativado e desative **"Confirm email"**
   para entrar direto sem confirmar o e-mail.
3. **A URL e a chave publicável** — em **Settings → API Keys**: copie
   a **Project URL** (ex.: `https://xxxx.supabase.co`) e a **chave
   publicável (anon)**. Nunca use a chave secreta (`service_role` /
   `sb_secret_`): ela não entra neste painel.

## Passo 1 — Colocar o código no GitHub

1. Entre no GitHub (https://github.com) com a sua conta.
2. Abra o repositório `Painel-Kpower-` (ou crie um novo chamado
   `painel-kpower`).
3. Clique em **uploading an existing file**.
4. Arraste para lá **todos os arquivos desta pasta** (`index.html`,
   `package.json`, `package-lock.json`, `vite.config.ts`,
   `tsconfig.json`, `build.js`, `vercel.json`, `.gitignore`,
   `README.md`, a pasta `public/` e a pasta `src/` com tudo dentro) e
   clique em **Commit changes**. Não suba `node_modules/` nem `dist/`.

## Passo 2 — Importar na Vercel

1. Entre na Vercel (https://vercel.com/signup) com a sua conta.
2. No painel da Vercel, clique em **Add New → Project**.
3. Escolha **Import** no repositório `Painel-Kpower-`. Se a Vercel
   pedir acesso ao GitHub, autorize.
4. Na tela de configuração, deixe como está (o `vercel.json` já diz o
   que fazer: `node build.js && npm run build`, saída em `dist/`).
5. **Antes de clicar em Deploy**, abra **Environment Variables** e
   adicione as 2 variáveis, uma por uma:
   - **Key:** `NEXT_PUBLIC_SUPABASE_URL` — **Value:** a Project URL do Supabase
   - **Key:** `NEXT_PUBLIC_SUPABASE_ANON_KEY` — **Value:** a chave publicável (anon) do Supabase
   - Marque **Production**, **Preview** e **Development** nas duas.
6. Clique em **Deploy** e espere terminar. A Vercel vai mostrar o
   endereço do painel (algo como `https://painel-kpower.vercel.app`).

## Passo 3 — Primeiro acesso

1. Abra o endereço da Vercel.
2. Na tela de login, digite seu e-mail e uma senha e clique em **Criar
   conta**. Depois use **Entrar** com o mesmo e-mail e senha.
3. O painel abre com os dados que já estão no Supabase: Felipe Lopes,
   as 4 tarefas, as recargas, os follow-ups e a prospecção.

## Se mudar uma variável de ambiente depois

Mudar a variável sozinha não muda o site que já está no ar: o valor só
entra no site quando ele é construído de novo. Depois de salvar a
variável, vá em **Deployments**, clique nos três pontinhos do último
deploy e clique em **Redeploy**.

## Como funciona o login

O login usa o Supabase Auth. A conta é criada na tela do próprio
painel, com e-mail e senha, e fica guardada no Supabase — não há senha
escrita no código e não há conta de demonstração. Quem não tiver conta
não entra. O botão **Sair** fica no fim do menu lateral.

## Atenção ao plano da Vercel

O plano **Hobby (grátis)** da Vercel é só para uso pessoal e não
comercial. O painel é da KPower, uma empresa, então pelas regras da
Vercel o plano correto para uso comercial é o **Pro, US$ 20 por pessoa
que publica, por mês**. Dá para testar no Hobby, mas para usar o painel
como ferramenta da empresa o certo é o Pro.

## Limitações conhecidas

- **Fotos da equipe:** as fotos do painel do Muse não vieram para o
  Supabase (ficavam guardadas dentro do Muse, sem link). Na versão
  nova, suba a foto de novo em cada card da Equipe — ela é guardada no
  Supabase (como data URL na coluna `photo_url`).
- **Cores da equipe:** o Supabase guarda Kayky com card verde e
  Eduardo com card azul (é assim que está no painel hoje). O código
  respeita o valor guardado, não força o contrário.
- **Prospecção automática:** este painel não registra prospecção
  sozinho. O histórico por dia vem da tabela `daily_prospection` do
  Supabase. Quando houver novos envios no Instagram, eles precisam ser
  lançados nessa tabela (ou por uma automação futura) para o
  "Prospectados hoje" atualizar.
- **E-mail de confirmação:** se o Supabase estiver com "Confirm
  email" ativado, a conta nova precisa confirmar o e-mail antes de
  entrar.
