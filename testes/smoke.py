"""Teste rápido do ObraGest: abre o sistema com o mock da plataforma e percorre as telas.

Uso:  pip install playwright   e depois   python testes/smoke.py
"""
import asyncio
import os
import pathlib
import sys

from playwright.async_api import async_playwright

CHROME = os.environ.get('CHROME')  # caminho do Chrome; vazio usa o Chromium do Playwright
RAIZ = pathlib.Path(__file__).resolve().parent.parent
PAGINA = (RAIZ / 'index.html').as_uri()
MOCK = str(RAIZ / 'testes' / 'mock.js')
TELAS = ['painel', 'pendencias', 'obras', 'arquivo', 'pessoal', 'rh', 'financeiro', 'compras',
         'fornecedores', 'almoxarifado', 'campo', 'auditoria', 'config', 'seguranca', 'contas', 'admin', 'ajuda']


async def main():
    erros = []
    async with async_playwright() as p:
        nav = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        for largura, nome in [(1300, 'computador'), (390, 'celular')]:
            ctx = await nav.new_context(timezone_id='America/Sao_Paulo', viewport={'width': largura, 'height': 900})
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(f'{nome}: {e}'))
            await pg.goto((RAIZ / 'testes' / 'blank.html').as_uri())
            await pg.evaluate((RAIZ / 'testes' / 'seed.js').read_text())
            await ctx.add_init_script(path=MOCK)
            await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
            for tentativa in range(3):  # a primeira carga às vezes demora no CI
                await pg.goto(PAGINA + '?u=u_owner')
                try:
                    await pg.wait_for_selector('#lgU', timeout=20000)
                    break
                except Exception:
                    if tentativa == 2:
                        raise
            await pg.fill('#lgU', 'dir'); await pg.fill('#lgP', 'Teste2026x'); await pg.click('#lgB')
            await pg.wait_for_selector('#nav a', timeout=20000)
            for t in TELAS:
                await pg.evaluate(f"location.hash='{t}'")
                await pg.wait_for_timeout(250)
                texto = await pg.inner_text('#view')
                if 'Erro ao montar esta tela' in texto:
                    erros.append(f'{nome}: tela {t} com erro')
                if largura < 500 and await pg.evaluate('document.documentElement.scrollWidth') > largura + 2:
                    erros.append(f'{nome}: tela {t} mais larga que o celular')
            await ctx.close()
        await nav.close()
    print('\n'.join(erros) if erros else f'OK — {len(TELAS)} telas sem erro no computador e no celular')
    sys.exit(1 if erros else 0)


asyncio.run(main())
