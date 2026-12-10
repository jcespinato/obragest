"""Integração: cada mudança aparece sozinha em todas as telas ligadas a ela, sem recarregar a página.
Faz a mudança numa tela e confere painel, pendências, financeiro, compras e a obra. Dados inventados (testes/seed.js).
Uso: python testes/integracao.py [index.html]"""
import asyncio, re, sys
from playwright.async_api import async_playwright
from funcional import nova_sessao, entrar, acao, banco, texto, confere, falhas

def total(t, obra):
    """valor 'Total gasto' de uma obra no painel"""
    i = t.find(obra)
    m = re.search(r'Total gasto\s*R\$\s*([\d.]+,\d{2})', t[i:]) if i >= 0 else None
    return float(m.group(1).replace('.', '').replace(',', '.')) if m else None


async def ir(pg, hsh, tab=None):
    await pg.evaluate(f"location.hash='{hsh}'"); await pg.wait_for_timeout(350)
    if tab:
        await pg.click(f'#view [data-act=tab][data-k="{tab}"]'); await pg.wait_for_timeout(300)
    return (await texto(pg)).replace('\xa0', ' ')


async def clicar(pg, act, **ds):
    attrs = ''.join(f"b.dataset.{k}={v!r};" for k, v in ds.items())
    await pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.act='{act}';{attrs}document.body.appendChild(b);b.click();b.remove()}})()")
    await pg.wait_for_timeout(400)


async def compra_urgente(pg, item, valor):
    await clicar(pg, 'compraUrgente')
    await pg.select_option('#f_obraId', 'obA'); await pg.fill('#f_item', item); await pg.fill('#f_qtd', '1')
    await pg.fill('#f_fornecedor', 'MATERIAIS EXEMPLO LTDA'); await pg.fill('#f_total', str(valor)); await pg.fill('#f_motivo', 'Teste de integração')
    await pg.click('#fok'); await pg.wait_for_timeout(1200)


async def confere_tudo(pg, item, existe, base, nome):
    """a compra aparece (ou some) no painel, nas pendências, no financeiro, em compras e na obra"""
    t = await ir(pg, 'painel')
    tot = total(t, 'Escola Vila Nova')
    confere((item in t) == existe and abs((tot or 0) - (base + (777 if existe else 0))) < 0.01, f'{nome}: painel (compras urgentes e total gasto da obra)', (item in t, tot, base))
    t = await ir(pg, 'pendencias')
    confere((item in t) == existe, f'{nome}: pendências da Direção')
    t = await ir(pg, 'financeiro', 'pagar')
    await pg.select_option('#view select[data-ch=finSt]', 'todos'); await pg.wait_for_timeout(250)
    confere((item in await texto(pg)) == existe, f'{nome}: contas a pagar')
    for tab in ('pag', 'hist', 'gestao'):
        t = await ir(pg, 'compras', tab)
        confere((item in t) == existe, f'{nome}: compras › {tab}')
    t = await ir(pg, 'obra-obA', 'gastos')
    confere((item in t) == existe, f'{nome}: obra › compras e gastos')


async def pend(pg, user):
    """texto inteiro das pendências (inclusive dos grupos fechados)"""
    await entrar(pg, user)
    await ir(pg, 'pendencias')
    return (await pg.evaluate("document.querySelector('#view').textContent")).replace('\xa0', ' ')


async def perfis(b):
    ctx, pg, erros = await nova_sessao(b)

    print('Mestre pede material → Compras → Financeiro → Direção')
    await entrar(pg, 'mes')
    await ir(pg, 'material')
    await clicar(pg, 'mPedir')
    await pg.fill('#f_item', 'Areia fina (integração)'); await pg.fill('#f_qtd', '3'); await pg.fill('#f_dataNec', '2026-12-30')
    await pg.click('#fok'); await pg.wait_for_timeout(800)
    ped = [x for x in await banco(pg, 'pedidos') if x.get('item') == 'Areia fina (integração)'][0]
    confere(ped['status'] == 'Solicitado' and ped['obraId'] == 'obA', 'mestre pede material da obra dele')
    t = await pend(pg, 'comp')
    confere('Novo pedido da obra: Areia fina' in t, 'Compras é avisado do pedido novo do mestre (mesmo longe da data)', t[:300])
    t = await ir(pg, 'compras', 'gestao')
    confere('Areia fina (integração)' in t, 'pedido do mestre aparece na gestão de compras')
    t = await pend(pg, 'dir')
    confere('Novo pedido da obra: Areia fina' in t, 'Direção também vê o pedido novo')
    await entrar(pg, 'comp')
    await acao(pg, 'cotar', ped['id'])
    await pg.fill('#f_f0', 'MATERIAIS EXEMPLO LTDA'); await pg.fill('#f_v0', '450'); await pg.fill('#f_f1', 'DEPÓSITO MODELO'); await pg.fill('#f_v1', '480')
    await pg.select_option('#f_esc', '0'); await pg.click('#fok'); await pg.wait_for_timeout(700)
    await acao(pg, 'aprovPed', ped['id']); await pg.wait_for_timeout(400)
    await acao(pg, 'avPed', ped['id']); await pg.fill('#f_venc', '2027-01-08'); await pg.click('#fok'); await pg.wait_for_timeout(900)
    ped = [x for x in await banco(pg, 'pedidos') if x['id'] == ped['id']][0]
    lc = [x for x in await banco(pg, 'lancamentos') if x.get('pedidoId') == ped['id']]
    confere(ped['status'] == 'Comprado' and lc and lc[0]['valor'] == 450, 'Compras cota, aprova e compra: a conta vai para o Financeiro', (ped['status'], lc))
    t = await pend(pg, 'fin')
    confere('Nova compra lançada pelo Compras: Areia fina' in t, 'Financeiro é avisado da compra nova', t[:300])
    t = await ir(pg, 'financeiro', 'pagar')
    confere('Areia fina (integração)' in t, 'a conta da compra está em Contas a pagar')
    await entrar(pg, 'mes')
    t = await ir(pg, 'material')
    confere('Areia fina (integração)' in t and 'Chegou na obra' in t, 'mestre vê que foi comprado e pode confirmar a chegada')
    await entrar(pg, 'fin')
    await acao(pg, 'cancLanc', lc[0]['id'])
    if await pg.locator('#aY').count(): await pg.click('#aY')
    elif await pg.locator('#fok').count():
        for x in await pg.locator('#frm textarea').all(): await x.fill('Teste de integração')
        await pg.click('#fok')
    await pg.wait_for_timeout(800)
    t = await pend(pg, 'comp')
    confere('Conta do pedido cancelada no Financeiro: Areia fina' in t, 'Compras é avisado quando o Financeiro cancela a conta do pedido', t[:300])
    await entrar(pg, 'mes'); await ir(pg, 'material')
    await clicar(pg, 'mChegou', id=ped['id'])
    await pg.fill('#f_qtdRec', '2'); await pg.fill('#f_obsReceb', 'Veio faltando 1 m³'); await pg.click('#fok'); await pg.wait_for_timeout(800)
    t = await pend(pg, 'comp')
    confere('Recebimento com observação: Areia fina' in t and 'faltando' in t, 'Compras é avisado do material que chegou faltando')
    t = await pend(pg, 'eng')
    confere('Recebimento com observação: Areia fina' in t, 'Engenheiro também é avisado do recebimento com problema')

    print('Compra lançada pelo Compras → Financeiro autoriza ou devolve → Compras')
    await entrar(pg, 'comp'); await ir(pg, 'compras')
    await pg.click('[data-act=notaNova] >> nth=0'); await pg.wait_for_timeout(300); await pg.click('#nfSemNota'); await pg.wait_for_timeout(400)
    await pg.fill('#f_fornecedor', 'MATERIAIS EXEMPLO LTDA'); await pg.locator('#f_fornecedor').dispatch_event('change')
    await pg.click('#frm [data-nf="colar"]'); await pg.fill('#nfColaT', '\tCal hidratada (integração)\t\tSC\t10\t20,00')
    await pg.click('#frm [data-nf="colarOk"]'); await pg.fill('#f_venc', '2027-01-20'); await pg.click('#fok'); await pg.wait_for_timeout(1200)
    ln = [x for x in await banco(pg, 'lancamentos') if 'Cal hidratada (integração)' in x.get('descricao', '')]
    t = await pend(pg, 'fin')
    confere(ln and 'autoriza' in t.lower() and 'Cal hidratada (integração)' in t, 'Financeiro recebe a compra para autorizar, com os itens', t[:200])
    await acao(pg, 'recLanc', ln[0]['id']); await pg.fill('#f_motivo', 'Fornecedor errado, era o depósito'); await pg.click('#fok'); await pg.wait_for_timeout(800)
    t = await pend(pg, 'comp')
    confere('Compra devolvida pelo Financeiro' in t and 'Fornecedor errado' in t, 'Compras é avisado da compra devolvida, com o motivo', t[:300])

    print('Pedido cancelado: o mestre vê o motivo')
    await entrar(pg, 'mes'); await ir(pg, 'material')
    await clicar(pg, 'mPedir')
    await pg.fill('#f_item', 'Brita 1 (integração)'); await pg.fill('#f_qtd', '2'); await pg.click('#fok'); await pg.wait_for_timeout(700)
    p2 = [x for x in await banco(pg, 'pedidos') if x.get('item') == 'Brita 1 (integração)'][0]
    await entrar(pg, 'comp')
    await acao(pg, 'cancPed', p2['id']); await pg.click('#fok'); await pg.wait_for_timeout(400)
    confere('motivo' in (await pg.inner_text('#ferr')).lower() or 'Preencha' in await pg.inner_text('#ferr'), 'cancelar pede o motivo')
    await pg.fill('#f_motivoCanc', 'Já tem brita na obra B, vamos transferir'); await pg.click('#fok'); await pg.wait_for_timeout(700)
    await entrar(pg, 'mes')
    t = await ir(pg, 'material')
    confere('Cancelados' in t and 'Já tem brita na obra B' in t, 'mestre vê o pedido cancelado com o motivo', t[-400:])

    print('Pedido de ferramenta → almoxarifado → compra → mestre')
    await clicar(pg, 'mFerr')
    await pg.fill('#f_item', 'Gerador 5 kVA (integração)'); await pg.click('#fok'); await pg.wait_for_timeout(700)
    pf = [x for x in await banco(pg, 'pedferr') if x.get('item') == 'Gerador 5 kVA (integração)'][0]
    t = await pend(pg, 'comp')
    confere('Ferramenta pedida: Gerador 5 kVA' in t, 'almoxarifado é avisado do pedido de ferramenta')
    await acao(pg, 'pfComprar', pf['id']); await pg.click('#aY'); await pg.wait_for_timeout(800)
    pf = [x for x in await banco(pg, 'pedferr') if x['id'] == pf['id']][0]
    pc = [x for x in await banco(pg, 'pedidos') if x['id'] == pf.get('pedidoId')]
    confere(pf['status'] == 'Encaminhado para compra' and pc, 'sem ferramenta no almoxarifado, vira pedido de compra')
    await acao(pg, 'compraUrgente', pc[0]['id'])
    await pg.fill('#f_fornecedor', 'MATERIAIS EXEMPLO LTDA'); await pg.fill('#f_total', '2800'); await pg.fill('#f_motivo', 'Obra parada sem energia')
    await pg.click('#fok'); await pg.wait_for_timeout(900)
    await entrar(pg, 'mes')
    t = await ir(pg, 'ferramentas')
    confere('compra: comprado' in t, 'mestre acompanha a compra da ferramenta pela tela dele', t[:400])
    await entrar(pg, 'comp')
    await acao(pg, 'avPed', pc[0]['id']); await pg.wait_for_timeout(600)
    if await pg.locator('#fok').count(): await pg.click('#fok'); await pg.wait_for_timeout(600)
    await acao(pg, 'avPed', pc[0]['id']); await pg.wait_for_timeout(600)
    if await pg.locator('#fok').count(): await pg.click('#fok'); await pg.wait_for_timeout(900)
    pf = [x for x in await banco(pg, 'pedferr') if x['id'] == pf['id']][0]
    pcs = [x for x in await banco(pg, 'pedidos') if x['id'] == pc[0]['id']][0]
    confere(pcs['status'] == 'Entregue na obra' and pf['status'] == 'Recebido', 'compra entregue fecha o pedido de ferramenta do mestre', (pcs['status'], pf['status']))

    print('Mestre faz o RDO → Engenheiro e Direção')
    await entrar(pg, 'mes'); await ir(pg, 'rdo')
    await clicar(pg, 'mRdo')
    await pg.fill('#f_efetivo', '6'); await pg.fill('#f_atividades', 'Forma da laje do 2º pavimento'); await pg.fill('#f_ocorrencias', 'Chuva forte parou a concretagem às 14h')
    if not await pg.locator('#frm input[name=eq]:checked').count():
        await pg.fill('#frm textarea[name=eqOutros]', 'Pedreiro diarista')
    await pg.click('#fok'); await pg.wait_for_timeout(900)
    t = await ir(pg, 'rdo')
    confere('RDO de hoje registrado' in t, 'mestre registra o RDO de hoje')
    await entrar(pg, 'eng')
    t = await ir(pg, 'obra-obA', 'diario')
    confere('Forma da laje do 2º pavimento' in t and 'Chuva forte' in t, 'engenheiro vê o RDO do mestre na obra')
    t = await pend(pg, 'eng')
    confere('Ocorrência no RDO' in t and 'Chuva forte parou' in t, 'engenheiro é avisado da ocorrência registrada no RDO')
    await clicar(pg, 'novoDiario', o='obB')
    await pg.fill('#f_data', '2026-12-05'); await pg.fill('#f_efetivo', '3'); await pg.fill('#f_atividades', 'Limpeza do canteiro')
    if not await pg.locator('#frm input[name=eq]:checked').count():
        await pg.fill('#frm textarea[name=eqOutros]', 'Servente diarista')
    await pg.click('#fok'); await pg.wait_for_timeout(800)
    t = await pend(pg, 'dir')
    confere('Ocorrência no RDO' in t and 'RDO de 08/12/2026 não registrado: Ponte Rio Claro' in t, 'Direção é avisada da ocorrência e do RDO que faltou', t[:500])
    t = await ir(pg, 'painel')
    i = t.find('Escola Vila Nova', t.find('Obras ativas'))
    confere('RDO de hoje ✓' in t[i:i + 400], 'painel da Direção mostra o RDO de hoje de cada obra', t[i:i + 400])
    confere(not erros, 'fluxos entre perfis sem erro de JavaScript', erros[:3])
    await ctx.close()


async def main():
    async with async_playwright() as p:
        import os
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        ctx, pg, erros = await nova_sessao(b)
        await entrar(pg, 'dir')
        base = total(await ir(pg, 'painel'), 'Escola Vila Nova')

        print('Compra urgente aparece em todas as telas e some ao apagar pelo item da compra')
        await compra_urgente(pg, 'Broca de teste 10mm', 777)
        await confere_tudo(pg, 'Broca de teste 10mm', True, base, 'depois de comprar')
        c = [x for x in await banco(pg, 'compras') if x.get('descricao') == 'Broca de teste 10mm'][0]
        await clicar(pg, 'apagar', c='compras', id=c['id'])
        t = await pg.inner_text('#modal')
        confere('Pedido de compra:' in t and 'Lançamento:' in t, 'apagar o item da compra leva junto o pedido e a conta', t[:300])
        await pg.click('#apGo'); await pg.wait_for_timeout(1200)
        await confere_tudo(pg, 'Broca de teste 10mm', False, base, 'depois de apagar pelo item')

        print('Apagar pela conta a pagar também tira o pedido')
        await compra_urgente(pg, 'Broca de teste 12mm', 777)
        l = [x for x in await banco(pg, 'lancamentos') if 'Broca de teste 12mm' in x.get('descricao', '')][0]
        await clicar(pg, 'apagar', c='lancamentos', id=l['id']); await pg.click('#apGo'); await pg.wait_for_timeout(1200)
        await confere_tudo(pg, 'Broca de teste 12mm', False, base, 'depois de apagar pela conta')

        print('Pagamento e cronograma atualizam o painel')
        t = await ir(pg, 'painel')
        i = t.find('Ponte Rio Claro')
        antes = t[i:i + 300]
        await entrar(pg, 'fin')
        await acao(pg, 'baixa', 'l4'); await pg.click('#fok'); await pg.wait_for_timeout(1000)
        await entrar(pg, 'dir')
        t = await ir(pg, 'painel')
        i = t.find('Ponte Rio Claro')
        confere('pago R$ 650,00' in antes and 'pago R$ 4.850,00' in t[i:i + 300], 'pagamento registrado muda o pago e o a pagar da obra no painel', t[i:i + 300])
        await pg.evaluate("location.hash='obra-obA'"); await pg.wait_for_timeout(300)
        await clicar(pg, 'novaEtapa', o='obA')
        await pg.fill('#f_nome', 'Fundação (teste)'); await pg.fill('#f_inicio', '2026-11-01'); await pg.fill('#f_fim', '2027-02-01')
        await pg.fill('#f_peso', '10'); await pg.fill('#f_avanco', '40')
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        t = await ir(pg, 'painel')
        i = t.find('Escola Vila Nova')
        bl = t[i:t.find('Ponte Rio Claro', i)]
        confere('Físico 40%' in bl and 'é necessário criar o planejamento' not in bl, 'etapa com avanço faz o físico aparecer no painel', bl)

        print('Fornecedor renomeado continua ligado às compras antigas')
        f = [x for x in await banco(pg, 'fornecedores') if x['nome'] == 'DEPÓSITO MODELO'][0]
        await acao(pg, 'fornEdit', f['id']); await pg.fill('#f_nome', 'DEPÓSITO MODELO NOVO NOME'); await pg.fill('#f_cnpj', '')
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        await acao(pg, 'itensPag', 'l5')
        t = await pg.inner_text('#modal')
        confere('não está cadastrado' not in t, 'compra antiga com o nome antigo do fornecedor continua reconhecida', t[:200])
        await pg.keyboard.press('Escape')

        print('Obra encerrada sai do painel')
        await acao(pg, 'encerrarObra', 'obB'); await pg.wait_for_timeout(300)
        await pg.click('#fok'); await pg.wait_for_timeout(1200)
        st = [o.get('status') for o in await banco(pg, 'obras') if o['id'] == 'obB']
        t = await ir(pg, 'painel')
        bloco = t[t.find('Obras ativas'):]
        bloco = bloco[:bloco.find('O que precisa de atenção')] if 'O que precisa de atenção' in bloco else bloco[:1500]
        confere(st == ['Encerrada'] and 'Ponte Rio Claro' not in bloco, 'obra encerrada sai das obras ativas do painel', (st, await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))

        # ---------- fluxos entre perfis (sessão nova, dados de teste do começo) ----------
        await perfis(b)

        confere(not erros, 'nenhum erro de JavaScript', erros[:3])
        await b.close()
    print(f'\n{len(falhas)} falharam')
    sys.exit(1 if falhas else 0)

asyncio.run(main())
