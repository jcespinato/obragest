"""Testes das contas internas do ObraGest (datas, valores, férias, categorias, cotação).
Monta uma versão de teste que expõe as funções (node build.mjs <arquivo> --teste), abre com os dados
inventados e a plataforma simulada e confere cada resultado. A versão de teste nunca é publicada.
Uso: python testes/unitarios.py   (variável CHROME = caminho do Chrome, opcional)"""
import asyncio, json, os, pathlib, subprocess, sys, tempfile
from playwright.async_api import async_playwright

AQUI = pathlib.Path(__file__).resolve().parent
RAIZ = AQUI.parent

# [expressão JavaScript, resultado esperado, descrição]
CASOS = [
    # datas
    ["O.addM('2026-01-31',1)", '2026-02-28', 'mês seguinte de 31/01 é 28/02, não 03/03'],
    ["O.addM('2028-01-31',1)", '2028-02-29', 'ano bissexto: 31/01 + 1 mês = 29/02'],
    ["O.addM('2026-03-31',-1)", '2026-02-28', '31/03 − 1 mês = 28/02'],
    ["O.addM('2025-12-31',2)", '2026-02-28', 'virada de ano com fim de mês'],
    ["O.addM('2026-05-15',1)", '2026-06-15', 'dia comum continua igual'],
    ["O.addM('2024-02-29',12)", '2025-02-28', '29/02 + 12 meses = 28/02'],
    ["[0,1,2,3].map(i=>O.addM('2026-01-31',i))", ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'], 'parcelas mensais no mesmo dia, sem pular fevereiro'],
    ["O.addD('2026-12-31',1)", '2027-01-01', 'dia seguinte vira o ano'],
    ["O.addD('2026-03-01',-1)", '2026-02-28', 'dia anterior a 01/03'],
    ["O.today()", '2026-12-09', 'relógio fixo dos testes'],
    ["O.diff('2026-12-10')", 1, 'diferença de dias para amanhã'],
    ["O.diff('2026-12-04')", -5, 'diferença de dias para o passado'],
    # valores
    ["O.r2(0.1+0.2)", 0.3, 'arredondamento de centavos'],
    ["O.saldoL({valor:1000,valorPago:250.5})", 749.5, 'saldo de conta paga em parte'],
    ["O.aberto({valor:100,valorPago:99.999})", False, 'diferença menor que meio centavo conta como paga'],
    ["O.aberto({valor:100,valorPago:50})", True, 'conta paga em parte continua em aberto'],
    ["O.aberto({valor:100,valorPago:0,cancelado:true})", False, 'conta cancelada não fica em aberto'],
    ["O.custoL({valor:1000,jurosTotal:25,descontoTotal:10})", 1015, 'custo com juros e desconto'],
    ["O.brl(1234.5).replace(/\\s/g,' ')", 'R$ 1.234,50', 'formato de real'],
    ["O.num(1234.567,2)", '1.234,57', 'número com 2 casas'],
    ["O.esc('<b onclick=\"x\">&</b>')", '&lt;b onclick=&quot;x&quot;&gt;&amp;&lt;/b&gt;', 'texto protegido antes de entrar na tela'],
    ["O.normTxt('Vergalhão AÇO')", 'vergalhao aco', 'busca ignora acento e maiúsculas'],
    # categorias de pagamento
    ["O.catL({descricao:'SALÁRIO'})", 'pessoal', 'salário é Pessoal'],
    ["O.catL({descricao:'CIMENTO CP-II'})", 'material', 'cimento é Materiais'],
    ["O.catL({descricao:'ALUGUEL'})", 'outras', 'aluguel é Outras despesas'],
    ["O.catL({descricao:'PRÓ-LABORE'})", 'socios', 'pró-labore é Retirada de sócios'],
    ["O.catL({descricao:'PAGAMENTOS PESSOAIS'})", 'socios', 'pagamentos pessoais são Retirada de sócios'],
    ["O.catL({descricao:'SALÁRIO',categoria:'outras'})", 'outras', 'categoria escolhida à mão vale mais que a automática'],
    ["O.catL({descricao:'NF 123',notaId:'n1'})", 'material', 'pagamento de nota de compra é Materiais'],
    ["O.catL({descricao:'ALIMENTAÇÃO',fornecedor:'FLASH'})", 'pessoal', 'benefício de alimentação é Pessoal'],
    # férias (CLT), com o relógio em 09/12/2026
    ["(()=>{const f=O.feriasInfo({id:'t1',admissao:'2025-01-10',status:'Ativo'});return[f.per.length,f.pend.length,f.p.limite,f.p.saldo,f.st[0]]})()",
     [2, 1, '2027-01-09', 30, 'Vence em 31 d'], 'férias: período vencendo em 31 dias'],
    ["(()=>{const f=O.feriasInfo({id:'t2',admissao:'2024-06-01',status:'Ativo'});return[f.pend.length,f.st[0]]})()",
     [2, 'Vencida (pagar em dobro)'], 'férias: período vencido aparece como pagar em dobro'],
    ["O.feriasInfo({id:'t3',admissao:'2025-01-10',status:'Ativo',tipoContrato:'PJ'})", None, 'férias não se aplicam a quem não é CLT'],
    ["O.feriasInfo({id:'t4',admissao:'2025-01-10',status:'Desligado'})", None, 'férias não se aplicam a desligado'],
    # cotação
    ["O.minCot([{valor:9600},{valor:9100},{valor:''}])", 9100, 'menor preço da cotação ignora valor vazio'],
    ["O.msgCotacao({item:'Cimento CP-II',qtd:50,unid:'sc',dataNec:'2026-12-20'}).includes('50,00 sc')", True, 'mensagem de cotação tem quantidade e unidade'],
    # nota fiscal
    ["O.chaveOk('32261211444777000161550010000012341000012347')", True, 'chave de acesso válida'],
    ["O.chaveOk('32261211444777000161550010000012341000012340')", False, 'chave de acesso com dígito errado é recusada'],
    ["O.chaveInfo('32261211444777000161550010000012341000012347')", {'uf': 'ES', 'cnpj': '11444777000161', 'modelo': '55', 'serie': '1', 'nf': '1234'}, 'chave de acesso dá UF, CNPJ, modelo, série e número'],
    ["[O.cfopEntrada('5102','ES','07'),O.cfopEntrada('6102','SP','07'),O.cfopEntrada('5405','ES','07'),O.cfopEntrada('5102','ES','08'),O.cfopEntrada('1556','ES','07')]", ['1556', '2556', '1407', '1551', '1556'], 'CFOP de entrada a partir do CFOP do fornecedor'],
    ["[O.cstSped({cst:'00',orig:'0'}),O.cstSped({cst:'102',orig:'0'}),O.cstSped({cst:'60',orig:'1'}),O.cstSped({cst:''})]", ['000', '090', '160', ''], 'CST com 3 dígitos; CSOSN do Simples vira 090'],
    ["O.numBR('1.234,56')+O.numBR('38,9')+O.numBR('10')", 1283.46, 'números no formato brasileiro'],
    ["O.unidSped(' m3 ')", 'M3', 'unidade em maiúsculas para o SPED'],
    ["O.totaisNota([{qtd:40,vUnit:38.9},{qtd:6,vUnit:120,desc:20},{qtd:30,vUnit:42.5,ipi:12.75}],{vFrete:50}).total", 3593.75, 'total da nota: produtos − desconto + frete + IPI'],
    ["(()=>{const it=O.ratear([{total:1556},{total:720},{total:1275}],{vFrete:50,vSeg:0,vOutro:0});return[it.map(i=>i.frete),O.r2(it.reduce((s,i)=>s+i.frete,0))]})()", [[21.91, 10.14, 17.95], 50], 'frete dividido entre os itens sem perder centavo'],
    ["O.problemasNota({fornecedor:'X',cnpj:'11444777000161',nf:'1234',modelo:'55',chave:'',data:'2026-12-01',dtEnt:'2026-12-02'},[{descricao:'Cimento',qtd:1,unid:'SC',vUnit:10,cst:'102',cfopNota:'5102'}]).join(' | ')",
     'Sem a chave de acesso (44 dígitos) | Item 1 sem NCM (8 dígitos) | Cadastro do fornecedor sem código IBGE do município, endereço, UF, inscrição estadual (ou ISENTO)', 'nota incompleta mostra o que falta, inclusive no cadastro do fornecedor'],
    ["O.leiauteDe('2026-12')+' '+O.leiauteDe('2027-01')", '020 021', 'versão do leiaute pelo ano'],
    # importação de funcionários
    ["[O.impfData(45280),O.impfData('06/06/2025'),O.impfData('2026-03-11'),O.impfData('')]", ['2023-12-20', '2025-06-06', '2026-03-11', ''], 'datas da planilha: número do Excel, dd/mm/aaaa e aaaa-mm-dd'],
    ["(()=>{const f=O.impfFerias('2023-12-20','2027-11-20');return[f.k,f.ini,f.fimConc]})()", [2, '2025-12-20', '2027-12-19'], 'férias limite mostra que 2 períodos já foram concedidos'],
    ["(()=>{const f=O.impfFerias('2025-06-06','2027-05-07');return[f.k,f.fimConc]})()", [0, '2027-06-05'], 'férias limite 30 dias antes do fim do prazo'],
    ["O.impfFerias('2025-06-06','2020-01-01').erro", True, 'férias limite que não bate com a entrada é avisada'],
    ["""(()=>{const r=O.impfLinhas([['NOME ','FUNÇÃO',null,'ENTRADA','FÉRIAS LIMITE','OBRA',null],['FULANA ','AJUDANTE',null,46238,46936,'ESCRITÓRIO','CARTEIRA ASSINADA'],[null,null,null,null,null,null,null]]);
      return [r.colunas.join(','),r.linhas.length,r.linhas[0].nome,r.linhas[0].admissao,r.linhas[0].contrato]})()""",
     ['nome,funcao,admissao,feriasLimite,obra,contrato', 1, 'FULANA', '2026-08-04', 'CARTEIRA ASSINADA'], 'planilha de funcionários: títulos, coluna sem título de contrato, linha vazia e espaços'],
    # leitura do DANFE (PDF) no navegador, sem inteligência artificial
    ["(r => [r.fornecedor, r.cnpj, r.nf, r.serie, r.modelo, r.uf, r.data, r.dtEnt, r.ie, r.vNF, r.vFrete])(O.lerDanfeTexto(window.__DANFE))",
     ['LOJA MODELO MATERIAIS LTDA', '11222333000181', '77701', '1', '55', 'ES', '2026-12-08', '2026-12-09', '082123456', 5069.5, 69.5], 'DANFE: emitente, CNPJ, número, série, datas e totais'],
    ["O.lerDanfeTexto(window.__DANFE).itens.map(i => [i.codigo, i.descricao, i.ncm, i.cst, i.orig, i.cfop, i.unid, i.qtd, i.vUnit, i.total])",
     [['CIM', 'CIMENTO CP-II 50KG', '25232910', '00', '0', '5102', 'SC', 100, 38, 3800], ['AR', 'AREIA MEDIA M3', '25059000', '00', '0', '5102', 'M3', 10, 120, 1200]], 'DANFE: itens com código, NCM, CST, CFOP, quantidade e valores'],
    ["O.lerDanfeTexto(window.__DANFE).dups", [{'venc': '2026-12-28', 'valor': 2534.75}, {'venc': '2027-01-27', 'valor': 2534.75}], 'DANFE: parcelas da fatura'],
    ["O.lerDanfeTexto('DADOS DO PRODUTO CÓDIGO DESCRIÇÃO NCM CST CFOP UN QTD V.UNIT V.TOTAL\\n001 VERGALHAO CA-50 10MM 72142000 0102 5102 BR 30,000 42,50 1.275,00 0,00 0,00\\n0102 TUBO PVC 100MM 39172300 0102 5405 PC 4,000 25,00 100,00').itens.map(i => [i.codigo, i.descricao, i.cst, i.cfop, i.total])",
     [['001', 'VERGALHAO CA-50 10MM', '102', '5102', 1275], ['0102', 'TUBO PVC 100MM', '102', '5405', 100]], 'texto de foto (sem colunas): código numérico, descrição e CSOSN'],
    ["(r => [r.itens.length, r.vNF, r.fornecedor, r.ie, r.nf, r.dups.length])(O.lerDanfeTexto(window.__DANFE2))", [5, 870, 'DISTRIBUIDORA EXEMPLO DE MATERIAL ELETRICO S.A.', '081234567', '12345', 2],
     'DANFE de 2 páginas: lê os itens das duas páginas e confere o total com os itens'],
    ["O.lerDanfeTexto(window.__DANFE2).itens.map(i => [i.codigo, i.descricao, i.qtd, i.vUnit, i.total, i.desc])",
     [['11111', 'CABO EXEMPLO 2,5MM AZ FLEX', 100, 2.5, 250, 0], ['22222', 'CABO EXEMPLO 10MM PT FLEX', 10, 20, 200, 0], ['33333', 'DISJUNTOR EXEMPLO 3P 100A', 2, 150, 300, 30],
      ['44444', 'CAIXA EXEMPLO DE MEDICAO TRIFASICA C/VISOR DE VIDRO', 1, 100, 100, 0], ['55555', 'CURVA EXEMPLO 90G 3"', 4, 12.5, 50, 0]],
     'DANFE: coluna desconto, lote e descrição em duas linhas'],
    ["(r => [r.vNF, r.ie, r.dups, r.itens.map(i => [i.codigo, i.descricao, i.ncm, i.cst, i.cfop, i.unid, i.qtd, i.vUnit, i.total])])(O.lerDanfeTexto(window.__DANFE3))",
     [3319.5, '082765432', [{'venc': '2026-12-04', 'valor': 3319.5}], [['010001', 'OLEO DIESEL EXEMPLO S10', '27101921', '61', '5656', 'L', 500, 6.419, 3209.5], ['010002', 'ARLA EXEMPLO 20L', '31021010', '60', '5405', 'UN', 5, 22, 110]]],
     'DANFE com campos rotulados (NCM:, CST:, CFOP:) e vários itens'],
    ["(r => [r.vNF, r.vNFLido])(O.lerDanfeTexto('Total da nota: 9.999,00\\nDADOS DO PRODUTO\\n1\\tPRODUTO EXEMPLO\\t12345678\\t000\\t5102\\tUN\\t1,000\\t10,00\\t10,00'))", [0, 9999],
     'total que não fecha com os itens não trava o salvar'],
    ["(O.notaForm({ ...O.lerDanfeTexto(window.__DANFE2), origem: 'pdf' }, null), [document.querySelectorAll('#frm [data-it]').length, document.querySelector('#nfTT').textContent.replace(/\\s/g, ' '), document.querySelector('#nfConf').textContent.includes('não bate')])",
     [5, 'R$ 870,00', False], 'nota lida do PDF de 2 páginas abre com os 5 itens e o total fechado'],
    ["[O.chaveDeTexto('https://app.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx?p=32261211222333000181550010000777011000000011|2|1|1|ABC'), O.chaveDeTexto('3226 1211 2223 3300 0181 5500 1000 0777 0110 0000 0012'), O.chaveDeTexto('sem chave 0,00 1.234,56')]",
     ['32261211222333000181550010000777011000000011', '', ''], 'chave de acesso no QR Code, com dígito errado e ausente'],
    ["[O.cstDanfe('000'), O.cstDanfe('0102'), O.cstDanfe('102'), O.cstDanfe('060'), O.cstDanfe('500')]",
     [{'orig': '0', 'cst': '00'}, {'orig': '0', 'cst': '102'}, {'orig': '0', 'cst': '102'}, {'orig': '0', 'cst': '60'}, {'orig': '0', 'cst': '500'}], 'CST do DANFE: origem + CST ou CSOSN do Simples'],
    # chave PIX
    ["[O.chavesPix('012.345.678-90'),O.chavesPix('1234567890'),O.chavesPix('01.234.567/0001-95'),O.chavesPix('1234567000195')]", [['01234567890'], ['01234567890'], ['01234567000195'], ['01234567000195']], 'chave PIX: CPF e CNPJ com ou sem pontos e sem o zero da frente'],
    ["[O.chavesPix('027 99999-0001'),O.chavesPix('+55 27 99999-0001'),O.chavesPix('Fulano@Exemplo.com FULANO DE TAL'),O.chavesPix('pix 01234567000195')]", [['27999990001'], ['27999990001'], ['fulano@exemplo.com'], ['01234567000195']], 'chave PIX: telefone com 0 ou 55 na frente, e-mail no meio do texto'],
    ["[O.chavesPix('PAGAR DE MANHÃ'),O.chavesPix('*'),O.chavesPix('-'),O.chavesPix('36490000190001140830900003150497300000000009990')]", [[], [], [], []], 'anotação, traço e linha digitável de boleto não são chave PIX'],
    # arquivo do SPED: cada registro com o número certo de campos e as contas fechando
    ["""(()=>{const G=[{h:{fornecedor:'CASA X',cnpj:'11444777000161',ie:'1',uf:'ES',modelo:'55',serie:'1',nf:'1234',chave:'32261211444777000161550010000012341000012347',data:'2026-12-01',dtEnt:'2026-12-02',indFrt:'9',indPgto:'1'},
      it:[{descricao:'Cimento',codigo:'C1',ncm:'25232910',unid:'SC',qtd:40,vUnit:38.9,total:1556,cst:'102',orig:'0',cfop:'1556',frete:21.91},
          {descricao:'Vergalhão',codigo:'V1',ncm:'72142000',unid:'BR',qtd:30,vUnit:42.5,total:1275,cst:'00',orig:'0',cfop:'1556',bcIcms:1275,aliqIcms:12,icms:153,ipi:12.75,frete:17.95}]}];
      return window.__checaSped(O.geraSped('2026-12',G))})()""", [], 'arquivo do SPED: campos de cada registro, blocos, contagens e totais da nota conferem'],
    # arquivos .zip e .xlsx gerados sem biblioteca (exportação para o contador)
    ["O.crc32(new TextEncoder().encode('123456789'))", 3421780262, 'CRC-32 padrão do ZIP'],
    ["O.xlsxSerial('2026-12-10')", 46366, 'data vira número de série do Excel'],
    ["O.xlsxSerial('10/12/2026')", None, 'texto que não é data não vira número'],
    ["O.nomeArqSeguro('Nota/fiscal: \"x\" é ok?')", 'Nota fiscal x é ok', 'nome de arquivo só com caracteres seguros'],
]


CHECA_SPED = (AQUI / 'checa_sped.js').read_text()


async def confere_arquivos(pg):
    """Gera um .xlsx e um .zip no navegador e lê com o Python, como o Excel e o Windows leriam."""
    import base64, io, zipfile, xml.dom.minidom
    b64 = await pg.evaluate("""async () => {
      const O = window.__OG;
      const x = O.xlsxPlanilha([{ nome: 'Pagamentos', colunas: [{t:'Data',tipo:'data',w:12},{t:'Descrição',tipo:'texto',w:30},{t:'Valor',tipo:'moeda',w:14}],
        linhas: [['2026-11-05', '=1+1 <b>&"', 1234.5], ['2026-11-30', 'Ação\\u0007 ç\\uFFFF', 0.1]] }, { nome: 'Resumo', colunas: [{t:'Item',tipo:'texto'}], linhas: [] }]);
      const z = O.zipArquivos([{ nome: 'Pasta/ação.txt', dados: 'olá' }, { nome: 'b.bin', dados: new Uint8Array([0, 255, 7]) }]);
      const enc = async bl => { const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); };
      return [await enc(x), await enc(z)];
    }""")
    falhas = 0

    def confere(c, nome):
        nonlocal falhas
        falhas += not c
        print('  ok  ' if c else '  FALHOU', nome)

    xb, zb = (base64.b64decode(x) for x in b64)
    zx = zipfile.ZipFile(io.BytesIO(xb))
    confere(zx.testzip() is None, 'xlsx: pacote ZIP íntegro (CRC confere)')
    nomes = set(zx.namelist())
    confere({'[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml'} <= nomes, 'xlsx: partes obrigatórias presentes')
    ok_xml = True
    for n in nomes:
        try:
            xml.dom.minidom.parseString(zx.read(n))
        except Exception:
            ok_xml = False
    confere(ok_xml, 'xlsx: todo XML é válido')
    s1 = zx.read('xl/worksheets/sheet1.xml').decode()
    confere('<f>' not in s1 and '=1+1 &lt;b&gt;&amp;&quot;' in s1, 'xlsx: texto com = e < vira texto, nunca fórmula nem HTML')
    confere('Ação ç<' in s1, 'xlsx: caracteres de controle que o Excel recusa são tirados')
    confere('state="frozen"' in s1 and '<v>46331</v>' in s1, 'xlsx: primeira linha fixa e data como data')
    try:
        import openpyxl
    except ImportError:
        openpyxl = None
    if openpyxl:
        wb = openpyxl.load_workbook(io.BytesIO(xb))
        ws = wb['Pagamentos']
        confere(wb.sheetnames == ['Pagamentos', 'Resumo'], 'xlsx: abas na ordem (lido pelo openpyxl)')
        confere(ws['A2'].value.date().isoformat() == '2026-11-05' and ws['C2'].value == 1234.5 and ws['A1'].font.b, 'xlsx: data, valor e título em negrito (openpyxl)')
        confere(ws.freeze_panes == 'A2' and ws['C2'].number_format == '#,##0.00', 'xlsx: linha fixa e formato de moeda (openpyxl)')
    zz = zipfile.ZipFile(io.BytesIO(zb))
    confere(zz.testzip() is None and zz.read('Pasta/ação.txt').decode() == 'olá' and zz.read('b.bin') == bytes([0, 255, 7]), 'zip: nomes com acento e conteúdo binário intactos')
    return falhas


async def main():
    saida = pathlib.Path(tempfile.mkdtemp()) / 'teste.html'
    subprocess.run(['node', str(RAIZ / 'build.mjs'), str(saida), '--teste'], check=True, capture_output=True)
    falhas = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        ctx = await b.new_context(timezone_id='America/Sao_Paulo')
        await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.clock.set_fixed_time('2026-12-09T15:00:00-03:00')
        await pg.goto((AQUI / 'blank.html').as_uri())
        await pg.evaluate((AQUI / 'seed.js').read_text())
        await ctx.add_init_script(path=str(AQUI / 'mock.js'))
        for _ in range(3):
            await pg.goto(saida.as_uri() + '?u=u_owner')
            try:
                await pg.wait_for_selector('#lgU', timeout=15000)
                break
            except Exception:
                pass
        await pg.evaluate(CHECA_SPED)
        await pg.evaluate('t => { window.__DANFE = t }', (AQUI / 'danfe-exemplo.txt').read_text())
        await pg.evaluate('t => { window.__DANFE2 = t }', (AQUI / 'danfe-duas-paginas.txt').read_text())
        await pg.evaluate('t => { window.__DANFE3 = t }', (AQUI / 'danfe-rotulado.txt').read_text())
        for expr, esperado, nome in CASOS:
            try:
                obtido = await pg.evaluate(f'(()=>{{const O=window.__OG;return {expr}}})()')
            except Exception as e:
                obtido = 'ERRO: ' + str(e).splitlines()[0]
            ok = obtido == esperado
            falhas += not ok
            print('  ok  ' if ok else '  FALHOU', nome, '' if ok else f'→ esperado {json.dumps(esperado, ensure_ascii=False)}, veio {json.dumps(obtido, ensure_ascii=False)}')
        falhas += await confere_arquivos(pg)
        if erros:
            falhas += 1
            print('  FALHOU erros de JavaScript', erros[:3])
        await b.close()
    print(f'\n{len(CASOS) - falhas if falhas <= len(CASOS) else 0} de {len(CASOS)} contas certas')
    sys.exit(1 if falhas else 0)


asyncio.run(main())
