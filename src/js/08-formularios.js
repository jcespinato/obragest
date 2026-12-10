// ================= modal, formulários =================
function modal(html) {
  $('#modal').innerHTML = `<div class="ov" data-act="ovclose"><div class="box" role="dialog" aria-modal="true">${html}</div></div>`;
  setTimeout(() => $('#modal input:not([type=hidden]),#modal select,#modal textarea')?.focus(), 30);
}
function closeModal() {
  $('#modal').innerHTML = '';
}
function ask(msg, ok = 'Confirmar', danger) {
  return new Promise(r => {
    modal(
      `<h3>${esc(msg)}</h3><div class="acts"><button class="btn s" id="aN">Voltar</button><button class="btn ${danger ? 'd' : ''}" id="aY">${esc(ok)}</button></div>`
    );
    $('#aN').onclick = () => {
      closeModal();
      r(false);
    };
    $('#aY').onclick = () => {
      closeModal();
      r(true);
    };
  });
}
const OPT = {
  obra: () =>
    all('obras')
      .filter(o => o.status !== 'Encerrada' && noEscopo(o.id))
      .sort(by(o => o.nome))
      .map(o => [o.id, o.nome]),
  obraTodas: () =>
    all('obras')
      .filter(o => noEscopo(o.id))
      .sort(by(o => (o.status === 'Encerrada' ? '1' : '0') + o.nome))
      .map(o => [o.id, o.nome + (o.status === 'Encerrada' ? ' (encerrada)' : '')]),
  func: () =>
    all('funcionarios')
      .filter(f => f.status !== 'Desligado')
      .sort(by(f => f.nome))
      .map(f => [f.id, f.nome + ' · ' + (f.funcao || '')]),
  etapa: () =>
    all('etapas')
      .sort(by(e => obraNome(e.obraId) + e.ordem))
      .map(e => [e.id, obraNome(e.obraId).slice(0, 28) + ' › ' + e.nome]),
  cc: () => allCC(),
  local: () => [['deposito', 'Depósito central'], ...OPT.obra()],
  forn: () =>
    all('fornecedores')
      .sort(by(f => f.nome))
      .map(f => f.nome),
  funcao: () => cfg().funcoes
};
function fieldHTML(f, v) {
  const [k, l, t = 'text', o] = f;
  const fl = String(f[4] || '');
  const id = 'f_' + k;
  const w = fl.includes('w') || t === 'area' ? ' w' : '';
  const req = fl.includes('*') ? ' *' : '';
  const ops = typeof o === 'string' ? OPT[o]() : typeof o === 'function' ? o() : o || [];
  if (o === 'obra' && v && !ops.some(x => x[0] === v) && get('obras', v)) ops.push([v, obraNome(v) + ' (encerrada)']);
  const opt = (cur, blank) =>
    (blank ? `<option value="">${esc(blank)}</option>` : '') +
    ops
      .map(x => {
        const [a, b] = Array.isArray(x) ? x : [x, x];
        return `<option value="${esc(a)}"${String(cur ?? '') === String(a) ? ' selected' : ''}>${esc(b)}</option>`;
      })
      .join('');
  if (t === 'bool')
    return `<label class="fld chk${w}"><input type="checkbox" name="${k}" id="${id}"${v ? ' checked' : ''}> ${esc(l)}</label>`;
  if (t === 'hr') return `<div class="fld w" style="border-top:1px solid var(--line);padding-top:8px">${esc(l)}</div>`;
  let i;
  if (t === 'sel')
    i = `<select name="${k}" id="${id}">${opt(v, fl.includes('E') ? 'Escolha…' : fl.includes('b') ? (fl.includes('B') ? 'Corporativo (sem obra)' : '—') : '')}</select>`;
  else if (t === 'area') i = `<textarea name="${k}" id="${id}">${esc(v)}</textarea>`;
  else if (t === 'list')
    i = `<input name="${k}" id="${id}" list="dl_${k}" value="${esc(v)}" autocomplete="off"><datalist id="dl_${k}">${ops.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
  else if (t === 'anexos')
    i = assets
      ? `<input type="file" multiple name="${k}" id="${id}">${(v || []).length ? `<span class="sm">${v.length} arquivo(s) já anexado(s)</span>` : ''}`
      : `<span class="sm mut">Seu acesso não permite enviar arquivos aqui.</span>`;
  else if (t === 'anexo')
    i = assets
      ? `<input type="file" name="${k}" id="${id}">${v && v.id ? `<span class="sm">Atual: ${anexo(v)}</span>` : ''}`
      : `<span class="sm mut">Anexos ficam disponíveis para editores do sistema.</span>`;
  else {
    const ty = { num: 'number', money: 'number', date: 'date' }[t] || 'text';
    i = `<input type="${ty}" name="${k}" id="${id}" value="${esc(v)}"${t === 'money' ? ' step="0.01" inputmode="decimal"' : t === 'num' ? ' step="any" inputmode="decimal"' : ''}>`;
  }
  return `<label class="fld${w}" for="${id}">${esc(l)}${req}${i}</label>`;
}
function openForm(F) {
  const o = clone(F.obj || {});
  modal(
    `<form id="frm" class="frm" novalidate><h3>${esc(F.title)}</h3>${F.sub ? `<p class="mut sm">${esc(F.sub)}</p>` : ''}<div class="grid">${F.fields.map(f => fieldHTML(f, o[f[0]])).join('')}</div>${F.extra || ''}<p class="err" id="ferr"></p><div class="acts"><button type="button" class="btn s" data-act="close">Cancelar</button><button class="btn" id="fok">${esc(F.ok || 'Salvar')}</button></div></form>`
  );
  const fm = $('#frm'),
    bt = $('#fok');
  fm.onsubmit = async e => {
    e.preventDefault();
    $('#ferr').textContent = '';
    try {
      for (const [k, l, t, op, fl0] of F.fields) {
        const fl = String(fl0 || '');
        const el = fm.elements.namedItem(k);
        if (!el || t === 'hr') continue;
        if (t === 'anexos') {
          const fs = [...(el.files || [])];
          if (fs.length) {
            bt.disabled = true;
            const arr = [...(o[k] || [])];
            for (let i = 0; i < fs.length; i++) {
              bt.textContent = `Enviando ${i + 1}/${fs.length}…`;
              const up = await assets.upload(fs[i]);
              arr.push({ id: up.id, nome: fs[i].name, data: today(), por: me.id });
            }
            o[k] = arr;
          }
          continue;
        }
        if (t === 'anexo') {
          if (el.files && el.files[0]) {
            bt.disabled = true;
            bt.textContent = 'Enviando anexo…';
            const fl0 = el.files[0];
            const r = await assets.upload(fl0);
            o[k] = { id: r.id, nome: fl0.name };
          }
          continue;
        }
        let v = t === 'bool' ? el.checked : el.value.trim();
        if ((t === 'num' || t === 'money') && v !== '') v = +v;
        if (fl.includes('*') && (v === '' || v == null)) throw `Preencha o campo “${l}”.`;
        o[k] = v;
      }
      bt.disabled = true;
      bt.textContent = 'Salvando…';
      const r = await F.onSave(o, fm);
      if (r === false) {
        bt.disabled = false;
        bt.textContent = F.ok || 'Salvar';
        return;
      }
      closeModal();
      toast(F.done || 'Salvo');
    } catch (err) {
      $('#ferr').textContent = typeof err === 'string' ? err : 'Não foi possível salvar: ' + ((err && err.message) || err);
      bt.disabled = false;
      bt.textContent = F.ok || 'Salvar';
    }
  };
  F.after && F.after(fm, o);
}
