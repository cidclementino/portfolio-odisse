// Dinâmica da home: ao clicar num projeto, a capa desliza pra fora (some)
// enquanto o bloco título/local é FISICAMENTE MOVIDO — o mesmo elemento
// do DOM, não uma cópia — pra dentro da barra lateral que aparece abaixo.
// Só os metadados complementares (ano, cliente...) e as imagens/textos
// do projeto são conteúdo novo, buscado da nuvem (API — ver projetos.js).
//
// Um projeto aberto por vez (accordion). A lista de projetos também vem
// da nuvem: a galeria é montada aqui e só depois ganha a dinâmica.

var ROW_COLLAPSE_MS = 450;
var SCROLL_MS = 620; // centralização: um pouco mais que o recolhimento do projeto de cima

// altura final do painel aberto — a mesma de .gallery__panel.is-open no CSS
function alturaPainel() {
  return window.innerWidth <= 780
    ? Math.min(720, window.innerHeight * 0.82)
    : Math.min(680, window.innerHeight * 0.76);
}

// Leva o elemento `el` até a altura `alvo()` da tela (px a partir do topo),
// com easing. A cada quadro a rolagem é recalculada a partir da posição REAL
// do elemento — então, se o projeto de cima está se recolhendo (e puxando
// tudo pra cima), a compensação é exata e o projeto clicado desliza direto
// pro centro, sem ser arrastado pra fora da tela. Uma nova rolagem cancela a
// anterior; a roda do mouse ou o toque do usuário também.
var rolagemAtual = 0;
// rolagem imediata — o CSS tem scroll-behavior: smooth, que transformaria
// cada correção de quadro numa animação própria (e uma cancelaria a outra)
function rolarJa(dy) {
  window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' });
}
function seguir(el, alvo, ms) {
  var id = ++rolagemAtual;
  var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return new Promise(function (resolve) {
    var t0 = performance.now();
    var inicio = el.getBoundingClientRect().top;
    function interromper() { if (rolagemAtual === id) rolagemAtual = -1; }
    function fim() {
      window.removeEventListener('wheel', interromper);
      window.removeEventListener('touchstart', interromper);
      if (rolagemAtual === id) rolagemAtual = 0;
      resolve();
    }
    window.addEventListener('wheel', interromper, { passive: true });
    window.addEventListener('touchstart', interromper, { passive: true });
    function passo(agora) {
      if (rolagemAtual !== id) return fim();
      var t = reduzir ? 1 : Math.min(1, (agora - t0) / ms);
      var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // easeInOutCubic
      var desejado = inicio + (alvo() - inicio) * e;
      var dy = el.getBoundingClientRect().top - desejado;
      if (Math.abs(dy) >= 0.5) rolarJa(dy);
      if (t < 1) requestAnimationFrame(passo); else fim();
    }
    requestAnimationFrame(passo);
  });
}

function emGrade() {
  return document.documentElement.classList.contains('vista-grade');
}
// no celular a lista leva direto à página do projeto (como a galeria): a expansão
// em acordeão só existe no computador
var celular = window.matchMedia('(max-width: 780px)');
function vaiParaPagina() { return emGrade() || celular.matches; }

// Ordem da Home: sorteada a cada nova visita, em camadas de relevância
// (todos os de alta, depois média, depois baixa). Na mesma visita — ir ao Contato
// e voltar, abrir um projeto e voltar — a ordem sorteada se mantém (sessionStorage).
// Abrir o site numa aba nova ou recarregar a página sorteia de novo.
var CAMADA = { alta: 0, media: 1, baixa: 2 };
function sortear(lista) {
  var guardada = null;
  var recarregou = false;
  try {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    recarregou = !!nav && nav.type === 'reload';
    if (!recarregou) guardada = JSON.parse(sessionStorage.getItem('odisse-sorteio') || 'null');
  } catch (e) { /* sem armazenamento */ }
  var pos = {};
  (guardada || []).forEach(function (slug, i) { pos[slug] = i; });
  var sorte = lista.map(function (r) {
    return {
      r: r,
      camada: CAMADA[r.relevancia] !== undefined ? CAMADA[r.relevancia] : 1,
      // já sorteado nesta visita: mantém o lugar; novo: sorteia
      chave: pos[r.slug] !== undefined ? pos[r.slug] : 1e6 + Math.random(),
    };
  });
  if (!guardada) sorte.forEach(function (x) { x.chave = Math.random(); });
  sorte.sort(function (a, b) { return a.camada - b.camada || a.chave - b.chave; });
  var out = sorte.map(function (x) { return x.r; });
  try { sessionStorage.setItem('odisse-sorteio', JSON.stringify(out.map(function (r) { return r.slug; }))); } catch (e) {}
  return out;
}

document.addEventListener('DOMContentLoaded', function () {
  var O = window.Odisse;
  var P = O.projetos;
  var galeria = document.querySelector('.gallery');
  if (!galeria) return;
  var todos = [];
  var filtroPendente = null;
  // navegando pelo teclado (Tab) ou pelo mouse/toque — decide se o foco volta à linha ao fechar com Esc
  O.usandoTeclado = false;
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab') O.usandoTeclado = true; }, true);
  document.addEventListener('pointerdown', function () { O.usandoTeclado = false; }, true);

  P.lista().then(function (lista) {
    if (!lista.length) {
      galeria.innerHTML = '<p class="gallery__aviso">' + P.esc(P.T('em_breve', 'Em breve, novos projetos.')) + '</p>';
      return;
    }
    todos = lista;
    lista = sortear(lista);
    galeria.innerHTML = lista.map(P.itemGaleria).join('') +
      '<p class="gallery__aviso gallery__nenhum" hidden>' + P.esc(P.T('nenhum', 'Nenhum projeto encontrado.')) + '</p>';
    galeria.classList.add('is-ready');
    ligar();
    if (filtroPendente) filtrar(filtroPendente);
    restaurarPosicao();
    abrirDoEndereco();
    if (O.pontos) O.pontos.atualizar();
  }).catch(function (err) {
    console.error(err);
    galeria.innerHTML = '<p class="gallery__aviso">' + P.esc(P.T('erro_lista', 'Não foi possível carregar os projetos agora. Tente recarregar a página.')) + '</p>';
  });

  // ---- endereço do projeto aberto: odisse.com.br/?p=<slug> (e /en/?p=<slug>)
  // Abrir põe o projeto no endereço (uma entrada nova no histórico; trocar de projeto aberto só
  // substitui). Fechar tira: se fomos nós que pusemos, volta uma entrada — assim o Voltar do
  // navegador fecha o projeto em vez de sair da Home. Um link com ?p= abre a Home com o projeto
  // aberto (no celular e na vista em galeria, vai direto para a página do projeto).
  function endereco(slug) {
    var u = new URL(location.href);
    if (slug) u.searchParams.set('p', slug); else u.searchParams.delete('p');
    return u.pathname + u.search + u.hash;
  }
  function slugNoEndereco() { return new URLSearchParams(location.search).get('p') || ''; }
  function porNoEndereco(slug) {
    if (slugNoEndereco() === slug) return;
    try {
      var nosso = history.state && history.state.odisseP;
      history[nosso ? 'replaceState' : 'pushState']({ odisseP: slug }, '', endereco(slug));
    } catch (e) { /* idem */ }
  }
  function tirarDoEndereco(slug) {
    if (slugNoEndereco() !== slug) return;
    try {
      if (history.state && history.state.odisseP === slug) history.back();
      else history.replaceState(null, '', endereco(''));
    } catch (e) { /* idem */ }
  }
  function itemDe(slug) {
    var achado = null;
    galeria.querySelectorAll('.gallery__item').forEach(function (x) { if (x.getAttribute('data-slug') === slug && !x.classList.contains('is-filtrado')) achado = x; });
    return achado;
  }
  function abrirDoEndereco() {
    var p = slugNoEndereco();
    if (!p) return;
    if (vaiParaPagina()) { location.replace(P.url(p)); return; }
    var it = itemDe(p);
    if (it && it._abrir) it._abrir();
    else try { history.replaceState(null, '', endereco('')); } catch (e) { /* idem */ }
  }
  // Voltar / Avançar do navegador: abre ou fecha conforme o endereço
  window.addEventListener('popstate', function () {
    var p = slugNoEndereco(), aberto = null;
    galeria.querySelectorAll('.gallery__item').forEach(function (x) {
      var pn = x.querySelector('.gallery__panel');
      if (pn && pn.classList.contains('is-open')) aberto = x;
    });
    if (aberto && aberto.getAttribute('data-slug') !== p) {
      closeProject(aberto.querySelector('.gallery__row'), aberto.querySelector('.gallery__panel'), aberto._info, aberto._thumb, true);
    }
    if (p && (!aberto || aberto.getAttribute('data-slug') !== p)) {
      var it = itemDe(p);
      if (it && it._abrir && !vaiParaPagina()) it._abrir();
    }
  });

  // ---- de volta à Home pelo botão Voltar do navegador: devolve a posição na lista.
  // A lista só existe depois que os projetos chegam, tarde demais para a restauração automática do
  // navegador (que deixava a pessoa no topo); por isso a posição é guardada ao sair — pelo projeto que
  // estava no topo da tela, não em pixels, para valer nas duas vistas — e restaurada aqui.
  var CHAVE_POS = 'odisse-home-pos:' + location.pathname;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* idem */ }
  window.addEventListener('pagehide', function () {
    var itens = galeria.querySelectorAll('.gallery__item:not(.is-filtrado)'), ref = null, topo = 0;
    for (var i = 0; i < itens.length; i++) {
      var r = itens[i].getBoundingClientRect();
      if (r.bottom > 80) { ref = itens[i]; topo = r.top; break; }
    }
    // projeto aberto: ao voltar ele está fechado — a linha dele fica à vista
    if (ref && ref.querySelector('.gallery__panel.is-open')) topo = Math.max(topo, 96);
    try {
      sessionStorage.setItem(CHAVE_POS, JSON.stringify({ slug: ref ? ref.getAttribute('data-slug') : '', topo: topo, y: window.scrollY }));
    } catch (e) { /* sem armazenamento */ }
  });
  function restaurarPosicao() {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (!nav || nav.type !== 'back_forward') return;
    var pos = null;
    try { pos = JSON.parse(sessionStorage.getItem(CHAVE_POS) || 'null'); } catch (e) { /* idem */ }
    if (!pos) return;
    var it = null;
    galeria.querySelectorAll('.gallery__item').forEach(function (x) { if (x.getAttribute('data-slug') === pos.slug && !x.classList.contains('is-filtrado')) it = x; });
    var y = it ? it.getBoundingClientRect().top + window.scrollY - pos.topo : pos.y;
    window.scrollTo({ top: y, behavior: 'instant' });
  }

  // filtro vindo da busca do topo (assets/js/busca.js): fn(resumo) → mostrar?
  function filtrar(fn) {
    if (!todos.length) { filtroPendente = fn; return; }
    var porSlug = {};
    todos.forEach(function (r) { porSlug[r.slug] = r; });
    var n = 0;
    galeria.querySelectorAll('.gallery__item').forEach(function (it) {
      var ok = !fn || fn(porSlug[it.getAttribute('data-slug')]);
      if (!ok) {
        var pn = it.querySelector('.gallery__panel');
        if (pn && pn.classList.contains('is-open')) closeProject(it.querySelector('.gallery__row'), pn, it._info, it._thumb);
      }
      it.classList.toggle('is-filtrado', !ok);
      if (ok) n++;
    });
    var aviso = galeria.querySelector('.gallery__nenhum');
    if (aviso) aviso.hidden = n > 0;
    if (O.pontos) O.pontos.atualizar();
    return n;
  }
  O.galeria = { filtrar: filtrar };

  function ligar() {
  var items = document.querySelectorAll('.gallery__item');
  if (!items.length) return;

  items.forEach(function (item) {
    var row = item.querySelector('.gallery__row');
    var panel = item.querySelector('.gallery__panel');
    if (!row || !panel) return;

    // guarda as referências reais (o MESMO nó) pra usar tanto ao abrir
    // quanto ao fechar — mesmo depois de o título ser movido de lugar
    item._info = row.querySelector('.gallery__info');
    item._thumb = row.querySelector('.gallery__thumb');
    item._url = row.getAttribute('href');
    item._slug = item.getAttribute('data-slug');

    // adianta o carregamento do projeto quando o cursor chega na capa
    // (ou o dedo toca nela): ao clicar, os dados já estão aqui
    function adiantar() { P.projeto(item._slug).catch(function () {}); }
    row.addEventListener('pointerenter', adiantar, { once: true });
    row.addEventListener('touchstart', adiantar, { once: true, passive: true });

    row.addEventListener('click', function (e) {
      // na vista em galeria (e no celular) a capa é um link comum: vai pra página do projeto
      if (vaiParaPagina()) {
        try { sessionStorage.setItem('odisse-via', 'home'); } catch (er) { /* idem */ }
        return;
      }
      e.preventDefault();
      // aberto pelo teclado (Enter): o foco vai para a sequência, onde ← → navegam
      item._teclado = e.detail === 0;
      startOpen();
    });

    // clicar no título (a mesma barra, esteja ela na linha ou já
    // movida pra dentro do painel) fecha o projeto quando ele já
    // está aberto — como clicar de novo na capa faria
    item._info.addEventListener('click', function (e) {
      if (panel.classList.contains('is-open')) {
        e.preventDefault();
        e.stopPropagation();
        closeProject(row, panel, item._info, item._thumb);
      }
    });

    item._abrir = function () { if (!panel.classList.contains('is-open')) startOpen(); };

    function startOpen() {
      var isOpen = panel.classList.contains('is-open');
      if (isOpen) {
        closeProject(row, panel, item._info, item._thumb);
        return;
      }
      if (item._abrindo) return;
      item._abrindo = true;

      // fecha qualquer outro projeto aberto (accordion: só um por vez).
      // Fechar um projeto que está ACIMA devolve a capa dele à linha na
      // hora (a página cresce de uma vez) e recolhe o painel aos poucos
      // (a página encolhe). O salto imediato é compensado aqui mesmo, no
      // mesmo quadro — o projeto clicado não sai do lugar; o recolhimento
      // gradual é compensado pela rolagem que persegue o alvo (seguir).
      var antes = row.getBoundingClientRect().top;
      fecharOutros(item);
      var salto = row.getBoundingClientRect().top - antes;
      if (salto) rolarJa(salto);

      // o projeto abre no lugar da linha (a linha recolhe e o painel ocupa
      // o espaço dela): a linha vai pra posição em que o painel aberto fica
      // centralizado na tela — e só então a abertura começa
      seguir(row, function () {
        return Math.max(64, (window.innerHeight - alturaPainel()) / 2);
      }, SCROLL_MS).then(function () {
        item._abrindo = false;
        openProject(row, panel, item._info, item._thumb, item._url, item._slug, item._teclado);
        item._teclado = false;
      });
    }
  });

  // botão de vista (lista ⇄ galeria) — a escolha fica guardada neste navegador
  var botaoVista = document.querySelector('.dock__vista');
  function marcarBotao() {
    if (!botaoVista) return;
    var g = emGrade();
    var rotulo = g ? P.T('ver_lista', 'Ver em lista') : P.T('ver_galeria', 'Ver em galeria');
    botaoVista.setAttribute('aria-label', rotulo);
    botaoVista.setAttribute('title', rotulo);
    botaoVista.setAttribute('aria-pressed', g ? 'true' : 'false');
  }
  marcarBotao();
  if (botaoVista) botaoVista.addEventListener('click', function () {
    var paraGrade = !emGrade();
    if (paraGrade) fecharJa();
    galeria.classList.add('is-trocando');
    setTimeout(function () {
      document.documentElement.classList.toggle('vista-grade', paraGrade);
      try { localStorage.setItem('odisse-vista', paraGrade ? 'grade' : 'lista'); } catch (e) {}
      marcarBotao();
      var tam = P.tamanhosCapa();
      galeria.querySelectorAll('.gallery__thumb img[sizes]').forEach(function (im) { im.sizes = tam; });
      galeria.classList.remove('is-trocando');
      if (window.Odisse.pontos) window.Odisse.pontos.atualizar();
    }, 180);
  });

  // fecha o projeto aberto sem animação (ao trocar para a galeria)
  function fecharJa() {
    document.querySelectorAll('.gallery__item').forEach(function (it) {
      var pn = it.querySelector('.gallery__panel');
      if (!pn || !pn.classList.contains('is-open')) return;
      var rw = it.querySelector('.gallery__row');
      it._fechando = false;
      if (pn.getAnimations) pn.getAnimations({ subtree: true }).forEach(function (an) { an.cancel(); });
      if (it._info.getAnimations) it._info.getAnimations().forEach(function (an) { an.cancel(); });
      it._info.classList.remove('is-cruzando');
      var cp = pn.querySelector('.panel__capa'); if (cp) cp.remove();
      pn.style.height = ''; pn.style.transition = ''; pn.classList.remove('is-fechando');
      tirarDoEndereco(it.getAttribute('data-slug'));
      rw.setAttribute('aria-expanded', 'false');
      rw.appendChild(it._info);
      closePanel(pn);
      rw.classList.remove('is-settled', 'is-collapsing');
      it._info.style.transform = ''; it._thumb.style.transform = '';
    });
  }

  function fecharOutros(atual) {
    document.querySelectorAll('.gallery__item').forEach(function (otherItem) {
      if (otherItem === atual) return;
      var otherPanel = otherItem.querySelector('.gallery__panel');
      if (otherPanel && otherPanel.classList.contains('is-open')) {
        closeProject(otherItem.querySelector('.gallery__row'), otherPanel, otherItem._info, otherItem._thumb, !!atual);
      }
    });
  }

  // Esc fecha o projeto aberto (e, se o foco estava dentro dele, devolve o foco à linha do projeto)
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || document.documentElement.classList.contains('busca-aberta')) return;
    var dentro = document.activeElement && document.activeElement.closest && document.activeElement.closest('.gallery__item');
    fecharOutros(null);
    // quem navega pelo teclado (Tab) recebe o foco de volta na linha do projeto; quem usa o mouse não —
    // o foco devolvido pelo Esc acendia o contorno de foco em volta da linha inteira
    if (dentro && O.usandoTeclado) { var rw = dentro.querySelector('.gallery__row'); if (rw) rw.focus({ preventScroll: true }); }
    else if (dentro && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });

  } // fim de ligar()

  function openProject(row, panel, info, thumb, url, slug, teclado) {
    row.setAttribute('aria-expanded', 'true');
    var isMobile = window.innerWidth <= 640;

    if (!isMobile) {
      // a capa e o título se deslocam JUNTOS, na mesma distância — como
      // se o título empurrasse a capa pra fora. A capa, por estar mais à
      // esquerda, sai da área visível (a linha tem overflow:hidden) e
      // some; o título para exatamente onde a barra lateral começa.
      var rowRect = row.getBoundingClientRect();
      var infoRect = info.getBoundingClientRect();
      var deltaX = infoRect.left - rowRect.left;
      var move = 'translateX(-' + deltaX + 'px)';
      info.style.transform = move;
      thumb.style.transform = move;
    }
    row.classList.add('is-collapsing');

    // o painel começa a abrir NA HORA, junto com a capa saindo — não
    // depois. É isso que evita a sensação de "recolhe, para, e uma
    // caixa aparece" (popup)
    var panelReady = openPanel(panel, url, slug);
    var rowSettled = new Promise(function (resolve) {
      window.setTimeout(resolve, ROW_COLLAPSE_MS);
    });

    Promise.all([panelReady, rowSettled]).then(function (results) {
      var sidebar = results[0];
      row.classList.add('is-settled');
      info.style.transform = '';
      thumb.style.transform = '';

      if (sidebar) {
        // a linha recolhe (capa some) e o painel sobe pro lugar dela — já
        // centralizado, porque a rolagem levou a linha até lá antes de abrir
        // move o título DE VERDADE (mesmo nó) pra dentro da barra lateral —
        // como ele já parou exatamente na mesma posição em que a barra
        // lateral começa (flush à esquerda), não há salto visual. Não
        // recria, não duplica; os metadados entram logo depois dele
        sidebar.insertBefore(info, sidebar.firstChild);
        panel.classList.add('is-revealed');
        porNoEndereco(slug);
        // com o título já na barra lateral, a sequência tem a largura final: refaz o ponto atual
        var trilhaAberta = panel.querySelector('.panel__spreads');
        if (trilhaAberta) trilhaAberta.dispatchEvent(new Event('scroll'));
        // aberto já perto do fim da lista, a página só ganha altura para centralizá-lo agora
        var pr = panel.getBoundingClientRect();
        if (Math.abs(pr.top + pr.height / 2 - window.innerHeight / 2) > 16) {
          seguir(panel, function () { return Math.max(64, (window.innerHeight - panel.offsetHeight) / 2); }, 420);
        }
        if (teclado) {
          var trilha = panel.querySelector('.panel__spreads');
          if (trilha) trilha.focus({ preventScroll: true });
        }
      }
    });
  }

  // Fechar o projeto — a capa recolhe a sequência, como quem empilha um baralho:
  //   a capa surge no começo da faixa, do tamanho das imagens dela, e corre para a direita até o seu
  //   lugar na lista, diminuindo até o tamanho da linha; as imagens por onde ela passa ficam por baixo
  //   dela (somem atrás da capa) e as que restam à direita somem em fade no fim. A faixa encolhe junto,
  //   até a altura da linha, e no fim dá lugar à linha na mesma altura (a página não salta).
  //   O título sai da barra lateral e vai para o lado da capa, invisível enquanto cruza a capa: só
  //   aparece depois de passar da metade dela.
  var FECHAR_MS = 680;
  var FECHAR_CURVA = 'cubic-bezier(.45,0,.2,1)';
  function closeProject(row, panel, info, thumb, semHistorico) {
    var item = row.closest('.gallery__item');
    if (item._fechando) return;
    row.setAttribute('aria-expanded', 'false');
    if (!semHistorico) tirarDoEndereco(item.getAttribute('data-slug'));
    var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var inner = panel.querySelector('.panel__inner');
    var reveal = panel.querySelector('.panel__reveal');
    var sidebar = panel.querySelector('.panel__sidebar');
    var capaImg = thumb.querySelector('img');

    // celular, menos movimento, sem animação no navegador ou projeto que nem terminou de abrir: fecha direto
    if (window.innerWidth <= 640 || reduzir || !inner || !reveal || !sidebar || !capaImg || !inner.animate ||
        !panel.classList.contains('is-revealed') || !panel.contains(info)) {
      row.appendChild(info);
      closePanel(panel);
      row.classList.remove('is-settled', 'is-collapsing');
      info.style.transform = ''; thumb.style.transform = '';
      return;
    }

    item._fechando = true;
    if (panel._desligar) { panel._desligar(); panel._desligar = null; }

    // geometria, em coordenadas da faixa (que começa no mesmo x e y da linha): o lugar final da capa
    // na linha e o ponto de partida — entrando pela borda esquerda, do tamanho das imagens da faixa
    var alturaFaixa = panel.offsetHeight;
    var larguraLinha = row.clientWidth;
    var fimW = Math.min(560, larguraLinha * 0.62), fimH = fimW * 0.75;
    var fimX = (larguraLinha - fimW) / 2;
    var escala = alturaFaixa / fimH, iniW = fimW * escala;
    var iniX = -iniW * 0.55;
    var base = inner.getBoundingClientRect();

    // a capa que corre por cima da faixa
    var capa = document.createElement('div');
    capa.className = 'panel__capa';
    capa.style.cssText = 'left:' + fimX + 'px;top:0;width:' + fimW + 'px;height:' + fimH + 'px';
    capa.innerHTML = '<img alt="" src="' + (capaImg.currentSrc || capaImg.src) + '">';
    inner.appendChild(capa);
    var animCapa = capa.animate([
      { transform: 'translate(' + (iniX - fimX) + 'px,0) scale(' + escala + ')', opacity: 0 },
      { opacity: 1, offset: 0.18 },
      { transform: 'none', opacity: 1 },
    ], { duration: FECHAR_MS, easing: FECHAR_CURVA, fill: 'both' });

    // o baralho: cada imagem/texto à vista na faixa converge para debaixo da capa, encolhendo até
    // caber nela — da esquerda para a direita (as mais à esquerda são recolhidas primeiro)
    var visiveis = Array.prototype.filter.call(reveal.querySelectorAll('.spread'), function (sp) {
      var r = sp.getBoundingClientRect();
      return r.width && r.right > base.left && r.left < base.right;
    });
    var x0 = visiveis.length ? visiveis[0].getBoundingClientRect().left : 0;
    var x1 = visiveis.length ? visiveis[visiveis.length - 1].getBoundingClientRect().left : 0;
    visiveis.forEach(function (sp) {
      var r = sp.getBoundingClientRect();
      var e = Math.min(fimW / r.width, fimH / r.height);
      var alvoX = base.left + fimX + (fimW - r.width * e) / 2, alvoY = base.top + (fimH - r.height * e) / 2;
      var atraso = x1 > x0 ? (r.left - x0) / (x1 - x0) * FECHAR_MS * 0.22 : 0;
      sp.style.transformOrigin = '0 0';
      sp.animate([
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.75 },
        { transform: 'translate(' + (alvoX - r.left) + 'px,' + (alvoY - r.top) + 'px) scale(' + e + ')', opacity: 0 },
      ], { duration: FECHAR_MS - atraso, delay: atraso, easing: FECHAR_CURVA, fill: 'both' });
    });
    panel.classList.add('is-fechando'); // ficha, filtro, botão de fechar e pontinhos somem (CSS)

    // a faixa encolhe até a altura da linha, junto com a capa
    panel.style.height = alturaFaixa + 'px';
    panel.animate([{ height: alturaFaixa + 'px' }, { height: fimH + 'px' }], { duration: FECHAR_MS, easing: FECHAR_CURVA, fill: 'both' });

    // o título: da barra lateral até o lado da capa (na linha: coluna da direita, 24 px de respiro),
    // invisível enquanto cruza a capa — aparece depois de passar da metade dela
    var de = info.getBoundingClientRect();
    var linhaR = row.getBoundingClientRect();
    var paraX = linhaR.left + fimX + fimW + 24, paraY = linhaR.top + 2;
    var meio = Math.min(0.95, Math.max(0, (linhaR.left + fimX + fimW / 2 - de.left) / Math.max(1, paraX - de.left)));
    info.classList.add('is-cruzando');
    var animInfo = info.animate([
      { transform: 'none', opacity: 0 },
      { opacity: 0, offset: meio },
      { transform: 'translate(' + (paraX - de.left) + 'px,' + (paraY - de.top) + 'px)', opacity: 1 },
    ], { duration: FECHAR_MS, easing: FECHAR_CURVA, fill: 'both' });

    window.setTimeout(function () {
      if (!item._fechando) return; // fechado de outro jeito no meio do caminho (fecharJa)
      // troca a faixa pela linha, na mesma altura: a capa de verdade aparece onde a que correu parou
      var antes = row.offsetHeight + panel.offsetHeight;
      thumb.style.transition = 'none'; thumb.style.transform = '';
      info.style.transition = 'none';
      row.appendChild(info);
      animInfo.cancel();
      info.classList.remove('is-cruzando');
      row.classList.remove('is-settled', 'is-collapsing');
      row.classList.add('is-voltando'); // o título fica um instante e depois some (volta ao pousar na capa)
      void row.offsetHeight;
      thumb.style.transition = ''; info.style.transition = '';
      window.setTimeout(function () { row.classList.remove('is-voltando'); }, 700);

      closePanel(panel);
      panel.getAnimations({ subtree: true }).forEach(function (an) { an.cancel(); });
      animCapa.cancel();
      capa.remove();
      var sobra = Math.max(0, antes - row.offsetHeight);
      panel.style.height = sobra + 'px';
      void panel.offsetHeight;
      panel.style.transition = sobra ? 'height 0.2s ease' : 'none';
      panel.style.height = '0px';
      item._fechando = false;
      window.setTimeout(function () {
        if (panel.classList.contains('is-open')) return;
        panel.style.height = ''; panel.style.transition = '';
        panel.classList.remove('is-fechando');
      }, 260);
    }, FECHAR_MS);
  }

  function closePanel(panel) {
    if (panel._desligar) { panel._desligar(); panel._desligar = null; }
    if (panel._registro) { panel._registro.fim(); panel._registro = null; }
    panel.classList.remove('is-open', 'is-revealed');
    // limpa o conteúdo só depois da transição, pra não cortar a animação
    // (o título já foi resgatado antes de chegar aqui)
    window.setTimeout(function () {
      if (!panel.classList.contains('is-open')) panel.innerHTML = '';
    }, 520);
  }

  // retorna uma Promise que resolve com o elemento da barra lateral
  // (ainda vazio, pronto pra receber o título) assim que o conteúdo
  // buscado estiver montado — ou null em caso de erro
  function openPanel(panel, url, slug) {
    panel.innerHTML = '<div class="panel__loading">' + P.esc(P.T('carregando_projeto', 'Carregando projeto…')) + '</div>';
    panel.classList.add('is-open');

    return P.projeto(slug)
      .then(function (p) {
        panel.innerHTML =
          '<div class="panel__inner">' +
            '<aside class="panel__sidebar"></aside>' +
            '<div class="panel__reveal">' +
              '<div class="panel__spreads" tabindex="0" role="region" aria-label="' + P.esc(P.tr(p, 'titulo')) + '">' + P.spreads(p) + P.relacionados(todos, p, 3) + '</div>' +
            '</div>' +
            '<div class="panel__dots"></div>' +
          '</div>';

        var sidebar = panel.querySelector('.panel__sidebar');
        sidebar.insertAdjacentHTML('beforeend', P.meta(p) + P.filtro(p) +
          '<button type="button" class="panel__fechar" aria-label="' + P.esc(P.T('fechar_projeto', 'Fechar projeto')) + '" title="' + P.esc(P.T('fechar_projeto', 'Fechar projeto')) + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
          '</button>');
        sidebar.querySelector('.panel__fechar').addEventListener('click', function (e) {
          e.stopPropagation();
          var item = panel.closest('.gallery__item');
          var rw = item.querySelector('.gallery__row');
          closeProject(rw, panel, item._info, item._thumb);
          if (e.detail === 0) rw.focus(); // fechado pelo teclado: o foco volta para a linha
          
        });

        if (window.Odisse.metricas) panel._registro = window.Odisse.metricas.projeto(slug, 'home');
        wirePanel(panel);
        return sidebar;
      })
      .catch(function (err) {
        panel.innerHTML =
          '<div class="panel__error">' + P.esc(P.T('erro_projeto', 'Não consegui carregar esse projeto agora.')) + ' ' +
          '<a href="' + url + '">' + P.esc(P.T('pagina_propria', 'Abrir em página própria')) + '</a>.</div>';
        console.error(err);
        return null;
      });
  }

  // calcula o scrollLeft necessário pra que o CENTRO do spread coincida
  // com o centro real da tela (onde ficam a marca "Odisse" e os
  // pontinhos) — em vez de encostar o spread na borda esquerda da galeria
  function centerScrollFor(track, spread) {
    var trackRect = track.getBoundingClientRect();
    var viewportCenter = window.innerWidth / 2;
    var spreadCenter = spread.offsetLeft + spread.offsetWidth / 2;
    return spreadCenter - (viewportCenter - trackRect.left);
  }

  // Projeto aberto que saiu inteiro da tela (a pessoa seguiu rolando a página): recolhe na hora,
  // sem animação. Se ele estava acima da tela, compensa a rolagem pelo tanto que a linha encolheu —
  // o que está na tela não se mexe.
  function fecharFora(item) {
    var pn = item.querySelector('.gallery__panel');
    var rw = item.querySelector('.gallery__row');
    if (!pn || !rw || !pn.classList.contains('is-open') || item._fechando) return;
    tirarDoEndereco(item.getAttribute('data-slug'));
    var acima = pn.getBoundingClientRect().bottom <= 0;
    var antes = item.offsetHeight;
    var html = document.documentElement;
    html.style.overflowAnchor = 'none'; // a compensação é feita aqui (o navegador não soma a dele)
    pn.style.transition = 'none';
    rw.setAttribute('aria-expanded', 'false');
    rw.appendChild(item._info);
    closePanel(pn);
    rw.classList.remove('is-settled', 'is-collapsing');
    item._info.style.transform = ''; item._thumb.style.transform = '';
    if (acima) rolarJa(item.offsetHeight - antes);
    void pn.offsetHeight;
    pn.style.transition = '';
    html.style.overflowAnchor = '';
  }

  function wirePanel(panel) {
    var track = panel.querySelector('.panel__spreads');
    var dotsWrap = panel.querySelector('.panel__dots');
    if (!track) return;

    var spreads = [];
    var dots = [];

    // (re)monta os pontinhos — de novo quando o filtro muda (só os itens visíveis contam)
    function montarPontos() {
      spreads = Array.prototype.slice.call(track.querySelectorAll('.spread'))
        .filter(function (s) { return s.getClientRects().length > 0; });
      dots = [];
      if (dotsWrap) dotsWrap.innerHTML = '';
      if (dotsWrap && spreads.length > 1) {
        spreads.forEach(function (spread, i) {
          var dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('aria-label', P.T('ir_conteudo', 'Ir para o conteúdo {n}', { n: i + 1 }));
          dot.addEventListener('click', function (e) {
            e.stopPropagation();
            track.scrollTo({ left: centerScrollFor(track, spread), behavior: 'smooth' });
          });
          dotsWrap.appendChild(dot);
          dots.push(dot);
        });
      }
    }
    montarPontos();
    P.ligarFiltro(panel.querySelector('.panel__sidebar'), track, function () { montarPontos(); updateActiveDot(); });

    function updateActiveDot() {
      if (!dots.length) {
        if (panel._registro && spreads.length) panel._registro.sequencia(1, 1);
        return;
      }
      // acha o spread cujo CENTRO está mais próximo do centro visível
      // atual da esteira (equivalente ao ponto de "encaixe" dos pontinhos)
      var currentCenter = track.scrollLeft + track.clientWidth / 2;
      var current = 0;
      var best = Infinity;
      spreads.forEach(function (spread, i) {
        var center = spread.offsetLeft + spread.offsetWidth / 2;
        var dist = Math.abs(center - currentCenter);
        if (dist < best) { best = dist; current = i; }
      });
      dots.forEach(function (dot, i) {
        dot.classList.toggle('is-active', i === current);
      });
      P.adiantar(spreads, current);
      if (panel._registro) panel._registro.sequencia(current + 1, spreads.length);
    }

    // ---- roda do mouse / trackpad sobre o projeto aberto
    // A página rola até a faixa do projeto chegar ao centro da tela e para ali (encaixe); só então a
    // roda passa a mover a sequência. Cada gesto (eventos sem pausa — no trackpad, inclui a inércia)
    // tem um destino só: o gesto que encaixou não mexe no projeto, e o que chegou ao fim da sequência
    // não vaza para a página — para seguir é preciso um gesto novo. Afastando-se do projeto, ou sem
    // projeto no centro sem nada a ver naquela direção, a página rola livre. Mouse comum: cada clique da roda leva ao item
    // seguinte, centralizado; trackpad: rolagem contínua. Trackpad de lado e Shift + roda movem o
    // projeto em qualquer posição.
    var inner = panel.querySelector('.panel__inner');
    var TOL = 14; // px: dentro disso, o projeto está no centro
    var novoGesto = P.roda.gesto(200);
    var modo = null;     // 'projeto' | 'aproximar' | 'parado' | 'livre' — decidido no início do gesto
    var mouse = false;
    var alvoY = null, tAlvoY = 0;     // mouse: destino da rolagem suave da página já em curso
    var alvoIdx = null, tAlvoIdx = 0; // mouse: item para onde a sequência já está indo

    // quanto a página ainda precisa rolar para o centro da faixa chegar ao centro da tela (positivo: a
    // faixa está abaixo). Limitado ao que a página consegue rolar — no primeiro e no último projeto da
    // lista o "centro" é o mais perto dele que a página chega.
    function desvio() {
      var r = panel.getBoundingClientRect();
      var off = r.top + r.height / 2 - window.innerHeight / 2;
      var max = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      return Math.max(-window.scrollY, Math.min(max, off));
    }
    function indiceAtual() {
      if (alvoIdx !== null && performance.now() - tAlvoIdx < 700) return alvoIdx;
      var c = track.scrollLeft + track.clientWidth / 2, melhor = Infinity, idx = 0;
      spreads.forEach(function (s, i) {
        var d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - c);
        if (d < melhor) { melhor = d; idx = i; }
      });
      return idx;
    }
    // há o que ver naquela direção? No fim da sequência (o card de outros projetos encostado à direita,
    // que nunca chega ao centro) não há — a próxima rodada volta a rolar a página
    function temEspaco(dir) {
      var fim = track.scrollLeft >= track.scrollWidth - track.clientWidth - 1, inicio = track.scrollLeft <= 1;
      if (mouse) {
        var i = indiceAtual();
        return dir > 0 ? i < spreads.length - 1 && !fim : i > 0 && !inicio;
      }
      return dir > 0 ? !fim : !inicio;
    }
    // mouse: um item por clique da roda. Muitos mouses mandam mais de um evento por clique — depois de
    // um passo, os eventos dos próximos PASSO_MS são ignorados
    var PASSO_MS = 280, tPasso = 0;
    function moverProjeto(d, dir) {
      if (!mouse) { track.scrollLeft += d; return; }
      var agora = performance.now();
      if (agora - tPasso < PASSO_MS) return;
      tPasso = agora;
      var i = Math.max(0, Math.min(spreads.length - 1, indiceAtual() + dir));
      alvoIdx = i; tAlvoIdx = agora;
      P.adiantar(spreads, i);
      if (spreads[i]) track.scrollTo({ left: centerScrollFor(track, spreads[i]), behavior: 'smooth' });
    }
    // depois do encaixe, o resto do gesto é absorvido também fora da faixa (com a página parada, o
    // cursor pode ter ficado acima ou abaixo dela)
    function segurarGesto() {
      var ultimo = performance.now();
      function absorver(e) {
        var t = performance.now();
        if (t - ultimo > 200 || e.ctrlKey) { window.removeEventListener('wheel', absorver, true); return; }
        ultimo = t;
        e.preventDefault();
      }
      window.addEventListener('wheel', absorver, { capture: true, passive: false });
    }
    // rola a página em direção ao projeto; se o passo chegaria ao centro (ou passaria dele), para
    // exatamente no centro e o resto do gesto é absorvido
    function aproximar(d) {
      var off = desvio();
      var aCaminho = mouse && alvoY !== null && performance.now() - tAlvoY < 450 ? alvoY - window.scrollY : 0;
      var falta = off - aCaminho;
      if ((d > 0) === (falta > 0) && Math.abs(d) >= Math.abs(falta) - TOL) {
        alvoY = null;
        modo = 'parado';
        segurarGesto();
        if (mouse) window.scrollTo({ top: window.scrollY + off, behavior: 'smooth' }); else rolarJa(off);
        return;
      }
      if (mouse) {
        alvoY = window.scrollY + aCaminho + d; tAlvoY = performance.now();
        window.scrollTo({ top: alvoY, behavior: 'smooth' });
      } else rolarJa(d);
    }

    if (inner) inner.addEventListener('wheel', function (e) {
      if (!panel.classList.contains('is-revealed') || e.ctrlKey) return; // Ctrl + roda = zoom
      var dx = e.deltaX, dy = e.deltaY;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      var inicio = novoGesto();
      if (inicio) { mouse = P.roda.mouse(e); modo = null; }
      // de lado (trackpad, Shift + roda): sempre o projeto, esteja onde estiver
      if (Math.abs(dx) > Math.abs(dy)) {
        e.preventDefault();
        if (mouse) moverProjeto(0, dx > 0 ? 1 : -1); else track.scrollLeft += P.roda.px(dx, e);
        return;
      }
      if (!dy) return;
      var dir = dy > 0 ? 1 : -1;
      if (inicio || !modo) {
        var off = desvio();
        if (Math.abs(off) <= TOL) modo = temEspaco(dir) ? 'projeto' : 'livre';
        // chegando ao projeto (de cima ou de baixo): encaixa, desde que a sequência tenha o que rolar
        else modo = (off > 0) === (dir > 0) && track.scrollWidth > track.clientWidth + 1 ? 'aproximar' : 'livre';
      }
      if (modo === 'livre') return; // a página rola normalmente
      e.preventDefault();
      if (modo === 'parado') return;
      if (modo === 'aproximar') return aproximar(P.roda.px(dy, e));
      if (temEspaco(dir)) moverProjeto(P.roda.px(dy, e), dir); // no fim da sequência, o resto do gesto é absorvido
    }, { passive: false });

    // projeto no centro (a roda move a sequência): os pontinhos da base ganham contraste
    function marcarCentro() { panel.classList.toggle('is-no-centro', Math.abs(desvio()) <= TOL + 2); }
    window.addEventListener('scroll', marcarCentro, { passive: true });
    window.addEventListener('resize', marcarCentro);
    // saiu inteiro da tela: recolhe (salvo se o foco do teclado está dentro dele)
    var obs = 'IntersectionObserver' in window ? new IntersectionObserver(function (en) {
      var item = panel.closest('.gallery__item');
      if (en[0].isIntersecting || !item || !panel.classList.contains('is-revealed') || item._abrindo) return;
      if (panel.contains(document.activeElement)) return;
      fecharFora(item);
    }) : null;
    // só depois que o projeto termina de abrir (antes disso o painel ainda está crescendo)
    var tObs = window.setTimeout(function () { if (obs) obs.observe(panel); marcarCentro(); }, 900);
    panel._desligar = function () {
      window.clearTimeout(tObs);
      window.removeEventListener('scroll', marcarCentro);
      window.removeEventListener('resize', marcarCentro);
      if (obs) obs.disconnect();
      panel.classList.remove('is-no-centro');
    };

    track.addEventListener('scroll', updateActiveDot, { passive: true });
    // imagens que chegam depois mudam a largura dos itens: refaz o ponto atual
    track.addEventListener('load', function () { updateActiveDot(); }, true);

    // teclado: com a sequência em foco, ← → passam de um item para o outro (Home / End: início e fim)
    track.addEventListener('keydown', function (e) {
      var passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (passo) {
        e.preventDefault();
        var atual = spreads.reduce(function (m, s, i) {
          var c = s.offsetLeft + s.offsetWidth / 2, alvo = track.scrollLeft + track.clientWidth / 2;
          return Math.abs(c - alvo) < Math.abs(spreads[m].offsetLeft + spreads[m].offsetWidth / 2 - alvo) ? i : m;
        }, 0);
        var prox = spreads[Math.max(0, Math.min(spreads.length - 1, atual + passo))];
        if (prox) track.scrollTo({ left: centerScrollFor(track, prox), behavior: 'smooth' });
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        track.scrollTo({ left: e.key === 'Home' ? 0 : track.scrollWidth, behavior: 'smooth' });
      }
    });

    // arrastar com o mouse (touch já rola nativamente)
    var isDown = false;
    var startX = 0;
    var startScroll = 0;
    var moved = false;

    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' || e.button !== 0) return; // touch já tem scroll nativo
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
    // evita que o "arrastar" dispare cliques em links dentro do spread
    track.addEventListener('click', function (e) {
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
      var a = e.target.closest && e.target.closest('a[data-via]');
      if (a) try { sessionStorage.setItem('odisse-via', a.getAttribute('data-via')); } catch (er) { /* idem */ }
    }, true);

    // clique simples no conteúdo: recentraliza o projeto aberto na tela
    // (útil quando a roda do mouse, nas pontas da sequência, devolveu a
    // rolagem à página e o projeto escorregou para cima ou para baixo).
    // Clique duplo: fecha o projeto. Links e botões seguem normais.
    function noConteudo(e) {
      return !(e.target.closest && e.target.closest('a, button, input, textarea, select'));
    }
    track.addEventListener('click', function (e) {
      // clique numa imagem: amplia (assets/js/ampliar.js)
      var im = e.target.closest && e.target.closest('.spread--imagem img');
      if (im && O.ampliar && e.detail <= 1) { O.ampliar.abrir(im, track); return; }
      if (!noConteudo(e) || e.detail > 1) return;
      seguir(panel, function () {
        return Math.max(64, (window.innerHeight - panel.offsetHeight) / 2);
      }, 420);
    });
    track.addEventListener('dblclick', function (e) {
      if (!noConteudo(e) || (e.target.closest && e.target.closest('.spread--imagem img'))) return;
      rolagemAtual++; // interrompe a recentralização iniciada pelo primeiro clique
      var item = panel.closest('.gallery__item');
      if (!item || !panel.classList.contains('is-open')) return;
      var rw = item.querySelector('.gallery__row');
      closeProject(rw, panel, item._info, item._thumb);
    });

    updateActiveDot();
  }
});
