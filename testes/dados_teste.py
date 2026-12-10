"""Gera testes/seed.js com dados INVENTADOS para os testes (nenhum dado real da empresa).
Logins de teste (senha Teste2026x): dir (Direção), fin (RH + Financeiro), comp (Almoxarifado + Compras),
eng (Engenheiro, escritório), mes (Mestre, só Escola Vila Nova), novo (Compras, precisa trocar a senha).
Uso: python testes/dados_teste.py"""
import json,hashlib,pathlib
AQUI=pathlib.Path(__file__).resolve().parent
def h(p,salt): return hashlib.pbkdf2_hmac('sha256',p.encode(),salt.encode(),150000).hex()
def conta(login,nome,perfis,obras=[],todas=False,trocar=False):
    salt='sal'+login; return {"id":login,"nome":nome,"perfis":perfis,"obras":obras,"ativo":True,"salt":salt,"hash":h('Teste2026x',salt),"iter":150000,"trocar":trocar,"senhaVer":1,"todasObras":todas}
O1,O2,O3='obA','obB','obC'
db={}
db['obras']={O1:{'id':O1,'nome':'Escola Vila Nova','cc':'Escola Vila Nova','orgao':'Prefeitura de Exemplo','status':'Em andamento','valor':1200000,'inicio':'2026-03-01','fim':'2027-03-01'},
 O2:{'id':O2,'nome':'Ponte Rio Claro','cc':'Ponte Rio Claro','orgao':'DER Exemplo','status':'Em andamento','valor':800000,'inicio':'2026-01-10','fim':'2026-12-30'},
 O3:{'id':O3,'nome':'Posto de Saúde Centro','cc':'Posto de Saúde Centro','orgao':'Município Teste','status':'Encerrada','valor':300000,'inicio':'2025-01-10','fim':'2025-12-30'}}
db['config']={'geral':{'id':'geral','ccCorp':['Escritório','Sem centro de custo'],'fontes':['Banco A','Banco B'],'mapaCC':{'escola vila nova':O1,'ponte rio claro':O2},'ultimoBackup':{'em':'2026-12-08T10:00:00.000Z','por':'c_dir'},'empresa':'CONSTRUTORA EXEMPLO LTDA','fantasia':'Construtora Exemplo','cnpj':'99888777000100','ie':'081234567','uf':'ES','codMun':'3205309','cep':'29000000','endereco':'Rua Exemplo','numero':'100','bairro':'Centro','fone':'2733334444','email':'contato@exemplo.com','contNome':'Contador Exemplo','contCpf':'52998224725','contCrc':'ES-012345/O-1','contCodMun':'3205309'}}
db['contas']={c['id']:c for c in [conta('dir','Diretora Teste',['diretoria']),conta('fin','Financeiro Teste',['rh','financeiro']),conta('comp','Comprador Teste',['almoxarife','comprador']),conta('eng','Engenheiro Teste',['engenheiro'],todas=True),conta('mes','Mestre Teste',['mestre'],[O1]),conta('novo','Pessoa Nova',['comprador'],trocar=True)]}
L={}
def lc(i,desc,forn,v,venc,obra=O1,pago=0,**k):
    L[i]=dict(id=i,tipo='pagar',descricao=desc,fornecedor=forn,valor=v,valorPago=pago,venc=venc,obraId=obra,cc=db['obras'][obra]['cc'] if obra else 'Escritório',origem='manual',criadoPor='c_fin',criado='2026-12-01T10:00:00.000Z',**k)
lc('l1','SALÁRIO','FULANO DE TAL',3200,'2026-12-04')
lc('l2','SALÁRIO','BELTRANO SILVA',2800,'2026-11-05')
lc('l3','RESTAURANTE','RESTAURANTE BOM PRATO',7500,'2026-12-07',aprovadoPor='',liberado=False)
lc('l4','CIMENTO CP-II','DEPÓSITO MODELO',4200,'2026-12-15',obra=O2)
lc('l5','COMBUSTÍVEL','POSTO MODELO',1500,'2026-11-28',obra=O2)
lc('l6','ALUGUEL','IMOBILIÁRIA TESTE',2000,'2027-01-03',obra='')
lc('l7','MATERIAL ELÉTRICO','ELÉTRICA EXEMPLO',900,'2026-11-20',pago=900,dataPag='2026-11-20',pagamentos=[{'data':'2026-11-20','principal':900,'valorFinal':900,'forma':'PIX','por':'c_fin'}])
# pagamentos da mesma pessoa com nomes diferentes na planilha e a mesma chave PIX (CPF inventado, às vezes sem o zero da frente)
lc('lp1','VALE TRANSPORTE','FULANO',200,'2026-11-28',pago=200,dataPag='2026-11-28',dadosBanc='01234567890')
lc('lp2','SALÁRIO','Fulano Tal',3100,'2026-11-05',pago=3100,dataPag='2026-11-05',dadosBanc='012.345.678-90')
lc('lp3','AJUDA DE CUSTO','F. T.',150,'2026-11-20',pago=150,dataPag='2026-11-20',dadosBanc='1234567890')
lc('l8','NF 1001 — MATERIAIS EXEMPLO','MATERIAIS EXEMPLO LTDA',6000,'2026-12-20',obra=O1,notaId='n1',autFin='ok')
L['r1']={'id':'r1','tipo':'receber','descricao':'Medição 1 — Escola Vila Nova','fornecedor':'Prefeitura de Exemplo','valor':150000,'valorPago':0,'venc':'2026-12-28','obraId':O1,'cc':'Escola Vila Nova'}
db['lancamentos']=L
db['histpag']={'2026-10':{'id':'2026-10','rows':[['hx1','2026-10-10','DEPÓSITO MODELO','AREIA MÉDIA','Escola Vila Nova',1800,'PIX','Banco A','',"10 - OUTUBRO 2026"],['hx2','2026-10-10','FULANO DE TAL','SALÁRIO','Escola Vila Nova',3100,'PIX','Banco A','',"10 - OUTUBRO 2026"],['hx3','2026-10-15','RESTAURANTE BOM PRATO','RESTAURANTE','Ponte Rio Claro',650,'PIX','Banco B','',"10 - OUTUBRO 2026"]]}}
db['pagdocs']={'hp-hx1':{'id':'hp-hx1','lancId':'h-2026-10-0','hh':'hx1','descricao':'AREIA MÉDIA','docs':[{'tipo':'Nota fiscal','id':'b1','nome':'nf.pdf','data':'2026-10-11'}],'nf':'555'}}
db['notas']={'n1':{'id':'n1','obraId':O1,'fornecedor':'MATERIAIS EXEMPLO LTDA','cnpj':'11.222.333/0001-81','nf':'1001','data':'2026-12-02','total':6000,'itens':[{'descricao':'VERGALHÃO 10MM','qtd':100,'unid':'BR','vUnit':60,'total':6000}],'arquivo':{'id':'b2','nome':'nf1001.pdf'}}}
db['fornecedores']={'f1':{'id':'f1','nome':'MATERIAIS EXEMPLO LTDA','cnpj':'11.222.333/0001-81','status':'Ativo','segmentos':['Aço e ferragens'],'formas':['PIX'],'fatura':'Sim','cidade':'Vitória','uf':'ES','banco':'PIX 11222333000181'},'f2':{'id':'f2','nome':'DEPÓSITO MODELO','cnpj':'','status':'Ativo','segmentos':['Cimento, areia e agregados'],'formas':['Boleto']}}
db['funcionarios']={'p1':{'id':'p1','nome':'FULANO DE TAL','cpf':'123.456.789-09','funcao':'Pedreiro','status':'Ativo','obraId':O1,'salario':3200,'admissao':'2025-02-01'},'p2':{'id':'p2','nome':'BELTRANO SILVA','cpf':'','funcao':'Servente','status':'Ativo','obraId':O2,'salario':2800,'admissao':'2026-11-20'}}
db['pedidos']={'pd1':{'id':'pd1','item':'Cimento CP-II 50kg','qtd':50,'unid':'sc','obraId':O1,'status':'Solicitado','dataNec':'2026-12-12','criadoPor':'c_mes'},
 'pd2':{'id':'pd2','item':'Cimento CP-III 50kg','qtd':80,'unid':'sc','obraId':O2,'status':'Em cotação','dataNec':'2026-12-05','criadoPor':'c_eng'},
 'pd3':{'id':'pd3','item':'Areia média lavada','qtd':12,'unid':'m³','obraId':O1,'status':'Aprovado','dataNec':'2026-12-11','criadoPor':'c_mes','total':2160},
 'pd4':{'id':'pd4','item':'Areia grossa','qtd':8,'unid':'m³','obraId':O2,'status':'Solicitado','dataNec':'2026-12-20','criadoPor':'c_eng'},
 'pd5':{'id':'pd5','item':'Bloco cerâmico 9x19x29','qtd':3000,'unid':'un','obraId':O1,'status':'Em transporte','dataNec':'2026-12-06','criadoPor':'c_mes','total':4500,'fornecedor':'CERÂMICA MODELO'},
 'pd6':{'id':'pd6','item':'Vergalhão CA-50 10mm','qtd':300,'unid':'barra','obraId':O2,'status':'Em cotação','dataNec':'2026-12-15','criadoPor':'c_eng','escolhida':0,'total':9600,'cotacoes':[{'forn':'MATERIAIS EXEMPLO LTDA','valor':9600,'prazo':5}]},
 'pd7':{'id':'pd7','item':'Tinta acrílica branca 18L','qtd':10,'unid':'lata','obraId':O1,'status':'Entregue na obra','dataNec':'2026-11-30','criadoPor':'c_mes','total':3500}}
db['notas']['n2']={'id':'n2','obraId':'','fornecedor':'LOJA DE FERRAGENS TESTE','nf':'2002','data':'2026-12-07','total':830,'status':'A classificar','itens':[{'descricao':'PREGO 18X27','qtd':10,'unid':'KG','vUnit':18,'total':180},{'descricao':'ARAME RECOZIDO','qtd':10,'unid':'KG','vUnit':65,'total':650}]}
L['l9']=dict(id='l9',tipo='pagar',descricao='NF 2003 — FERRAGENS A PRAZO',fornecedor='LOJA DE FERRAGENS TESTE',valor=1250,valorPago=0,venc='2026-12-28',obraId=O2,cc='Ponte Rio Claro',origem='nota',criadoPor='c_comp',criado='2026-12-08T10:00:00.000Z',autFin='pendente',notaId='n3')
db['pedferr']={'pf1':{'id':'pf1','item':'Betoneira','qtd':1,'obraId':O1,'status':'Enviado','data':'2026-12-08'}}
db['ativos']={'a1':{'id':'a1','codigo':'PAT-0001','nome':'Betoneira 400 L','categoria':'Máquina','local':'deposito','status':'Disponível'}}
db['documentos']={'d1':{'id':'d1','nome':'Edital 01/2026','categoria':'Edital e anexos','obraId':O1,'link':'https://exemplo.com/edital'}}
db['diario']={'r1':{'id':'r1','obraId':O1,'data':'2026-12-08','clima':'Ensolarado','efetivo':5,'atividades':'Concretagem da laje','equipeNomes':['FULANO DE TAL']}}
db['chamados']={'c1':{'id':'c1','protocolo':'AJ-20261208-001','assunto':'Dúvida no anexo','status':'Aberto','modulo':'Financeiro','data':'2026-12-08','uid':'c_fin','descricao':'x'}}
db['auditoria']={'au1':{'id':'au1','ts':'2026-12-08T10:00:00.000Z','uid':'c_dir','perfil':'diretoria','acao':'Criou','col':'obras','ref':'Escola Vila Nova'}}
(AQUI/'seed.js').write_text("localStorage.setItem('mockdb',"+json.dumps(json.dumps(db))+");")
print('testes/seed.js gerado')
