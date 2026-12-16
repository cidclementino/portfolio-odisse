// Gera, a partir da nuvem, o que o Google e os previews de link precisam ler sem
// executar JavaScript:
//   projetos/<slug>/index.html     -> página própria de cada projeto visível, com o conteúdo no HTML
//   en/projects/<slug>/index.html  -> a mesma página, em inglês
//   assets/og/<ref>.jpg            -> imagens de preview (1200 × 630, JPEG)
//   _data/marca.json, _includes/gerado/logo.svg e avatar.svg -> nome, dados e logos da marca (marca-odisse)
//   _data/busca.json               -> ficha do estúdio, títulos/descrições (PT e EN), imagem padrão (aba Busca)
//   _data/projetos.json            -> lista para o sitemap e a lista sem JavaScript da Home
//   _data/paginas.json             -> Sobre, Contato e Privacidade como estão na nuvem (reserva e aviso de cookies)
//   _includes/gerado/*.html        -> conteúdo de Sobre, Contato, Privacidade e das últimas notícias, já
//                                     desenhado em PT e EN (com os mesmos desenhos de assets/js/paginas.js)
// Roda no workflow "Páginas estáticas": quando algo é salvo no painel (o Worker pede), uma vez por dia
// e à mão em Actions.
// Uso: node scripts/gerar-estaticas.mjs   (API=https://… para outra nuvem)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';
import { paginaComMarca } from '../worker/marca.js';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const API = (process.env.API || 'https://site-odisse.reservaprojectbasework.workers.dev').replace(/\/$/, '');
const SITE = 'https://www.odisse.com.br';
const OG_DIR = path.join(RAIZ, 'assets/og');
const PROJ_DIR = path.join(RAIZ, 'projetos');
const PROJ_EN = path.join(RAIZ, 'en/projects');

async function pegar(caminho) {
  const r = await fetch(API + caminho);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${caminho}: HTTP ${r.status}`);
  return r.json();
}

// ---- marca (marca-odisse): odisse.json, logo do topo e mão do rodapé. No workflow, vem de uma cópia do
// repositório (MARCA_DIR), para a publicação pedida pelo Universo logo depois de salvar já sair com o dado novo;
// fora dele, de marca.odisse.com.br. Os arquivos são os slots, que nunca mudam.
async function daMarca(arq) {
  if (process.env.MARCA_DIR) return fs.readFileSync(path.join(process.env.MARCA_DIR, arq), 'utf8');
  const r = await fetch(`https://marca.odisse.com.br/${arq}`);
  if (!r.ok) throw new Error(`marca ${arq}: HTTP ${r.status}`);
  return r.text();
}
const marca = JSON.parse(await daMarca('odisse.json'));
// SVG pronto para entrar no HTML: sem tamanho fixo (o CSS dá a altura) e com ids e classes só dele
function svgNaPagina(svg, prefixo) {
  const px = (n) => `${prefixo}-${n}`;
  let s = svg.replace(/<\?xml[^>]*\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  s = s.replace(/\sid="([^"]+)"/g, (_, n) => ` id="${px(n)}"`).replace(/url\(#([^)]+)\)/g, (_, n) => `url(#${px(n)})`)
    .replace(/href="#([^"]+)"/g, (_, n) => `href="#${px(n)}"`).replace(/\sclass="([^"]+)"/g, (_, c) => ` class="${c.trim().split(/\s+/).map(px).join(' ')}"`)
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, b) => a + css.replace(/\.([A-Za-z_][\w-]*)(?=[^{}]*\{)/g, (m, n) => `.${px(n)}`) + b);
  return s.replace(/<svg\b([^>]*)>/, (_, at) => {
    const num = (k) => (at.match(new RegExp(`\\s${k}="([\\d.]+)`)) || [])[1];
    const caixa = /viewBox=/.test(at) ? '' : ` viewBox="0 0 ${num('width')} ${num('height')}"`;
    const cor = /\sfill=/.test(at) ? '' : ' fill="currentColor"';
    return `<svg${at.replace(/\s(width|height|role|aria-[a-z]+|focusable)="[^"]*"/g, '')}${caixa}${cor} aria-hidden="true" focusable="false">`;
  });
}

// os mesmos desenhos de HTML do site (assets/js/i18n.js, projetos.js e paginas.js), um contexto
// por idioma — a página gerada é idêntica à que o navegador montaria
function contexto(lang) {
  const caminho = lang === 'en' ? '/en/' : '/';
  const janela = { Odisse: { API } };
  const ctx = vm.createContext({
    window: janela, console, URL, URLSearchParams,
    location: { pathname: caminho, search: '', hash: '', host: 'www.odisse.com.br', href: SITE + caminho, replace() {} },
    navigator: { userAgent: 'gerador' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { referrer: '', documentElement: { classList: { add() {}, contains: () => false }, lang: '' } },
  });
  for (const arq of ['assets/js/i18n.js', 'assets/js/projetos.js', 'assets/js/paginas.js']) {
    vm.runInContext(fs.readFileSync(path.join(RAIZ, arq), 'utf8'), ctx, { filename: arq });
  }
  return janela.Odisse;
}
const LANG = { pt: contexto('pt'), en: contexto('en') };
const P = LANG.pt.projetos;

const limpar = (t) => String(t || '').replace(/\s+/g, ' ').trim();
function resumir(t, max = 155) {
  t = limpar(t);
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  return corte.slice(0, corte.lastIndexOf(' ') > 80 ? corte.lastIndexOf(' ') : corte.length).replace(/[,;:—–-]$/, '') + '…';
}
const j = (v) => JSON.stringify(v); // YAML aceita JSON

// ---- imagens de preview
const ogUsadas = new Set();
async function ogDe(ref) {
  if (!ref) return null;
  const arq = `${ref}.jpg`;
  ogUsadas.add(arq);
  const destino = path.join(OG_DIR, arq);
  if (!fs.existsSync(destino)) {
    let r = await fetch(`${API}/img/${encodeURIComponent(ref)}`);
    if (!r.ok) r = await fetch(`${API}/img/${encodeURIComponent(ref)}-m`);
    if (!r.ok) { console.log(`  sem imagem para o preview: ${ref}`); ogUsadas.delete(arq); return null; }
    const buf = Buffer.from(await r.arrayBuffer());
    const jpg = await sharp(buf).resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    fs.writeFileSync(destino, jpg);
    console.log(`  preview ${arq}: ${Math.round(jpg.length / 1024)} KB`);
  }
  return `/assets/og/${arq}`;
}

// ---- dados
const lista = (await pegar('/api/projetos')) || [];
const buscaSemente = JSON.parse(fs.readFileSync(path.join(RAIZ, 'admin/busca-semente.json'), 'utf8'));
const busca = paginaComMarca('busca', (await pegar('/api/paginas/busca')) || buscaSemente, marca);
console.log(`${lista.length} projetos visíveis`);

fs.mkdirSync(OG_DIR, { recursive: true });
for (const d of [PROJ_DIR, PROJ_EN]) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

const est = busca.estudio || {};
const NOME = limpar(est.nome);
const NOME_EN = limpar(marca.nome_completo_en) || NOME;
const dadosProjetos = [];
let primeiraOg = null;

for (const r of lista) {
  const p = await pegar(`/api/projetos/${encodeURIComponent(r.slug)}`);
  if (!p) continue;
  const imgs = (p.secoes || []).filter((s) => s.tipo === 'imagem' && s.ref);
  const capa = p.capa?.ref ? p.capa : imgs[0];
  const og = await ogDe(capa?.ref);
  primeiraOg ||= og;
  const altCapa = limpar(imgs.find((s) => s.ref === capa?.ref)?.alt) || p.titulo;
  const altCapaEn = limpar(imgs.find((s) => s.ref === capa?.ref)?.alt_en) || altCapa;

  for (const lang of ['pt', 'en']) {
    const en = lang === 'en';
    const L = LANG[lang].projetos;
    const tr = (o, k) => limpar(L.tr(o, k));
    const titulo = tr(p, 'titulo') || p.titulo;
    const primeiroTexto = (p.secoes || []).map((s) => (s.tipo === 'texto' ? tr(s, 'texto') : '')).find(Boolean);
    const local = tr(p, 'local');
    const descricao = resumir(en ? p.descricao_en : p.descricao) || resumir(primeiroTexto) || (en
      ? `${titulo}${local ? `, ${local}` : ''}. A project by ${NOME_EN}.`
      : `${titulo}${local ? `, ${local}` : ''}. Projeto do ${NOME}.`);
    const caminho = en ? `/en/projects/${p.slug}/` : `/projetos/${p.slug}/`;
    const outro = en ? `/projetos/${p.slug}/` : `/en/projects/${p.slug}/`;
    const url = SITE + caminho;

    const ld = {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      name: titulo,
      description: descricao,
      url,
      inLanguage: en ? 'en' : 'pt-BR',
      ...(p.ano ? { dateCreated: String(p.ano) } : {}),
      ...(local ? { locationCreated: { '@type': 'Place', name: local } } : {}),
      ...(p.tipologia ? { genre: tr(p, 'tipologia') } : {}),
      creator: { '@type': 'Organization', name: NOME, url: `${SITE}/` },
      image: imgs.slice(0, 12).map((s) => ({
        '@type': 'ImageObject', contentUrl: P.img(s.ref, 'm'), ...(tr(s, 'alt') ? { description: tr(s, 'alt') } : {}),
      })),
    };

    const corpo = `<div class="project is-ready" id="conteudo" tabindex="-1">
  <aside class="project__sidebar">
    <div>${L.titulo(p)}${L.abas(p)}${L.meta(p)}${L.filtro(p)}</div>
  </aside>
  <div class="project__spreads" tabindex="0" role="region" aria-label="${L.esc(titulo)}">${L.spreads(p)}</div>
  <div class="project__dots"></div>
</div>`;

    const pagina = `---
layout: projeto
permalink: ${caminho}
pagina: projeto
lang: ${lang}
alt: ${outro}
slug: ${j(p.slug)}
atualizado: ${j(p.atualizado || '')}
seo_titulo: ${j(`${titulo} — Odisse`)}
seo_descricao: ${j(descricao)}
${og ? `og_imagem: ${j(og)}\nog_imagem_alt: ${j(en ? altCapaEn : altCapa)}\n` : ''}ld_projeto: ${j(ld)}
---
{%- comment -%} Gerado por scripts/gerar-estaticas.mjs — não editar à mão (é regravado a partir do painel). {%- endcomment -%}
{% raw %}
${corpo}
{% endraw %}
`;
    const dir = path.join(en ? PROJ_EN : PROJ_DIR, p.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), pagina);
  }
  dadosProjetos.push({
    slug: p.slug, titulo: p.titulo, titulo_en: limpar(p.titulo_en), local: p.local || '', local_en: limpar(LANG.en.projetos.tr(p, 'local')),
    atualizado: p.atualizado || '',
    imagens: imgs.map((s) => ({ url: P.img(s.ref, 'm') })),
  });
  console.log(`  /projetos/${p.slug}/ · /en/projects/${p.slug}/`);
}

// ---- endereços antigos: página que redireciona para o endereço atual
const vivos = new Set(dadosProjetos.map((x) => x.slug));
for (const r of lista) {
  const p = await pegar(`/api/projetos/${encodeURIComponent(r.slug)}`);
  for (const velho of p?.enderecos_antigos || []) {
    if (vivos.has(velho) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(velho)) continue; // endereço em uso por um projeto vale mais
    for (const [base, dir] of [['/projetos/', PROJ_DIR], ['/en/projects/', PROJ_EN]]) {
      const novo = `${base}${p.slug}/`;
      fs.mkdirSync(path.join(dir, velho), { recursive: true });
      fs.writeFileSync(path.join(dir, velho, 'index.html'), `---
layout: null
permalink: ${base}${velho}/
---
<!DOCTYPE html>
<html lang="${base === '/projetos/' ? 'pt-BR' : 'en'}">
<head>
<meta charset="UTF-8">
<title>${p.titulo.replace(/[<&]/g, '')} — Odisse</title>
<link rel="canonical" href="${SITE}${novo}">
<meta http-equiv="refresh" content="0; url=${novo}">
<script>location.replace(${JSON.stringify(novo)} + location.hash);</script>
</head>
<body><p><a href="${novo}">${SITE}${novo}</a></p></body>
</html>
`);
    }
    console.log(`  /projetos/${velho}/ → /projetos/${p.slug}/`);
  }
}

// ---- busca.json (com a ficha pronta para o Google)
const ogPadrao = (await ogDe(busca.imagem?.ref)) || primeiraOg;
// e-mail, telefone, endereço e redes vêm do Contato (seções com tipo); os campos antigos da aba Busca são reserva
// reserva das páginas ainda não salvas na nuvem (hoje Sobre, Contato e Privacidade já estão todas lá).
// _data/paginas.json não fica mais no repositório; existe só se alguém o puser à mão.
const ARQ_PAGINAS = path.join(RAIZ, '_data/paginas.json');
const reservaPaginas = fs.existsSync(ARQ_PAGINAS) ? JSON.parse(fs.readFileSync(ARQ_PAGINAS, 'utf8')) : {};
const contatoNuvem = paginaComMarca('contato', (await pegar('/api/paginas/contato')) || reservaPaginas.contato || {}, marca);
// Contato com formato errado não derruba a publicação inteira (12/12/2026): a ficha sai sem esses dados
const secoesContato = Array.isArray(contatoNuvem.secoes) ? contatoNuvem.secoes : [];
if (!Array.isArray(contatoNuvem.secoes)) console.warn('::warning::Contato na nuvem sem a lista de seções — ficha do Google sem e-mail, telefone e endereço.');
const cont = secoesContato.find((x) => x.tipo === 'contato') || {};
const endC = secoesContato.find((x) => x.tipo === 'endereco');
const end = endC
  ? { rua: endC.logradouro, caixa: endC.caixa_postal, bairro: endC.bairro, cidade: endC.cidade, uf: endC.uf, cep: endC.cep }
  : est.endereco || {};
const linksContato = secoesContato.filter((x) => x.tipo === 'links').flatMap((x) => x.itens || []);
const redes = [...new Set([...linksContato, ...(est.redes || [])].map((x) => limpar(x.url)).filter((u) => /^https?:\/\//.test(u)))];
const fundadores = String(est.fundadores || '').split(',').map(limpar).filter(Boolean);
const ficha = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${SITE}/#estudio`,
  name: NOME,
  url: `${SITE}/`,
  logo: 'https://marca.odisse.com.br/favicon/android-chrome-512x512.png',
  ...(ogPadrao ? { image: SITE + ogPadrao } : {}),
  ...(limpar(est.descricao) ? { description: limpar(est.descricao) } : {}),
  ...(limpar(est.descricao_en) ? { disambiguatingDescription: limpar(est.descricao_en) } : {}),
  ...(limpar(cont.telefone || est.telefone) ? { telephone: limpar(cont.telefone || est.telefone) } : {}),
  ...(limpar(cont.email || est.email) ? { email: limpar(cont.email || est.email) } : {}),
  ...((end.rua || end.cidade) ? {
    address: {
      '@type': 'PostalAddress',
      ...(limpar(end.rua) ? { streetAddress: [limpar(end.rua), limpar(end.bairro)].filter(Boolean).join(', ') } : {}),
      ...(limpar(end.caixa) ? { postOfficeBoxNumber: limpar(end.caixa) } : {}),
      ...(limpar(end.cidade) ? { addressLocality: limpar(end.cidade) } : {}),
      ...(limpar(end.uf) ? { addressRegion: limpar(end.uf) } : {}),
      ...(limpar(end.cep) ? { postalCode: limpar(end.cep) } : {}),
      addressCountry: 'BR',
    },
  } : {}),
  ...(limpar(est.atende) ? { areaServed: limpar(est.atende) } : {}),
  ...(limpar(est.fundacao) ? { foundingDate: limpar(est.fundacao) } : {}),
  ...(fundadores.length ? { founder: fundadores.map((n) => ({ '@type': 'Person', name: n })) } : {}),
  ...(redes.length ? { sameAs: redes } : {}),
};
// títulos/descrições por página; em inglês, sem tradução no painel, os textos padrão de busca-semente.json
const paginas = {};
const sem = buscaSemente.paginas || {};
for (const k of new Set([...Object.keys(sem), ...Object.keys(busca.paginas || {})])) {
  const v = (busca.paginas || {})[k] || {}, s0 = sem[k] || {};
  paginas[k] = {
    titulo: limpar(v.titulo) || limpar(s0.titulo),
    descricao: limpar(v.descricao) || limpar(s0.descricao),
    titulo_en: limpar(v.titulo_en) || limpar(s0.titulo_en),
    descricao_en: limpar(v.descricao_en) || limpar(s0.descricao_en),
  };
}

const escrever = (arq, dados) => fs.writeFileSync(path.join(RAIZ, arq), JSON.stringify(dados, null, 2) + '\n');
escrever('_data/busca.json', {
  estudio: { nome: NOME, descricao: limpar(est.descricao), descricao_en: limpar(est.descricao_en) || limpar(buscaSemente.estudio?.descricao_en) },
  paginas, og_imagem: ogPadrao, ficha,
});
escrever('_data/projetos.json', dadosProjetos);
// a lista da Home já no HTML (_includes/conteudo-home.html): aparece na primeira visita sem esperar a nuvem
escrever('_data/lista.json', { t: Date.now(), d: lista });

// ---- Sobre, Contato e Privacidade (e as últimas notícias), já desenhados nos dois idiomas
const GERADO = path.join(RAIZ, '_includes/gerado');
fs.mkdirSync(GERADO, { recursive: true });
escrever('_data/marca.json', marca);
// esquema das páginas claras (Home, projetos, 404) e das escuras (Sobre, Contato, Privacidade): o principal e o secundário do Estúdio
const esq = marca.nucleos.find((n) => n.marca_mae).esquemas || {};
escrever('_data/esquemas.json', { claras: esq.principal || 'branco', escuras: esq.secundario || 'azul' });
// o logo é achado pela atribuição (Logo principal do Estúdio), não pelo nome nem pelo número do arquivo
const mae = marca.nucleos.find((n) => n.marca_mae);
const principal = mae.logos.find((l) => l.atribuicao === 'principal')?.arquivo || 'logos/odisse-estudio-01.svg';
fs.writeFileSync(path.join(GERADO, 'logo.svg'), svgNaPagina(await daMarca(principal), 'logo'));
const avatar = mae.logos.find((l) => l.atribuicao === 'avatar')?.arquivo || 'logos/odisse-estudio-02.svg';
fs.writeFileSync(path.join(GERADO, 'avatar.svg'), svgNaPagina(await daMarca(avatar), 'avatar'));
const embrulhar = (html) => `{%- comment -%} Gerado por scripts/gerar-estaticas.mjs a partir da nuvem — não editar à mão. {%- endcomment -%}\n{% raw %}${html}{% endraw %}\n`;
const reserva = reservaPaginas;
const dadosPaginas = {};
for (const nome of ['sobre', 'contato', 'privacidade']) {
  const d = paginaComMarca(nome, (await pegar(`/api/paginas/${nome}`)) || reserva[nome], marca);
  if (!d) continue;
  dadosPaginas[nome] = d;
  for (const lang of ['pt', 'en']) fs.writeFileSync(path.join(GERADO, `${nome}-${lang}.html`), embrulhar(LANG[lang].paginasHtml[nome](d)));
  console.log(`  página ${nome}${d.atualizado ? ` (${d.atualizado.slice(0, 10)})` : ' (reserva)'}`);
}
try {
  const n = await pegar('/api/noticias?de=0&n=5');
  for (const lang of ['pt', 'en']) {
    fs.writeFileSync(path.join(GERADO, `noticias-${lang}.html`), embrulhar((n?.itens || []).map(LANG[lang].paginasHtml.noticia).join('')));
  }
  console.log(`  notícias: ${n?.itens?.length || 0} de ${n?.total || 0}`);
} catch (e) {
  // sem cópia anterior (as páginas geradas não ficam no repositório): seção de notícias vazia nesta publicação
  console.log(`  notícias indisponíveis agora (${e.message}); publicadas sem notícias`);
  for (const lang of ['pt', 'en']) fs.writeFileSync(path.join(GERADO, `noticias-${lang}.html`), embrulhar(''));
}
escrever('_data/paginas.json', { ...reserva, ...dadosPaginas });

// previews que ninguém mais usa
for (const f of fs.readdirSync(OG_DIR)) if (f.endsWith('.jpg') && !ogUsadas.has(f)) { fs.rmSync(path.join(OG_DIR, f)); console.log(`  removido ${f}`); }
console.log('Pronto.');
