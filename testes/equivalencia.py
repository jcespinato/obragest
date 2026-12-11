"""Fotografia (HTML) de todas as telas, abas e janelas principais, para 5 perfis, com dados de teste fixos (testes/seed.js),
hora congelada e sorteios fixos. Serve para provar que uma mudança não alterou nada do que o usuário vê.
Uso: python testes/equivalencia.py index.html saida.json   e depois   python testes/compara.py testes/referencia.json saida.json"""
import asyncio,json,sys,re,pathlib,os
from playwright.async_api import async_playwright
AQUI=pathlib.Path(__file__).resolve().parent
PAGE=str(pathlib.Path(sys.argv[1]).resolve()); OUT=sys.argv[2]
SEEDRAND="(()=>{let s=12345;Math.random=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648}})();"
MODAIS=[('verLanc','l1'),('verLanc','l4'),('verLanc','l8'),('verLanc','h-2026-10-0'),('verLanc','h-2026-10-1'),('fornVer','f1'),('notaVer','n1'),('verPed','pd1'),('chVer','c1')]
async def main():
    res={}
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        ctx=await b.new_context(timezone_id='America/Sao_Paulo', viewport={'width':1300,'height':900}); await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        pg=await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.clock.set_fixed_time('2026-12-09T15:00:00-03:00')
        await pg.goto((AQUI/'blank.html').as_uri()); await pg.evaluate(open(AQUI/'seed.js').read())
        await ctx.add_init_script(script=SEEDRAND); await ctx.add_init_script(path=str(AQUI/'mock.js'))
        S=pg.evaluate
        for u in ['dir','fin','comp','eng','mes']:
            await S("localStorage.removeItem('og.sess');localStorage.setItem('og.locked','0')")
            await pg.goto('file://'+PAGE+'?u=u_owner'); 
            for tent in range(3):
                try:
                    await pg.wait_for_selector('#lgU',timeout=8000); break
                except Exception:
                    await pg.evaluate(open(AQUI/'seed.js').read()) if tent==0 and u=='dir' else None
                    await pg.goto('file://'+PAGE+'?u=u_owner')
            try: await pg.wait_for_selector('#lgU',timeout=20000)
            except Exception as e:
                print('SEM LOGIN para',u,'| contas:',await S("Object.keys(JSON.parse(localStorage.getItem('mockdb')||'{}').contas||{})"),'| sync:',await S("document.querySelector('#sync').textContent"),'| view:',(await S("document.querySelector('#view').innerText"))[:200],'| sess:',await S("localStorage.getItem('og.sess')"),'| locked:',await S("localStorage.getItem('og.locked')")); raise
            await pg.fill('#lgU',u); await pg.fill('#lgP','Teste2026x'); await pg.click('#lgB'); await pg.wait_for_selector('#nav a',timeout=20000); await pg.wait_for_timeout(500)
            r=res[u]={}
            r['_nav']=await S("[...document.querySelectorAll('#nav a')].map(a=>a.getAttribute('href')+' '+a.textContent)")
            r['_top']=await S("document.querySelector('#top').innerText")
            navs=[x.split(' ')[0][1:] for x in r['_nav']]
            for k in navs+['obra-obA','obra-obB']:
                await S(f"location.hash='{k}'"); await pg.wait_for_timeout(200)
                tabs=await S("[...document.querySelectorAll('#view [data-act=tab]')].map(t=>t.dataset.k)") or [None]
                for t in tabs:
                    if t: await pg.click(f'#view [data-act=tab][data-k="{t}"]'); await pg.wait_for_timeout(150)
                    r[f'{k}/{t}']=await S("document.querySelector('#view').innerHTML")
            await S("location.hash='financeiro'"); await pg.wait_for_timeout(200)
            for act,i in MODAIS:
                await S(f"document.querySelector('#modal').innerHTML='';document.body.insertAdjacentHTML('beforeend','<button id=snapB data-act={act} data-id={i} style=position:fixed;top:0;left:0>x</button>')")
                await pg.click('#snapB'); await pg.wait_for_timeout(200)
                r[f'modal:{act}:{i}']=await S("document.querySelector('#modal').innerHTML")+' |toast:'+await S("document.querySelector('#toast').textContent")
                await S("document.querySelector('#snapB').remove();document.querySelector('#modal').innerHTML=''")
        res['_errs']=errs
        await b.close()
    json.dump(res,open(OUT,'w'),ensure_ascii=False,indent=0)
    print('telas:',sum(len(v) for k,v in res.items() if k!='_errs'),'erros JS:',len(errs))
asyncio.run(main())
