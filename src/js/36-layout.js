// ===== Layout: menu lateral com rolagem, menu completo no celular, etiqueta do usuário sem estourar =====
{
  const side = document.querySelector('.side'),
    nav = document.querySelector('#nav');
  if (side && nav && !document.querySelector('#navTog')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'navTog';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'nav');
    b.textContent = '☰ Menu';
    b.onclick = () => {
      const ab = side.classList.toggle('aberto');
      b.setAttribute('aria-expanded', ab ? 'true' : 'false');
      b.textContent = ab ? '✕ Fechar' : '☰ Menu';
      if (ab) scrollTo(0, 0);
    };
    nav.before(b);
    addEventListener('hashchange', () => {
      side.classList.remove('aberto');
      b.setAttribute('aria-expanded', 'false');
      b.textContent = '☰ Menu';
    });
  }
}
// mantém a aba ativa visível no menu lateral do computador
function posRenderMenu() {
  if (innerWidth > 900) {
    const on = $('#nav a.on'),
      sd = $('.side');
    if (on && sd) {
      const r = on.getBoundingClientRect(),
        s = sd.getBoundingClientRect();
      if (r.bottom > s.bottom || r.top < s.top) on.scrollIntoView({ block: 'nearest' });
    }
  }
  const uc = $('#userChip');
  if (uc && !uc.hidden) uc.title = uc.textContent;
}
