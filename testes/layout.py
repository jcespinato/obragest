"""Verifica o layout de todas as telas e abas em 7 tamanhos de tela (computador, tablet e celular).
Uso: python testes/layout.py   (procura conteúdo cortado ou mais largo que a tela e erros de JavaScript)"""
import asyncio,json,sys,os
from playwright.async_api import async_playwright
import pathlib
RAIZ=pathlib.Path(__file__).resolve().parent.parent
PAGE=str(pathlib.Path(sys.argv[1]).resolve()) if len(sys.argv)>1 else str(RAIZ/'index.html')
VPS=[(1366,768),(1280,650),(1024,700),(820,1180),(768,1024),(390,844),(360,700)]
JS_OFF="""()=>{const W=innerWidth,out=[];const sc=e=>{for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(s.overflowX)&&p!==document.body&&p!==document.documentElement)return true}return false};
for(const e of document.querySelectorAll('#view *, #modal *, .top *')){const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;if(r.right>W+1&&!sc(e)){out.push((e.tagName+'.'+e.className).slice(0,40)+' :: '+(e.textContent||'').trim().slice(0,40)+' R='+Math.round(r.right))}}
const clip=[];for(const e of document.querySelectorAll('#view button, #view .btn, #view .pill, #view h1, #view h2, #modal button, .top *:not(#userChip)')){if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflow!=='visible')clip.push((e.textContent||'').trim().slice(0,40))}
return {doc:document.documentElement.scrollWidth>W+1,off:[...new Set(out)].slice(0,6),clip:[...new Set(clip)].slice(0,6)}}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME') or None); errs=[]; issues=[]
        for (w,h) in VPS:
            ctx=await b.new_context(timezone_id='America/Sao_Paulo', viewport={'width':w,'height':h}); await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
            pg=await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(f'{w}: {e}'))
            await pg.goto((RAIZ/'testes'/'blank.html').as_uri()); await pg.evaluate((RAIZ/'testes'/'seed.js').read_text())
            await ctx.add_init_script(path=str(RAIZ/'testes'/'mock.js'))
            for _t in range(3):
                await pg.goto(f'file://{PAGE}?u=u_owner')
                try:
                    await pg.wait_for_selector('#lgU',timeout=15000); break
                except Exception:
                    if _t==2: raise
            await pg.fill('#lgU','dir'); await pg.fill('#lgP','Teste2026x'); await pg.click('#lgB'); await pg.wait_for_selector('#nav a',timeout=20000); await pg.wait_for_timeout(400)
            navs=await pg.evaluate("[...document.querySelectorAll('#nav a')].map(a=>a.getAttribute('href').slice(1))")
            # sidebar reachability
            side=await pg.evaluate("""()=>{const s=document.querySelector('.side'),n=document.querySelector('#nav'),last=[...n.querySelectorAll('a')].pop();const cs=getComputedStyle(s);return{sh:s.scrollHeight,ch:s.clientHeight,ovy:cs.overflowY,lastBottom:Math.round(last.getBoundingClientRect().bottom),H:innerHeight,ovx:getComputedStyle(n).overflowX}}""")
            if w>900 and side['sh']>side['ch']+1 and side['ovy'] not in('auto','scroll'): issues.append(f'{w}x{h} SIDEBAR CUT: {side}')
            for k in navs:
                await pg.evaluate(f"location.hash='{k}'"); await pg.wait_for_timeout(250)
                tabsk=await pg.evaluate("[...document.querySelectorAll('#view [data-act=tab]')].map(t=>t.dataset.k)") or [None]
                for t in tabsk:
                    if t: await pg.click(f'#view [data-act=tab][data-k="{t}"]'); await pg.wait_for_timeout(150)
                    r=await pg.evaluate(JS_OFF)
                    if r['doc'] or r['off'] or r['clip']: issues.append(f'{w}x{h} {k}/{t}: {json.dumps(r,ensure_ascii=False)}')
            # modals
            for hsh,act in [('obras','novaObra'),('financeiro','novoLanc'),('contas','contaNova'),('fornecedores','fornNovo'),('ajuda','ajChamado'),('compras','notaNova')]:
                await pg.evaluate(f"location.hash='{hsh}'"); await pg.wait_for_timeout(250)
                if await pg.locator(f'[data-act={act}]').count():
                    await pg.locator(f'[data-act={act}]').first.click(); await pg.wait_for_timeout(250)
                    if act=='notaNova':
                        await pg.click('#nfManual'); await pg.wait_for_timeout(300)
                    r=await pg.evaluate(JS_OFF)
                    if r['doc'] or r['off'] or r['clip']: issues.append(f'{w}x{h} MODAL {act}: {json.dumps(r,ensure_ascii=False)}')
                    await pg.evaluate("document.querySelector('#modal').innerHTML=''")
            await ctx.close()
        print('\n'.join(issues) or 'Layout: nada cortado ou mais largo que a tela'); print('\n'.join(errs[:10]) or 'Nenhum erro de JavaScript'); await b.close()
        sys.exit(1 if issues or errs else 0)
asyncio.run(main())
