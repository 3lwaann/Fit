import json,re,sys,time,numpy as np,jax,jax.numpy as jnp,optax
from collections import Counter
from wordfreq import zipf_frequency
DIM=int(sys.argv[1]);VOC=int(sys.argv[2]);STEPS=int(sys.argv[3]);OUT=sys.argv[4]
rng=np.random.default_rng(0)
d=json.load(open("train.json"));T=json.load(open("texts.json"));TX=np.load("teach.npy").astype(np.float32);tid={t:i for i,t in enumerate(T)}
r=np.load("raw.npz");RX=r["X"];RW=json.load(open("words.json"));rix={w:i for i,w in enumerate(RW)}
lib=set(json.load(open("libwords.json")))
tok=lambda t:re.findall(r"[a-z][a-z0-9+#]*",t.lower())
C=Counter(w for t in T for w in tok(t))
BAD=set(open('blocklist.txt').read().split())  # rude words and first names, one per line; not kept in the repo
cand=set(C)|lib|set(RW[:40000]); libtok={x for w in lib for x in tok(w)}
def pri(w): return (100 if w in libtok else 0)+np.log1p(C[w])*1.0+max(0,zipf_frequency(w,"en")-2.6)*1.6
cand={x for w in cand for x in tok(w) if len(x)>1 or x in("c","r")}
V=sorted((w for w in cand if C[w]>1 or w in libtok or (w in rix and zipf_frequency(w,'en')>=3.6 and w not in BAD)),key=lambda w:-pri(w))[:VOC];vi={w:i+1 for i,w in enumerate(V)}
print("vocab",len(V),V[-10:],"no init",sum(w not in rix for w in V))
X0=np.zeros((len(V)+1,300),np.float32)
for w,i in vi.items():
    if w in rix: X0[i]=RX[rix[w]]
nz=np.linalg.norm(X0,axis=1)>0
X0[nz]/=np.linalg.norm(X0[nz],axis=1,keepdims=True);X0[nz]-=X0[nz].mean(0)
z=np.array([0]+[max(zipf_frequency(w,"en"),1.5) for w in V]);w0=1/(1+np.exp((z-4.9)*1.3))+.12
U,S,Vt=np.linalg.svd(X0[nz],full_matrices=False);P0=Vt[:DIM].T*4
L=22
def enc(t):
    a=[vi[w] for w in tok(t) if w in vi][:L];return a+[0]*(L-len(a))
IDS=np.array([enc(t) for t in T],np.int32);ok=(IDS>0).any(1)
hold=set(range(0,len(d["concepts"]),20))
A=[];B=[]
for k,c in enumerate(d["concepts"]):
    l=[tid[t] for t in c["labels"] if ok[tid[t]]];b=[tid[t] for t in c["bul"]+c["desc"] if ok[tid[t]]]
    A.append((l,b))
tr=[k for k in range(len(A)) if k not in hold and A[k][0] and len(A[k][0]+A[k][1])>1];ho=[k for k in hold if A[k][0] and A[k][1]]
occ=[tid[t] for t in d["occ"] if ok[tid[t]]]
libk=[k for k in tr if d["concepts"][k]["id"].startswith("lib:")]
p=dict(W=jnp.array(P0),D=jnp.zeros((len(V)+1,DIM)),s=jnp.array(np.log(w0),jnp.float32))
XJ=jnp.array(X0)
def table(p): return ((XJ@p["W"]+p["D"])*jnp.exp(p["s"])[:,None]).at[0].set(0)
def vec(E,ids):
    v=E[ids].sum(1);return v/jnp.sqrt((v*v).sum(1,keepdims=True)+1e-6)
def loss(p,a,b,ta,tb,o,to):
    E=table(p);x=vec(E,jnp.concatenate([a,b,o]));t=jnp.concatenate([ta,tb,to]);n=a.shape[0]
    s=x@x.T;q=t@t.T;m=1-jnp.eye(s.shape[0])
    mse=(((s-q)**2)*m*(1+4*jnp.clip(q,0,1))).sum()/m.sum()
    lp=jax.nn.log_softmax(jnp.where(m>0,s/.05,-1e9),1);tp=jax.nn.softmax(jnp.where(m>0,q/.05,-1e9),1)
    kl=-(tp*jnp.where(m>0,lp,0)).sum(1).mean()
    # same skill in other words should sit together, softly, so near twins aren't pushed apart
    sab=s[:n,n:2*n]/.06;qab=q[:n,n:2*n];lab=.6*jnp.eye(n)+.4*jax.nn.softmax(qab/.05,1)
    con=-(lab*jax.nn.log_softmax(sab,1)).sum(1).mean()-(lab*jax.nn.log_softmax(sab.T,1)).sum(1).mean()
    return 6*mse+.35*kl+.25*con+2e-3*(p["D"]**2).sum(1).mean()*10+1e-3*((p["s"]-jnp.log(w0j))**2).mean()
w0j=jnp.array(w0,jnp.float32)
opt=optax.adam(optax.cosine_decay_schedule(4e-3,STEPS));st=opt.init(p)
@jax.jit
def step(p,st,*z):
    l,g=jax.value_and_grad(loss)(p,*z);u,st=opt.update(g,st,p);return optax.apply_updates(p,u),st,l
DROP=.12
def batch(n=384,m=128):
    ks=rng.choice(tr,n-24,replace=False).tolist()+rng.choice(libk,24,replace=False).tolist();a=[];b=[]
    for k in ks:
        l,bb=A[k];i=l[rng.integers(len(l))];pool=(bb if bb and rng.random()<.6 else l);j=pool[rng.integers(len(pool))]
        if i==j: j=(l+bb)[rng.integers(len(l+bb))]
        a.append(i);b.append(j)
    o=rng.choice(occ,m).tolist()
    def dr(x): x=IDS[x].copy();x[rng.random(x.shape)<DROP*.5]=0;return x
    return dr(a),dr(b),TX[a],TX[b],dr(o),TX[o]
exec(open("evals.py").read())
t0=time.time()
for i in range(STEPS):
    p,st,l=step(p,st,*batch())
    if i%500==0 or i==STEPS-1: print(i,float(l),round(time.time()-t0),report(np.array(table(p)),vi,ho,A,IDS),flush=True)
E=np.array(table(p));np.savez(OUT,E=E);json.dump(V,open(OUT+".words.json","w"))
