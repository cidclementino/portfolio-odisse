# Odisse — site institucional (odisse.com.br)

Site em **Jekyll** no GitHub Pages (publicado pelo GitHub Actions), com os **projetos na nuvem**: a lista,
a ordem, os textos e as imagens ficam numa API própria na Cloudflare
(Worker + KV, a mesma solução do Universo em `marketing-odisse`) e são
geridos pelo painel **odisse.com.br/admin/**, protegido por senha.

## Painel (odisse.com.br/admin/)

Entrada por senha (o secret `SITE_SENHA`). A senha fica lembrada no
navegador até clicar em **Sair**. Depois de 10 senhas erradas seguidas, o mesmo IP fica 15 minutos
sem conseguir entrar (o contador zera com a senha certa ou 15 minutos depois do último erro).

Menu: **Projetos · Notícias · Páginas** | **Métricas · Ajustes** (detalhes em
«Painel: menu e Contato», mais abaixo). As partes principais:

**Projetos**
- A ordem da lista é a ordem da Home: arraste pela alça (⋮⋮) ou use ↑ ↓.
- A chave **No site / Oculto** mostra ou esconde o projeto sem apagá-lo.
- **Editar** abre o projeto em três colunas: informações à esquerda
  (título, endereço, local, ano, área, cliente, tipologia, status, capa da
  Home), a **sequência** ao centro e o **banco de imagens** à direita.
- O banco guarda todas as imagens do projeto. Envie de uma vez (botão
  **+ Enviar** ou soltando arquivos na coluna) e depois arraste cada uma
  para o ponto da sequência onde ela entra — ou use o **+** da miniatura
  para pôr no fim. Os números na miniatura mostram em que posição ela está.
  Tirar uma imagem da sequência (✕, ou arrastá-la de volta ao banco) não a
  apaga; excluir do banco, sim.
- O **+** entre as caixas abre: imagem do banco, do computador ou texto.
  Arraste pelo rótulo da caixa para reordenar, ou use ← →.
- Cada imagem da sequência tem a chave **Imagem / Desenho** (embaixo dela, ao lado da descrição):
  fotos e renders ficam em Imagem (o padrão); plantas, cortes e detalhes, em Desenho. No site, a
  coluna da esquerda do projeto ganha o filtro **Mostrar: Tudo · Imagens · Desenhos · Textos**
  (só aparece quando o projeto tem duas dessas categorias ou mais).
- No celular, a ficha e o filtro ficam recolhidos atrás de dois botões abaixo do título
  (**Ficha** e **Mostrar · Tudo**, que passa a mostrar a escolha); um aberto por vez.
- Cartão de texto em três larguras — **P** (esguio, o padrão), **M** (uma
  coluna larga) e **G** (duas colunas, para textos longos).
- Imagens são convertidas no navegador para WebP em dois tamanhos
  (2400, 1200 e 960 px) antes de subir.
- Texto: cada Enter vira um parágrafo. Campos vazios não aparecem no site.
- **Salvar** (ou Ctrl/Cmd + S). O site atualiza em até 1 minuto.

**Páginas → Sobre** e **Contato**
- Todo o conteúdo das duas páginas: textos, foto do estúdio, núcleos,
  premiações, publicações e as seções do Contato.
- **Equipe**: vem do Universo (universo.odisse.com.br → Equipe), só quem está marcado
  “aparece no site”: foto, cargo e apresentação em português e inglês (sem apresentação
  em inglês, a pessoa aparece sem ela na página em inglês). O Worker lê pelo ponto de
  entrada `Site` do universo-hub e serve as fotos em `/img/u-…`; quando a equipe muda,
  o Universo pede a geração das páginas estáticas. A lista antiga do painel ficou só de
  reserva (se o Universo não responder; e a foto antiga enquanto não houver foto no Universo).
- Nos textos: Enter quebra a linha, linha em branco abre parágrafo,
  `[texto](https://…)` vira link, `**texto**` vira negrito.
- O que vale é sempre a versão da nuvem (Sobre, Contato e Privacidade já foram salvas pelo painel).

**Métricas**
- Visitantes, páginas vistas, projetos abertos, tempo médio, cliques de
  contato (WhatsApp, e-mail, telefone) e quem saiu na primeira página,
  comparados ao período anterior (7, 30 ou 90 dias).
- Visitantes por dia, desempenho de cada projeto (aberturas, pela Home,
  tempo médio, % que viu a sequência até o fim), origens, cliques de saída,
  páginas, cidades, dispositivos e horários.
- Contagem própria, sem cookies: cada pessoa é reconhecida só dentro do
  mesmo dia, por um código anônimo. Robôs e navegadores com o painel
  aberto não entram. O Google Analytics continua ativo (`analytics.js`).

## API (pasta `worker/`)

Worker `site-odisse`, publicado pelo workflow **Publicar API** a cada
mudança em `worker/`. Na primeira publicação ele cria sozinho o namespace
KV `SITE_ODISSE`. Precisa de três secrets no repositório, mais um opcional
(Settings → Secrets and variables → Actions):

| Secret | O que é |
|---|---|
| `CLOUDFLARE_API_TOKEN` | o mesmo token usado no `marketing-odisse` (Workers + KV: editar) |
| `CLOUDFLARE_ACCOUNT_ID` | o mesmo id de conta do `marketing-odisse` |
| `SITE_SENHA` | a senha do painel |
| `GH_DISPATCH_TOKEN` | *opcional* — token do GitHub para o Worker pedir a geração das páginas estáticas a cada gravação (ver abaixo) |

### Publicação do site (páginas estáticas: Google, previews e inglês)

O git guarda só o código. O workflow **Publicar o site** (`.github/workflows/estaticas.yml` — o Worker
chama por esse nome de arquivo) roda `scripts/gerar-estaticas.mjs`, que lê a nuvem e gera
as páginas de cada projeto em português (`/projetos/<slug>/`) e em inglês (`/en/projects/<slug>/`),
o conteúdo de Sobre, Contato, Privacidade e das últimas notícias já desenhado nos dois idiomas
(`_includes/gerado/`), `_data/paginas.json`, `_data/busca.json`, `_data/projetos.json` e as imagens
de preview; em seguida monta o Jekyll e publica no GitHub Pages (Settings → Pages → Source: **GitHub
Actions**). Nada disso é gravado no repositório (está no `.gitignore`). Se a nuvem não responder na
hora, a publicação falha e o site continua na versão anterior. Quando roda:

- a cada push no `main` (mudança de código);

- depois de cada gravação no painel — o **Worker** pede ao GitHub (precisa do secret
  `GH_DISPATCH_TOKEN`); várias gravações seguidas viram no máximo uma execução na fila;
- todo dia às 6h (pedido pelo Worker, para as notícias novas da Elaia) e às 3h17 (agendamento do
  próprio workflow, como reserva);
- à mão em Actions, ou no painel → Ajustes → Busca e compartilhamento → **Atualizar agora**.

Para criar o token: GitHub → Settings → Developer settings → Personal access tokens →
**Fine-grained tokens** → Generate new token. Repository access: **Only select repositories** →
`portfolio-odisse`. Permissions → Repository permissions → **Actions: Read and write**. Copie o
token e crie o secret `GH_DISPATCH_TOKEN` neste repositório; depois rode **Publicar API** (Actions →
Run workflow) para o Worker recebê-lo. Quando o token vencer, gere outro e repita.

### Inglês

Tudo sob `/en/` é inglês: `/en/`, `/en/about/`, `/en/contact/`, `/en/privacy/`,
`/en/projects/<slug>/`. Os endereços dos dois idiomas estão em `_data/rotas.yml` e
`assets/js/i18n.js`. Cada página aponta para a outra versão (`hreflang`) e o sitemap lista as duas.
Textos: botão **EN** em cada aba do painel (vazio = português); títulos e descrições para o Google
em inglês na aba Busca.

### Painel: menu e Contato

Menu: **Projetos · Notícias · Páginas** (Sobre, Contato, Privacidade) | **Métricas · Ajustes** (Busca e
compartilhamento, Histórico e backups). Páginas e Ajustes abrem uma segunda linha com as suas partes.

No Contato, cada seção tem um tipo — **Contato** (e-mail, telefone, WhatsApp), **Endereço** (rua,
caixa postal, bairro, cidade, UF, CEP), **Links** (nome + endereço) ou **Texto** (livre, com links) —
e o título é editado no cabeçalho do próprio cartão (no Sobre, no cabeçalho de cada bloco). O site
monta o texto corrido a partir dos campos (`assets/js/paginas.js`). Os mesmos dados alimentam a
ficha do estúdio para o Google e o botão de WhatsApp da Home. Seções antigas (só título e texto) são
convertidas ao abrir a aba.

### Privacidade e cookies

O Google Analytics e o Google Ads só carregam depois que a pessoa clica em **Aceitar** no aviso de
cookies (`analytics.js`, `_includes/cookies.html`). A política fica em `/privacidade/` (e
`/en/privacy/`), fora do menu do topo — o link está no rodapé, ao lado do link para o painel.
Texto do aviso e da política: painel → Páginas → **Privacidade**.

Endereço: `https://site-odisse.reservaprojectbasework.workers.dev`
(configurado em `assets/js/config.js`).

Limites do plano gratuito da Cloudflare que importam aqui: 1.000 gravações
por dia no KV (cada página vista grava um registro de métrica) e 100.000
leituras. Se o site passar de ~800 páginas vistas por dia, vale ativar o
plano Workers Paid (US$ 5/mês) — nada no código muda.

## Estrutura

```
_config.yml            configuração do Jekyll
_layouts/default.html  casca: nav + conteúdo + rodapé (Home, Sobre, Contato)
_includes/             head, nav, rodapé, busca, cookies, WhatsApp (logo e mão: gerado/logo.svg e gerado/selo.svg)
_data/paginas.json     Sobre, Contato e Privacidade como estão na nuvem (gerado na publicação; fora do git)
_data/esquemas.json    esquema das páginas claras e das escuras: principal e secundário do Estúdio na marca (gerado)
_data/rotas.yml        endereços das páginas fixas em PT e EN
_includes/conteudo-*   corpo das páginas (o mesmo para PT e EN)
_includes/gerado/      Sobre, Contato, Privacidade e notícias já desenhados (gerado na publicação; fora do git)
index.html, sobre.html, contato.html, privacidade.html   páginas em português
projetos/              página de cada projeto (gerado na publicação; fora do git)
en/                    as mesmas páginas em inglês (+ en/projects/, gerado na publicação)
projeto.html           reserva do projeto (/projeto/?p=<endereço>), montada por project.js
404.html               leva endereços de projeto ainda sem página própria para a reserva
admin/                 painel (index.html, app.js, admin.css; paginas-semente.json e busca-semente.json
                       são o ponto de partida das abas que ainda não foram salvas)
assets/js/             config (endereço da API), projetos (leitura e desenho), paginas (Sobre e
                       Contato), busca (ficha para o Google), i18n (inglês), metricas (coleta),
                       marks (logos)
assets/og/             imagens de preview (gerado na publicação; fora do git)
scripts/               gerador das páginas estáticas (roda na publicação)
assets/fonts/          Inter variável (só o painel; o site usa as fontes da marca)
styles.css             todo o CSS do site
worker/                API Cloudflare Worker + KV
```

## Identidade

- **Cores, fontes e estilos de texto vêm da marca** (`https://marca.odisse.com.br/v1/marca.css`, ligada em
  `_includes/head.html` antes do `styles.css`). O `styles.css` não tem cor nem tamanho de texto fixo.
- **Esquemas**: as páginas claras usam o esquema principal do Estúdio e as escuras (as que têm `escura: true`), o secundário,
  escolhidos em Universo › Marca › Núcleos (`_data/esquemas.json`, gerado). Cada peça usa um papel (`--fundo`, `--texto`, `--acento`…).
- **Estilos de texto**: `data-estilo` no HTML (inclusive no que é desenhado por `assets/js/`). Nome do projeto e
  títulos do Sobre e do Contato: Título de seção, sempre em 22 px (`--titulo-secao` no `styles.css`). Lugar, campos
  da ficha e créditos do rodapé: Apoio. Menu e filtro: Rótulo. Textos: Corpo.
- Coda e Public Sans no site; a **Inter** (`assets/fonts/`) ficou só para o painel (`admin/`).
- **Vêm da marca** (`marca-odisse`, editada em Universo › Marca), na publicação (`scripts/gerar-estaticas.mjs`): logo do
  topo (slot `logos/odisse-estudio-01.svg`), mão do rodapé (selo do Estúdio), nome, descrição, fundadores, e-mail,
  telefone, endereço e redes. Salvar a marca ou substituir um SVG no Universo pede a publicação do site sozinho.
  O favicon e as cores (`marca.css`) são lidos direto de marca.odisse.com.br. Regras em `worker/marca.js`; no painel,
  esses campos aparecem só para leitura, e a cópia guardada nele é a reserva.
- Palavra **ODISSE** no topo e **selo da mão** no rodapé, na cor de texto do esquema.
- **Pontos**: nos quatro cantos de cada capa da inicial, na proporção das publicações (10 px a 20 px do canto em
  1080) e na cor do fundo do esquema. Só CSS (`.gallery__thumb::after`).
- **Rodapé** (`_includes/footer.html`): mão, contatos e créditos. E-mail, telefone, endereço e redes vêm do painel
  (Páginas → Contato) na publicação; na página de Contato não se repetem.
- **Margem lateral** única (`--gutter`, de 20 a 40 px): cabeçalho, galeria, projeto, rodapé e atalhos.

## Home: projeto aberto e rolagem (computador)

- Lista: só as capas. Nome e local aparecem ao lado quando o cursor pousa na capa (ou com o foco do teclado);
  só a capa reage, não as laterais vazias da linha. No celular os nomes ficam sempre visíveis. O nome quebra em quantas linhas precisar. Em telas médias a capa se desloca para a esquerda
  (e só depois diminui) para a coluna do nome nunca ficar menor que a palavra mais longa (`--nome-w`). Até
  780 px, o nome fica abaixo da capa, alinhado à esquerda.
- Vista em galeria: só as capas (o nome fica no `alt` da imagem).
- Com um projeto aberto na lista, a roda rola a página até a faixa do projeto chegar ao centro da tela
  e para ali (encaixe); a partir daí, a roda move a sequência. Afastando-se do projeto, ou no centro sem
  nada a ver naquela direção, a página rola livre.
- Cada gesto tem um destino só (no trackpad, a inércia faz parte do gesto): o que encaixou não mexe no
  projeto, e o que chegou ao fim da sequência não vaza para a página.
- Mouse comum: cada clique da roda leva ao item seguinte, centralizado (também na página do projeto);
  trackpad: rolagem contínua. Trackpad de lado e Shift + roda movem o projeto em qualquer posição.
- Projeto no centro: os pontinhos da base ganham contraste. Projeto que sai inteiro da tela recolhe
  sozinho, sem mexer no que está à vista.
- Código: `gallery.js` (wirePanel), `project.js` e `Odisse.projetos.roda` em `assets/js/projetos.js`.
- Clique numa imagem da sequência (Home e página do projeto) amplia em tela cheia, na versão de
  2400 px (`assets/js/ampliar.js`): setas passam pelas imagens visíveis (respeitando o filtro), clique
  amplia 2,5× no ponto, roda e pinça dão zoom, arrastar move a imagem ampliada, Esc fecha. Clique fora
  das imagens continua recentralizando o projeto; clique duplo fora delas fecha.
- Voltar à Home pelo botão Voltar do navegador devolve a posição na lista (guardada ao sair, pelo
  projeto que estava no topo da tela).
- Botão do WhatsApp (`_includes/whatsapp.html`): no dock da Home e na página do projeto.
- Projeto aberto na Home fica no endereço (`/?p=<slug>`, `/en/?p=<slug>`): Voltar do navegador fecha,
  recarregar mantém, link compartilhado abre a Home com o projeto aberto (no celular e na galeria, leva
  à página do projeto). As páginas próprias (`/projetos/<slug>/`) seguem sendo o endereço oficial; o
  canonical da Home não muda.
- A Home já vem com a lista de projetos da última publicação no HTML (`_data/lista.json`, gerado; ver
  `_includes/conteudo-home.html`): aparece na primeira visita sem esperar a nuvem, que é consultada em
  seguida e atualiza a cópia guardada no navegador para a próxima visita.
- Mouse comum: um item por clique da roda (eventos repetidos do mesmo clique, em até 280 ms, são
  ignorados). No fim da sequência (card de outros projetos à direita), a rodada seguinte volta a rolar
  a página.
