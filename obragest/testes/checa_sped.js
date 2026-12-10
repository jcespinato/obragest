// Confere a estrutura de um arquivo do SPED (EFD ICMS/IPI): campos de cada registro, blocos, contagens do bloco 9
// e se o resumo C190 soma o total de cada nota (C100). Define window.__checaSped(txt), que devolve a lista de erros.
(() => { window.__checaSped = txt => {
  const N = {'0000':15,'0001':2,'0005':10,'0100':14,'0150':13,'0190':3,'0200':13,'0990':2,'B001':2,'B990':2,'C001':2,'C100':29,'C170':38,'C190':12,'C990':2,
    'D001':2,'D990':2,'E001':2,'E100':3,'E110':15,'E990':2,'G001':2,'G990':2,'H001':2,'H990':2,'K001':2,'K990':2,'1001':2,'1010':14,'1990':2,'9001':2,'9900':3,'9990':2,'9999':2};
  const E = [], L = txt.split('\r\n').filter(Boolean), R = L.map(l => l.split('|').slice(1, -1)), cnt = {};
  R.forEach((c, i) => { cnt[c[0]] = (cnt[c[0]] || 0) + 1; if (!N[c[0]]) E.push('registro desconhecido ' + c[0]); else if (c.length !== N[c[0]]) E.push(c[0] + ' com ' + c.length + ' campos (esperado ' + N[c[0]] + ')'); });
  if (+R.at(-1)[1] !== L.length) E.push('9999 diz ' + R.at(-1)[1] + ' linhas, arquivo tem ' + L.length);
  const ordem = ['0', 'B', 'C', 'D', 'E', 'G', 'H', 'K', '1', '9'];
  for (const b of ordem) { const ls = R.filter(c => c[0][0] === b); if (!ls.length) { E.push('bloco ' + b + ' faltando'); continue; }
    const fim = ls.find(c => c[0] === b + '990' || (b === '0' && c[0] === '0990'));
    if (b !== '9' && fim && +fim[1] !== ls.length) E.push(fim[0] + ' diz ' + fim[1] + ', bloco tem ' + ls.length); }
  R.filter(c => c[0] === '9900').forEach(c => { if ((cnt[c[1]] || 0) !== +c[2]) E.push('9900 de ' + c[1] + ' diz ' + c[2] + ', há ' + (cnt[c[1]] || 0)); });
  const v = s => +String(s).replace(',', '.');
  let doc = null, soma = 0; const fecha = () => { if (doc !== null && Math.abs(doc - soma) > 0.001) E.push('C190 soma ' + soma.toFixed(2) + ' e o C100 diz ' + doc.toFixed(2)); };
  R.forEach(c => { if (c[0] === 'C100') { fecha(); doc = v(c[11]); soma = 0; } if (c[0] === 'C190') soma = Math.round((soma + v(c[4])) * 100) / 100; }); fecha();
  return E;
}; })()
