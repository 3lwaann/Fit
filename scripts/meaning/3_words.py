import spacy,numpy as np,json,re
from wordfreq import top_n_list, zipf_frequency
from spacy.vocab import Vocab
nlp=spacy.load("en_core_web_lg",disable=["tagger","parser","ner","lemmatizer","attribute_ruler","tok2vec"])
v=nlp.vocab
words=[w for w in top_n_list("en",60000) if re.fullmatch(r"[a-z][a-z0-9+#.&-]*",w)]
lib=set(json.load(open("libwords.json")))
allw=list(dict.fromkeys(list(lib)+words))
W=[];X=[]
for w in allw:
    vec=None
    for f in (w,w.capitalize(),w.upper()):
        if v.has_vector(f): vec=v.get_vector(f); break
    if vec is None or not np.any(vec): continue
    W.append(w); X.append(vec)
X=np.array(X,dtype=np.float32); f=np.array([max(zipf_frequency(w,"en"),0.5) for w in W])
np.savez("raw.npz",X=X,f=f); json.dump(W,open("words.json","w"))
print(len(W),X.shape,"lib missing",[w for w in lib if w not in set(W)][:60],len([w for w in lib if w not in set(W)]))
