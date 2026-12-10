# Painel Operacional KPower — versão Vercel + Supabase

Versão do painel que mora fora do Muse, com login de verdade (e-mail e senha, pelo Supabase Auth) e dados no Supabase. O visual é o mesmo do painel do Muse: fundo preto, texto branco, amarelo/âmbar **#D99C27**, menu à esquerda com Visão Geral (Dashboard, Prospecção), Comercial (Entrada de Cliente, Contratos, Orçamento), Operação (Clientes, Kanban, Recarga) e Sistema (Logs, Equipe).

Os dados **não** ficam no código: tudo é lido e escrito ao vivo nas tabelas do Supabase criadas pelo `schema.sql` (1 cliente Felipe Lopes, 4 tarefas, 3 recargas de R$ 620, 6 follow-ups, prospecção 1.255 no total, 4 campanhas, 2 da equipe, 14 logs). Nenhum cliente, valor ou data foi inventado.

## O que precisa estar pronto antes

1. **Supabase** — projeto "Painel Kpower" já criado, com o `schema.sql` já rodado (tabelas + dados). Se ainda não rodou, rode antes de subir na Vercel.
2. **Login por e-mail no Supabase** — no Supabase, vá em **Authentication → Providers → Email** e deixe o provedor de e-mail ativado. Se quiser entrar sem confirmar o e-mail, desative a opção **"Confirm email"** nessa mesma tela (senão, depois de criar a conta, confirme pelo e-mail que o Supabase mandar).
3. **A URL e a chave publicável** — no Supabase, **Settings → API Keys**: copie a **Project URL** (ex.: `https://xxxx.supabase.co`) e a **chave publicável (anon)**. Nunca use a chave secreta (`service_role` / `sb_secret_`): ela não entra neste painel.

## Passo 1 — Colocar o código no GitHub

1. Entre no GitHub (https://github.com) com a sua conta. Se ainda não tiver conta, crie uma com o seu e-mail.
2. Clique em **New repository**, dê o nome `painel-kpower`, deixe **Public** ou **Private** (tanto faz, o código não tem nenhuma chave dentro) e clique em **Create repository**.
3. Na página do repositório, clique em **uploading an existing file**.
4. Arraste para lá **todos os arquivos desta pasta** (`index.html`, `app.js`, `styles.css`, `config.js`, `build.js`, `package.json`, `vercel.json`, `.gitignore`, `README.md`) e clique em **Commit changes**.

## Passo 2 — Importar na Vercel

1. Entre na Vercel (https://vercel.com/signup) com a sua conta. Se ainda não tiver, crie uma — o cadastro pode ser com o GitHub, o que facilita.
2. No painel da Vercel, clique em **Add New → Project**.
3. Escolha **Import** no repositório `painel-kpower` do GitHub. Se a Vercel pedir acesso ao GitHub, autorize.
4. Na tela de configuração, deixe como está (o `vercel.json` já diz o que fazer: rodar `node build.js`). Não mude o Framework.
5. **Antes de clicar em Deploy**, abra **Environment Variables** e adicione as 2 variáveis, uma por uma:
   - **Key:** `NEXT_PUBLIC_SUPABASE_URL` — **Value:** a Project URL do Supabase
   - **Key:** `NEXT_PUBLIC_SUPABASE_ANON_KEY` — **Value:** a chave publicável (anon) do Supabase
   - Marque **Production**, **Preview** e **Development** nas duas.
6. Clique em **Deploy** e espere terminar. A Vercel vai mostrar o endereço do painel (algo como `https://painel-kpower.vercel.app`).

## Passo 3 — Primeiro acesso

1. Abra o endereço da Vercel.
2. Na tela de login, digite seu e-mail e uma senha e clique em **Criar conta**. Depois use **Entrar** com o mesmo e-mail e senha.
3. O painel abre com os dados que já estão no Supabase: Felipe Lopes, as 4 tarefas, as recargas, os follow-ups e a prospecção.

## Se mudar uma variável de ambiente depois

Mudar a variável sozinha não muda o site que já está no ar: o valor só entra no site quando ele é construído de novo. Depois de salvar a variável, vá em **Deployments**, clique nos três pontinhos do último deploy e clique em **Redeploy**.

## Como funciona o login

O login usa o Supabase Auth. A conta é criada na tela do próprio painel, com e-mail e senha, e fica guardada no Supabase — não há senha escrita no código e não há conta de demonstração. Quem não tiver conta não entra.

## Atenção ao plano da Vercel

O plano **Hobby (grátis)** da Vercel é só para uso pessoal e não comercial. O painel é da KPower, uma empresa, então pelas regras da Vercel o plano correto para uso comercial é o **Pro, US$ 20 por pessoa que publica, por mês**. Dá para testar no Hobby, mas para usar o painel como ferramenta da empresa o certo é o Pro.

## Limitações conhecidas

- **Fotos da equipe:** as fotos do painel do Muse não vieram para o Supabase (ficavam guardadas dentro do Muse, sem link). Na versão nova, suba a foto de novo em cada card da Equipe — ela é guardada no Supabase.
- **Cores da equipe:** o Supabase guarda Kayky com card verde e Eduardo com card azul (é assim que está no painel hoje). O código respeita o valor guardado, não força o contrário.
- **Prospecção automática:** este painel não registra prospecção sozinho. O histórico por dia vem da tabela `daily_prospection` do Supabase. Quando houver novos envios no Instagram, eles precisam ser lançados nessa tabela (ou por uma automação futura) para o "Prospectados hoje" atualizar.
- **E-mail de confirmação:** se o Supabase estiver com "Confirm email" ativado, a conta nova precisa confirmar o e-mail antes de entrar.
