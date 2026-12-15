// Página do projeto (/projetos/<slug>/ ou /projeto/?p=<slug>): busca o projeto na
// nuvem, desenha a barra lateral e a sequência de imagens/textos e, no fim, o card
// de outros projetos.
//   Computador: esteira horizontal — a roda do mouse vira deslocamento lateral,
//   pontinhos de navegação (um por item) e arrastar com o mouse.
//   Celular (até 780 px): a mesma sequência empilhada, rolando a página para baixo.
// Com ?previa=<código> abre um projeto oculto (link de prévia do painel).

document.addEventListener('DOMContentLoaded', function () {
  var O = window.Odisse;
  var P = O.projetos;
  var track = document.querySelector('.project__spreads');
  var lateral = document.querySelector('.project__sidebar > div');
  if (!track || !lateral) return;
  var celular = window.matchMedia('(max-width: 780px)');

  // /projetos/<slug>/ (página própria, já com o conteúdo no HTML) ou /projeto/?p=<slug> (reserva)
  var busca = new URLSearchParams(location.search);
  var slug = document.body.dataset.slug || busca.get('p') || '';
  var codigoPrevia = busca.get('previa') || '';
  if (!slug) { location.replace(P.local('/')); return; }
  var pronto = !!document.body.dataset.atualizado && !!track.querySelector('.spread');

  // por onde a pessoa chegou (card de outros projetos, busca…), marcado no clique
  var via = '';
  try { via = sessionStorage.getItem('odisse-via') || ''; sessionStorage.removeItem('odisse-via'); } catch (e) { /* idem */ }

  function iniciar(p) {
    if (p) acrescentarRelacionados(p);
    var registro = O.metricas && !codigoPrevia ? O.metricas.projeto(slug, via) : null;
    ligar(registro);
  }

  var pedido = codigoPrevia ? P.previa(slug, codigoPrevia) : P.projeto(slug);
  pedido.then(function (p) {
    // endereço antigo (o projeto mudou de endereço): vai para o atual
    if (p.slug && p.slug !== slug) { location.replace(P.url(p.slug) + location.search + location.hash); return; }
    // a página própria (já no idioma dela) só é redesenhada se o projeto mudou desde que foi gerada
    if (!pronto || codigoPrevia || p.atualizado !== document.body.dataset.atualizado) {
      document.title = P.tr(p, 'titulo') + ' — Odisse';
      var desc = document.querySelector('meta[name="description"]');
      if (desc && !pronto) desc.setAttribute('content', P.tr(p, 'descricao') || (p.titulo + (p.local ? ' — ' + p.local : '') + '. Projeto do estúdio Odisse.'));
      lateral.innerHTML = P.titulo(p) + P.abas(p) + P.meta(p) + P.filtro(p) +
        (codigoPrevia ? '<p class="project__previa" data-estilo="apoio">' + P.esc(P.T('previa', 'Prévia — este projeto ainda não está publicado.')) + '</p>' : '');
      track.innerHTML = P.spreads(p);
      track.removeAttribute('data-filtro');
      lateral.classList.remove('aba-ficha', 'aba-filtro');
    }
    document.querySelector('.project').classList.add('is-ready');
    iniciar(p);
  }).catch(function (err) {
    console.error(err);
    if (pronto) return iniciar(null); // sem nuvem, fica a versão da página
    lateral.innerHTML = '<div class="project__title"><h1 data-estilo="titulo-secao">' + P.esc(P.T('nao_encontrado', 'Projeto não encontrado')) + '</h1>' +
      '<span class="place" data-estilo="apoio"><a href="' + P.local('/') + '">' + P.esc(P.T('ver_todos', 'Ver todos os projetos')) + '</a></span></div>';
  });

  // o último card: outros projetos (só os publicados; a prévia também mostra)
  function acrescentarRelacionados(p) {
    P.lista().then(function (lista) {
      var html = P.relacionados(lista, p, 3);
      if (!html || track.querySelector('.spread--relacionados')) return;
      track.insertAdjacentHTML('beforeend', html);
      if (track._recontar) track._recontar();
    }).catch(function () { /* sem lista, sem card */ });
  }

  // clique num projeto relacionado: a próxima página registra a origem
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-via]');
    if (a) try { sessionStorage.setItem('odisse-via', a.getAttribute('data-via')); } catch (er) { /* idem */ }
  }, true);

  function ligar(registro) {
    var dotsWrap = document.querySelector('.project__dots');
    var spreads = [];
    var dots = [];

    // calcula o scrollLeft necessário pra que o CENTRO do spread coincida com o
    // centro real da tela (onde ficam a marca "Odisse" e os pontinhos)
    function centerScrollFor(spread) {
      var trackRect = track.getBoundingClientRect();
      var viewportCenter = window.innerWidth / 2;
      var spreadCenter = spread.offsetLeft + spread.offsetWidth / 2;
      return spreadCenter - (viewportCenter - trackRect.left);
    }

    // (re)monta os pontinhos — de novo quando o card de outros projetos chega e quando o filtro
    // muda (só os itens visíveis contam)
    function recontar() {
      spreads = Array.prototype.slice.call(track.querySelectorAll('.spread'))
        .filter(function (s) { return s.getClientRects().length > 0; });
      dots = [];
      if (dotsWrap) dotsWrap.innerHTML = '';
      if (dotsWrap && spreads.length > 1) {
        spreads.forEach(function (spread, i) {
          var dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('aria-label', P.T('ir_conteudo', 'Ir para o conteúdo {n}', { n: i + 1 }));
          dot.addEventListener('click', function () {
            track.scrollTo({ left: centerScrollFor(spread), behavior: 'smooth' });
          });
          dotsWrap.appendChild(dot);
          dots.push(dot);
        });
      }
      observar();
      atualizar();
    }
    track._recontar = recontar;

    // até onde a sequência foi vista (o card de outros projetos não conta)
    var vistos = 0;
    function totalSeq() { return spreads.filter(function (s) { return !s.classList.contains('spread--relacionados'); }).length; }
    function marcar(i) {
      vistos = Math.max(vistos, Math.min(i + 1, totalSeq()));
      if (registro && totalSeq()) registro.sequencia(vistos, totalSeq());
    }

    // celular: a sequência empilhada — conta o que passou pela tela
    var obs = null;
    function observar() {
      if (obs) obs.disconnect();
      if (!('IntersectionObserver' in window)) return;
      obs = new IntersectionObserver(function (entradas) {
        if (!celular.matches) return;
        entradas.forEach(function (en) { if (en.isIntersecting) marcar(spreads.indexOf(en.target)); });
      }, { threshold: 0.5 });
      spreads.forEach(function (s) { obs.observe(s); });
    }

    function atualizar() {
      if (celular.matches) return;
      if (!dots.length) { if (spreads.length) marcar(0); return; }
      // acha o spread cujo CENTRO está mais próximo do centro visível da esteira
      var currentCenter = track.scrollLeft + track.clientWidth / 2;
      var current = 0;
      var best = Infinity;
      spreads.forEach(function (spread, i) {
        var center = spread.offsetLeft + spread.offsetWidth / 2;
        var dist = Math.abs(center - currentCenter);
        if (dist < best) { best = dist; current = i; }
      });
      dots.forEach(function (dot, i) { dot.classList.toggle('is-active', i === current); });
      P.adiantar(spreads, current);
      marcar(current);
    }

    // Roda do mouse (trackpads já mandam deltaX; mouse comum só manda deltaY,
    // então convertemos deltaY em scrollLeft). No celular a página rola normal.
    // mouse comum: cada clique da roda leva ao item seguinte, centralizado (trackpad: contínuo)
    var novoGesto = P.roda.gesto(200), mouse = false, alvoIdx = null, tAlvoIdx = 0, tPasso = 0;
    track.addEventListener('wheel', function (e) {
      if (celular.matches || e.ctrlKey) return;
      if (novoGesto()) mouse = P.roda.mouse(e);
      if (mouse && spreads.length > 1) {
        var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (!d) return;
        e.preventDefault();
        // um item por clique da roda: muitos mouses mandam mais de um evento por clique
        if (performance.now() - tPasso < 280) return;
        tPasso = performance.now();
        var base = alvoIdx !== null && performance.now() - tAlvoIdx < 700 ? alvoIdx : (function () {
          var c = track.scrollLeft + track.clientWidth / 2, melhor = Infinity, idx = 0;
          spreads.forEach(function (s, i) { var x = Math.abs(s.offsetLeft + s.offsetWidth / 2 - c); if (x < melhor) { melhor = x; idx = i; } });
          return idx;
        })();
        alvoIdx = Math.max(0, Math.min(spreads.length - 1, base + (d > 0 ? 1 : -1)));
        tAlvoIdx = performance.now();
        P.adiantar(spreads, alvoIdx);
        track.scrollTo({ left: centerScrollFor(spreads[alvoIdx]), behavior: 'smooth' });
        return;
      }
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        var atStart = track.scrollLeft <= 0;
        var atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 1;
        if ((e.deltaY < 0 && atStart) || (e.deltaY > 0 && atEnd)) return;
        e.preventDefault();
        track.scrollLeft += e.deltaY;
      }
    }, { passive: false });

    track.addEventListener('scroll', atualizar, { passive: true });
    // imagens que chegam depois mudam a largura dos itens: refaz o ponto atual
    track.addEventListener('load', function () { atualizar(); }, true);
    window.addEventListener('resize', atualizar);

    // teclado (computador): ← → passam de um item para o outro, Home / End vão ao início e ao fim
    // (fora de campos de texto e de botões com setas próprias)
    document.addEventListener('keydown', function (e) {
      if (celular.matches || e.altKey || e.ctrlKey || e.metaKey) return;
      if (/input|textarea|select/i.test((e.target && e.target.tagName) || '')) return;
      var passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (passo) {
        e.preventDefault();
        var alvo = track.scrollLeft + track.clientWidth / 2, atual = 0, melhor = Infinity;
        spreads.forEach(function (s, i) {
          var d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - alvo);
          if (d < melhor) { melhor = d; atual = i; }
        });
        var prox = spreads[Math.max(0, Math.min(spreads.length - 1, atual + passo))];
        if (prox) track.scrollTo({ left: centerScrollFor(prox), behavior: 'smooth' });
      } else if ((e.key === 'Home' || e.key === 'End') && (e.target === track || e.target === document.body)) {
        e.preventDefault();
        track.scrollTo({ left: e.key === 'Home' ? 0 : track.scrollWidth, behavior: 'smooth' });
      }
    });

    // arrastar com o mouse (só no computador; o toque rola a página)
    var isDown = false;
    var startX = 0;
    var startScroll = 0;
    var moved = false;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' || celular.matches || e.button !== 0) return;
      // em link (card de outros projetos) o clique precisa passar: só captura quando arrasta de fato
      if (!e.target.closest('a')) e.preventDefault(); // impede seleção de texto e o "fantasma" de arrastar imagem
      isDown = true;
      moved = false;
      startX = e.clientX;
      startScroll = track.scrollLeft;
      track.classList.add('is-dragging');
    });
    track.addEventListener('pointermove', function (e) {
      if (!isDown) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4 && !moved) { moved = true; try { track.setPointerCapture(e.pointerId); } catch (er) { /* idem */ } }
      if (moved) track.scrollLeft = startScroll - dx;
    });
    function endDrag() {
      isDown = false;
      track.classList.remove('is-dragging');
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('pointerleave', function () { if (isDown) endDrag(); });
    // um arrasto não vira clique (nos links do card de outros projetos)
    track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    // clique numa imagem: amplia (assets/js/ampliar.js)
    track.addEventListener('click', function (e) {
      var im = e.target.closest && e.target.closest('.spread--imagem img');
      if (im && O.ampliar) O.ampliar.abrir(im, track);
    });

    P.ligarFiltro(lateral, track, recontar);
    P.ligarAbas(lateral);
    recontar();
  }
});
