import json,numpy as np;from teach import embed
d=json.load(open("train.json"));T=[t for c in d["concepts"] for t in c["labels"]+c["desc"]+c["bul"]]+d["occ"]
T=list(dict.fromkeys(T));X=embed(T,512);np.save("teach.npy",X.astype(np.float16));json.dump(T,open("texts.json","w"));print(len(T))
