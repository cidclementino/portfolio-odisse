// Ampliação das imagens do projeto (Home e página do projeto): clique numa imagem da sequência abre
// em tela cheia, na versão grande (2400 px). Setas (ou ← →) passam pelas imagens visíveis — se o
// filtro estiver em Desenhos, só pelos desenhos. Zoom: clique na imagem (2,5×, no ponto clicado),
// roda do mouse ou pinça; com zoom, arrasta-se a imagem. Esc ou × fecham.
(function () {
  var O = (window.Odisse = window.Odisse || {});
  var T = function (k, pt) { return O.t ? O.t(k) : pt; };
  var ZOOM_MAX = 5;
  var caixa, figura, imgEl, contador, anterior, proxima, lista = [], idx = 0, devolverFoco = null;
  var z = 1, tx = 0, ty = 0, aberta = false;

  function montar() {
    caixa = document.createElement('div');
    caixa.className = 'ampliar';
    caixa.setAttribute('role', 'dialog');
    caixa.setAttribute('aria-modal', 'true');
    caixa.setAttribute('aria-label', T('ampliar_rotulo', 'Imagem ampliada'));
    caixa.hidden = true;
    caixa.innerHTML =
      '<div class="ampliar__palco"><img class="ampliar__img" alt="" draggable="false"></div>' +
      '<button type="button" class="ampliar__btn ampliar__fechar" aria-label="' + T('ampliar_fechar', 'Fechar') + '" title="' + T('ampliar_fechar', 'Fechar') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<button type="button" class="ampliar__btn ampliar__ant" aria-label="' + T('ampliar_anterior', 'Imagem anterior') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button type="button" class="ampliar__btn ampliar__prox" aria-label="' + T('ampliar_proxima', 'Próxima imagem') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' +
      '<span class="ampliar__contador" data-estilo="apoio" aria-live="polite"></span>';
    document.body.appendChild(caixa);
    figura = caixa.querySelector('.ampliar__palco');
    imgEl = caixa.querySelector('.ampliar__img');
    contador = caixa.querySelector('.ampliar__contador');
    anterior = caixa.querySelector('.ampliar__ant');
    proxima = caixa.querySelector('.ampliar__prox');
    caixa.querySelector('.ampliar__fechar').addEventListener('click', fechar);
    anterior.addEventListener('click', function () { ir(-1); });
    proxima.addEventListener('click', function () { ir(1); });
    ligarZoom();
  }

  function aplicar(suave) {
    imgEl.style.transition = suave ? 'transform 0.25s ease' : 'none';
    imgEl.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')';
    caixa.classList.toggle('is-zoom', z > 1.01);
  }
  // mantém a imagem cobrindo o palco (sem sobrar fundo além da borda dela)
  function limitar() {
    var w = imgEl.offsetWidth, h = imgEl.offsetHeight;
    var mx = Math.max(0, (w * z - figura.clientWidth) / 2), my = Math.max(0, (h * z - figura.clientHeight) / 2);
    tx = Math.max(-mx, Math.min(mx, tx));
    ty = Math.max(-my, Math.min(my, ty));
  }
  // zoom para `nz`, mantendo parado o ponto (cx, cy) da tela
  function zoomEm(nz, cx, cy, suave) {
    nz = Math.max(1, Math.min(ZOOM_MAX, nz));
    var r = figura.getBoundingClientRect();
    var px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2);
    tx = px - (px - tx) * (nz / z);
    ty = py - (py - ty) * (nz / z);
    z = nz;
    if (z === 1) { tx = 0; ty = 0; }
    limitar();
    aplicar(suave);
  }
  function reiniciar() { z = 1; tx = 0; ty = 0; aplicar(false); }

  function ligarZoom() {
    var ponteiros = {}, inicioPinca = null, arrasto = null, moveu = false;
    figura.addEventListener('wheel', function (e) {
      e.preventDefault();
      var f = Math.exp(-(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY) * 0.0015);
      zoomEm(z * f, e.clientX, e.clientY, false);
    }, { passive: false });
    figura.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      ponteiros[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { figura.setPointerCapture(e.pointerId); } catch (er) { /* idem */ }
      var ids = Object.keys(ponteiros);
      moveu = false;
      if (ids.length === 2) {
        var a = ponteiros[ids[0]], b = ponteiros[ids[1]];
        inicioPinca = { d: Math.hypot(a.x - b.x, a.y - b.y), z: z };
        arrasto = null;
      } else arrasto = { x: e.clientX, y: e.clientY, tx: tx, ty: ty };
    });
    figura.addEventListener('pointermove', function (e) {
      if (!ponteiros[e.pointerId]) return;
      ponteiros[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(ponteiros);
      if (ids.length === 2 && inicioPinca) {
        var a = ponteiros[ids[0]], b = ponteiros[ids[1]];
        moveu = true;
        zoomEm(inicioPinca.z * Math.hypot(a.x - b.x, a.y - b.y) / inicioPinca.d, (a.x + b.x) / 2, (a.y + b.y) / 2, false);
      } else if (arrasto) {
        var dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moveu = true;
        if (z > 1) { tx = arrasto.tx + dx; ty = arrasto.ty + dy; limitar(); aplicar(false); }
      }
    });
    function soltar(e) {
      var eraUm = Object.keys(ponteiros).length === 1;
      delete ponteiros[e.pointerId];
      if (Object.keys(ponteiros).length < 2) inicioPinca = null;
      if (e.type === 'pointerup' && eraUm && !moveu) {
        // clique: sem zoom, amplia 2,5× no ponto; com zoom, volta ao todo
        if (z > 1.01) zoomEm(1, e.clientX, e.clientY, true); else zoomEm(2.5, e.clientX, e.clientY, true);
      }
      if (!Object.keys(ponteiros).length) arrasto = null;
    }
    figura.addEventListener('pointerup', soltar);
    figura.addEventListener('pointercancel', soltar);
  }

  function mostrar() {
    var it = lista[idx];
    reiniciar();
    imgEl.src = it.grande;
    imgEl.alt = it.alt || '';
    contador.textContent = lista.length > 1 ? (idx + 1) + ' / ' + lista.length : '';
    anterior.hidden = proxima.hidden = lista.length < 2;
    // adianta a vizinha
    [idx - 1, idx + 1].forEach(function (k) { var v = lista[(k + lista.length) % lista.length]; if (v && v !== it) { var im = new Image(); im.src = v.grande; } });
  }
  function ir(passo) {
    if (lista.length < 2) return;
    idx = (idx + passo + lista.length) % lista.length;
    mostrar();
  }

  function tecla(e) {
    if (!aberta) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); ir(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); ir(-1); }
    else if (e.key === 'Tab') { // foco preso nos botões da ampliação
      var bts = Array.prototype.filter.call(caixa.querySelectorAll('button'), function (b) { return !b.hidden; });
      var i = bts.indexOf(document.activeElement);
      e.preventDefault();
      bts[(i + (e.shiftKey ? -1 : 1) + bts.length) % bts.length].focus();
    }
  }

  // abre a imagem `img` (um <img> da sequência), navegando pelas imagens visíveis de `trilha`
  function abrir(img, trilha) {
    if (!caixa) montar();
    var imgs = Array.prototype.filter.call(trilha.querySelectorAll('.spread--imagem img'), function (im) { return im.getClientRects().length > 0; });
    lista = imgs.map(function (im) { return { grande: im.getAttribute('data-grande') || im.currentSrc || im.src, alt: im.alt }; });
    idx = Math.max(0, imgs.indexOf(img));
    devolverFoco = document.activeElement;
    aberta = true;
    caixa.hidden = false;
    document.documentElement.classList.add('ampliar-aberto');
    requestAnimationFrame(function () { if (aberta) caixa.classList.add('is-aberto'); });
    mostrar();
    document.addEventListener('keydown', tecla, true);
    caixa.querySelector('.ampliar__fechar').focus({ preventScroll: true });
  }
  function fechar() {
    aberta = false;
    caixa.classList.remove('is-aberto');
    document.documentElement.classList.remove('ampliar-aberto');
    document.removeEventListener('keydown', tecla, true);
    setTimeout(function () { if (!aberta) { caixa.hidden = true; imgEl.removeAttribute('src'); } }, 200);
    if (devolverFoco && devolverFoco.focus) devolverFoco.focus({ preventScroll: true });
  }

  O.ampliar = { abrir: abrir };
})();
