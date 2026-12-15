// Revela a "linha de tensão" (elemento de assinatura) quando o hero entra em vista.
document.addEventListener('DOMContentLoaded', function () {
  // barra do navegador (theme-color) na cor de fundo do esquema da página
  var tema = document.head.appendChild(document.createElement('meta'));
  tema.name = 'theme-color';
  tema.content = getComputedStyle(document.body).backgroundColor;

  var tensao = document.querySelector('.tensao');
  if (tensao) {
    // pequeno delay para o load da página assentar antes de desenhar a linha
    requestAnimationFrame(function () {
      setTimeout(function () { tensao.classList.add('is-visible'); }, 200);
    });
  }

  var ano = document.getElementById('ano-atual');
  if (ano) ano.textContent = new Date().getFullYear();

  var backToTop = document.querySelector('.back-to-top');
  if (backToTop) {
    backToTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
});
