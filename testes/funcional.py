"""Testes funcionais do ObraGest com dados inventados (testes/seed.js) e a plataforma simulada (testes/mock.js).
Cobre: login e troca de senha, o que cada perfil vê, financeiro (parcelar, pagar parcial, renegociar),
compra pelo XML da NF-e, anexos em pagamentos da planilha, painel por tipo e mês e liberação de pagamento.
Uso: python testes/funcional.py [index.html]   (variável CHROME = caminho do Chrome, opcional)"""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright

AQUI = pathlib.Path(__file__).resolve().parent
PAGINA = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else AQUI.parent / 'index.html').resolve()
SENHA = 'Teste2026x'
falhas, oks = [], 0


def confere(cond, nome, detalhe=''):
    global oks
    if cond:
        oks += 1
        print('  ok  ', nome)
    else:
        falhas.append(nome)
        print('  FALHOU', nome, detalhe)


async def nova_sessao(b, largura=1300):
    ctx = await b.new_context(timezone_id='America/Sao_Paulo', viewport={'width': largura, 'height': 900})
    await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    pg = await ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.clock.set_fixed_time('2026-12-09T15:00:00-03:00')
    await pg.goto((AQUI / 'blank.html').as_uri())
    await pg.evaluate((AQUI / 'seed.js').read_text())
    await ctx.add_init_script(path=str(AQUI / 'mock.js'))
    return ctx, pg, erros


async def abrir(pg):
    for _ in range(3):
        await pg.goto(PAGINA.as_uri() + '?u=u_owner')
        try:
            await pg.wait_for_selector('#lgU', timeout=10000)
            return
        except Exception:
            pass
    raise RuntimeError('tela de login não apareceu')


async def entrar(pg, usuario, senha=SENHA):
    await pg.evaluate("localStorage.removeItem('og.sess')")
    await abrir(pg)
    await pg.fill('#lgU', usuario)
    await pg.fill('#lgP', senha)
    await pg.click('#lgB')
    await pg.wait_for_timeout(1500)


async def menu(pg):
    return await pg.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.textContent.replace(/\\d+$/,''))")


def banco(pg, col):
    return pg.evaluate(f"Object.values(JSON.parse(localStorage.getItem('mockdb')||'{{}}')['{col}']||{{}})")


async def acao(pg, act, ident):
    await pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.act='{act}';b.dataset.id='{ident}';b.style.display='none';document.body.appendChild(b);b.click();b.remove()}})()")
    await pg.wait_for_timeout(400)


async def texto(pg, sel='#view'):
    return await pg.inner_text(sel)


def eventos_esperados(lancs, mes):
    """Pagamentos de cada conta no mês (pela data do pagamento), como a exportação deve listar."""
    ev = []
    for l in lancs:
        if l.get('cancelado'):
            continue
        ps = l.get('pagamentos') or []
        if ps:
            ev += [(l, p.get('data'), p.get('valorFinal') or 0) for p in ps if str(p.get('data', ''))[:7] == mes]
        elif (l.get('valorPago') or 0) > 0 and str(l.get('dataPag') or l.get('venc') or '')[:7] == mes:
            ev.append((l, l.get('dataPag') or l.get('venc'), l.get('totalPago') or l.get('valorPago')))
    return ev


async def exporta_contador(pg, mes, crit='pag'):
    await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(400)
    await pg.click('#view [data-act=tab][data-k="rel"]'); await pg.wait_for_timeout(300)
    await pg.click('#view [data-act="contadorAbrir"]'); await pg.wait_for_timeout(300)
    await pg.fill('#ctMes', mes)
    await pg.select_option('#ctCrit', crit)
    await pg.evaluate("document.querySelector('#ctMes').dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
    previa = await pg.inner_text('#ctPrev')
    await pg.evaluate("window.__dl='';window.__dlB64=''")
    await pg.click('#modal [data-act="contadorGerar"]'); await pg.wait_for_timeout(1200)
    import base64
    nome = await pg.evaluate('window.__dl')
    dados = base64.b64decode(await pg.evaluate("window.__dlB64||''") or b'')
    return nome, dados, previa


async def exportacao_contador(pg):
    import io
    try:
        import openpyxl
    except ImportError:
        confere(False, 'openpyxl instalado para conferir a planilha (pip install -r testes/requirements.txt)')
        return
    # uma conta de vale-transporte paga em duas vezes, sem comprovante, para conferir as linhas e as pendências
    await pg.evaluate("""(async()=>{const db=await window.claude.use('db');await db.collection('lancamentos').doc('lct1').set({id:'lct1',tipo:'pagar',
      descricao:'VALE TRANSPORTE NOVEMBRO',fornecedor:'TRANSPORTE URBANO EXEMPLO',valor:1000,valorPago:1000,totalPago:1010,venc:'2026-12-01',obraId:'obA',
      cc:'Escola Vila Nova',forma:'PIX',fonte:'Banco A',pagamentos:[{data:'2026-12-02',principal:600,juros:0,desconto:0,valorFinal:600,forma:'PIX',fonte:'Banco A'},
      {data:'2026-12-05',principal:400,juros:10,desconto:0,valorFinal:410,forma:'PIX',fonte:'Banco A'}],criadoPor:'c_fin'})})()""")
    await pg.wait_for_timeout(400)
    for quem in ('comp', 'eng'):
        await entrar(pg, quem)
        await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(300)
        tem = await pg.evaluate("!!document.querySelector('#view [data-act=tab][data-k=\"rel\"]')")
        if tem:
            await pg.click('#view [data-act=tab][data-k="rel"]'); await pg.wait_for_timeout(300)
        confere(await pg.locator('#view [data-act="contadorAbrir"]').count() == 0, f'{quem}: não vê o botão de exportar para o contador')
    await entrar(pg, 'fin')
    lancs = await banco(pg, 'lancamentos')
    for mes in ('2026-11', '2026-12'):
        nome, dados, previa = await exporta_contador(pg, mes)
        confere(nome.startswith('Contador ' + mes) and nome.endswith('.xlsx'), f'{mes}: arquivo com o nome do mês', nome)
        if not dados:
            confere(False, f'{mes}: planilha gerada')
            continue
        wb = openpyxl.load_workbook(io.BytesIO(dados))
        confere(wb.sheetnames == ['Pagamentos', 'Recebimentos', 'Em aberto', 'Resumo', 'Pendências'], f'{mes}: as cinco abas', wb.sheetnames)
        ws = wb['Pagamentos']
        linhas = [r for r in ws.iter_rows(min_row=2, values_only=True) if any(v is not None for v in r)]
        ev = [e for e in eventos_esperados(lancs, mes) if e[0]['tipo'] == 'pagar']
        confere(len(linhas) == len(ev), f'{mes}: uma linha por pagamento feito no mês', (len(linhas), len(ev)))
        soma = round(sum(r[10] or 0 for r in linhas), 2)
        confere(abs(soma - round(sum(e[2] for e in ev), 2)) < 0.01, f'{mes}: total pago bate com os pagamentos', soma)
        res = {(r[0], r[1]): r for r in wb['Resumo'].iter_rows(min_row=2, values_only=True)}
        confere(abs((res.get(('Total do mês', 'Total pago')) or [0, 0, 0])[2] - soma) < 0.01, f'{mes}: resumo fecha com a aba Pagamentos')
        confere(f'{len(linhas)}' in previa, f'{mes}: a prévia mostra a quantidade de pagamentos', previa[:120])
        if mes == '2026-12':
            vt = [r for r in linhas if str(r[19]).startswith('lct1')]
            confere(sorted(r[19] for r in vt) == ['lct1-1', 'lct1-2'], 'pagamento parcial vira uma linha por baixa')
            confere(all(r[6] == 'Pessoal' and r[7] == 'Escola Vila Nova' for r in vt), 'categoria e obra certas na linha', [r[6:9] for r in vt])
            confere([r[11] for r in vt if r[19] == 'lct1-2'] == [10], 'juros da baixa na coluna de juros/desconto')
            confere(isinstance(vt[0][0], __import__('datetime').datetime) and isinstance(vt[0][10], (int, float)), 'data como data e valor como número')
            pend = [r[5] for r in wb['Pendências'].iter_rows(min_row=2, values_only=True)]
            confere('lct1-1' in pend and 'lct1-2' in pend, 'pagamento sem comprovante aparece em Pendências')
    # pelo vencimento: a conta que vence em dezembro entra inteira
    nome, dados, previa = await exporta_contador(pg, '2026-12', 'venc')
    if dados:
        linhas = [r for r in openpyxl.load_workbook(io.BytesIO(dados))['Pagamentos'].iter_rows(min_row=2, values_only=True)]
        confere(all(str(r[1])[:7] == '2026-12' for r in linhas if r[1]), 'pelo vencimento: só contas que vencem no mês')
    # com notas e comprovantes: sai um .zip com a planilha dentro; anexo que não baixar vai para Pendências
    await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(300)
    await pg.click('#view [data-act=tab][data-k="rel"]'); await pg.wait_for_timeout(300)
    await pg.click('#view [data-act="contadorAbrir"]'); await pg.wait_for_timeout(300)
    await pg.fill('#ctMes', '2026-11')
    await pg.check('#ctZip')
    await pg.evaluate("window.__dl='';window.__dlB64=''")
    await pg.click('#modal [data-act="contadorGerar"]'); await pg.wait_for_timeout(2500)
    import base64, zipfile
    nome = await pg.evaluate('window.__dl')
    zb = base64.b64decode(await pg.evaluate("window.__dlB64||''") or b'')
    ok = nome.endswith('.zip') and zb[:2] == b'PK'
    confere(ok, 'com anexos: sai um arquivo .zip', nome)
    if ok:
        z = zipfile.ZipFile(io.BytesIO(zb))
        xl = [n for n in z.namelist() if n.endswith('.xlsx')]
        confere(z.testzip() is None and len(xl) == 1, 'o .zip está íntegro e leva a planilha', z.namelist()[:5])
        confere(all(n.startswith('Anexos/') or n.endswith('.xlsx') for n in z.namelist()), 'anexos ficam na pasta Anexos, separados por categoria')
    aud = [a for a in await banco(pg, 'auditoria') if a.get('acao') == 'Exportou para o contador']
    confere(len(aud) >= 2, 'exportação registrada na auditoria')


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        ctx, pg, erros = await nova_sessao(b)

        print('Login e senha')
        await entrar(pg, 'fin', 'errada123')
        confere('incorretos' in await pg.inner_text('#lgErr'), 'senha errada é recusada')
        await entrar(pg, 'novo')
        confere(await pg.locator('#tsF').count() == 1, 'primeiro acesso pede para criar senha')
        await pg.fill('#ts1', SENHA); await pg.fill('#ts2', SENHA); await pg.click('#tsB'); await pg.wait_for_timeout(800)
        confere('diferente da atual' in await pg.inner_text('#tsErr'), 'a senha provisória é recusada como senha nova')
        await pg.fill('#ts1', 'Obra2026xyz'); await pg.fill('#ts2', 'Obra2026xyz'); await pg.click('#tsB')
        try:
            await pg.wait_for_selector('#nav a', timeout=10000)
        except Exception:
            pass
        confere('Compras' in await menu(pg), 'depois de trocar a senha, o sistema abre', [await menu(pg), await pg.evaluate("document.querySelector('#tsErr')?.textContent||''")])

        print('Sessão e senha provisória (sem senha padrão)')
        await entrar(pg, 'dir')
        ses = await pg.evaluate("JSON.parse(localStorage.getItem('og.sess')||'{}')")
        contas = {c['id']: c for c in await banco(pg, 'contas')}
        confere(len(ses.get('tk', '')) == 64 and ses['tk'] not in json.dumps(contas['dir']), 'o token da sessão fica só neste aparelho; a conta guarda apenas o hash')
        confere(len(contas['dir'].get('sessoes', {})) >= 1, 'o login registra a sessão na conta')
        for forjada in ("{login:'dir',ver:1,t:Date.now()}", "{login:'dir',ver:1,t:Date.now(),tk:'0'.repeat(64)}"):
            await pg.evaluate(f"localStorage.setItem('og.sess',JSON.stringify({forjada}))")
            await abrir(pg)
            confere(await pg.locator('#lgU').count() == 1 and await pg.locator('#nav a').count() == 0, 'sessão inventada no navegador não entra', forjada)
        await entrar(pg, 'dir')
        await acao(pg, 'contaNova', '')
        await pg.fill('#modal [name=nome]', 'Pessoa Provisoria'); await pg.fill('#modal [name=login]', 'provis')
        await pg.check('#modal [name=r_comprador]')
        await pg.click('#modal button.btn:not(.s)'); await pg.wait_for_timeout(1500)
        prov = (await pg.inner_text('#spV')) if await pg.locator('#spV').count() else ''
        confere(len(prov) == 14 and prov[4] == '-' and prov != '12345678', 'login novo recebe senha provisória aleatória, mostrada uma vez', prov)
        nova = {c['id']: c for c in await banco(pg, 'contas')}.get('provis', {})
        confere(bool(nova) and prov not in json.dumps(nova) and nova.get('trocar') is True, 'a senha provisória não fica guardada, só o hash, e pede troca')
        await pg.click('#spOk')
        await acao(pg, 'contaReset', 'provis'); await pg.click('#aY'); await pg.wait_for_timeout(1500)
        prov2 = (await pg.inner_text('#spV')) if await pg.locator('#spV').count() else ''
        confere(len(prov2) == 14 and prov2 != prov, 'redefinir senha gera outra senha provisória', prov2)
        await pg.click('#spOk')
        await entrar(pg, 'provis', prov)
        confere(await pg.locator('#lgU').count() == 1, 'a senha provisória antiga deixa de valer depois de redefinir')
        await entrar(pg, 'provis', prov2)
        confere(await pg.locator('#tsF').count() == 1, 'a senha provisória nova entra e pede para criar a senha própria')
        await entrar(pg, 'dir')
        await pg.evaluate("location.hash='#config'"); await pg.wait_for_timeout(600)
        await acao(pg, 'backup', ''); await pg.wait_for_timeout(800)
        bk = json.loads(await pg.evaluate("window.__dlTxt||'{}'"))
        confere(bk.get('contas') and not any(k in c for c in bk['contas'] for k in ('hash', 'salt', 'sessoes')), 'cópia de segurança sai sem hash, salt e sessões das senhas')
        await pg.evaluate("location.hash='#ajuda'"); await pg.wait_for_timeout(600)
        confere('tel:' not in await pg.inner_html('#view'), 'sem telefone configurado, a Ajuda não mostra contato fixo no código')

        print('O que cada perfil vê')
        esperado = {
            'dir': (['Painel', 'Financeiro', 'Compras', 'Auditoria', 'Proteção do sistema', 'Usuários e senhas'], []),
            'fin': (['Financeiro', 'Funcionários'], ['Auditoria', 'Proteção do sistema', 'Usuários e senhas']),
            'comp': (['Compras', 'Fornecedores', 'Almoxarifado'], ['Financeiro', 'Auditoria', 'Funcionários']),
            'eng': (['Obras', 'Financeiro'], ['Auditoria', 'Usuários e senhas']),
        }
        for u, (tem, nao) in esperado.items():
            await entrar(pg, u)
            m = await menu(pg)
            confere(all(x in m for x in tem) and not any(x in m for x in nao), f'menu do perfil {u}', m)
        await entrar(pg, 'mes')
        confere(await menu(pg) == ['Pedido de material', 'Pedido de ferramentas', 'Diário de obra (RDO)', 'Ajuda'], 'mestre vê só 4 abas', await menu(pg))
        await pg.evaluate("location.hash='auditoria'"); await pg.wait_for_timeout(300)
        confere('Trilha de auditoria' not in await texto(pg), 'mestre não abre a Auditoria')

        print('Compras vê só materiais')
        await entrar(pg, 'comp')
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=tab][data-k=pag]'); await pg.wait_for_timeout(300)
        t = await texto(pg)
        confere('CIMENTO CP-II' in t and 'AREIA MÉDIA' in t, 'Compras e pagamentos mostra compras de materiais')
        confere('SALÁRIO' not in t and 'RESTAURANTE' not in t, 'Compras e pagamentos não mostra salário nem restaurante')
        await acao(pg, 'verLanc', 'l1')
        confere('não inclui' in await pg.inner_text('#toast'), 'Compras não abre pagamento de salário')

        print('Compra pelo XML da NF-e')
        n0 = len(await banco(pg, 'notas'))
        await pg.click('[data-act=notaNova] >> nth=0'); await pg.wait_for_timeout(300)
        await pg.set_input_files('#nfFile', str(AQUI / 'nfe-exemplo.xml')); await pg.wait_for_timeout(1000)
        if await pg.locator('#frm [name=solicitante]').count():
            await pg.fill('#frm [name=solicitante]', 'Mestre Teste')
        await pg.click('#fok'); await pg.wait_for_timeout(1200)
        notas = await banco(pg, 'notas')
        confere(len(notas) == n0 + 1, 'nota lançada pelo XML', await pg.evaluate("document.querySelector('#ferr')?.textContent||''"))
        fs = [f for f in await banco(pg, 'fornecedores') if (f.get('cnpj') or '').replace('.', '').replace('/', '').replace('-', '') == '11222333000181']
        confere(len(fs) == 1, 'fornecedor reconhecido pelo CNPJ da nota, sem cadastro duplicado', len(fs))
        confere(any(l.get('notaId') for l in await banco(pg, 'lancamentos') if l['id'] not in ('l8',)), 'a nota gerou conta a pagar ligada a ela')

        print('Financeiro: parcelar, pagar parcial, renegociar')
        await entrar(pg, 'fin')
        await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=novoLanc][data-t=pagar]'); await pg.wait_for_timeout(300)
        await pg.fill('#frm [name=fornecedor]', 'Fornecedor Teste'); await pg.fill('#frm [name=descricao]', 'Cimento negociado'); await pg.fill('#frm [name=valor]', '3000')
        await pg.check('input[name=cond][value=n]'); await pg.wait_for_timeout(100); await pg.click('[data-pre="5050"]'); await pg.wait_for_timeout(100)
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        ps = [l for l in await banco(pg, 'lancamentos') if l['descricao'].startswith('Cimento negociado')]
        confere(len(ps) == 2 and sum(l['valor'] for l in ps) == 3000, 'conta parcelada em 2 x 50%', [(l['descricao'], l['valor']) for l in ps])
        p1 = next(l for l in ps if l['descricao'].endswith('(1/2)'))
        await acao(pg, 'baixa', p1['id'])
        await pg.fill('#frm [name=principal]', '1000'); await pg.fill('#frm [name=juros]', '30'); await pg.wait_for_timeout(100)
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        l = next(x for x in await banco(pg, 'lancamentos') if x['id'] == p1['id'])
        confere(l['valorPago'] == 1000 and l.get('jurosTotal') == 30, 'pagamento parcial com juros', (l.get('valorPago'), l.get('jurosTotal')))
        p2 = next(x for x in ps if x['descricao'].endswith('(2/2)'))
        await acao(pg, 'reneg', p2['id'])
        await pg.fill('#frm [name=novoSaldo]', '1560'); await pg.fill('#frm [name=n]', '3'); await pg.fill('#frm [name=motivo]', 'acordo')
        await pg.click('#fok'); await pg.wait_for_timeout(900)
        ps = [l for l in await banco(pg, 'lancamentos') if l['descricao'].startswith('Cimento negociado (2/2)')]
        confere(len(ps) == 3, 'renegociação em 3 parcelas', len(ps))

        print('Anexos em pagamento da planilha')
        await acao(pg, 'verLanc', 'h-2026-10-2')
        confere('Anexar nota fiscal' in await pg.inner_text('#modal'), 'pagamento da planilha tem botão de anexar')
        await pg.click('#modal [data-act=anexar][data-t="Nota fiscal"]'); await pg.wait_for_timeout(300)
        arq = AQUI / 'nfe-exemplo.xml'
        await pg.set_input_files('#frm [name=arquivos]', str(arq)); await pg.click('#fok'); await pg.wait_for_timeout(800)
        confere(any(d['id'] == 'hp-hx3' and d.get('docs') for d in await banco(pg, 'pagdocs')), 'nota anexada ao pagamento da planilha')

        print('Painel e liberação de pagamento')
        await entrar(pg, 'dir')
        t = await texto(pg)
        confere('SALÁRIO' in t and 'Dezembro/2026' in t and 'Novembro/2026' in t, 'painel soma por tipo e mês')
        await acao(pg, 'aprovLanc', 'l3')
        l3 = next(x for x in await banco(pg, 'lancamentos') if x['id'] == 'l3')
        confere(l3.get('aprovadoPor') == 'c_dir', 'Direção libera pagamento lançado pelo Financeiro')

        print('Pendências agrupadas por tipo')
        await pg.evaluate("location.hash='pendencias'"); await pg.wait_for_timeout(400)
        grupo = pg.locator('#view details.pdg', has_text='SALÁRIO').first
        confere(await grupo.count() == 1, 'pendências têm o grupo SALÁRIO')
        await grupo.locator('summary').click(); await pg.wait_for_timeout(300)
        t = await grupo.inner_text()
        confere('FULANO DE TAL' in t and 'BELTRANO SILVA' in t and 'Escola Vila Nova' in t and 'atrasada' in t, 'grupo aberto mostra funcionário e centro de custo', t[:300])
        await pg.evaluate("UI_q_teste=1"); await pg.wait_for_timeout(100)
        confere(await pg.locator('#view details.pdg[open]').count() >= 1, 'grupo continua aberto depois de redesenhar')
        await grupo.locator('.pvl').first.click(); await pg.wait_for_timeout(600)
        confere(await pg.evaluate("location.hash") == '#financeiro' and await pg.locator('#view tr.hl').count() == 1, 'valor leva ao item exato no Financeiro')
        print('Pendências e painel de Compras')
        await entrar(pg, 'comp')
        t = await texto(pg)
        confere('Cimento' in t and 'Areia' in t and 'Compras sem nota fiscal' in t, 'painel de Compras mostra pedidos por material e documentos faltando')
        await pg.evaluate("location.hash='pendencias'"); await pg.wait_for_timeout(400)
        g = pg.locator('#view details[data-pk="pc:m:cimento"]')
        await g.locator('summary').click(); await pg.wait_for_timeout(300)
        t = await g.inner_text()
        confere('Cimento CP-II' in t and 'Cimento CP-III' in t and 'Escola Vila Nova' in t and 'Ponte Rio Claro' in t and 'atrasado' in t, 'grupo Cimento junta os pedidos das duas obras, com situação', t[:200])
        await g.locator('.pvl').first.click(); await pg.wait_for_timeout(700)
        confere(await pg.evaluate("location.hash") == '#compras' and 'Cimento' in await pg.inner_text('#modal'), 'pedido abre em Compras')
        await pg.evaluate("location.hash='pendencias'"); await pg.wait_for_timeout(400)
        n = pg.locator('#view details.pdg', has_text='Notas com dados incompletos').first
        confere(await n.count() == 1, 'nota com dados incompletos aparece nas pendências')
        t = await texto(pg)
        confere('SALÁRIO' not in t, 'pendências de Compras não mostram salário')

        print('Busca geral')
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(300)
        await pg.fill('#bgQ', 'cimento'); await pg.wait_for_timeout(200)
        t = await pg.inner_text('#bgR')
        confere('Pedidos de compra' in t and 'SALÁRIO' not in t, 'Compras acha pedidos de cimento e não vê salários', t[:150])
        await pg.fill('#bgQ', 'fulano'); await pg.wait_for_timeout(200)
        tb = await pg.inner_text('#bgR')
        confere('SALÁRIO' not in tb and 'Pagamentos' not in tb, 'Compras não acha salário pela busca (só o cadastro do RH que já vê)', tb[:200])
        await pg.keyboard.press('Escape')

        print('Cotação')
        await acao(pg, 'verPed', 'pd6')
        t = await pg.inner_text('#modal')
        confere('Copiar pedido de cotação' in t, 'pedido em cotação tem a mensagem pronta para os fornecedores')
        await pg.keyboard.press('Escape')
        await acao(pg, 'cotar', 'pd6')
        await pg.fill('#f_f1', 'DEPÓSITO MODELO'); await pg.fill('#f_v1', '9100')
        await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('menor preço' in await pg.inner_text('#ferr'), 'escolher fornecedor mais caro pede o motivo')
        await pg.fill('#f_just', 'Prazo de entrega menor'); await pg.click('#fok'); await pg.wait_for_timeout(500)
        await acao(pg, 'verPed', 'pd6')
        confere('Menor preço' in await pg.inner_text('#modal'), 'cotação mostra o menor preço')
        await pg.keyboard.press('Escape')

        print('Compras aprova a própria cotação e finaliza com a nota fiscal')
        await acao(pg, 'aprovPed', 'pd6'); await pg.wait_for_timeout(400)
        p6 = [p for p in await banco(pg, 'pedidos') if p['id'] == 'pd6'][0]
        confere(p6['status'] == 'Aprovado' and p6.get('acimaAlcada'), 'Compras aprovou cotação acima da alçada', p6['status'])
        await acao(pg, 'notaDoPedido', 'pd6'); await pg.wait_for_timeout(500)
        r0 = pg.locator('#frm [data-it]').first
        confere(await r0.locator('[data-f="descricao"]').input_value() == 'Vergalhão CA-50 10mm', 'nota do pedido já vem com o item na primeira linha')
        await pg.fill('#f_chave', '32261211222333000181550010000055551000055555'); await pg.wait_for_timeout(200)
        confere(await pg.input_value('#f_nf') == '5555', 'chave de acesso preenche o número da nota')
        await pg.fill('#f_ie', '081111111')
        for f, v in [('ncm', '72142000'), ('cfopNota', '5102'), ('cst', '00'), ('unid', 'BR'), ('vUnit', '32')]:
            await r0.locator(f'[data-f="{f}"]').fill(v)
        for f, v in [('codMun', '3205309'), ('logradouro', 'Rua do Fornecedor'), ('numero', '10'), ('bairro', 'Centro')]:
            await pg.fill(f'#frm [data-fx="{f}"]', v)
        await pg.click('#fok'); await pg.wait_for_timeout(1200)
        p6 = [p for p in await banco(pg, 'pedidos') if p['id'] == 'pd6'][0]
        cs = [c for c in await banco(pg, 'compras') if c.get('nf') == '5555']
        confere(p6['status'] == 'Comprado' and len(cs) == 1 and cs[0]['cfop'] == '1556', 'nota lançada finaliza o pedido e o item vai para o SPED com CFOP de entrada', (p6['status'], len(cs), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))

        print('Nota fiscal à mão com vários itens')
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(400)
        await pg.click('[data-act=notaNova] >> nth=0'); await pg.wait_for_timeout(300); await pg.click('#nfManual'); await pg.wait_for_timeout(500)
        await pg.fill('#f_fornecedor', 'CASA DO CONSTRUTOR EXEMPLO LTDA'); await pg.fill('#f_cnpj', '11444777000161'); await pg.locator('#f_cnpj').dispatch_event('change')
        await pg.fill('#f_ie', 'ISENTO'); await pg.select_option('#f_uf', 'ES'); await pg.fill('#f_nf', '1234')
        confere(await pg.locator('#nfCad').is_visible() and await pg.locator('#fok').is_disabled() and 'obrigatório cadastrar' in await pg.inner_text('#nfCadMsg'),
                'fornecedor sem cadastro: aparece o aviso e o salvar fica travado')
        nforn0 = len(await banco(pg, 'fornecedores'))
        await pg.click('#nfCadOk'); await pg.wait_for_timeout(300)
        confere('telefone' in await pg.inner_text('#nfCadMsg') and len(await banco(pg, 'fornecedores')) == nforn0, 'cadastro do fornecedor pede o telefone')
        await pg.fill('#frm [data-cf="telefone"]', '27 3000-0000'); await pg.select_option('#frm [data-cf="segmento"]', 'Cimento, areia e agregados')
        await pg.click('#nfCadOk'); await pg.wait_for_timeout(800)
        fs = [f for f in await banco(pg, 'fornecedores') if f.get('nome') == 'CASA DO CONSTRUTOR EXEMPLO LTDA']
        confere(fs and fs[0].get('cnpj') == '11.444.777/0001-61' and fs[0].get('segmentos') == ['Cimento, areia e agregados'] and not await pg.locator('#nfCad').is_visible() and not await pg.locator('#fok').is_disabled(),
                'cadastra o fornecedor na própria tela da compra e libera o salvar', fs)
        await pg.click('#frm [data-nf="colar"]')
        await pg.fill('#nfColaT', 'C1\tCimento CP-II 50kg\t25232910\tSC\t40\t38,90\nA1\tAreia média\t25059000\tM3\t6\t120,00\nV1\tVergalhão CA-50 10mm\t72142000\tBR\t30\t42,50')
        await pg.click('#frm [data-nf="colarOk"]'); await pg.wait_for_timeout(300)
        r0 = pg.locator('#frm [data-it]').first
        await r0.locator('[data-f="cfopNota"]').fill('5102'); await r0.locator('[data-f="cst"]').fill('102')
        await pg.click('#frm [data-nf="igual"]'); await pg.fill('#nfFrete', '50'); await pg.locator('#nfFrete').dispatch_event('input')
        for f, v in [('codMun', '3205309'), ('logradouro', 'Av. Exemplo'), ('numero', '200'), ('bairro', 'Centro')]:
            await pg.fill(f'#frm [data-fx="{f}"]', v)
        confere('3.601,00' in await pg.inner_text('#nfTT'), 'total da nota soma itens e frete', await pg.inner_text('#nfTT'))
        await pg.click('#fok'); await pg.wait_for_timeout(500)
        confere('chave de acesso' in await pg.inner_text('#ferr'), 'NF-e sem chave de acesso não é salva')
        await pg.select_option('#f_modelo', '01'); await pg.click('#fok'); await pg.wait_for_timeout(1500)
        cs = [c for c in await banco(pg, 'compras') if c.get('nf') == '1234']
        notas = [n for n in await banco(pg, 'notas') if n.get('nf') == '1234']
        confere(len(cs) == 3 and len({c['cnpj'] for c in cs}) == 1 and notas and len(notas[0]['itens']) == 3 and notas[0]['total'] == 3601,
                'uma nota com 3 itens do mesmo fornecedor, mesma NF e CNPJ', (len(cs), notas and notas[0].get('total'), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))
        confere(abs(sum(c.get('frete', 0) for c in cs) - 50) < 0.001, 'frete dividido entre os itens')

        print('SPED do mês')
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(300)
        await pg.click('#view [data-act=tab][data-k="sped"]'); await pg.wait_for_timeout(300)
        await pg.fill('#view input[type=month]', '2026-12'); await pg.locator('#view input[type=month]').dispatch_event('change'); await pg.wait_for_timeout(400)
        t = await texto(pg)
        confere('Dados da empresa e do contador completos' in t and 'Todas as notas completas' in t, 'conferência do SPED sem pendências', t[t.find('Conferência'):][:300])
        await pg.click('#view [data-act=gerSped]'); await pg.wait_for_timeout(800)
        sp = [x for x in await banco(pg, 'sped') if x.get('competencia') == '2026-12']
        txt = sp[0]['txt'] if sp else ''
        await pg.evaluate((AQUI / 'checa_sped.js').read_text())
        erros_sped = await pg.evaluate('t => window.__checaSped(t)', txt) if txt else ['não gerou']
        confere(not erros_sped and txt.count('|C100|') >= 3 and '|C170|' in txt and '|C190|' in txt and '|0150|11444777000161|' in txt, 'arquivo do SPED gerado no leiaute certo', erros_sped[:5])

        print('Compra só de fornecedor cadastrado')
        await acao(pg, 'cotar', 'pd1'); await pg.wait_for_timeout(300)
        if await pg.locator('#f_f0').count():
            await pg.fill('#f_f0', 'EMPRESA SEM CADASTRO EXEMPLO'); await pg.fill('#f_v0', '100')
            await pg.fill('#f_f1', 'MATERIAIS EXEMPLO LTDA'); await pg.fill('#f_v1', '120')
            await pg.select_option('#f_esc', '0')
            await pg.click('#fok'); await pg.wait_for_timeout(500)
            confere('não está cadastrado' in await pg.inner_text('#ferr') and not [f for f in await banco(pg, 'fornecedores') if f.get('nome') == 'EMPRESA SEM CADASTRO EXEMPLO'],
                    'cotação não fecha com fornecedor sem cadastro nem cadastra sozinha', await pg.inner_text('#ferr'))
            await pg.keyboard.press('Escape')

        print('Compra urgente sem cotação')
        await acao(pg, 'compraUrgente', ''); await pg.wait_for_timeout(300)
        await pg.select_option('#f_obraId', index=1); await pg.fill('#f_item', 'Disco de corte 7 pol (urgente)'); await pg.fill('#f_qtd', '5')
        await pg.fill('#f_fornecedor', 'FORNECEDOR SEM CADASTRO EXEMPLO'); await pg.fill('#f_total', '6000'); await pg.fill('#f_motivo', 'Disco quebrou no meio do serviço')
        await pg.click('#fok'); await pg.wait_for_timeout(400)
        confere('não está cadastrado' in await pg.inner_text('#ferr'), 'compra urgente também exige fornecedor cadastrado', await pg.inner_text('#ferr'))
        await pg.fill('#f_fornecedor', 'MATERIAIS EXEMPLO LTDA'); await pg.click('#fok'); await pg.wait_for_timeout(1200)
        pu = [x for x in await banco(pg, 'pedidos') if x.get('item') == 'Disco de corte 7 pol (urgente)']
        lu = [x for x in await banco(pg, 'lancamentos') if pu and x.get('pedidoId') == pu[0]['id']]
        confere(pu and pu[0]['status'] == 'Comprado' and pu[0].get('semCotacao') and pu[0]['total'] == 6000 and lu and lu[0].get('semCotacao') and lu[0]['valor'] == 6000,
                'compra urgente sem cotação e sem limite de valor: pedido comprado e conta no Financeiro', (pu and pu[0].get('status'), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))

        print('Foto da nota lida no navegador, sem o Claude')
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(400)
        await pg.click('[data-act=notaNova] >> nth=0'); await pg.wait_for_timeout(300)
        chamou = await pg.evaluate("(() => { window.__amostra = 0; const c = window.claude; window.claude = { use: n => (n === 'sample' && (window.__amostra = 1), c.use(n)) }; return 1 })()")
        await pg.set_input_files('#nfFile', str(AQUI / 'foto-nota-exemplo.png'))
        await pg.wait_for_selector('#frm', timeout=60000); await pg.wait_for_timeout(300)
        t = await pg.inner_text('#modal')
        confere('Leitura da foto feita no próprio navegador' in t and 'não achei a chave de acesso' in t and await pg.evaluate('window.__amostra') == 0,
                'foto ilegível: abre a nota para preencher à mão, sem chamar o Claude', t[:300])
        await pg.keyboard.press('Escape')

        print('Compra sem nota fiscal: Compras lança, Financeiro paga, Compras coloca a nota')
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(400)
        await pg.click('[data-act=notaNova] >> nth=0'); await pg.wait_for_timeout(300); await pg.click('#nfSemNota'); await pg.wait_for_timeout(500)
        confere(await pg.locator('#f_semNota').is_checked() and not await pg.locator('#f_chave').is_visible() and not await pg.locator('#nfsForn').is_visible(), 'compra sem nota esconde chave, série e dados do SPED')
        await pg.fill('#f_fornecedor', 'LOJA DE MATERIAIS EXEMPLO'); await pg.locator('#f_fornecedor').dispatch_event('change')
        await pg.fill('#f_cnpj', '01234567000195'); await pg.locator('#f_cnpj').dispatch_event('change')
        await pg.fill('#frm [data-cf="telefone"]', '27 99999-0000'); await pg.click('#nfCadOk'); await pg.wait_for_timeout(800)
        await pg.click('#frm [data-nf="colar"]')
        await pg.fill('#nfColaT', '\tTinta acrílica 18L\t\tLT\t2\t310,00\n\tRolo de lã 23cm\t\tUN\t4\t25,00')
        await pg.click('#frm [data-nf="colarOk"]'); await pg.wait_for_timeout(300)
        await pg.fill('#f_venc', '2027-01-10')
        await pg.click('#fok'); await pg.wait_for_timeout(1500)
        ns = [n for n in await banco(pg, 'notas') if n.get('fornecedor') == 'LOJA DE MATERIAIS EXEMPLO']
        ls = [l for l in await banco(pg, 'lancamentos') if ns and l.get('notaId') == ns[0]['id']]
        confere(ns and ns[0].get('semNota') and ns[0]['total'] == 720 and len(ns[0]['itens']) == 2 and len(ls) == 1 and ls[0].get('autFin') == 'pendente' and ls[0]['valor'] == 720,
                'compra sem nota vai para o Financeiro com o valor dos itens', (ns and ns[0].get('total'), len(ls), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))
        nid, lid = (ns[0]['id'], ls[0]['id']) if ns and ls else ('', '')
        await entrar(pg, 'fin')
        await acao(pg, 'verLanc', lid)
        t = await pg.inner_text('#modal')
        confere('Tinta acrílica 18L' in t and 'Rolo de lã 23cm' in t and 'Nota fiscal ainda não chegou' in t, 'Financeiro vê os itens da compra no pagamento', t[:300])
        await pg.keyboard.press('Escape')
        await acao(pg, 'autLanc', lid)
        await acao(pg, 'baixa', lid); await pg.wait_for_timeout(300)
        await pg.set_input_files('#f_comprovante', str(AQUI / 'funcionarios-exemplo.csv'))
        await pg.click('#fok'); await pg.wait_for_timeout(1200)
        l = [x for x in await banco(pg, 'lancamentos') if x['id'] == lid]
        confere(l and l[0].get('valorPago') == 720 and any(p.get('comprovante') for p in l[0].get('pagamentos', [])), 'Financeiro paga e anexa o comprovante', l and l[0].get('valorPago'))
        await entrar(pg, 'comp')
        await pg.evaluate("location.hash='pendencias'"); await pg.wait_for_timeout(400)
        t = await texto(pg)
        confere('Compras esperando a nota fiscal' in t and 'já paga' in t, 'Compras vê nas pendências a compra paga esperando a nota', t[t.find('Compras'):][:300])
        await acao(pg, 'notaPorNF', nid); await pg.click('#nfManual2'); await pg.wait_for_timeout(500)
        confere(not await pg.locator('#f_semNota').is_checked() and await pg.locator('#f_chave').is_visible() and await pg.locator('#frm [data-it]').count() == 2, 'colocar a nota abre a compra com os itens já lançados')
        await pg.fill('#f_cnpj', '01234567000195'); await pg.locator('#f_cnpj').dispatch_event('change')
        await pg.fill('#f_ie', 'ISENTO'); await pg.select_option('#f_uf', 'ES'); await pg.fill('#f_nf', '777'); await pg.select_option('#f_modelo', '01')
        r0 = pg.locator('#frm [data-it]').first
        await r0.locator('[data-f="cfopNota"]').fill('5102'); await r0.locator('[data-f="cst"]').fill('102')
        await pg.click('#frm [data-nf="igual"]')
        await pg.click('#fok'); await pg.wait_for_timeout(1500)
        n = [x for x in await banco(pg, 'notas') if x['id'] == nid]
        l = [x for x in await banco(pg, 'lancamentos') if x['id'] == lid]
        confere(n and not n[0].get('semNota') and n[0].get('nf') == '777' and l and l[0].get('nf') == '777' and l[0]['descricao'].startswith('NF 777'),
                'nota colocada na compra já paga: entra no pagamento e no SPED', (n and n[0].get('status'), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))

        print('Itens de um pagamento e juntar compras da mesma nota')
        nl0 = len(await banco(pg, 'lancamentos'))
        await acao(pg, 'itensPag', 'l4'); await pg.wait_for_timeout(400)
        confere('Itens do pagamento' in await pg.inner_text('#modal') and await pg.locator('#f_semNota').is_checked(), 'pagamento sem NF abre a lista de itens, com a nota pendente')
        await pg.click('#frm [data-nf="colar"]')
        await pg.fill('#nfColaT', '\tCimento CP-II 50kg\t\tSC\t80\t40,00\n\tCal hidratada 20kg\t\tSC\t50\t20,00')
        await pg.click('#frm [data-nf="colarOk"]'); await pg.wait_for_timeout(300)
        await pg.click('#fok'); await pg.wait_for_timeout(1500)
        l4 = [x for x in await banco(pg, 'lancamentos') if x['id'] == 'l4'][0]
        n4 = [x for x in await banco(pg, 'notas') if x['id'] == l4.get('notaId')]
        confere(n4 and n4[0].get('ligada') and len(n4[0]['itens']) == 2 and n4[0]['lancIds'] == ['l4'] and len(await banco(pg, 'lancamentos')) == nl0 and l4['valor'] == 4200,
                'itens ligados ao pagamento, sem conta nova e sem mudar o valor', (n4 and n4[0].get('lancIds'), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))
        await pg.evaluate("location.hash='compras'"); await pg.wait_for_timeout(300)
        await pg.click('#view [data-act=tab][data-k=pag]'); await pg.wait_for_timeout(300)
        t = await texto(pg)
        confere('2 itens' in t and '+ Itens' in t, 'Compras e pagamentos mostra os itens de cada pagamento', t[:200])
        await acao(pg, 'juntarCompra', 'h-2026-10-0'); await pg.wait_for_timeout(300)
        await pg.select_option('#f_alvo', n4[0]['id'] if n4 else '')
        await pg.click('#fok'); await pg.wait_for_timeout(1200)
        pd = [x for x in await banco(pg, 'pagdocs') if x['id'] == 'hp-hx1']
        confere(pd and pd[0].get('notaId') == (n4 and n4[0]['id']), 'pagamento da planilha juntado na mesma compra', pd and pd[0].get('notaId'))
        await acao(pg, 'verLanc', 'h-2026-10-0')
        t = await pg.inner_text('#modal')
        confere('Cimento CP-II 50kg' in t and '2 pagamentos' in t, 'o pagamento juntado mostra os itens da compra', t[:300])
        await pg.keyboard.press('Escape')
        await pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.act='juntarCompra';b.dataset.nota='{nid}';document.body.appendChild(b);b.click();b.remove()}})()"); await pg.wait_for_timeout(400)
        n1234 = [x['id'] for x in await banco(pg, 'notas') if x.get('nf') == '1234']
        confere(n1234 and await pg.locator(f'#f_alvo option[value="{n1234[0]}"]').count() == 0 and await pg.locator(f'#f_alvo option[value="{n4[0]["id"] if n4 else ""}"]').count() == 1,
                'oferece compras sem CNPJ, mas não as de outro CNPJ')
        await pg.select_option('#f_alvo', n4[0]['id'] if n4 else '')
        await pg.click('#fok'); await pg.wait_for_timeout(1500)
        T = [x for x in await banco(pg, 'notas') if n4 and x['id'] == n4[0]['id']]
        cs = [c for c in await banco(pg, 'compras') if T and c.get('notaId') == T[0]['id']]
        lj = [x for x in await banco(pg, 'lancamentos') if x['id'] == lid]
        confere(T and not [x for x in await banco(pg, 'notas') if x['id'] == nid] and len(T[0]['itens']) == 4 and T[0]['total'] == 4920 and T[0].get('nf') == '777' and not T[0].get('semNota')
                and len(cs) == 4 and all(c.get('nf') == '777' for c in cs) and lj and lj[0].get('notaId') == T[0]['id'],
                'juntar duas compras: uma nota com todos os itens, pagamentos e a nota fiscal', (T and (len(T[0]['itens']), T[0]['total'], T[0].get('nf')), len(cs), await pg.evaluate("document.querySelector('#ferr')?.textContent||''")))

        print('Excluir RDO: só administrador e Direção, com aviso de que não tem volta')
        await entrar(pg, 'eng')
        await acao(pg, 'verRDO', 'r1')
        confere('Excluir RDO' not in await pg.inner_text('#modal'), 'engenheiro não vê o botão de excluir RDO')
        await pg.keyboard.press('Escape')
        await acao(pg, 'delRDO', 'r1')
        confere('não permite' in await pg.inner_text('#toast') and [x for x in await banco(pg, 'diario') if x['id'] == 'r1'], 'engenheiro não consegue excluir RDO')
        await entrar(pg, 'dir')
        await acao(pg, 'verRDO', 'r1')
        confere('Excluir RDO' in await pg.inner_text('#modal'), 'Direção vê o botão de excluir RDO')
        await pg.click('#modal [data-act=delRDO]'); await pg.wait_for_timeout(300)
        t = await pg.inner_text('#modal')
        confere('NÃO tem como voltar atrás' in t and await pg.locator('#rdoDelGo').is_disabled(), 'aviso claro de exclusão definitiva e botão travado até confirmar', t[:200])
        await pg.check('#rdoDelOk')
        confere(await pg.locator('#rdoDelGo').is_disabled(), 'sem o motivo o botão continua travado')
        await pg.fill('#rdoDelMot', 'Lançado em duplicidade (teste)')
        await pg.click('#rdoDelGo'); await pg.wait_for_timeout(800)
        aud = [a for a in await banco(pg, 'auditoria') if a.get('acao') == 'Excluiu RDO definitivamente']
        confere(not [x for x in await banco(pg, 'diario') if x['id'] == 'r1'] and not [x for x in await banco(pg, 'lixeira') if x.get('docId') == 'r1'] and aud and 'duplicidade' in aud[0].get('ref', ''),
                'RDO excluído de vez (fora da lixeira) e registrado na auditoria com o motivo', aud[:1])

        print('Apagar: só administrador e Direção, com mensagem e o que vai junto')
        async def apagar(c, i):
            await pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.act='apagar';b.dataset.c='{c}';b.dataset.id='{i}';document.body.appendChild(b);b.click();b.remove()}})()"); await pg.wait_for_timeout(400)
        pid = [x for x in await banco(pg, 'pedidos') if x.get('item') == 'Disco de corte 7 pol (urgente)'][0]['id']
        await entrar(pg, 'eng')
        await apagar('pedidos', pid)
        confere('não permite' in await pg.inner_text('#toast') and not await pg.locator('#apGo').count(), 'quem não é administrador nem Direção não apaga')
        await entrar(pg, 'dir')
        await acao(pg, 'verPed', pid)
        confere('Apagar' in await pg.inner_text('#modal'), 'Direção vê o botão Apagar no pedido')
        await pg.click('#modal [data-act=apagar]'); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#modal')
        confere('APAGANDO' in t and 'Lixeira' in t and 'Lançamento:' in t and 'Compra (NF):' in t, 'mensagem de confirmação mostra o que vai junto (conta a pagar e item da compra)', t[:400])
        await pg.fill('#apMot', 'compra de teste'); await pg.click('#apGo'); await pg.wait_for_timeout(1200)
        confere(not [x for x in await banco(pg, 'pedidos') if x['id'] == pid] and not [x for x in await banco(pg, 'lancamentos') if x.get('pedidoId') == pid]
                and not [x for x in await banco(pg, 'compras') if x.get('pedidoId') == pid] and len([x for x in await banco(pg, 'lixeira') if x.get('docId') == pid]) == 1,
                'pedido apagado com a conta a pagar e o item da compra, tudo na lixeira')
        lx = [x for x in await banco(pg, 'lixeira') if x.get('docId') == pid][0]
        await acao(pg, 'lxRest', lx['id']); await pg.click('#aY'); await pg.wait_for_timeout(800)
        confere([x for x in await banco(pg, 'pedidos') if x['id'] == pid], 'o que foi apagado volta pela lixeira')
        n_hist = len([r for h in await banco(pg, 'histpag') for r in h.get('rows', [])])
        await apagar('lancamentos', 'h-2026-10-2'); await pg.click('#apGo'); await pg.wait_for_timeout(800)
        confere(len([r for h in await banco(pg, 'histpag') for r in h.get('rows', [])]) == n_hist - 1, 'pagamento da planilha também pode ser apagado')
        lx = [x for x in await banco(pg, 'lixeira') if x.get('col') == 'histlinha'][0]
        await acao(pg, 'lxRest', lx['id']); await pg.click('#aY'); await pg.wait_for_timeout(800)
        confere(len([r for h in await banco(pg, 'histpag') for r in h.get('rows', [])]) == n_hist, 'pagamento da planilha volta pela lixeira')
        await apagar('obras', 'obA')
        confere('Não dá para apagar esta obra' in await pg.inner_text('#modal'), 'obra com registros ligados não é apagada (pede para encerrar)')
        await pg.keyboard.press('Escape')

        print('Menu, busca e categorias para a Direção')
        await entrar(pg, 'dir')
        t = await texto(pg)
        await pg.evaluate("location.hash='pendencias'"); await pg.wait_for_timeout(400)
        tp = await pg.evaluate("document.querySelector('#view').textContent")
        confere('Compra urgente sem cotação: Disco de corte' in tp, 'Direção é avisada da compra urgente sem cotação', tp[:300])
        await pg.evaluate("location.hash='painel'"); await pg.wait_for_timeout(400)
        tpn = await texto(pg)
        confere('Compras urgentes sem cotação (últimos 7 dias)' in tpn and 'Disco de corte' in tpn and 'Disco quebrou' in tpn, 'compra urgente aparece no painel com o motivo', tpn[:300])
        confere('Obras ativas: valores gastos' in t and 'Total gasto' in t and 'é necessário criar o planejamento e o cronograma' in t and 'avanço físico × financeiro' not in t,
                'painel mostra o gasto das obras ativas e pede o cronograma quando o físico está em 0%', t[t.find('Obras ativas'):][:200])
        m = await menu(pg)
        confere('Usuários e senhas' in m and 'Proteção do sistema' in m and 'RH · Seg. do trabalho' in m and 'Logins e senhas' not in m and 'Usuários e acessos' not in m, 'menu com nomes novos e logins e acessos juntos', m)
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(300)
        await pg.fill('#bgQ', 'fulano'); await pg.wait_for_timeout(200)
        confere('Funcionários' in await pg.inner_text('#bgR'), 'Direção acha funcionário pela busca')
        await pg.locator('#bgR .bgi', has_text='FULANO DE TAL').last.click(); await pg.wait_for_timeout(400)
        confere('FULANO' in await pg.inner_text('#modal'), 'resultado da busca abre o item')
        await pg.keyboard.press('Escape')
        await acao(pg, 'lancCat', 'l6')
        confere('Retirada de sócios' in await pg.inner_text('#modal'), 'categoria Retirada de sócios / pró-labore disponível')
        await pg.keyboard.press('Escape')

        print('Filtro por centro de custo / obra em compras e pagamentos')
        await entrar(pg, 'fin')
        await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(300)
        await pg.click('#view [data-act=tab][data-k=pagar]'); await pg.wait_for_timeout(300)
        await pg.select_option('#view select[data-ch=finSt]', 'todos'); await pg.wait_for_timeout(300)
        await pg.select_option('#view select[data-k=finCC]', 'o:obB'); await pg.wait_for_timeout(300)
        cols = await pg.evaluate("[...document.querySelectorAll('#view table')].pop().querySelectorAll('tbody tr').length ? [...[...document.querySelectorAll('#view table')].pop().querySelectorAll('tbody tr')].map(r => r.children[2].innerText.split('\\n')[0]) : []")
        confere(cols and set(cols) == {'Ponte Rio Claro'}, 'contas a pagar filtradas pela obra', cols)
        await pg.select_option('#view select[data-k=finCC]', 'c:Escritório'); await pg.wait_for_timeout(300)
        cols = await pg.evaluate("[...[...document.querySelectorAll('#view table')].pop().querySelectorAll('tbody tr')].map(r => r.children[2].innerText.replace(/\\s+/g, ' ').trim())")
        confere(cols and all('Escritório' in c for c in cols), 'contas a pagar filtradas por centro de custo sem obra (escritório)', cols)
        await pg.select_option('#view select[data-k=finCC]', ''); await pg.wait_for_timeout(200)
        faltam = []
        for u, hsh, tab, k in [('fin', 'financeiro', 'relacao', 'relCC'), ('fin', 'financeiro', 'avaliar', 'avCC'), ('fin', 'financeiro', 'docs', 'docCC'), ('comp', 'compras', 'gestao', 'pedCC'),
                               ('comp', 'compras', 'notas', 'notaCC'), ('comp', 'compras', 'pag', 'cpCC'), ('comp', 'compras', 'hist', 'histCC'), ('comp', 'compras', 'preco', 'precoCC')]:
            if u == 'comp' and hsh == 'compras' and tab == 'gestao':
                await entrar(pg, 'comp')
            await pg.evaluate(f"location.hash='{hsh}'"); await pg.wait_for_timeout(250)
            await pg.click(f'#view [data-act=tab][data-k={tab}]'); await pg.wait_for_timeout(250)
            if not await pg.locator(f'#view select[data-k={k}]').count():
                faltam.append(tab)
        confere(not faltam, 'filtro de centro de custo / obra em todas as listas de compras e pagamentos', faltam)
        await pg.select_option('#view select[data-k=precoCC]', index=1); await pg.wait_for_timeout(200)
        await pg.click('#view [data-act=tab][data-k=pag]'); await pg.wait_for_timeout(250)
        await pg.select_option('#view select[data-k=cpCC]', 'o:obB'); await pg.wait_for_timeout(300)
        cols = await pg.evaluate("[...[...document.querySelectorAll('#view table')].pop().querySelectorAll('tbody tr')].map(r => r.children[2].innerText.split('\\n')[0])")
        confere(cols and set(cols) == {'Ponte Rio Claro'}, 'compras e pagamentos filtradas pela obra', cols)

        print('Importar funcionários de planilha')
        await entrar(pg, 'fin')
        await pg.evaluate("location.hash='pessoal'"); await pg.wait_for_timeout(400)
        await pg.click('[data-act="impfAbrir"]'); await pg.wait_for_timeout(300)
        await pg.set_input_files('#impfFile', str(AQUI / 'funcionarios-exemplo.csv')); await pg.wait_for_timeout(600)
        t = await pg.inner_text('#impfPrev')
        confere('2 para cadastrar' in t and 'Já cadastrado' in t and 'Sem data de entrada' in t and 'já concedido' in t, 'prévia entende a planilha, acha quem já está cadastrado e avisa o que falta', t[:200])
        await pg.click('#impfGo'); await pg.wait_for_timeout(2000)
        fs = [f for f in await banco(pg, 'funcionarios') if f.get('origemCad') == 'planilha de funcionários']
        fu = next((f for f in fs if f['nome'].startswith('FULANA')), {})
        confere(len(fs) == 2 and fu.get('funcao') == 'Assistente Adm' and fu.get('feriasQuitadasAte') == '2025-12-20' and fu.get('tipoContrato') == 'CLT',
                'funcionários cadastrados com função, contrato e férias anteriores concedidas', [(f['nome'], f.get('obraId')) for f in fs])
        confere(any(f['nome'].startswith('CICLANO') and f.get('obraId') == 'obA' for f in fs), 'obra da planilha ligada à obra do sistema')

        print('Pagamentos ligados pela chave PIX')
        await acao(pg, 'pessFicha', 'p1'); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#modal'); t = t[t.find('Data\tDescrição'):]
        confere('só o primeiro nome' in t and 'Fulano Tal' in t and 'AJUDA DE CUSTO' not in t, 'antes: pagamentos ligados pelo nome, o de outro nome ainda não', t[:300])
        await pg.keyboard.press('Escape')
        await acao(pg, 'pixLigar', ''); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#modal')
        confere('FULANO DE TAL' in t and '012.345.678-90' in t, 'associação acha a chave PIX do funcionário pelos pagamentos com o nome dele', t[:300])
        await pg.click('#pixOk'); await pg.wait_for_timeout(800)
        await acao(pg, 'pessFicha', 'p1'); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#modal'); t = t[t.find('Data\tDescrição'):]
        confere('AJUDA DE CUSTO' in t and 'chave PIX' in t and 'só o primeiro nome' not in t, 'depois: todos os pagamentos da chave PIX na ficha, mesmo com outro nome na planilha', t[:300])
        await pg.keyboard.press('Escape')

        print('Regras dos formulários de RH e arquivo')
        await entrar(pg, 'fin')
        await pg.evaluate("location.hash='rh'"); await pg.wait_for_timeout(400)
        await pg.locator('#view [data-act="novoEPI"]').first.click(); await pg.wait_for_timeout(300)
        confere(await pg.evaluate("document.querySelector('#f_funcId').value") == '', 'EPI começa sem funcionário escolhido')
        await pg.select_option('#f_funcId', index=1); await pg.fill('#f_ca', '12345'); await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('NR-6' in await pg.inner_text('#ferr'), 'EPI sem ficha assinada não é salvo')
        ne0 = len(await banco(pg, 'epis'))
        await pg.check('#f_assinado'); await pg.fill('#f_assinNome', 'Fulano de Tal')
        await pg.set_input_files('#f_fichaArq', str(AQUI / 'foto-nota-exemplo.png'))
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        es = await banco(pg, 'epis')
        confere(len(es) == ne0 + 1 and any(e.get('fichaArq', {}).get('nome') == 'foto-nota-exemplo.png' for e in es), 'entrega de EPI guarda a foto da ficha assinada')
        await pg.click('#view [data-act=tab][data-k="epi"]'); await pg.wait_for_timeout(300)
        await pg.locator('#view [data-act="novoEPI"]').first.click(); await pg.wait_for_timeout(300)
        await pg.select_option('#f_funcId', index=1); await pg.fill('#f_ca', '54321'); await pg.check('#f_assinado'); await pg.fill('#f_assinNome', 'Fulano de Tal')
        await pg.click('#fok'); await pg.wait_for_timeout(800)
        t = await texto(pg)
        confere('ver ficha assinada' in t and '+ Foto da ficha' in t, 'lista de EPI mostra a ficha assinada e o botão para enviar a foto das que não têm', t[t.find('Ficha NR-6'):][:400])
        await pg.locator('#view [data-act="epiFicha"]').first.click(); await pg.wait_for_timeout(300)
        await pg.set_input_files('#f_fichaArq', str(AQUI / 'foto-nota-exemplo.png')); await pg.click('#fok'); await pg.wait_for_timeout(800)
        confere(sum(1 for e in await banco(pg, 'epis') if e.get('fichaArq')) == 2 and len(await banco(pg, 'epis')) == ne0 + 2, 'dá para enviar depois a foto da ficha de uma entrega antiga')
        await pg.keyboard.press('Escape')
        await pg.click('#view [data-act=tab][data-k="aso"]'); await pg.wait_for_timeout(300)
        await pg.locator('#view [data-act="novoASO"]').first.click(); await pg.wait_for_timeout(300)
        await pg.select_option('#f_funcId', index=1); await pg.fill('#f_medico', 'Clínica Exemplo CRM 1'); await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('ASO digitalizado' in await pg.inner_text('#ferr'), 'ASO sem o arquivo do exame não é salvo')
        await pg.keyboard.press('Escape')
        await pg.evaluate("location.hash='pessoal'"); await pg.wait_for_timeout(400)
        await pg.click('#view [data-act=tab][data-k="ferias"]'); await pg.wait_for_timeout(300)
        await pg.locator('#view [data-act="pessFerias"]').first.click(); await pg.wait_for_timeout(300)
        await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('valor das férias' in await pg.inner_text('#ferr'), 'férias para lançar no Financeiro pedem o valor')
        await pg.fill('#f_valor', '3000'); await pg.fill('#f_dias', '10'); await pg.fill('#f_abono', '10'); await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('14 dias' in await pg.inner_text('#ferr'), 'férias conferem a parte de 14 dias da CLT')
        await pg.keyboard.press('Escape')
        await pg.evaluate("location.hash='obras'"); await pg.wait_for_timeout(400)
        await pg.click('#view [data-act=tab][data-k="arq"]'); await pg.wait_for_timeout(300)
        await pg.locator('#view [data-act="arqVersao"]').first.click(); await pg.wait_for_timeout(300)
        await pg.click('#fok'); await pg.wait_for_timeout(300)
        confere('nova versão' in await pg.inner_text('#ferr'), 'nova versão de documento exige o arquivo')
        await pg.keyboard.press('Escape')
        print('Exportação para o contador')
        await exportacao_contador(pg)
        confere(not erros, 'nenhum erro de JavaScript', erros[:3])
        await b.close()
    print(f'\n{oks} verificações ok, {len(falhas)} falharam')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    asyncio.run(main())
