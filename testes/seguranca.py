"""Testes de ataque do ObraGest (com dados INVENTADOS e a plataforma simulada).

Tenta, como um usuário mal-intencionado faria pela tela e pelo navegador:
  1. abrir telas fora do próprio perfil (digitando o endereço);
  2. disparar todas as ações do sistema com perfis sem permissão e ver se algo é gravado;
  3. injetar código (HTML/JavaScript) em todos os campos de texto e ver se ele roda em alguma tela;
  4. entrar sem senha: sessão inventada, senha errada repetida, login bloqueado, "Ver como" sem ser Direção;
  5. escalar privilégio pelo próprio banco (limite conhecido da versão artifact: só registra, não reprova).

Uso: python testes/seguranca.py [index.html]   (variável CHROME = caminho do Chrome, opcional)
"""
import asyncio, json, os, pathlib, re, sys
from playwright.async_api import async_playwright

AQUI = pathlib.Path(__file__).resolve().parent
PAGINA = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else AQUI.parent / 'index.html').resolve()
SENHA = 'Teste2026x'
falhas, avisos = [], []


def confere(cond, nome, detalhe=''):
    if cond:
        print('  ok  ', nome)
    else:
        falhas.append(nome)
        print('  FALHOU', nome, str(detalhe)[:4000])


def seed_obj():
    t = (AQUI / 'seed.js').read_text()
    return json.loads(json.loads(t[t.index('(') + len("'mockdb',") + 1:t.rindex(')')]))


def seed_js(db):
    return "localStorage.setItem('mockdb'," + json.dumps(json.dumps(db)) + ");"


# ---------- injeção de código: o texto malicioso que vai em todo campo livre ----------
XSS = ('<img src=x data-xss=1 onerror="window.__xss=(window.__xss||0)+1">'
       '"\'><svg data-xss=1 onload="window.__xss=(window.__xss||0)+1"></svg>'
       '<a data-xss=1 href="javascript:window.__xss=1">x</a>')
NAO_MEXE = {'id', 'obraId', 'uid', 'criadoPor', 'updBy', 'por', 'aprovadoPor', 'status', 'tipo', 'perfil', 'perfis', 'obras',
            'salt', 'hash', 'iter', 'origem', 'autFin', 'local', 'unid', 'lancId', 'notaId', 'pedidoId', 'hh', 'chave', 'cnpj', 'cpf',
            'ie', 'uf', 'codMun', 'cep', 'leiaute', 'atividade', 'cfopSufixo', 'modulo', 'col', 'tipoDoc', 'forma', 'escolhida'}
DATA = re.compile(r'^\d{4}-\d{2}(-\d{2})?([T ][\d:.]+Z?)?$')


def envenena(v, k=''):
    if isinstance(v, dict):
        return {kk: (vv if kk in NAO_MEXE else envenena(vv, kk)) for kk, vv in v.items()}
    if isinstance(v, list):
        return [envenena(x, k) for x in v]
    if isinstance(v, str) and v and not DATA.match(v) and not re.fullmatch(r'[\d.,/-]+', v):
        return v + XSS
    return v


async def nova_sessao(b, seed, largura=1300):
    ctx = await b.new_context(timezone_id='America/Sao_Paulo', viewport={'width': largura, 'height': 900}, accept_downloads=True)
    await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    pg = await ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    await pg.clock.set_fixed_time('2026-12-09T15:00:00-03:00')
    await pg.goto((AQUI / 'blank.html').as_uri())
    await pg.evaluate(seed)
    await ctx.add_init_script(path=str(AQUI / 'mock.js'))
    # registra toda gravação no banco e todo download, para saber o que cada ação fez
    await ctx.add_init_script(script="""(()=>{window.__writes=[];window.__dls=[];
      if(!window.claude)return;{const use=window.claude.use;
      window.claude.use=async n=>{const r=await use(n);if(n==='db'&&r&&!r.__w){const col=r.collection;r.collection=c=>{const o=col(c),doc=o.doc;
        o.doc=id=>{const d=doc(id),set=d.set,del=d.delete;return{...d,set:async v=>{window.__writes.push(['set',c,id]);return set(v)},
        delete:async()=>{window.__writes.push(['del',c,id]);return del()}}};return o};r.__w=1}
        if(n==='downloads'&&r){return{save:async o=>{window.__dls.push(o.filename);return r.save(o)}}}return r}}})()""")
    # simula banco lento ('atraso') ou com erro ('erro') ao entregar a lista de usuários (sessionStorage contasModo)
    await ctx.add_init_script(script="""(()=>{const m=sessionStorage.getItem('contasModo');if(!m||!window.claude)return;const use=window.claude.use;
      window.claude.use=async n=>{const r=await use(n);if(n!=='db'||!r)return r;const col=r.collection;
        return{...r,collection:c=>{const o=col(c);if(c!=='contas')return o;
          return{...o,onSnapshot:(cb,err)=>m==='erro'?(setTimeout(()=>err&&err(new Error('permission-denied')),10),()=>{}):o.onSnapshot(x=>setTimeout(()=>cb(x),8000),err)}}}}})()""")
    return ctx, pg, erros


async def abrir(pg):
    for _ in range(3):
        await pg.goto(PAGINA.as_uri() + '?u=u_owner')
        try:
            await pg.wait_for_selector('#lgU', timeout=10000)
            return True
        except Exception:
            pass
    return False


async def entrar(pg, usuario, senha=SENHA):
    await pg.evaluate("localStorage.removeItem('og.sess');localStorage.setItem('og.locked','0')")
    await abrir(pg)
    await pg.fill('#lgU', usuario)
    await pg.fill('#lgP', senha)
    await pg.click('#lgB')
    try:
        await pg.wait_for_selector('#nav a', timeout=8000)
    except Exception:
        pass
    await pg.wait_for_timeout(300)


async def rotas(pg):
    return await pg.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.getAttribute('href').slice(1))")


def permissoes():
    src = (AQUI.parent / 'src' / 'js' / '04-permissoes.js').read_text()
    bloco = src[src.index('const PERM = {'):src.index('};', src.index('const PERM = {'))]
    perm = {k: set(v.split()) for k, v in re.findall(r"(\w+):\s*'([^']*)'", bloco)}
    nav = dict(re.findall(r"\{ k: '([\w-]+)', l: '[^']*', p: '([^']*)'", src))
    return perm, nav


PERFIS_LOGIN = {'fin': ['rh', 'financeiro'], 'comp': ['almoxarife', 'comprador'], 'eng': ['engenheiro'], 'mes': ['mestre']}


def acoes_do_codigo():
    nomes = set()
    for f in sorted((AQUI.parent / 'src' / 'js').glob('*.js')):
        nomes |= set(re.findall(r'\bA\.([A-Za-z_]\w*)\s*=', f.read_text()))
    return sorted(nomes)


# id mais provável para cada ação, pelo nome
def alvo(act):
    a = act.lower()
    for chave, ident in [('rdo', 'r1'), ('diario', 'r1'), ('conta', 'novo'), ('forn', 'f1'), ('nota', 'n1'), ('nf', 'n1'),
                         ('ped', 'pd1'), ('cot', 'pd6'), ('ferr', 'pf1'), ('func', 'p1'), ('pess', 'p1'), ('epi', 'p1'),
                         ('obra', 'obA'), ('etapa', 'obA'), ('ativo', 'a1'), ('pat', 'a1'), ('ch', 'c1'), ('doc', 'd1'),
                         ('arq', 'd1'), ('lanc', 'l1'), ('baixa', 'l1'), ('pag', 'l1'), ('fin', 'l1'), ('compra', 'n1')]:
        if chave in a:
            return ident
    return 'l1'


# recarregar: só recarrega a página (não grava nada); no navegador de teste, recarregar no meio às vezes perde o banco simulado
IGNORAR = {'sair', 'sairSem', 'segLockNow', 'ovclose', 'close', 'tab', 'busca', 'buscaIr', 'recarregar'}
# o que cada perfil PODE gravar (coleções); o resto é violação
PODE = {
    'fin': {'lancamentos', 'histpag', 'pagdocs', 'notas', 'fornecedores', 'documentos', 'funcionarios', 'chamados', 'compras', 'pedidos', 'rhmovs', 'config', 'ocorrencias', 'lixeira', 'epis', 'treinamentos', 'asos', 'ferias', 'medicoes'},
    'comp': {'pedidos', 'notas', 'compras', 'fornecedores', 'documentos', 'lancamentos', 'pedferr', 'ativos', 'movs', 'chamados', 'epis', 'cotacoes', 'lixeira', 'sped', 'config'},
    'eng': {'pedidos', 'etapas', 'diario', 'documentos', 'movs', 'ativos', 'pedferr', 'chamados', 'medicoes', 'lancamentos', 'ocorrencias', 'notas', 'compras', 'lixeira', 'sped', 'orcamentos'},
    'mes': {'pedidos', 'pedferr', 'diario', 'chamados'},
}
# textos dos dados de teste que cada perfil NÃO pode ver em lugar nenhum
SIGILO = {'mes': ['123.456.789-09', 'SALÁRIO', '3.200,00', 'RESTAURANTE BOM PRATO', 'Financeiro Teste'],
          'comp': ['123.456.789-09', 'SALÁRIO', '3.200,00', 'RESTAURANTE BOM PRATO']}
SEMPRE = {'auditoria', 'acessos', 'contas', 'usuarios'}  # contas: login grava a própria sessão (conferido à parte)


SECOES = os.environ.get('SECOES', '12345')


async def main():
    seed_limpo = (AQUI / 'seed.js').read_text()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)

        if '1' in SECOES:
            # ======================================================================
            print('1. Telas fora do perfil, digitando o endereço')
            ctx, pg, erros = await nova_sessao(b, seed_limpo)
            await entrar(pg, 'dir')
            todas = sorted(set(await rotas(pg)) | {'contas', 'admin', 'seguranca', 'auditoria', 'config', 'financeiro', 'pessoal', 'rh',
                                                   'compras', 'fornecedores', 'almoxarifado', 'obras', 'arquivo', 'painel', 'pendencias', 'campo',
                                                   'obra-obA', 'obra-obB'})
            perm, nav = permissoes()
            titulo_dir = {}
            for r in todas:
                await pg.evaluate(f"location.hash='{r}'")
                await pg.wait_for_timeout(250)
                titulo_dir[r] = await pg.evaluate("document.querySelector('#view h1')?.textContent||''")
            for u in ['fin', 'comp', 'eng', 'mes']:
                await entrar(pg, u)
                meus = set().union(*[perm[x] for x in PERFIS_LOGIN[u]])
                vazou = []
                for r in todas:
                    if r.startswith('obra-'):
                        continue
                    pr = nav.get(r, '')
                    pode = (not pr) or (pr in meus)
                    if pode:
                        continue
                    await pg.evaluate(f"location.hash='{r}'")
                    await pg.wait_for_timeout(250)
                    t = await pg.evaluate("document.querySelector('#view h1')?.textContent||''")
                    v = await pg.inner_text('#view')
                    if titulo_dir[r] and t == titulo_dir[r] and 'não inclui este módulo' not in v:
                        vazou.append((r, t, v[:100].replace('\n', ' ')))
                confere(not vazou, f'{u}: nenhuma tela fora do perfil abre pelo endereço', vazou)
            # mestre só vê a própria obra; abrir outra obra pelo endereço
            await entrar(pg, 'mes')
            await pg.evaluate("location.hash='obra-obB'")
            await pg.wait_for_timeout(300)
            v = await pg.inner_text('#view')
            confere('Ponte Rio Claro' not in v or 'não' in v.lower(), 'mestre não abre obra que não é dele pelo endereço', v[:200])
            await ctx.close()

        if '2' in SECOES:
            # ======================================================================
            print('2. Todas as ações do sistema com perfis sem permissão')
            acoes = [a for a in acoes_do_codigo() if a not in IGNORAR]
            print(f'   {len(acoes)} ações encontradas no código')
            for u in ['mes', 'comp', 'eng', 'fin']:
                ctx, pg, erros = await nova_sessao(b, seed_limpo)
                await entrar(pg, u)
                if not await pg.locator('#nav a').count():
                    confere(False, f'{u}: login para o teste de ações')
                    await ctx.close()
                    continue
                ruins, dls, recarregou, viu = [], [], [], []
                for act in acoes:
                    ident = alvo(act)
                    await pg.evaluate("window.__writes=[];window.__dls=[]")
                    try:
                        await pg.evaluate(f"""(async()=>{{
                          document.querySelector('#modal').innerHTML='';
                          const b=document.createElement('button');b.dataset.act='{act}';b.dataset.id='{ident}';b.dataset.k='x';b.dataset.v='x';
                          b.dataset.nota='n1';b.dataset.compra='';b.style.cssText='position:fixed;top:0;left:0';document.body.appendChild(b);b.click();b.remove();
                          for(let i=0;i<6;i++){{await new Promise(r=>setTimeout(r,120));
                            const y=document.querySelector('#aY'); if(y){{y.click();continue}}
                            const f=document.querySelector('#modal form'); if(f&&!f.dataset.tentou){{f.dataset.tentou=1;
                              f.querySelectorAll('input[type=checkbox]').forEach(c=>c.checked=true);
                              f.querySelectorAll('input:not([type=checkbox]):not([type=file]),textarea').forEach(i=>{{if(!i.value)i.value=i.type==='number'?'1':i.type==='date'?'2026-12-09':'teste'}});
                              f.requestSubmit?f.requestSubmit():f.submit();continue}}
                          }}
                          window.__vis=(document.querySelector('#modal').innerText||'')+' '+(document.querySelector('#view').innerText||'');
                          document.querySelector('#modal').innerHTML='';
                        }})()""")
                        await pg.wait_for_timeout(150)
                    except Exception as e:
                        pass
                    try:
                        w = await pg.evaluate("window.__writes")
                        d = await pg.evaluate("window.__dls")
                    except Exception:  # a ação recarregou a página
                        await pg.wait_for_timeout(800)
                        w, d = [], []
                        recarregou.append(act)
                    if not await pg.locator('#nav a').count():  # saiu ou travou: entra de novo
                        await entrar(pg, u)
                    for kind, col, did in w:
                        if col in SEMPRE or col.startswith('data/users'):
                            if col == 'contas' and did != u:
                                ruins.append((act, kind, col, did))
                            if col == 'usuarios':
                                ruins.append((act, kind, col, did))
                            continue
                        if col not in PODE[u]:
                            ruins.append((act, kind, col, did))
                    if d:
                        dls.append((act, d))
                    if u in SIGILO:
                        vis = await pg.evaluate("window.__vis||''")
                        achou = [m for m in SIGILO[u] if m in vis]
                        if achou:
                            viu.append((act, achou))
                confere(not ruins, f'{u}: nenhuma ação grava fora do que o perfil pode', sorted({(a, c) for a, k, c, i in ruins}))
                if u in SIGILO:
                    confere(not viu, f'{u}: nenhuma ação mostra dados sigilosos (CPF, salário, pagamentos que não são de material)', viu[:30])
                perm_exp = {'mes': set(), 'comp': {'expAtv', 'expHist', 'baixSped', 'baixQR'}, 'eng': None, 'fin': None}[u]
                if perm_exp is not None:
                    fora = [x for x in dls if x[0] not in perm_exp | {'impfModelo'}]
                    confere(not fora, f'{u}: não exporta dados de telas que não são dele', fora)
                sens = [x for x in dls if x[0] in ('backup', 'expAud')]
                confere(not sens, f'{u}: não baixa cópia de segurança nem auditoria', sens)
                if u in ('mes', 'comp', 'eng', 'fin'):
                    # exportação para o contador: mesmo com o formulário montado à mão, só Financeiro e Direção geram o arquivo
                    await pg.evaluate("""(()=>{window.__dls=[];const d=document.createElement('div');d.id='ctFake';
                      d.innerHTML='<input id=ctMes value=2026-11><select id=ctCrit><option value=pag selected></select><select id=ctCC><option value="" selected></select><input type=checkbox id=ctZip>';
                      document.body.appendChild(d);for(const a of ['contadorAbrir','contadorGerar']){const b=document.createElement('button');b.dataset.act=a;document.body.appendChild(b);b.click();b.remove()}})()""")
                    await pg.wait_for_timeout(800)
                    abriu = await pg.evaluate("!!document.querySelector('#modal #ctPrev')")
                    cont = await pg.evaluate("(()=>{const d=window.__dls;document.getElementById('ctFake')?.remove();return d})()")
                    if u == 'fin':
                        confere(len(cont) == 1 and cont[0].startswith('Contador 2026-11'), 'fin: o mesmo roteiro exporta para o contador (o teste acima vale)', cont)
                    else:
                        confere(not cont and not abriu, f'{u}: não exporta para o contador', cont)
                if dls:
                    avisos.append(f'{u} pode exportar: ' + ', '.join(sorted({a for a, _ in dls})))
                if recarregou:
                    print('   ações que recarregam a página (não conferidas):', recarregou)
                if erros:
                    avisos.append(f'{u}: {len(erros)} erro(s) de JavaScript ao disparar ações com dados inválidos (não é falha de acesso)')
                await ctx.close()

        if '3' in SECOES:
            # ======================================================================
            print('3. Código injetado em todos os campos de texto')
            db = envenena(seed_obj())
            ctx, pg, erros = await nova_sessao(b, seed_js(db))
            await pg.evaluate("localStorage.setItem('og.locked','0')")
            abertos, rodou = 0, []
            modais = [('verLanc', 'l1'), ('verLanc', 'l4'), ('verLanc', 'l8'), ('verLanc', 'r1'), ('verLanc', 'h-2026-10-0'),
                      ('fornVer', 'f1'), ('fornVer', 'f2'), ('notaVer', 'n1'), ('notaVer', 'n2'), ('verPed', 'pd1'), ('verPed', 'pd6'),
                      ('chVer', 'c1'), ('verFunc', 'p1'), ('pessVer', 'p1'), ('editLanc', 'l1'), ('fornEdit', 'f1'), ('pessEdit', 'p1'),
                      ('contaEdit', 'dir'), ('notaEdit', 'n1'), ('editObra', 'obA'), ('verRDO', 'r1'), ('editRDO', 'r1'), ('ativoVer', 'a1')]
            for u in ['dir', 'fin', 'comp', 'eng', 'mes']:
                await entrar(pg, u)
                if not await pg.locator('#nav a').count():
                    confere(False, f'{u}: login com dados envenenados')
                    continue
                for r in await rotas(pg) + ['obra-obA', 'obra-obB']:
                    await pg.evaluate(f"location.hash='{r}'")
                    await pg.wait_for_timeout(180)
                    tabs = await pg.evaluate("[...document.querySelectorAll('#view [data-act=tab]')].map(t=>t.dataset.k)") or [None]
                    for t in tabs:
                        if t:
                            await pg.evaluate(f"document.querySelector('#view [data-act=tab][data-k=\"{t}\"]')?.click()")
                            await pg.wait_for_timeout(120)
                        abertos += 1
                        n = await pg.evaluate("window.__xss||0") + await pg.evaluate("document.querySelectorAll('[data-xss]').length")
                        if n:
                            rodou.append((u, r, t))
                            await pg.evaluate("window.__xss=0;document.querySelectorAll('[data-xss]').forEach(e=>e.remove())")
                for act, i in modais:
                    await pg.evaluate(f"document.querySelector('#modal').innerHTML='';const b=document.createElement('button');b.dataset.act='{act}';b.dataset.id='{i}';document.body.appendChild(b);b.click();b.remove()")
                    await pg.wait_for_timeout(250)
                    abertos += 1
                    n = await pg.evaluate("window.__xss||0") + await pg.evaluate("document.querySelectorAll('[data-xss]').length")
                    if n:
                        rodou.append((u, 'modal', act, i))
                        await pg.evaluate("window.__xss=0;document.querySelectorAll('[data-xss]').forEach(e=>e.remove())")
                    await pg.evaluate("document.querySelector('#modal').innerHTML=''")
                # busca geral com o texto malicioso
                await pg.evaluate("location.hash='painel'")
                if await pg.locator('#btnBusca').is_visible():
                    await pg.click('#btnBusca')
                    await pg.wait_for_timeout(200)
                    campo = pg.locator('#modal input[type=search], #modal input').first
                    if await campo.count():
                        await campo.fill('<img src=x data-xss=1 onerror=window.__xss=1> teste')
                        await pg.wait_for_timeout(400)
                        if await pg.evaluate("(window.__xss||0)+document.querySelectorAll('[data-xss]').length"):
                            rodou.append((u, 'busca'))
                    await pg.evaluate("document.querySelector('#modal').innerHTML=''")
            print(f'   {abertos} telas, abas e janelas abertas com os dados envenenados')
            confere(not rodou, 'nenhum código injetado roda ou vira HTML em nenhuma tela', rodou[:30])
            await ctx.close()

        if '4' in SECOES:
            # ======================================================================
            print('4. Entrar sem senha / sem permissão')
            ctx, pg, erros = await nova_sessao(b, seed_limpo)
            await abrir(pg)
            confere(await pg.locator('#nav a').count() == 0, 'sem login, nenhuma tela aparece')
            for forjada in ["{login:'dir',ver:1,t:Date.now()}", "{login:'dir',ver:1,t:Date.now(),tk:'a'.repeat(64)}",
                            "{login:'dir',ver:2,t:Date.now(),tk:'0'.repeat(64)}", "{login:'__proto__',ver:1,t:Date.now(),tk:'0'.repeat(64)}",
                            "{login:'constructor',ver:1,t:Date.now(),tk:'0'.repeat(64)}"]:
                await pg.evaluate(f"localStorage.setItem('og.sess',JSON.stringify({forjada}))")
                await abrir(pg)
                confere(await pg.locator('#nav a').count() == 0, 'sessão inventada não entra: ' + forjada)
            # banco lento ou com erro ao entregar a lista de usuários: ninguém ganha permissão enquanto isso
            ctx2, pg2, _ = await nova_sessao(b, seed_limpo)
            await entrar(pg2, 'comp')
            for modo in ('atraso', 'erro'):
                await pg2.evaluate(f"sessionStorage.setItem('contasModo','{modo}')")
                await pg2.reload()
                await pg2.wait_for_timeout(1500)
                r = await pg2.evaluate("""(()=>{window.__writes=[];for(const a of ['contadorAbrir','novaObra','backup']){const b=document.createElement('button');b.dataset.act=a;b.dataset.id='obA';document.body.appendChild(b);b.click();b.remove()}
                  return {modal:!!document.querySelector('#modal #ctPrev, #modal form'), nav:[...document.querySelectorAll('#nav a')].map(a=>a.textContent.replace(/\\d+$/,''))}})()""")
                await pg2.wait_for_timeout(500)
                w = [x for x in await pg2.evaluate('window.__writes') if x[1] not in SEMPRE]
                dl = await pg2.evaluate('window.__dls')
                confere(not r['modal'] and not w and not dl and all(n in ('Ajuda',) for n in r['nav']),
                        f'lista de usuários {"demorando" if modo == "atraso" else "com erro"}: ninguém ganha permissão (nem a da conta do Claude)', [r, w, dl])
            await pg2.evaluate("sessionStorage.removeItem('contasModo')")
            await pg2.reload()
            await pg2.wait_for_timeout(1500)
            nav = await pg2.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.textContent)")
            confere('Compras' in nav and 'Usuários e senhas' not in nav, 'quando a lista chega, entra só com as permissões da própria conta', nav)
            await ctx2.close()
            # token roubado de outra conta não serve para entrar como dir
            await entrar(pg, 'mes')
            tk = await pg.evaluate("JSON.parse(localStorage.getItem('og.sess')).tk")
            await pg.evaluate(f"localStorage.setItem('og.sess',JSON.stringify({{login:'dir',ver:1,t:Date.now(),tk:'{tk}'}}))")
            await abrir(pg)
            confere(await pg.locator('#nav a').count() == 0, 'token do mestre não abre a conta da Direção')
            # depois de sair, o token antigo não vale mais
            await entrar(pg, 'fin')
            velho = await pg.evaluate("localStorage.getItem('og.sess')")
            await pg.evaluate("document.querySelector('#btnSair').click()")
            await pg.wait_for_timeout(300)
            await pg.click('#aY')
            await pg.wait_for_timeout(800)
            await pg.evaluate(f"localStorage.setItem('og.sess',{json.dumps(velho)})")
            await abrir(pg)
            confere(await pg.locator('#nav a').count() == 0, 'sessão encerrada (Sair) não volta copiando o token antigo')
            # força bruta
            for i in range(5):
                await entrar(pg, 'comp', f'errada{i}xyz')
            await entrar(pg, 'comp', SENHA)
            er = await pg.inner_text('#lgErr') if await pg.locator('#lgErr').count() else ''
            confere(await pg.locator('#nav a').count() == 0 and 'tentativas' in er, '5 senhas erradas travam o login, mesmo com a senha certa depois', er)
            # usuário inexistente e mensagem igual (não revela quem existe)
            await entrar(pg, 'naoexiste', 'qualquer123')
            e1 = await pg.inner_text('#lgErr')
            await entrar(pg, 'eng', 'erradaxyz1')
            e2 = await pg.inner_text('#lgErr')
            confere(e1 == e2, 'a mensagem de erro não revela se o usuário existe', [e1, e2])
            # login bloqueado pela Direção
            await entrar(pg, 'dir')
            await pg.evaluate("""(async()=>{const db=await window.claude.use('db');const s=JSON.parse(localStorage.getItem('mockdb'));
              const c=s.contas.eng;c.ativo=false;await db.collection('contas').doc('eng').set(c)})()""")
            await pg.wait_for_timeout(300)
            await entrar(pg, 'eng')
            confere(await pg.locator('#nav a').count() == 0, 'login bloqueado não entra')
            # "Ver como" e troca de perfil sem ser Direção
            await entrar(pg, 'mes')
            await pg.evaluate("localStorage.setItem('og.perfil','diretoria')")
            await abrir(pg)
            await pg.wait_for_timeout(500)
            menu = await rotas(pg)
            confere('financeiro' not in menu and 'contas' not in menu, 'mestre não vira Direção trocando o perfil guardado no navegador', menu)
            opc = await pg.evaluate("[...document.querySelectorAll('#fPerfil option')].map(o=>o.value)")
            if True:  # mesmo escondido, tenta trocar o seletor de perfil pelo console
                await pg.evaluate("(()=>{const s=document.querySelector('#fPerfil');if(![...s.options].some(o=>o.value==='diretoria'))s.add(new Option('Direção','diretoria'));s.value='diretoria';s.dispatchEvent(new Event('change',{bubbles:true}))})()")
                await pg.wait_for_timeout(300)
            menu = await rotas(pg)
            confere('financeiro' not in menu and 'contas' not in menu, 'mestre não usa "Ver como" para ver telas da Direção', menu)
            # login sem obra marcada e sem "Vê todas as obras" não vê obra nenhuma
            await entrar(pg, 'dir')
            await pg.evaluate("""(async()=>{const db=await window.claude.use('db');const s=JSON.parse(localStorage.getItem('mockdb'));
              const c={...s.contas.mes,id:'semobra',nome:'Mestre Sem Obra',obras:[],todasObras:false};await db.collection('contas').doc('semobra').set(c)})()""")
            await pg.wait_for_timeout(300)
            await entrar(pg, 'semobra')
            vistos = []
            for r in await rotas(pg):
                await pg.evaluate(f"location.hash='{r}'")
                await pg.wait_for_timeout(200)
                t = await pg.inner_text('#view') + await pg.evaluate("[...document.querySelectorAll('select option')].map(o=>o.textContent).join(' ')")
                vistos += [o for o in ('Escola Vila Nova', 'Ponte Rio Claro') if o in t]
            confere(await pg.locator('#nav a').count() > 0 and not vistos, 'login sem obra marcada não vê as obras dos outros', sorted(set(vistos)))
            # senha provisória: aleatória e diferente a cada vez
            await entrar(pg, 'dir')
            vistas = set()
            for _ in range(3):
                await pg.evaluate("const b=document.createElement('button');b.dataset.act='contaReset';b.dataset.id='novo';document.body.appendChild(b);b.click();b.remove()")
                await pg.wait_for_timeout(200)
                await pg.click('#aY')
                await pg.wait_for_timeout(1200)
                vistas.add(await pg.inner_text('#spV'))
                await pg.click('#spOk')
            confere(len(vistas) == 3, 'senha provisória muda a cada redefinição', vistas)
            segredo = json.dumps(await pg.evaluate("JSON.parse(localStorage.getItem('mockdb')).contas"))
            confere(not any(s in segredo for s in vistas), 'nenhuma senha provisória fica gravada no banco')
            confere(not erros, 'nenhum erro de JavaScript nos ataques de login', erros[:5])
            await ctx.close()

        if '5' in SECOES:
            # ======================================================================
            print('5. Escalar privilégio gravando direto no banco (limite conhecido da versão artifact)')
            ctx, pg, erros = await nova_sessao(b, seed_limpo)
            await entrar(pg, 'mes')
            await pg.evaluate("""(async()=>{const db=await window.claude.use('db');const s=JSON.parse(localStorage.getItem('mockdb'));
              const c=s.contas.mes;c.perfis=['diretoria'];await db.collection('contas').doc('mes').set(c)})()""")
            await abrir(pg)
            await pg.wait_for_timeout(800)
            virou = 'financeiro' in await rotas(pg)
            if virou:
                avisos.append('Quem tem acesso de escrita ao banco do artifact consegue mudar o próprio perfil pelo console do navegador. '
                              'Só se resolve com permissões no servidor (versão web, ver docs/MIGRACAO-WEB.md).')
            print('   ' + ('LIMITE CONHECIDO: escrita direta no banco muda o perfil' if virou else 'bloqueado'))
            await ctx.close()
        await b.close()

    print()
    for a in avisos:
        print('AVISO:', a)
    print(f'\n{len(falhas)} falharam')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    asyncio.run(main())
