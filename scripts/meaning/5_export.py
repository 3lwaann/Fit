import json,re,struct,numpy as np
E=np.load("final.npz")["E"];V=json.load(open("final.words.json"));vi={w:i+1 for i,w in enumerate(V)}
order=sorted(range(len(V)),key=lambda i:V[i]);W=[V[i] for i in order];X=E[[i+1 for i in order]]
peak=np.abs(X).max(1);keep=[i for i in range(len(W)) if peak[i]>1e-3];W=[W[i] for i in keep];X=X[keep];peak=peak[keep]
# scale per word on a log-like curve so quiet words stay accurate
top=float(peak.max());sc=np.clip(np.round(np.sqrt(peak/top)*255),1,255).astype(np.uint8);S=(sc/255.)**2*top
q=np.clip(np.round(X/S[:,None]*7),-7,7).astype(int)+8
flat=q.reshape(-1);nib=(flat[0::2]<<4|flat[1::2]).astype(np.uint8)
words="\n".join(W).encode();words+=b" "*((-len(words))%4)
open("../../public/meaning-v1.bin","wb").write(b"JTM1"+struct.pack("<III f",len(W),96,len(words),top)+words+sc.tobytes()+nib.tobytes())
print(len(W),"words",16+4+len(words)+len(sc)+len(nib),"bytes")
Q=np.zeros((len(W)+1,96));Q[1:]=(q-8)/7*S[:,None];np.savez("shipped.npz",E=Q);json.dump(W,open("shipped.words.json","w"))
