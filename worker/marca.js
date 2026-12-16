// Dados do estúdio que vêm da marca (marca-odisse/odisse.json, editado em Universo › Marca): contato, endereço,
// redes, nome e descrição; no Sobre, o texto de apresentação e os núcleos. Usado pelo Worker (o que o site e o painel leem) e por scripts/gerar-estaticas.mjs.
// O que está guardado no painel fica só de reserva, se a marca não responder.

export const MARCA_JSON = 'https://raw.githubusercontent.com/cidclementino/marca-odisse/main/odisse.json';

const NOMES = {
  instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', pinterest: 'Pinterest', behance: 'Behance',
  facebook: 'Facebook', threads: 'Threads', vimeo: 'Vimeo', x: 'X', substack: 'Elaia (Substack)',
  projetos: 'Serviços', herma: 'Herma', objetos: 'Odisse Objetos',
};
// fora da lista, vale o nome dado em Universo › Canais (nomes_canais) ou o do núcleo a que o endereço pertence
const nomeDe = (k, marca) => (Object.hasOwn(NOMES, k) ? NOMES[k]
  : marca?.nomes_canais?.[k] || marca?.nucleos?.find((n) => [...(n.sites || []), ...(n.redes || [])].includes(k))?.nome || k.charAt(0).toUpperCase() + k.slice(1));
const https = (u) => /^https:\/\//.test(String(u || ''));
const itens = (obj, marca, fora = []) => Object.entries(obj || {}).filter(([k, u]) => https(u) && !fora.includes(k)).map(([k, url]) => ({ nome: nomeDe(k, marca), url, rede: k }));

// seção de links que é a das redes sociais (as outras listas de links continuam do painel)
const HOSTS = /^https?:\/\/([\w-]+\.)*(instagram|tiktok|youtube|linkedin|pinterest|facebook|threads|x|twitter)\.(com|net)(\/|$)/i;
const ehRedes = (s) => s.tipo === 'links' && (s.da_marca || (s.itens || []).some((x) => HOSTS.test(x?.url || '')));

// Contato: a primeira seção de cada tipo (contato, endereço, redes) recebe os dados da marca; títulos, ordem e
// textos seguem os do painel. `da_marca` avisa o painel de que aquela seção é só leitura.
export function contatoComMarca(pg, marca) {
  if (!marca || !Array.isArray(pg?.secoes)) return pg;
  const usado = {};
  const primeira = (k) => !usado[k] && (usado[k] = true);
  const c = marca.contato || {}, e = marca.endereco || {};
  const redes = itens(marca.redes, marca, ['substack']); // a Elaia tem a seção dela
  const secoes = pg.secoes.map((s0) => {
    const { da_marca: _, ...s } = s0 || {};
    if (s.tipo === 'contato' && (c.email || c.telefone) && primeira('contato')) {
      return { ...s, email: c.email || '', telefone: c.telefone || '', whatsapp: c.whatsapp ? '+' + String(c.whatsapp).replace(/\D/g, '') : '', da_marca: true };
    }
    if (s.tipo === 'endereco' && (e.logradouro || e.cidade) && primeira('endereco')) {
      const { rua: _r, numero: _n, complemento: _c, ...resto } = s;
      return { ...resto, logradouro: e.logradouro || '', bairro: e.bairro || '', cidade: e.cidade || '', uf: e.uf || '', cep: e.cep || '', caixa_postal: e.caixa_postal || '', da_marca: true };
    }
    if (redes.length && ehRedes(s0) && primeira('redes')) return { ...s, itens: redes, da_marca: true };
    return s;
  });
  return { ...pg, secoes };
}

// Ficha do estúdio para o Google (painel → Busca): nome, descrição, fundadores e outros endereços
export function estudioComMarca(est, marca) {
  if (!marca) return est || {};
  return {
    ...(est || {}),
    ...(marca.nome_completo ? { nome: marca.nome_completo } : {}),
    ...(marca.descricao ? { descricao: marca.descricao } : {}),
    ...(marca.descricao_en ? { descricao_en: marca.descricao_en } : {}),
    ...(marca.fundadores?.length ? { fundadores: marca.fundadores.join(', ') } : {}),
    redes: [...itens({ substack: marca.redes?.substack }, marca), ...itens(marca.sites, marca, ['institucional'])].map(({ nome, url }) => ({ nome, url })),
    da_marca: true,
  };
}

// Sobre: o texto longo da Empresa e os núcleos (nome, descrição e endereço). Do painel fica só o texto de cada link,
// achado pelo id do núcleo ou, nas páginas gravadas antes, pelo nome ("Elaia" = "Odisse Elaia").
const chaveNucleo = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^odisse\s+/, '').trim();
export function sobreComMarca(pg, marca) {
  if (!marca) return pg;
  const t = marca.textos || {};
  const antigos = pg.nucleos || [];
  const nucleos = (marca.nucleos || []).filter((n) => !n.marca_mae && n.descricao).map((n) => {
    const a = antigos.find((x) => x.id === n.id) || antigos.find((x) => !x.id && chaveNucleo(x.nome) === chaveNucleo(n.nome)) || {};
    const url = [...(n.sites || []).map((k) => marca.sites?.[k]), ...(n.redes || []).map((k) => marca.redes?.[k])].find(https);
    return { id: n.id, nome: n.nome, descricao: n.descricao, descricao_en: n.descricao_en || '',
      link_texto: a.link_texto || '', link_texto_en: a.link_texto_en || '', link_url: url || a.link_url || '' };
  });
  return {
    ...pg,
    ...(t.longo ? { descricao: t.longo, descricao_en: t.longo_en || '' } : {}),
    ...(nucleos.length ? { nucleos } : {}),
    da_marca: true,
  };
}

export const paginaComMarca = (nome, pg, marca) => (!pg || !marca ? pg
  : nome === 'contato' ? contatoComMarca(pg, marca)
    : nome === 'sobre' ? sobreComMarca(pg, marca) : nome === 'busca' ? { ...pg, estudio: estudioComMarca(pg.estudio, marca) } : pg);
