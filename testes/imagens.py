"""Compara IMAGENS das telas de duas versões, pixel a pixel (computador e celular; perfis dir, comp e mes).
Use quando mexer em estilo. Precisa de: pip install pillow. Uso: python testes/imagens.py antes.html depois.html"""
import asyncio,sys,pathlib,io,os
from playwright.async_api import async_playwright
from PIL import Image,ImageChops
AQUI=pathlib.Path(__file__).resolve().parent
SEEDRAND="(()=>{let s=12345;Math.random=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648}})();"
async def fotos(b,page,vw,u):
    ctx=await b.new_context(timezone_id='America/Sao_Paulo', viewport={'width':vw[0],'height':vw[1]}); await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    pg=await ctx.new_page(); await pg.clock.set_fixed_time('2026-12-09T15:00:00-03:00')
    await pg.goto((AQUI/'blank.html').as_uri()); await pg.evaluate(open(AQUI/'seed.js').read())
    await ctx.add_init_script(script=SEEDRAND); await ctx.add_init_script(path=str(AQUI/'mock.js'))
    await pg.goto('file://'+str(pathlib.Path(page).resolve())+'?u=u_owner')
    for t in range(3):
        try: await pg.wait_for_selector('#lgU',timeout=8000); break
        except Exception: await pg.goto('file://'+str(pathlib.Path(page).resolve())+'?u=u_owner')
    await pg.add_style_tag(content='#toast{display:none!important}')
    shots={'login':await pg.screenshot(full_page=True)}
    await pg.fill('#lgU',u); await pg.fill('#lgP','Teste2026x'); await pg.click('#lgB'); await pg.wait_for_selector('#nav a',timeout=20000); await pg.wait_for_timeout(400); await pg.add_style_tag(content='#toast{display:none!important}')
    navs=await pg.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.getAttribute('href').slice(1))")
    for k in navs+['obra-obA']:
        await pg.evaluate(f"location.hash='{k}'"); await pg.wait_for_timeout(250)
        shots[k]=await pg.screenshot(full_page=True)
    if vw[0]<900:
        await pg.click('#navTog'); await pg.wait_for_timeout(200); shots['menu']=await pg.screenshot()
    await pg.evaluate("location.hash='financeiro'"); await pg.wait_for_timeout(200)
    await pg.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=snapB data-act=verLanc data-id=l8 style=position:fixed;top:0;left:0>x</button>')"); await pg.evaluate("document.querySelector('#snapB').click()"); await pg.wait_for_timeout(300)
    shots['modal']=await pg.screenshot()
    await pg.evaluate("document.querySelector('#modal').innerHTML='';document.querySelector('#snapB').remove()")
    try:
        await pg.click('#btnLock',timeout=5000); await pg.wait_for_timeout(300); shots['bloqueio']=await pg.screenshot()
    except Exception: shots['bloqueio']=b'sem'
    await ctx.close(); return shots
async def main():
    A,B=sys.argv[1],sys.argv[2]; dif=0; tot=0
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        for vw in [(1300,900),(390,844)]:
            for u in ['dir','comp','mes']:
                sa=await fotos(b,A,vw,u); sb=await fotos(b,B,vw,u)
                for k in sa:
                    tot+=1; 
                    if sa[k]==b'sem' or sb.get(k)==b'sem':
                        if sa[k]!=sb.get(k): dif+=1; print('DIFERENTE (bloqueio)',vw,u,k)
                        continue
                    ia=Image.open(io.BytesIO(sa[k])).convert('RGB'); ib=Image.open(io.BytesIO(sb.get(k,b''))).convert('RGB') if k in sb else None
                    if ib is None or ia.size!=ib.size: dif+=1; print('DIFERENTE tamanho',vw,u,k); continue
                    d=ImageChops.difference(ia,ib).convert('L').point(lambda v:255 if v>24 else 0); n=sum(1 for v in d.getdata() if v)
                    if n>250: dif+=1; print('DIFERENTE',vw,u,k,n,'pixels',d.getbbox())
        await b.close()
    print(f'imagens comparadas: {tot} · diferentes: {dif}')
    sys.exit(1 if dif else 0)
asyncio.run(main())
