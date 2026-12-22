import json,re,numpy as np
exec(open("evals.py").read());from teach import embed
E=np.load("shipped.npz")["E"];V=json.load(open("shipped.words.json"));vi={w:i+1 for i,w in enumerate(V)}
def st(w): return re.sub(r"(ations?|ments?|ings?|ers?|ed|es|s|e|ly|y)$","",w)[:7]
STOP=set("a an the of to in on for with and or by at from as is are be was were every each".split())
tk=lambda t:[w for w in re.findall(r"[a-z][a-z0-9+#]*",t.lower()) if w not in STOP]
def al(r,b):
    R=[w for w in tk(r) if w in vi];B=[w for w in tk(b) if w in vi];num=den=0
    for w in R:
        x=E[vi[w]];nx=np.linalg.norm(x);s=max([x@E[vi[y]]/(nx*np.linalg.norm(E[vi[y]])+1e-9) for y in B] or [0]);num+=nx*max(0,s);den+=nx
    return num/(den+1e-9)
cache={}
def te(t):
    if t not in cache: cache[t]=embed([t])[0]
    return cache[t]
def ev(f,B):
    a=m=c=0;pos=[];neg=[]
    for g in B:
        for r,t in g["reqs"]:
            s=np.array([f(r,b) for b in g["bullets"]])
            if t<0: neg.append(s.max());continue
            k=int((s>s[t]).sum()+((s==s[t]).sum()-1)/2+.5);a+=k==0;m+=1/(k+1);c+=1;pos.append(s[t])
    return f"right line first {a/c:.0%}  mrr {m/c:.3f}  tells-no-match-apart {np.mean([p>q for p in pos for q in neg]):.2f}  n={c}"
for n in("pairs-tuning.json","pairs-unseen.json"):
    B=json.load(open(n));print(n);print("  shared words  ",ev(lambda r,b:len(set(map(st,tk(r)))&set(map(st,tk(b)))),B))
    print("  big model     ",ev(lambda r,b:te(r)@te(b),B));print("  ours          ",ev(lambda r,b:pool(E,vi,r)@pool(E,vi,b),B));print("  ours + words  ",ev(lambda r,b:pool(E,vi,r)@pool(E,vi,b)+al(r,b),B))
