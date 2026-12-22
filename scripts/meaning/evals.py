BEN=json.load(open("pairs-tuning.json"))
def pool(E,vi,t):
    v=sum((E[vi[w]] for w in re.findall(r"[a-z][a-z0-9+#]*",t.lower()) if w in vi),np.zeros(E.shape[1]));return v/(np.linalg.norm(v)+1e-9)
def bench(E,vi,B=BEN):
    a=m=n=0;pos=[];neg=[]
    for g in B:
        b=np.array([pool(E,vi,x) for x in g["bullets"]])
        for r,t in g["reqs"]:
            s=b@pool(E,vi,r)
            if t<0: neg.append(s.max());continue
            k=list(np.argsort(-s)).index(t);a+=k==0;m+=1/(k+1);n+=1;pos.append(s[t])
    return f"bench acc {a/n:.3f} mrr {m/n:.3f} auc {np.mean([p>q for p in pos for q in neg]):.3f}"
def report(E,vi,ho,A,IDS):
    q=[A[k][1][0] for k in ho];l=[A[k][0][0] for k in ho]
    f=lambda ix:(lambda v:v/(np.linalg.norm(v,axis=1,keepdims=True)+1e-9))(E[IDS[ix]].sum(1))
    s=f(q)@f(l).T;r=(s>=np.diag(s)[:,None]).sum(1)
    return bench(E,vi)+f" | held-out bullet to skill top1 {np.mean(r==1):.3f} of {len(ho)}"
