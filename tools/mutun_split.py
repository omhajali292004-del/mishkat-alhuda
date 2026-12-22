import re,json
TASH=re.compile('[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]')
def norm(s):
    s=TASH.sub('',s); s=re.sub('[إأآٱ]','ا',s); return re.sub(r'[^\u0621-\u064A ]','',s)
def clean(s):
    s=s.replace('\u0640',''); s=re.sub(r'[\u200b-\u200f\u202a-\u202e\ufeff]','',s); s=re.sub(r'([\u064b-\u0652])\1+',r'\1',s)
    return re.sub(r'\s+',' ',s).strip(' \n\t–-*')
VOW='\u064e\u064f\u0650'; TAN='\u064b\u064c\u064d'
def wt(w):  # وزن الكلمة: عدد المقاطع التقريبي بحسب الحركات، أو الحروف إن لم تُشكل
    n=norm(w); L=len(n)
    v=sum(w.count(c) for c in VOW+TAN); 
    # المد: ا/و/ي بلا حركة بعد حركة لا يزيد مقطعا لكنه يطيل؛ نستخدم طولا مركبا
    tan=sum(w.count(c) for c in TAN); sh=w.count('\u0651')
    lam=-0.6 if n.startswith('ال') else 0
    return L+tan+sh+lam, v
def rhyme(a,b):
    a,b=norm(a),norm(b)
    f=lambda s: re.sub('ى','ي',re.sub('ة','ه',s))
    a,b=f(a),f(b); s=0
    if not a or not b: return 0
    if a[-1]==b[-1]: s=1
    if a[-2:]==b[-2:]: s=2
    if s==0:
        a2,b2=a.rstrip('اوي'),b.rstrip('اوي')
        if a2 and b2 and a2[-1]==b2[-1]: s=1
    return s
def cands(t):
    w=t.split(' '); W=[wt(x) for x in w]; T=sum(x[0] for x in W); V=sum(x[1] for x in W)
    dia=V> .45*T; out=[]; l=v=0
    for i in range(len(w)-1):
        l+=W[i][0]; v+=W[i][1]
        d=abs(2*l-T)/T
        if dia: d=.5*d+.5*abs(2*v-V)/max(V,1)
        out.append((i+1,d,rhyme(w[i],w[-1])))
    return w,out
def split_all(vs):
    C=[cands(v) for v in vs]
    mz=sum(1 for w,c in C if any(r and d<.13 for _,d,r in c))/max(1,len(C))
    muz=mz>.72; R=[]
    for w,c in C:
        if len(w)<3 or not c: R.append((' '.join(w),'')); continue
        best=min(c,key=lambda x:x[1]-(.16*(x[2]>0)+.05*(x[2]>1) if muz else 0))
        R.append((' '.join(w[:best[0]]),' '.join(w[best[0]:])))
    return R,muz,mz
if __name__=='__main__':
    B='/home/claude/site_src/data/mutun/'
    for f in ['tuhfa','jazariyya','shatibiyya']:
        d=json.load(open(B+f+'.json')); v=[x for s in d['sections'] for x in s['verses']]
        R,m,z=split_all([clean(a+' '+b) for a,b in v]); ok=sum(r[0]==clean(a) for r,(a,b) in zip(R,v)); print(f,len(v),m,round(z,2),'acc %.3f'%(ok/len(v)))
