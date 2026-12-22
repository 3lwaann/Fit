import csv,json,re,random,numpy as np
from collections import defaultdict,Counter
random.seed(1)
E=list(csv.DictReader(open("pk/x2/ojd_daps_skills/data/esco_v_1_1_1_data_formatted.csv")))
R={r["id"].split("/")[-1]:r["description"] for r in csv.DictReader(open("pk/x1/esco_skill_extractor/data/skills.csv"))}
O=list(csv.DictReader(open("pk/x1/esco_skill_extractor/data/occupations.csv")))
G=defaultdict(list)
for e in E:
    if e["type"] in("preferredLabel","altLabels"): G[e["id"]].append(e["description"].strip())
IRR=dict(build="built",write="wrote",lead="led",run="ran",teach="taught",buy="bought",sell="sold",keep="kept",make="made",take="took",give="gave",hold="held",find="found",think="thought",draw="drew",drive="drove",set="set",cut="cut",put="put",oversee="oversaw",undertake="undertook",bring="brought",seek="sought",choose="chose",speak="spoke",get="got",meet="met",send="sent",do="did",understand="understood",deal="dealt",bind="bound",lay="laid",pay="paid",read="read",spend="spent",grow="grew",win="won",withdraw="withdrew")
def past(v):
    if v in IRR: return IRR[v]
    if v.endswith("e"): return v+"d"
    if re.search(r"[^aeiou]y$",v): return v[:-1]+"ied"
    if re.fullmatch(r"[^aeiou]*[aeiou][bdgmnprt]",v): return v+v[-1]+"ed"
    return v+"ed"
VERBS=Counter(l.split()[0].lower() for ls in G.values() for l in ls[:1] if len(l.split())>1)
isverb={v for v,c in VERBS.items() if c>=12 and not v.endswith(("ing","s","al","ic","ive","ment","ion","ed")) and v not in("sports","medical","types","food","data","water","human","the","web","electronic","computer","animal","wood","health","energy","art","tourism","leather","textile","environmental","customer","quality","company","safety","production","product","project")}
TAIL=["for 3 branches","for 40 clients","every week","each month","in the first year","for the team","across 5 sites","with 3 colleagues","in Excel","for senior managers","","","","","on time","for new customers","in 2023"]
def bullet(l):
    w=l.split()
    if w[0].lower() in isverb: w[0]=past(w[0].lower()).capitalize()
    else: w=[random.choice(["Worked on","Handled","Did","Responsible for","Used","Took care of"])]+w
    return (" ".join(w)+" "+random.choice(TAIL)).strip()
def sents(t,labels):
    # the description repeats the labels before the real text, which starts at the first capital after them
    m=[x for x in re.finditer(r"(?<![.] )\b[A-Z][a-z]+",t)]
    body=t
    for x in m:
        if x.start()>0: body=t[x.start():];break
    return [s.strip() for s in re.split(r"(?<=[.;])\s+",body) if 4<len(s.split())<45][:3]
concepts=[]
for i,ls in G.items():
    ls=list(dict.fromkeys(ls)); s=sents(R.get(i,""),ls)
    concepts.append(dict(id=i,labels=ls[:14],desc=s,bul=[bullet(l) for l in random.sample(ls,min(3,len(ls)))]))
# our own skills library: other names for the same skill
lib=json.load(open("libskills.json"))
for k in lib: 
    f=list(dict.fromkeys(k["names"])); extra=[x for x in k["forms"] if x not in f]
    concepts.append(dict(id="lib:"+k["name"],labels=(f+extra)[:14],desc=[],bul=[random.choice(["Used","Worked with","Handled","Did"])+" "+random.choice(f+extra)+" "+random.choice(TAIL)]))
occ=[]
for o in O:
    occ+=[s for s in re.split(r"(?<=[.;])\s+",o["description"]) if 5<len(s.split())<45][-5:]
random.shuffle(concepts)
json.dump(dict(concepts=concepts,occ=occ),open("train.json","w"))
print(len(concepts),sum(len(c["labels"])+len(c["desc"])+len(c["bul"]) for c in concepts),len(occ)); 
for c in concepts[:4]: print(c)
print(sorted(isverb)[:200])
