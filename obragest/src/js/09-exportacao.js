// ================= exportação =================
async function exportar(nome, rows) {
  if (rows && rows.length) audit('Exportou dados', 'config', { nome: 'Exportação: ' + nome }, rows.length + ' linhas');
  if (!rows.length) {
    toast('Nada para exportar');
    return;
  }
  let data, fn;
  try {
    await lib(XLSX_URL);
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Dados');
    data = new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    fn = nome + '.xlsx';
  } catch (e) {
    const k = Object.keys(rows[0]);
    data = new Blob(
      [
        '﻿' +
          [
            k.join(';'),
            ...rows.map(r =>
              k
                .map(
                  x =>
                    `"${String(r[x] ?? '')
                      .replace(/^([=+@\t\r]|-(?=[^\d.,]))/, "'$1")
                      .replace(/"/g, '""')}"`
                )
                .join(';')
            )
          ].join('\n')
      ],
      { type: 'text/csv' }
    );
    fn = nome + '.csv';
  }
  await salvarArquivo(fn, data, () => rows.map(r => Object.values(r).join('\t')).join('\n'));
}
async function salvarArquivo(fn, blob, textoFallback) {
  if (downloads) {
    try {
      await downloads.save({ filename: fn, data: blob });
      toast('Arquivo gerado: ' + fn);
      return;
    } catch (e) {
      if (e && /cancel|declin|abort/i.test(String(e.name || e.message || e))) {
        toast('Download cancelado');
        return;
      }
    }
  }
  // fora do Claude (versão web): download comum do navegador
  if (typeof claude === 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
    try {
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob])),
        download: fn
      });
      document.body.appendChild(a);
      a.click();
      setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
      toast('Arquivo gerado: ' + fn);
      return;
    } catch (e) {}
  }
  try {
    await navigator.clipboard.writeText(typeof textoFallback === 'function' ? textoFallback() : await blob.text());
    toast('Download indisponível aqui — conteúdo copiado; cole no Excel');
  } catch (e) {
    toast('Não foi possível exportar neste navegador');
  }
}
