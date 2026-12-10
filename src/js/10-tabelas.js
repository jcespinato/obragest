// ================= tabelas, abas, dicas =================
function tbl(cols, rows, empty = 'Nada por aqui ainda.') {
  if (!rows.length) return `<div class="empty">${esc(empty)}</div>`;
  return `<div class="scroll"><table class="tbl stack"><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] || ''}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function tabs(view, list) {
  const cur = UI.tab[view] && list.some(t => t[0] === UI.tab[view]) ? UI.tab[view] : list[0][0];
  return {
    cur,
    html: `<div class="tabs" role="tablist">${list.map(([k, l]) => `<button role="tab" class="${k === cur ? 'on' : ''}" data-act="tab" data-v="${view}" data-k="${k}">${esc(l)}</button>`).join('')}</div>`
  };
}
const TIPS = {
  painel:
    'Este é o resumo do dia. Verde está em dia, amarelo pede atenção em breve, vermelho precisa de ação hoje. Clique numa obra para abrir tudo dela.',
  obras:
    'Cada obra gera seu centro de custo automaticamente. Dentro dela ficam cronograma, planilha orçamentária, diário, medições e documentos do edital.',
  rh: 'Registre a entrega de EPI, o ASO e os treinamentos: o sistema avisa antes de vencer e bloqueia a entrada no canteiro de quem estiver irregular.',
  financeiro:
    'A Relação de pagamentos funciona como a planilha de hoje, dia a dia. Ao lançar uma conta dá para parcelar e anexar boleto e nota; ao pagar, dá para pagar parte, reagendar o resto, registrar juros e anexar o comprovante.',
  compras:
    'Engenheiro ou mestre cria a requisição; o comprador cota, aprova e compra. Ao marcar “Comprado”, o pagamento já cai no Financeiro.',
  almoxarifado:
    'Cada ferramenta tem etiqueta com QR Code. Registre retirada, devolução e transferência entre obras para saber sempre onde está.',
  pessoal:
    'Aqui fica a parte administrativa: contrato, salário, benefícios, férias, experiência, desligamento e os pagamentos que cada pessoa recebeu. Na aba “Encontrados nos pagamentos” você cadastra quem já aparece na planilha.',
  campo: 'Atalhos grandes para usar no celular, direto do canteiro.'
};
function tip(v) {
  if (!TIPS[v] || LS.get('og.tip.' + v)) return '';
  return `<div class="tip"><span><b>Dica:</b> ${esc(TIPS[v])}</span><button class="btn s sm" data-act="tipok" data-v="${v}">Entendi</button></div>`;
}
function head(t, p, acts = '') {
  return `<div class="hd"><div><h1>${esc(t)}</h1>${p ? `<p>${p}</p>` : ''}</div><div class="row">${acts}</div></div>`;
}
const kpi = (l, v, s = '', c = '') => `<div class="kpi ${c}"><small>${esc(l)}</small><b>${v}</b>${s ? `<em>${s}</em>` : ''}</div>`;
const noAccess = () => `<div class="empty">Seu acesso (${esc(rolesLabel())}) não inclui este módulo.</div>`;
function alList(list, max = 99) {
  if (!list.length) return `<div class="empty">Nenhuma pendência. Tudo em dia.</div>`;
  return (
    list
      .slice(0, max)
      .map(
        a =>
          `<div class="al">${dot(a.nivel)}<div class="t"><b>${esc(a.txt)}</b><small>${esc(a.mod)} · ${esc(a.sub)}</small></div>${a.lid ? `<a class="btn s sm" href="#financeiro" data-act="abrirLanc" data-id="${esc(a.lid)}">Abrir</a>` : `<a class="btn s sm" href="#${esc(a.go)}">Abrir</a>`}</div>`
      )
      .join('') + (list.length > max ? `<p class="sm mut">+ ${list.length - max} pendências — <a href="#pendencias">ver todas</a></p>` : '')
  );
}
