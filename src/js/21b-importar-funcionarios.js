// ================= IMPORTAR FUNCIONÁRIOS DE UMA PLANILHA =================
// Lê .xlsx, .xls ou .csv com uma linha de títulos (NOME, FUNÇÃO, ENTRADA, FÉRIAS LIMITE, OBRA, CONTRATO, CPF…),
// mostra a prévia com o que entendeu de cada linha, deixa escolher a obra e cadastra com salvarPess.
// "Férias limite" indica qual período aquisitivo está aberto: os anteriores ficam marcados como já concedidos
// (campo feriasQuitadasAte do funcionário, usado em feriasInfo).

const IMPF_CAMPOS = [
  ['nome', /^(nome|funcionario|colaborador|empregado)/],
  ['funcao', /^(funcao|cargo|ocupacao)/],
  ['feriasLimite', /ferias/],
  ['admissao', /^(entrada|admissao|data de admissao|data admissao|admitido|inicio)/],
  ['obra', /^(obra|local|lotacao|centro de custo|cc$)/],
  ['contrato', /^(contrato|vinculo|tipo|regime|carteira)/],
  ['cpf', /^cpf/],
  ['rg', /^rg$/],
  ['nascimento', /nasc/],
  ['telefone', /^(telefone|fone|celular|whats)/],
  ['email', /e ?mail/],
  ['salario', /^salario/],
  ['pix', /(pix|banco|conta)/]
];
const IMPF_CONTRATO_RE = /carteira|clt|registrad|diarist|autonom|\bpj\b|tempor|estag|aprendiz|obra certa/;
const impfTit = s =>
  normTxt(s)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// data em qualquer formato da planilha: data do Excel (número), texto dd/mm/aaaa ou aaaa-mm-dd, ou objeto Date
function impfData(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date && !isNaN(v)) return ymd(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}
// acha a linha de títulos e a coluna de cada informação; devolve as linhas com o que entendeu
function impfLinhas(rows) {
  const R = (rows || []).map(r => (Array.isArray(r) ? r : []));
  const hi = R.findIndex(r => r.some(c => /^(nome|funcionario|colaborador|empregado)/.test(impfTit(c))));
  if (hi < 0)
    return { erro: 'Não achei a linha de títulos: a planilha precisa de uma coluna chamada NOME.', linhas: [], colunas: [], ignoradas: [] };
  const H = R[hi],
    col = {},
    ignoradas = [];
  H.forEach((c, i) => {
    const t = impfTit(c);
    if (!t) return;
    const k = IMPF_CAMPOS.find(([k, re]) => col[k] == null && re.test(t));
    if (k) col[k[0]] = i;
    else ignoradas.push(String(c).trim());
  });
  const dados = R.slice(hi + 1).filter(r => String(r[col.nome] ?? '').trim());
  // coluna sem título com "CARTEIRA ASSINADA", "DIARISTA"…: é o tipo de contrato
  if (col.contrato == null) {
    const larg = Math.max(0, ...dados.map(r => r.length));
    for (let i = 0; i < larg; i++) {
      if (Object.values(col).includes(i) || impfTit(H[i])) continue;
      const vs = dados.map(r => impfTit(r[i])).filter(Boolean);
      if (vs.length && vs.filter(v => IMPF_CONTRATO_RE.test(v)).length >= vs.length / 2) {
        col.contrato = i;
        break;
      }
    }
  }
  const val = (r, k) => (col[k] == null ? '' : (r[col[k]] ?? ''));
  const linhas = dados.map((r, n) => ({
    linha: hi + 2 + n,
    nome: String(val(r, 'nome')).replace(/\s+/g, ' ').trim(),
    funcao: String(val(r, 'funcao')).replace(/\s+/g, ' ').trim(),
    admissao: impfData(val(r, 'admissao')),
    feriasLimite: impfData(val(r, 'feriasLimite')),
    obra: String(val(r, 'obra')).trim(),
    contrato: String(val(r, 'contrato')).trim(),
    cpf: soDig(val(r, 'cpf')),
    rg: String(val(r, 'rg')).trim(),
    nascimento: impfData(val(r, 'nascimento')),
    telefone: String(val(r, 'telefone')).trim(),
    email: String(val(r, 'email')).trim(),
    salario: numBR(val(r, 'salario')),
    pix: String(val(r, 'pix')).trim()
  }));
  return { linhas, colunas: Object.keys(col), ignoradas };
}
function impfObra(txt) {
  const t = impfTit(txt);
  if (!t) return { id: '', nome: 'Sem obra' };
  if (/^(escritorio|sede|administracao|adm)\b/.test(t)) return { id: '', nome: 'Escritório' };
  const O = all('obras').map(o => ({ o, n: impfTit(o.nome), c: impfTit(o.cc) }));
  const ok = x => ({ id: x.o.id, nome: x.o.nome, encerrada: x.o.status === 'Encerrada' });
  const ex = O.find(x => x.n === t || x.c === t);
  if (ex) return ok(ex);
  const pal = O.filter(x => (' ' + x.n + ' ').includes(' ' + t + ' ')).sort(by(x => x.n.length));
  if (pal.length) return ok(pal[0]);
  const dentro = O.filter(x => x.n && t.includes(x.n)).sort(by(x => -x.n.length));
  if (dentro.length) return ok(dentro[0]);
  return { id: '', nome: '', naoAchou: true };
}
function impfContrato(t) {
  const s = impfTit(t);
  if (/obra certa/.test(s)) return 'CLT — obra certa';
  if (/diarist/.test(s)) return 'Diarista';
  if (/autonom|\bpj\b|mei\b/.test(s)) return 'Autônomo / PJ';
  if (/tempor/.test(s)) return 'Temporário';
  if (/estag/.test(s)) return 'Estágio';
  if (/aprendiz/.test(s)) return 'Aprendiz';
  return 'CLT';
}
const ROMANO = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;
function impfFuncao(t) {
  if (!t) return '';
  const ex = cfg().funcoes.find(f => impfTit(f) === impfTit(t));
  if (ex) return ex;
  return t
    .toLowerCase()
    .split(' ')
    .map((w, i) => (ROMANO.test(w) ? w.toUpperCase() : i && /^(de|da|do|das|dos|e)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
// pelo "férias limite" descobre qual período aquisitivo está aberto (aceita o fim do período concessivo ou 30 dias antes)
function impfFerias(adm, lim) {
  if (!adm || !lim) return null;
  const dias = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
  for (let k = 0; k < 40; k++) {
    const fimConc = addD(addM(adm, 12 * (k + 2)), -1);
    if (dias(fimConc, lim) > 400) break;
    const d = dias(fimConc, lim);
    if ((d >= -5 && d <= 5) || (d >= 25 && d <= 35)) return { k, ini: addM(adm, 12 * k), fim: addD(addM(adm, 12 * (k + 1)), -1), fimConc };
  }
  return { erro: true };
}
// prévia: o que vai ser cadastrado de cada linha, com avisos
function impfPrever(rows) {
  const r = impfLinhas(rows);
  if (r.erro) return r;
  const ja = new Map();
  all('funcionarios').forEach(f => {
    ja.set('n:' + impfTit(f.nome), f);
    if (soDig(f.cpf)) ja.set('c:' + soDig(f.cpf), f);
  });
  const vistos = new Set();
  r.itens = r.linhas.map(l => {
    const av = [],
      ob = impfObra(l.obra),
      fer = impfFerias(l.admissao, l.feriasLimite),
      dup = ja.get('n:' + impfTit(l.nome)) || (l.cpf && ja.get('c:' + l.cpf)),
      rep = vistos.has(impfTit(l.nome));
    vistos.add(impfTit(l.nome));
    let erro = '';
    if (dup) erro = 'Já cadastrado';
    else if (rep) erro = 'Nome repetido na planilha';
    else if (!l.admissao) erro = 'Sem data de entrada';
    if (l.cpf && !cpfOk(l.cpf)) av.push('CPF inválido: não será gravado');
    if (ob.naoAchou) av.push(`Obra “${l.obra}” não encontrada: escolha ao lado`);
    if (ob.encerrada) av.push(`A obra ${ob.nome} está encerrada: reabra a obra ou escolha outra`);
    if (fer && fer.erro) av.push('“Férias limite” não bate com a entrada: o sistema calcula pela entrada');
    if (fer && fer.k > 0) av.push(`${fer.k} período(s) de férias anterior(es) marcado(s) como já concedido(s)`);
    if (l.funcao && !cfg().funcoes.some(f => impfTit(f) === impfTit(l.funcao)))
      av.push(`Função nova: “${impfFuncao(l.funcao)}” entra na lista de funções`);
    return {
      ...l,
      funcaoF: impfFuncao(l.funcao),
      tipoContrato: impfContrato(l.contrato),
      obraId: ob.encerrada ? '' : ob.id,
      obraNome: ob.nome,
      fer: fer && !fer.erro ? fer : null,
      erro,
      av
    };
  });
  return r;
}
function impfHTML(P) {
  const obs = [['', 'Escritório / sem obra'], ...OPT.obra()];
  const ok = P.itens.filter(i => !i.erro);
  return `<p class="sm">${P.itens.length} linha(s) lidas · <b>${ok.length} para cadastrar</b>${P.itens.length - ok.length ? ` · ${P.itens.length - ok.length} não serão importadas` : ''}. Colunas entendidas: ${esc(P.colunas.map(k => ({ nome: 'nome', funcao: 'função', admissao: 'entrada', feriasLimite: 'férias limite', obra: 'obra', contrato: 'contrato', cpf: 'CPF', rg: 'RG', nascimento: 'nascimento', telefone: 'telefone', email: 'e-mail', salario: 'salário', pix: 'PIX' })[k] || k).join(', '))}${P.ignoradas.length ? `. Ignoradas: ${esc(P.ignoradas.join(', '))}` : ''}.</p>
  <div class="nfwrap"><table class="tbl"><thead><tr><th></th><th>Nome</th><th>Função</th><th>Entrada</th><th>Obra</th><th>Contrato</th><th>Férias</th><th>Avisos</th></tr></thead><tbody>${P.itens
    .map(
      (
        i,
        n
      ) => `<tr data-impf="${n}"><td><input type="checkbox" ${i.erro ? 'disabled' : 'checked'} aria-label="Importar ${esc(i.nome)}"></td><td><b>${esc(i.nome)}</b><br><span class="sm mut">linha ${i.linha}</span></td><td>${esc(i.funcaoF || '—')}</td><td>${fd(i.admissao)}</td>
      <td>${i.erro ? esc(i.obraNome || i.obra || '—') : `<select class="inp" data-impfo>${obs.map(([a, b]) => `<option value="${esc(a)}"${a === i.obraId ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`}</td>
      <td>${esc(i.tipoContrato)}</td><td class="sm">${i.fer ? `período aberto ${fd(i.fer.ini)} a ${fd(i.fer.fim)}<br>conceder até ${fd(i.fer.fimConc)}` : i.feriasLimite ? 'pela entrada' : '—'}</td>
      <td>${i.erro ? pill(i.erro, 'r') : ''}${i.av.map(a => `<div class="sm y">${esc(a)}</div>`).join('')}</td></tr>`
    )
    .join('')}</tbody></table></div>`;
}
let IMPF = null;
A.impfAbrir = () => {
  if (!can('pessoal.edit')) return;
  modal(`<h3>Importar funcionários de uma planilha</h3>
  <p class="sm">Uma linha por funcionário, com uma linha de títulos. Precisa ter <b>NOME</b> e <b>ENTRADA</b> (data de admissão). Também entende: FUNÇÃO, OBRA, FÉRIAS LIMITE, CONTRATO (ou uma coluna com “CARTEIRA ASSINADA”), CPF, RG, NASCIMENTO, TELEFONE, E-MAIL, SALÁRIO e PIX. Funciona com .xlsx, .xls e .csv.</p>
  <div class="row mt12"><label class="btn o">Escolher a planilha<input type="file" id="impfFile" accept=".xlsx,.xls,.csv" hidden></label><button type="button" class="btn s" data-act="impfModelo">Baixar planilha modelo</button></div>
  <p id="impfMsg" class="sm mt12"></p><div id="impfPrev"></div>
  <div class="acts"><button class="btn s" data-act="close">Cancelar</button><button class="btn" id="impfGo" hidden>Importar</button></div>`);
  $('.box').classList.add('wide');
  $('#impfFile').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const msg = $('#impfMsg');
    msg.textContent = 'Lendo a planilha…';
    try {
      impfMostrar(await impfLerArquivo(f));
      msg.textContent = 'Arquivo: ' + f.name;
    } catch (err) {
      msg.innerHTML = `<span class="r">${esc((err && err.message) || err)}</span>`;
    }
  };
  $('#impfGo').onclick = impfImportar;
};
async function impfLerArquivo(f) {
  if (/\.csv$/i.test(f.name)) {
    const t = await f.text(),
      sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    return t.split(/\r?\n/).map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim()));
  }
  try {
    await lib(XLSX_URL);
  } catch (e) {
    throw new Error('Não consegui abrir o leitor de planilhas. Tente salvar como .csv e enviar de novo.');
  }
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
  for (const nome of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true });
    if (rows.some(r => (r || []).some(c => /^(nome|funcionario|colaborador|empregado)/.test(impfTit(c))))) return rows;
  }
  throw new Error('Nenhuma aba da planilha tem a coluna NOME.');
}
function impfMostrar(rows) {
  IMPF = impfPrever(rows);
  if (IMPF.erro) {
    $('#impfPrev').innerHTML = `<p class="r">${esc(IMPF.erro)}</p>`;
    $('#impfGo').hidden = true;
    return;
  }
  $('#impfPrev').innerHTML = impfHTML(IMPF);
  const n = IMPF.itens.filter(i => !i.erro).length;
  $('#impfGo').hidden = !n;
  $('#impfGo').textContent = `Importar ${n} funcionário(s)`;
}
async function impfImportar() {
  if (!IMPF || !IMPF.itens) return;
  const bt = $('#impfGo'),
    esc0 = [];
  document.querySelectorAll('[data-impf]').forEach(tr => {
    const i = IMPF.itens[+tr.dataset.impf],
      ck = tr.querySelector('input[type=checkbox]'),
      so = tr.querySelector('[data-impfo]');
    if (i && !i.erro && ck && ck.checked) esc0.push({ ...i, obraId: so ? so.value : i.obraId });
  });
  if (!esc0.length) {
    toast('Marque pelo menos um funcionário');
    return;
  }
  bt.disabled = true;
  // funções novas entram na lista de funções das Configurações
  const novas = [...new Set(esc0.map(i => i.funcaoF).filter(f => f && !cfg().funcoes.some(x => impfTit(x) === impfTit(f))))];
  if (novas.length) {
    const c = clone(D.config.geral || {});
    c.id = 'geral';
    c.funcoes = [...cfg().funcoes, ...novas];
    await put('config', c, 'Funções novas pela planilha de funcionários', 1);
  }
  let n = 0;
  for (const i of esc0) {
    bt.textContent = `Cadastrando ${++n} de ${esc0.length}…`;
    const o = {
      nome: i.nome,
      funcao: i.funcaoF,
      obraId: i.obraId || '',
      tipoContrato: i.tipoContrato,
      admissao: i.admissao,
      status: 'Ativo',
      risco: 'normal',
      tipoSalario: 'mensal',
      experiencia: '',
      origemCad: 'planilha de funcionários'
    };
    if (i.fer && i.fer.k > 0) o.feriasQuitadasAte = i.fer.ini;
    for (const k of ['rg', 'nascimento', 'telefone', 'email']) if (i[k]) o[k] = i[k];
    if (i.cpf && cpfOk(i.cpf)) o.cpf = i.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    if (canSal()) {
      if (i.salario) o.salario = i.salario;
      if (i.pix) o.pix = i.pix;
    }
    await salvarPess(o);
  }
  closeModal();
  toast(`${esc0.length} funcionário(s) cadastrado(s)`);
  IMPF = null;
}
A.impfModelo = async () => {
  const aoa = [
    ['NOME', 'FUNÇÃO', 'ENTRADA', 'FÉRIAS LIMITE', 'OBRA', 'CONTRATO', 'CPF', 'NASCIMENTO', 'TELEFONE', 'SALÁRIO', 'PIX'],
    ['FULANO DE TAL', 'PEDREIRO', '10/03/2026', '09/02/2028', 'NOME DA OBRA', 'CARTEIRA ASSINADA', '', '', '', '', '']
  ];
  try {
    await lib(XLSX_URL);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Funcionários');
    await salvarArquivo(
      'modelo-funcionarios.xlsx',
      new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
    );
  } catch (e) {
    const t = aoa.map(r => r.join(';')).join('\r\n');
    await salvarArquivo('modelo-funcionarios.csv', new Blob(['﻿' + t], { type: 'text/csv' }), t);
  }
};
