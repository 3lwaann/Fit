import numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
tk=Tokenizer.from_file("minilm/onnx/tokenizer.json"); tk.enable_truncation(64); tk.enable_padding()
so=ort.SessionOptions(); so.intra_op_num_threads=4
S=ort.InferenceSession("minilm/onnx/model.onnx",so)
def embed(T,bs=256):
    order=np.argsort([len(t) for t in T]); out=np.zeros((len(T),384),np.float32)
    for i in range(0,len(T),bs):
        ix=order[i:i+bs]; e=tk.encode_batch([T[j] for j in ix])
        a=np.array([x.ids for x in e]);m=np.array([x.attention_mask for x in e])
        h=S.run(None,{"input_ids":a,"attention_mask":m,"token_type_ids":np.zeros_like(a)})[0]
        v=(h*m[...,None]).sum(1)/m.sum(1,keepdims=True); out[ix]=v/np.linalg.norm(v,axis=1,keepdims=True)
    return out
