// ================= ações (delegação) =================
const A = {
  close: () => closeModal(),
  ovclose: (d, b, e) => {
    if (e.target === b) closeModal();
  },
  tab: d => {
    UI.tab[d.v] = d.k;
    LS.set('og.tab', UI.tab);
    render();
  },
  tipok: d => {
    LS.set('og.tip.' + d.v, 1);
    render();
  },
  go: d => {
    location.hash = d.h;
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const f = A[b.dataset.act];
  if (f) {
    if (b.tagName === 'A') e.preventDefault();
    if (!actOk(b.dataset.act)) return;
    f(b.dataset, b, e);
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.q) {
    UI.q[t.dataset.q] = t.value;
    schedule();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ch && A[t.dataset.ch] && actOk(t.dataset.ch)) A[t.dataset.ch](t.dataset, t, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal').innerHTML) closeModal();
});
$('#fObra').onchange = e => {
  UI.obra = e.target.value;
  LS.set('og.obra', UI.obra);
  render();
};
$('#fPerfil').onchange = e => {
  if (mode === 'db') {
    UI.preview = ACC.admin && PERFIS[e.target.value] ? e.target.value : '';
    render();
    toast(UI.preview ? 'Vendo o sistema como ' + PERFIS[UI.preview] : 'Voltou ao seu acesso');
    return;
  }
  UI.perfil = e.target.value;
  LS.set('og.perfil', UI.perfil);
  render();
  toast('Visualizando como ' + PERFIS[UI.perfil]);
};
window.addEventListener('hashchange', () => {
  closeModal();
  render();
  scrollTo(0, 0);
});
