// Projetos vindos da nuvem (API site-odisse — ver worker/).
// Expõe window.Odisse.projetos com: lista(), projeto(slug), img(), e os
// desenhos de HTML usados pela Home (acordeão) e pela página do projeto.

(function () {
  var O = (window.Odisse = window.Odisse || {});
  // idioma (assets/js/i18n.js); fora do navegador (gerador das páginas), português
  function T(k, pt, vars) { return O.t ? O.t(k, vars) : pt.replace('{n}', vars && vars.n); }
  function tr(obj, k) { return O.tr ? O.tr(obj, k) : (obj && obj[k] != null ? obj[k] : ''); }

  function base() {
    var api = O.API || '';
    try { api = localStorage.getItem('odisse-api') || api; } catch (e) { /* sem armazenamento */ }
    return api.replace(/\/$/, '');
  }

  var cache = {};
  // A lista de projetos fica guardada no navegador ENTRE visitas (localStorage):
  // quem volta vê as capas na hora, e a versão nova chega por trás e fica para a
  // próxima. Os projetos abertos ficam só na sessão (sessionStorage).
  var LISTA = '/api/projetos';
  var VALIDADE_LISTA = 7 * 24 * 3600 * 1000; // uma semana
  function guardar(caminho) {
    try { return caminho === LISTA ? localStorage : sessionStorage; } catch (e) { return null; }
  }
  function pegar(caminho) {
    if (cache[caminho]) return cache[caminho];
    var chave = 'odisse:' + caminho;
    var onde = guardar(caminho);
    var guardado = null;
    try {
      var bruto = onde && JSON.parse(onde.getItem(chave) || 'null');
      if (bruto && bruto.t && bruto.d !== undefined) {
        if (Date.now() - bruto.t < VALIDADE_LISTA) guardado = bruto.d;
      } else if (bruto) guardado = bruto; // formato antigo (só os dados)
    } catch (e) { /* sem armazenamento */ }
    // lista: a que veio no HTML da Home (última publicação) vale se for mais nova que a guardada
    if (caminho === LISTA && typeof document !== 'undefined') {
      try {
        var el = document.getElementById('lista-projetos');
        var noHtml = el && JSON.parse(el.textContent || 'null');
        var tGuardado = bruto && bruto.t || 0;
        if (noHtml && Array.isArray(noHtml.d) && noHtml.d.length && (!guardado || noHtml.t > tGuardado)) guardado = noHtml.d;
      } catch (e) { /* idem */ }
    }
    var rede = fetch(base() + caminho).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (dados) {
      try { onde && onde.setItem(chave, JSON.stringify({ t: Date.now(), d: dados })); } catch (e) { /* idem */ }
      return dados;
    });
    // com cópia guardada, responde na hora (a rede só atualiza a cópia)
    cache[caminho] = guardado ? Promise.resolve(guardado) : rede;
    if (guardado) rede.catch(function () {});
    return cache[caminho];
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // tamanhos: 's' = pequena (960 px, capas), 'm' = média (1200 px), sem nada = grande (2400 px)
  function img(ref, tamanho) {
    return base() + '/img/' + encodeURIComponent(ref) + (tamanho === 'm' || tamanho === 's' ? '-' + tamanho : '');
  }

  // largura em que a capa aparece, para o navegador escolher entre 960 e 1200 px
  function tamanhosCapa() {
    return document.documentElement.classList.contains('vista-grade')
      ? '(max-width: 640px) calc(50vw - 24px), 300px'
      : '(max-width: 640px) calc(100vw - 32px), min(560px, 62vw)';
  }

  // srcset com a versão média (1200 px) e a grande (2400 px)
  function srcset(ref) {
    return img(ref, 'm') + ' 1200w, ' + img(ref) + ' 2400w';
  }

  // página própria do projeto (gerada pelo workflow "Páginas estáticas"); enquanto
  // ela não existe, o 404.html leva para a página de reserva /projeto/?p=<slug>.
  // Em inglês: /en/projects/<slug>/ (assets/js/i18n.js → Odisse.url)
  function local(caminho) { return O.url ? O.url(caminho) : caminho; }
  function url(slug) {
    return local('/projetos/' + encodeURIComponent(slug) + '/');
  }

  function paragrafos(texto) {
    return String(texto || '').split(/\n+/).map(function (p) { return p.trim(); })
      .filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
  }

  var CAMPOS = [['ano', 'Ano'], ['cliente', 'Cliente'], ['tipologia', 'Tipologia'], ['escala', 'Escala'], ['area', 'Área'], ['status', 'Status']];

  function meta(p) {
    var html = CAMPOS.filter(function (c) { return p[c[0]] !== undefined && String(p[c[0]]).trim() !== ''; })
      .map(function (c) { return '<div><dt data-estilo="apoio">' + T(c[0], c[1]) + '</dt><dd>' + esc(tr(p, c[0])) + '</dd></div>'; }).join('');
    return '<dl class="project__meta">' + html + '</dl>';
  }

  function titulo(p) {
    var local = tr(p, 'local');
    return '<div class="project__title"><h1 data-estilo="titulo-secao">' + esc(tr(p, 'titulo')) + '</h1>' +
      (local ? '<span class="place" data-estilo="apoio">' + esc(local) + '</span>' : '') + '</div>';
  }

  // categoria de cada item da sequência, para o filtro: imagem (fotos e renders), desenho
  // (desenhos técnicos, marcados no painel) ou texto
  function categoria(s) {
    if (s.tipo === 'texto') return 'texto';
    return s.categoria === 'desenho' ? 'desenho' : 'imagem';
  }

  // filtro da sequência (Tudo · Imagens · Desenhos · Textos) — só com duas categorias ou mais
  var FILTROS = [['imagem', 'filtro_imagens', 'Imagens'], ['desenho', 'filtro_desenhos', 'Desenhos'], ['texto', 'filtro_textos', 'Textos']];
  function filtro(p) {
    var tem = {};
    (p.secoes || []).forEach(function (s) {
      var vale = s.tipo === 'texto' ? String(tr(s, 'texto') || '').trim() : (s.ref || s.src);
      if (vale) tem[categoria(s)] = true;
    });
    var ops = FILTROS.filter(function (f) { return tem[f[0]]; });
    if (ops.length < 2) return '';
    var rot = T('filtro_rotulo', 'Mostrar');
    return '<div class="project__filtro" role="group" aria-label="' + esc(rot) + '">' +
      '<span class="project__filtro-rot" data-estilo="apoio">' + esc(rot) + '</span>' +
      '<div class="project__filtro-opcoes" data-estilo="rotulo">' +
        '<button type="button" data-filtro="" aria-pressed="true">' + esc(T('filtro_tudo', 'Tudo')) + '</button>' +
        ops.map(function (f) { return '<button type="button" data-filtro="' + f[0] + '" aria-pressed="false">' + esc(T(f[1], f[2])) + '</button>'; }).join('') +
      '</div></div>';
  }

  // celular: a ficha e o filtro ficam recolhidos atrás de dois botões, logo abaixo do título
  // (no computador estes botões não aparecem — CSS). Clicar abre/fecha; escolher no filtro fecha.
  function abas(p) {
    var temFiltro = !!filtro(p);
    var temFicha = CAMPOS.some(function (c) { return p[c[0]] !== undefined && String(p[c[0]]).trim() !== ''; });
    if (!temFicha && !temFiltro) return '';
    return '<div class="project__abas" data-estilo="rotulo">' +
      (temFicha ? '<button type="button" data-aba="ficha" aria-expanded="false">' + esc(T('ficha', 'Ficha')) + '</button>' : '') +
      (temFiltro ? '<button type="button" data-aba="filtro" aria-expanded="false">' + esc(T('filtro_rotulo', 'Mostrar')) +
        ' · <span class="project__abas-valor">' + esc(T('filtro_tudo', 'Tudo')) + '</span></button>' : '') +
      '</div>';
  }
  function ligarAbas(raiz) {
    if (!raiz) return;
    raiz.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.project__abas button[data-aba]');
      if (!b) return;
      var abrir = b.getAttribute('aria-expanded') !== 'true';
      // uma aberta por vez
      Array.prototype.forEach.call(raiz.querySelectorAll('.project__abas button'), function (x) {
        var essa = x === b && abrir;
        x.setAttribute('aria-expanded', String(essa));
        raiz.classList.toggle('aba-' + x.getAttribute('data-aba'), essa);
      });
    });
  }

  // liga os botões do filtro (delegado em `raiz`, que pode ter o conteúdo redesenhado) à sequência
  // `track`: marca data-filtro na sequência (o CSS esconde o resto), volta ao início e avisa `aoMudar`
  function ligarFiltro(raiz, track, aoMudar) {
    if (!raiz || !track) return;
    raiz.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.project__filtro button[data-filtro]');
      if (!b) return;
      e.stopPropagation();
      var v = b.getAttribute('data-filtro');
      if (v) track.setAttribute('data-filtro', v); else track.removeAttribute('data-filtro');
      Array.prototype.forEach.call(b.parentNode.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      // celular: o botão "Mostrar" mostra a escolha, e o filtro recolhe
      var valor = raiz.querySelector('.project__abas-valor');
      if (valor) valor.textContent = b.textContent;
      var aba = raiz.querySelector('.project__abas button[data-aba="filtro"]');
      if (aba && aba.getAttribute('aria-expanded') === 'true') { aba.setAttribute('aria-expanded', 'false'); raiz.classList.remove('aba-filtro'); }
      track.scrollLeft = 0;
      if (aoMudar) aoMudar(v);
    });
  }

  function spreads(p) {
    return (p.secoes || []).map(function (s) {
      var cat = ' data-cat="' + categoria(s) + '"';
      if (s.tipo === 'texto') {
        var larg = s.largura === 'm' || s.largura === 'g' ? ' spread--texto-' + s.largura : '';
        return '<div class="spread spread--texto' + larg + '"' + cat + '><div class="texto-bloco">' + paragrafos(tr(s, 'texto')) + '</div></div>';
      }
      if (s.src) {
        return '<div class="spread spread--imagem"' + cat + '><div class="frame"><img src="' + esc(s.src) + '" alt="' + esc(s.alt || p.titulo) + '" decoding="async" draggable="false"></div></div>';
      }
      if (!s.ref) return '';
      var razao = s.w && s.h ? s.w / s.h : 1.5;
      return '<div class="spread spread--imagem"' + cat + '><div class="frame">' +
        '<img src="' + img(s.ref, 'm') + '" srcset="' + srcset(s.ref) + '" sizes="(max-width: 780px) calc(100vw - 32px), calc(100vh * ' + razao.toFixed(3) + ')"' +
        (s.w ? ' width="' + s.w + '" height="' + s.h + '"' : '') +
        ' alt="' + esc(tr(s, 'alt') || tr(p, 'titulo')) + '" data-grande="' + img(s.ref) + '" loading="lazy" decoding="async" draggable="false">' +
        '</div></div>';
    }).join('');
  }

  function itemGaleria(r, i) {
    var c = r.capa || {};
    var src = c.src || (c.ref ? img(c.ref, 'm') : '');
    var capa = '';
    if (src) {
      capa = '<img src="' + esc(src) + '"' +
        (c.ref && !c.src ? ' srcset="' + img(c.ref, 's') + ' 960w, ' + img(c.ref, 'm') + ' 1200w" sizes="' + tamanhosCapa() + '"' : '') +
        ' alt="' + esc(tr(r, 'titulo')) + '"' +
        (i === 0 ? ' fetchpriority="high"' : '') +
        (i > 1 ? ' loading="lazy"' : '') + ' decoding="async">';
    }
    return '<div class="gallery__item" data-slug="' + esc(r.slug) + '">' +
      '<a class="gallery__row" href="' + url(r.slug) + '" aria-expanded="false">' +
        '<div class="gallery__thumb">' + capa + '</div>' +
        '<div class="gallery__info">' +
          '<span class="gallery__title" data-estilo="titulo-secao">' + esc(tr(r, 'titulo')) + '</span>' +
          '<span class="gallery__place" data-estilo="apoio">' + esc(tr(r, 'local')) + '</span>' +
        '</div>' +
      '</a>' +
      '<div class="gallery__panel"></div>' +
    '</div>';
  }

  // Último card da sequência: outros projetos, primeiro os de mesma tipologia e
  // escala, depois os de maior relevância (sorteio dentro do mesmo peso)
  var PESO = { alta: 0.6, media: 0.3, baixa: 0 };
  function relacionados(lista, atual, n) {
    var norm = function (v) { return String(v || '').trim().toLowerCase(); };
    var outros = (lista || []).filter(function (r) { return r.slug !== atual.slug; });
    if (!outros.length) return '';
    var escolha = outros.map(function (r) {
      var nota = Math.random() * 0.5 + (PESO[r.relevancia] || 0.3);
      if (norm(r.tipologia) && norm(r.tipologia) === norm(atual.tipologia)) nota += 2;
      if (norm(r.escala) && norm(r.escala) === norm(atual.escala)) nota += 1;
      return { r: r, nota: nota };
    }).sort(function (a, b) { return b.nota - a.nota; }).slice(0, n || 3);
    return '<div class="spread spread--relacionados"><div class="relacionados">' +
      '<p class="relacionados__titulo" data-estilo="rotulo">' + esc(T('outros', 'Outros projetos')) + '</p><ul>' +
      escolha.map(function (x) {
        var r = x.r, c = r.capa || {};
        var src = c.src || (c.ref ? img(c.ref, 's') : '');
        return '<li><a href="' + url(r.slug) + '" data-via="relacionados" draggable="false">' +
          '<span class="relacionados__capa">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false">' : '') + '</span>' +
          '<span class="relacionados__txt"><span class="relacionados__nome">' + esc(tr(r, 'titulo')) + '</span>' +
          '<span class="relacionados__local" data-estilo="apoio">' + esc(tr(r, 'local')) + '</span></span></a></li>';
      }).join('') + '</ul>' +
      '<a class="relacionados__todos" data-estilo="rotulo" href="' + local('/') + '">' + esc(T('ver_todos', 'Ver todos os projetos')) + ' →</a>' +
      '</div></div>';
  }

  // ---- roda do mouse e trackpad (gallery.js e project.js)
  // Mouse comum: "cliques" discretos (em linhas, ou múltiplos de 120 no wheelDelta); trackpad: muitos
  // eventos pequenos, seguidos da inércia. A decisão vale para o gesto inteiro (ver gesto()).
  var roda = {
    mouse: function (e) {
      if (e.deltaMode === 1 || e.deltaMode === 2) return true;
      var w = e.wheelDeltaY;
      if (typeof w === 'number' && w !== 0 && !e.deltaX) return Math.abs(w) % 120 === 0;
      return !e.deltaX && Math.abs(e.deltaY) >= 50 && Math.round(e.deltaY) === e.deltaY;
    },
    // delta em px (Firefox pode mandar em linhas ou páginas)
    px: function (d, e) { return e.deltaMode === 1 ? d * 40 : e.deltaMode === 2 ? d * window.innerHeight : d; },
    // gesto = eventos sem pausa maior que `pausa` ms (no trackpad, inclui a inércia).
    // Devolve uma função que, chamada a cada evento, diz se ele começa um gesto novo.
    gesto: function (pausa) {
      var ultimo = 0;
      return function () { var t = performance.now(), novo = t - ultimo > pausa; ultimo = t; return novo; };
    },
  };

  // adianta o carregamento das duas imagens seguintes ao item `i` da sequência (lista de .spread)
  function adiantar(lista, i) {
    for (var k = i + 1; k <= i + 2 && k < lista.length; k++) {
      var im = lista[k] && lista[k].querySelector('img[loading="lazy"]');
      if (im) im.loading = 'eager';
    }
  }

  O.projetos = {
    roda: roda,
    adiantar: adiantar,
    lista: function () { return pegar('/api/projetos'); },
    projeto: function (slug) { return pegar('/api/projetos/' + encodeURIComponent(slug)); },
    // projeto oculto aberto pelo link de prévia (sem guardar no navegador)
    previa: function (slug, codigo) {
      return fetch(base() + '/api/projetos/' + encodeURIComponent(slug) + '?previa=' + encodeURIComponent(codigo), { cache: 'no-store' })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); });
    },
    relacionados: relacionados,
    T: T,
    tr: tr,
    img: img,
    url: url,
    local: local,
    esc: esc,
    meta: meta,
    filtro: filtro,
    ligarFiltro: ligarFiltro,
    abas: abas,
    ligarAbas: ligarAbas,
    titulo: titulo,
    spreads: spreads,
    itemGaleria: itemGaleria,
    tamanhosCapa: tamanhosCapa,
  };
})();
