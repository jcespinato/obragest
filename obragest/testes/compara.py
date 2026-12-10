"""Compara duas fotografias de telas (saída de equivalencia.py). Sai com erro se alguma tela mudou."""
import json,sys,difflib
a=json.load(open(sys.argv[1]));b=json.load(open(sys.argv[2]));n=0
for u in a:
    if u=='_errs':continue
    for k in sorted(set(a[u])|set(b.get(u,{}))):
        x=a[u].get(k);y=b.get(u,{}).get(k)
        if x!=y:
            n+=1
            if n<=8:
                print('DIFERENÇA',u,k)
                xs=str(x).replace('><','>\n<').split('\n');ys=str(y).replace('><','>\n<').split('\n')
                for l in list(difflib.unified_diff(xs,ys,lineterm='',n=0))[2:10]:print('   ',l[:220])
print('telas diferentes:',n,'| erros JS antes/depois:',len(a['_errs']),len(b.get('_errs',[])))
sys.exit(1 if n or b.get('_errs') else 0)
