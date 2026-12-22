# AniVerse 🎌

Catálogo de animes moderno, responsivo e instalável (PWA), com **dados reais da
[AniList GraphQL API](https://docs.anilist.co/)**, lista pessoal, favoritos,
controle de episódios e dashboard — interface 100% em português.

> **Sem streaming pirata.** A AniList fornece metadados (capas, sinopses, notas,
> personagens, trailer oficial quando existe), não os vídeos dos episódios.
> O AniVerse não inventa URLs de streaming. A arquitetura já deixa espaço para
> uma futura integração com um serviço de streaming **licenciado**.

## O que tem

- **Início** com banner do anime em destaque e as seções: 🔥 populares,
  ⭐ mais bem avaliados, 🆕 lançamentos, 📺 em exibição, 🎬 filmes,
  ❤️ recomendados e 📅 próximos lançamentos — tudo da AniList.
- **Busca** com sugestões enquanto digita, debounce e filtros por gênero, ano,
  nota mínima, formato, status, temporada e ordenação, com paginação
  (“Carregar mais”).
- **Detalhes** de cada anime: capa, banner, títulos, sinopse, nota, episódios,
  duração, data, status, gêneros, estúdio, trailer oficial (YouTube, quando a
  AniList traz), personagens, relacionados e recomendações.
- **Botões** ❤️ Favoritar, ✅ Já assisti, 📺 Quero assistir, 🔄 Estou assistindo
  (+ pausar/abandonar).
- **Minha Lista** dividida em Assistindo, Quero assistir, Concluídos, Pausados,
  Abandonados e Favoritos, com **dashboard** (animes na lista, favoritos,
  concluídos, episódios assistidos, tempo estimado) e **próximos episódios**
  de quem você está assistindo.
- **Episódios e progresso**: grade de episódios, marcar até onde assistiu,
  próximo episódio, barra de progresso.
- **Mobile estilo aplicativo**: menu inferior, cards adaptados, rolagem
  horizontal nas categorias e **PWA instalável** (manifest, ícones próprios,
  service worker, offline básico do app shell).
- **Cache** das consultas AniList (memória + localStorage com validade),
  tratamento de erro e do limite de requisições (429) com nova tentativa,
  skeletons de carregamento.

## Tecnologias

React + Vite + Tailwind CSS + JavaScript · AniList API · Supabase
(Auth + Postgres com Row Level Security) · Vercel · PWA.

## Rodar no seu PC (teste rápido, sem Supabase)

Sem as variáveis do Supabase, o AniVerse roda em **modo local**: favoritos,
lista e progresso ficam salvos só no aparelho (localStorage), e a tela de
Perfil avisa isso. É o jeito de testar antes de ligar o banco.

```bash
npm install
npm run dev
```

Abra o endereço que o Vite mostrar (geralmente http://localhost:5173).

Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

## Ligar o Supabase (contas + sincronização)

⚠️ **Limite do plano Free:** cabem **2 projetos ativos**. Se os dois já estão
em uso, criar o do AniVerse exige pausar um deles (o pausado fica sem banco
até ser restaurado) ou fazer upgrade.

> **Decisão do Kauan (22/12/2026), para a etapa de deploy:** pausar o
> **Arena Replay** no Supabase para liberar a vaga do Free para o AniVerse,
> ciente de que o Arena fica sem banco até restaurar. O NexAgenda não mexe.
> Nada foi pausado ainda — isso é o próximo passo autorizado quando o
> AniVerse estiver pronto para subir.

Passo a passo:

1. No [Supabase](https://supabase.com), crie o projeto **aniverse**
   (região South America / São Paulo, se disponível).
2. Abra **SQL Editor**, cole todo o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Isso cria `profiles` e `user_anime` com Row Level Security por usuário.
3. Em **Authentication → Providers**, deixe **Email** ativado.
   Em **Authentication → URL Configuration**, cadastre a URL do site
   (a da Vercel) como Site URL para o link de recuperação de senha funcionar.
4. Em **Project Settings → API**, copie a **Project URL** e a chave
   **anon public**. Nunca use a `service_role` no frontend.
5. Copie `.env.example` para `.env.local` e preencha:

   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
   ```

6. Rode `npm run dev` de novo: agora a tela de Perfil mostra
   Entrar / Criar conta / Recuperar senha, e a lista sincroniza com a conta.

## Publicar na Vercel

1. Suba este projeto para um repositório no GitHub (sem `.env.local` —
   ele já está no `.gitignore`).
2. Na [Vercel](https://vercel.com), **Add New → Project** e importe o repositório.
   O framework **Vite** é detectado sozinho (`npm run build`, saída `dist`).
3. Em **Settings → Environment Variables**, cadastre
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (Production e Preview).
4. **Deploy**. O `vercel.json` já cuida das rotas da SPA e dos cabeçalhos
   do service worker/manifest.
5. Volte no Supabase (**Authentication → URL Configuration**) e coloque a URL
   final da Vercel como Site URL.
6. Teste no celular: abra o link, toque em **Instalar app**
   (Android/Chrome) ou **Compartilhar → Adicionar à Tela de Início** (iPhone).

## Estrutura

```
aniverse/
├── index.html                  # título, manifest, ícones
├── public/
│   ├── manifest.webmanifest    # PWA
│   ├── sw.js                   # service worker (offline básico)
│   └── icons/                  # ícones do app
├── src/
│   ├── App.jsx                 # navegação, home, estado do usuário
│   ├── components/
│   │   ├── Card.jsx            # cards, fileiras, skeletons
│   │   ├── Detail.jsx          # página de detalhes
│   │   ├── Episodes.jsx        # progresso de episódios
│   │   ├── Search.jsx          # busca + filtros + paginação
│   │   ├── MyList.jsx          # Minha Lista + dashboard
│   │   └── Auth.jsx            # login/cadastro/perfil
│   └── lib/
│       ├── anilist.js          # queries GraphQL, cache, 429, traduções
│       ├── store.js            # lista local ou Supabase
│       └── supabaseClient.js   # cliente Supabase (só chave anon)
├── supabase/schema.sql         # tabelas + RLS
├── .env.example
└── vercel.json
```

## Observações honestas

- As sinopses vêm da AniList e podem estar em inglês; a interface é pt-BR.
- A AniList tem limite de requisições por minuto; o app usa cache e espera
  automaticamente quando recebe 429.
- No modo local, limpar os dados do navegador apaga a lista daquele aparelho.
  Com Supabase, a lista fica na conta.
- Avatar é por URL de imagem ou iniciais (sem upload de arquivo nesta versão).
