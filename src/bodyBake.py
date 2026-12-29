# Shared body: MakeHuman base shaped to an athlete, 21-bone rig. python foundation.py <blend dir>
import sys,json,zipfile,os,numpy as np
D=sys.argv[1];mh=D+'/../mh/'
z=zipfile.ZipFile(D+'/pack.zip');names=[n for n in z.namelist() if not n.endswith('/')]
root=os.path.realpath(D+'/pack')
for n in names:
    p=os.path.realpath(os.path.join(root,n));assert p.startswith(root)
    if any(k in n for k in ('skins/','hair/','eyes/','eyebrows/','eyelashes/','teeth','LICENSE','license','packs/')) and 'female' not in n and not os.path.exists(p):
        os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'wb').write(z.read(n))
V=np.array([list(map(float,l.split()[1:4])) for l in open(mh+'base.obj') if l.startswith('v ')])
def T(f):
    d=np.zeros_like(V);p=D+'/targets/'+f+'.target';p=p if os.path.exists(p) else mh+f+'.target'
    for l in open(p):
        if l.strip() and l[0]!='#':
            i,*x=l.split();d[int(i)]=list(map(float,x))
    return d
races={r:T(r+'-male-young') for r in ('african','asian','caucasian')}
MIX=[('universal-male-young-averagemuscle-averageweight',.35),('universal-male-young-maxmuscle-averageweight',.45),('universal-male-young-averagemuscle-minweight',.20),
('male-young-averagemuscle-averageweight-idealproportions',.30),('measure-lowerleg-height-incr',.12),('measure-shoulder-dist-decr',.35),
('measure-upperarm-length-incr',.55),('measure-lowerarm-length-incr',.45),('head-scale-horiz-decr',.25),('head-scale-vert-decr',.12),('head-scale-depth-decr',.12)]
B=V+sum(races.values())/3
for f,k in MIX:B=B+k*T(f)
rig=json.load(open(mh+'default.mhskel'));J=lambda b,e='head':B[rig['joints'][rig['bones'][b][e]]].mean(0)
faces={};g=None
for l in open(mh+'base.obj'):
    if l.startswith('g '):g=l[2:].strip()
    elif l.startswith('f '):faces.setdefault(g,[]).append([int(x.split('/')[0])-1 for x in l.split()[1:]])
body=np.unique([i for f in faces['body'] for i in f]);lo,hi=B[body,1].min(),B[body,1].max();H=hi-lo
print('height',H);m=lambda a:round(float(a)/H,4)
arm=np.linalg.norm(J('upperarm01.L')-J('lowerarm01.L'))+np.linalg.norm(J('lowerarm01.L')-J('wrist.L'))
chin=B[body][(np.abs(B[body,0])<.05)&(B[body,2]>J('head')[2]+.6)];
print('hip joint h',m(J('upperleg01.L')[1]-lo),'(real .52-.53) knee',m(J('lowerleg01.L')[1]-lo),'(.285) ankle',m(J('foot.L')[1]-lo),'(.039-.045) shoulder jt',m(J('upperarm01.L')[1]-lo),'(.818) half width',m(J('upperarm01.L')[0]),'(.105-.11) arm',m(arm),'(.33) hipw',m(J('upperleg01.L')[0]))
w=lambda y0,y1,x=9:np.ptp(B[body][(B[body,1]>lo+y0*H)&(B[body,1]<lo+y1*H)&(np.abs(B[body,0])<x)][:,0])/H
print('head w',round(w(.93,.96),3),'(.085-.09) waist',round(w(.60,.62,2),3),'(.17) hip',round(w(.50,.52,2.4),3),'(.19)')

# Rig. Units: sole at y=0, body 1.80 tall, facing +z, left = +x. Bind pose is the MakeHuman A pose.
S=1.80/H;cz=J('upperleg01.L')[2];U=lambda p:((np.asarray(p)-[0,lo,cz])*S)
bones=[('pelvis',None,'root'),('spine','pelvis','spine04'),('chest','spine','spine02'),('neck','chest','neck01'),('head','neck','head')]
for s_,x in (('L','.L'),('R','.R')):
    bones+=[('clavicle'+s_,'chest','clavicle'+x),('upperArm'+s_,'clavicle'+s_,'upperarm01'+x),('foreArm'+s_,'upperArm'+s_,'lowerarm01'+x),('hand'+s_,'foreArm'+s_,'wrist'+x),
    ('thigh'+s_,'pelvis','upperleg01'+x),('shin'+s_,'thigh'+s_,'lowerleg01'+x),('foot'+s_,'shin'+s_,'foot'+x),('toe'+s_,'foot'+s_,'toe1-1'+x)]
idx={b[0]:i for i,b in enumerate(bones)}
def owner(b):
    x=b[-1] if b.endswith(('.L','.R')) else '';n=b[:-2] if x else b
    for k,t in (('finger','hand'),('metacarpal','hand'),('wrist','hand'),('lowerarm','foreArm'),('upperarm','upperArm'),('shoulder','clavicle'),('clavicle','clavicle'),('upperleg','thigh'),('lowerleg','shin'),('foot','foot'),('toe','toe'),('pelvis','pelvis')):
        if n.startswith(k):return t+(x if t!='pelvis' else '')
    return {'root':'pelvis','spine05':'pelvis','spine04':'spine','spine03':'spine','spine02':'chest','spine01':'chest','neck01':'neck','neck02':'neck','neck03':'neck'}.get(n,'chest' if n.startswith('breast') else 'head')
W=np.zeros((len(V),21))
for b,l in json.load(open(mh+'default_weights.mhw'))['weights'].items():
    for i,w in l:W[i,idx[owner(b)]]+=w
rest=np.array([U(J(b[2])) for b in bones]);rest[0,1:]=rest[idx['thighL'],1:]
t=W[body].sum(1);print('weights',t.min(),t.max());assert t.min()>.5;W/=np.maximum(W.sum(1,keepdims=True),1e-9)
json.dump({'bones':[b[0] for b in bones],'parent':[idx.get(b[1],-1) for b in bones],'rest':rest.round(5).tolist(),'units':'sole y=0, height 1.80, +z forward, +x = player left, MakeHuman A pose bind'},open(D+'/rig.json','w'),indent=0)
for b,r in zip(bones,rest):print(b[0],r.round(3))
np.savez(D+'/foundation.npz',V=U(B),W=W,**{'race_'+k:(v-sum(races.values())/3)*S for k,v in races.items()})
