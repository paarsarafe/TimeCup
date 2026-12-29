# Skin, faces, eyes and hair of the players. <blend>/venv/Scripts/python.exe skinBake.py <blend dir> [work dir]
# Reads the MakeHuman base mesh and CC0 packs, writes skin.json next to this file.
import sys,os,json,base64,io,math,numpy as np,bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__));D=sys.argv[1].rstrip('/\\')+'/';WORK=(sys.argv[2] if len(sys.argv)>2 else HERE).rstrip('/\\')+'/'
rng=np.random.default_rng(7)
norm=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-12)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
rig=json.load(open(D+'rig.json'));BONE={n:i for i,n in enumerate(rig['bones'])};REST=np.array(rig['rest'])

# ---------- source mesh
f=np.load(D+'foundation.npz');V0=f['V'];W0=f['W'];VT=[];F=[];FT=[];G=[];g=None
for l in open(D+'../mh/base.obj'):
    if l.startswith('vt '):VT.append(list(map(float,l.split()[1:3])))
    elif l.startswith('g '):g=l[2:].strip()
    elif l.startswith('f '):
        p=[x.split('/') for x in l.split()[1:]];F.append([int(x[0])-1 for x in p]);FT.append([int(x[1])-1 for x in p]);G.append(g)
F=np.array(F);FT=np.array(FT);G=np.array(G);VT=np.array(VT);VT[:,1]=1-VT[:,1] # image rows run down, as the game reads them
group=lambda n:np.unique(F[G==n])
body=G=='body';bodyV=np.unique(F[body])

# The race targets also change body height: keep only what they do to the head itself.
head=bodyV[V0[bodyV,1]>1.6]
def residual(o):
    P,Q=V0[head],V0[head]+o[head];p,q=P.mean(0),Q.mean(0);s=((P-p)*(Q-q)).sum()/((P-p)**2).sum()
    return (V0+o-q)/s+p-V0
R=[residual(f['race_'+r]) for r in ('african','asian','caucasian')];mean=sum(R)/3
onHead=(smooth(1.505,1.60,V0[:,1])*smooth(.17,.13,abs(V0[:,0])))[:,None]
V=V0+mean*onHead;AFR=(R[0]-mean)*onHead;ASI=(R[1]-mean)*onHead # the third face is minus the other two

# ---------- fingers: relaxed curl about each joint, and closed: turned at the knuckle until nearly parallel to the middle finger
sk=json.load(open(D+'../mh/default.mhskel'));mw=json.load(open(D+'../mh/default_weights.mhw'))['weights']
joint=lambda b,e='head':V0[sk['joints'][sk['bones'][b][e]]].mean(0)
def turn(P,o,axis,a):
    d=P-o;k=axis/np.linalg.norm(axis);return o+d*math.cos(a)+np.cross(k,d)*math.sin(a)+k*(d@k)[:,None]*(1-math.cos(a))
for s,x in (('.L',1),('.R',-1)):
    palm=norm(np.cross(joint('finger2-1'+s)-joint('wrist'+s),joint('finger5-1'+s)-joint('wrist'+s)))*x # out of the back of the hand
    CURLS=((2,(-6,24,10)),(3,(-2,32,12)),(4,(1,38,14)),(5,(4,40,15)),(1,(0,8,14))) # on top of the 30-37 degrees the source has at the knuckles
    for n,curl in CURLS:
        bones=['finger%d-%d%s'%(n,k,s) for k in (1,2,3)]
        J=[];gone=0. # the source's first segments are short for a hand: stretch them, joints included
        def chain(k):
            w=np.zeros(len(V))
            for b in bones[k:]:
                for i,q in mw.get(b,[]):w[i]+=q
            return w
        for k in range(3):
            o=joint(bones[k]);d=joint(bones[k],'tail')-o;L=np.linalg.norm(d);d=d/L;e=(.10 if n>1 and k==0 else 0)*L;J.append(o+gone);V+=d*(e*np.clip((V0-o)@d/L,0,1)*np.clip(chain(k),0,1))[:,None];gone=gone+d*e
        for k in (2,1,0): # tip first, so the joints further in are still at rest
            o=J[k];d=norm(joint(bones[k],'tail')-joint(bones[k]));w=chain(k)
            axis=np.cross(palm,d) if n>1 else np.cross(norm(palm-.9*norm(joint('finger5-1'+s)-joint('finger2-1'+s))),d)
            i=np.where(w>0)[0];Q=turn(V[i],o,axis,math.radians(curl[k]))
            if k==0:
                flat=lambda v:norm(v-palm*(v@palm));mid=flat(joint('finger3-1'+s,'tail')-joint('finger3-1'+s));d_=flat(d)
                if n>1:Q=turn(Q,o,palm,-1.2*math.atan2(np.cross(mid,d_)@palm,mid@d_)) # close the gap
                else:to=norm(mid-palm*.55);Q=turn(Q,o,np.cross(d,to),.55*math.acos(np.clip(d@to,-1,1))) # thumb beside the index finger
            V[i]+=(Q-V[i])*np.clip(w[i],0,1)[:,None]
    for n in (2,3,4,5): # self-check: every finger bends towards the palm, more at each joint
        c=[V[[i for i,q in mw['finger%d-%d%s'%(n,k,s)] if q>.6]].mean(0) for k in (1,2,3)];bend=[norm(b-a)@palm for a,b in zip([joint('finger%d-1'%n+s)]+c,c)];print('finger',n,s,'degrees below the back of the hand',[round(-math.degrees(math.asin(b))) for b in bend]);assert 0>bend[0]>bend[1],bend

# ---------- face: from the soft average towards a lean adult athlete. Fields of the bind position, so every part can follow.
EYE=V0[group('helper-l-eye')];EYE=(EYE.min(0)+EYE.max(0))/2
def blob(P,c,r,both=True):
    d=lambda c:np.exp(-(((P-np.array(c))/np.array(r))**2).sum(1))
    return d(c)+(d((-c[0],c[1],c[2])) if both and c[0] else 0)
side=lambda P:np.sign(P[:,0])[:,None]*np.array([1,0,0])
up=np.array([0,1,0.]);fwd=np.array([0,0,1.])
def push(P,*moves):
    for w,v in moves:P=P+w[:,None]*v
    return P
def faceShape(P):
    # wider, slightly narrower-lidded eyes on smaller eyeballs
    for x in (1,-1):
        c=np.array([x*.0312,1.6884,.147]);d=P-c;w=np.exp(-((d/[.021,.013,.03])**2).sum(1))
        P=P+w[:,None]*d*[.27,.02,0]
    P=push(P,(blob(P,(.0312,1.6935,.152),(.0125,.0036,.010)),up*.0005))
    return push(P,
     (blob(P,(.031,1.7085,.158),(.022,.0075,.022)),fwd*.0030-up*.0010),      # brow ridge
     (blob(P,(0,1.690,.163),(.009,.010,.012)),fwd*.0016),                     # nose root
     (blob(P,(0,1.662,.178),(.010,.018,.02)),fwd*.0012),                      # bridge
     (blob(P,(.052,1.662,.120),(.020,.014,.03)),side(P)*.0030+fwd*.0016),     # cheekbone
     (blob(P,(.047,1.628,.130),(.018,.017,.03)),-side(P)*.0008-fwd*.0004),    # hollow cheek
     (blob(P,(.056,1.597,.085),(.022,.018,.035)),side(P)*.0056-up*.0012),     # jaw angle
     (blob(P,(.018,1.581,.150),(.017,.015,.025)),side(P)*.0030+fwd*.0012),    # square chin
     (blob(P,(.050,1.725,.120),(.020,.022,.03)),-side(P)*.0014),              # temple
     (blob(P,(.012,1.6215,.166),(.017,.0045,.02)),fwd*.0008),                 # upper lip
     (blob(P,(.012,1.6120,.164),(.016,.005,.02)),fwd*.0014))                  # lower lip
def seal(P): # the source's lips stand 1.5 to 3.4 mm apart: bring both rims to one line, a hair past each other
    x=abs(P[:,0]);d=P[:,1]-np.interp(x,[0,.015,.020,.0225],[1.6173,1.6178,1.6175,1.6166]);g=np.interp(x,[0,.008,.015,.020,.0215,.0228],[.00115,.00120,.00145,.0018,.0010,0])
    return P-up*(np.sign(d)*g*np.exp(-(np.maximum(abs(d)-.0011,0)/.0040)**2)*(P[:,2]>.135))[:,None]

# ---------- meshes: Catmull-Clark on positions together with everything they carry
def subdivide(F,A,UV):
    n=len(A);E=np.sort(np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2),1);E,inv=np.unique(E,axis=0,return_inverse=True);inv=inv.reshape(-1,4)
    fp=A[F].mean(1);cnt=np.bincount(inv.ravel(),minlength=len(E));fs=np.zeros((len(E),A.shape[1]));np.add.at(fs,inv.ravel(),np.repeat(fp,4,0))
    mid=A[E].mean(1);edge=cnt==1;ep=np.where(edge[:,None],mid,(mid*2+fs)/4)
    val=np.bincount(E.ravel(),minlength=n).astype(float);Q=np.zeros_like(A);np.add.at(Q,F.ravel(),np.repeat(fp,4,0));fv=np.bincount(F.ravel(),minlength=n)
    Rm=np.zeros_like(A);np.add.at(Rm,E.ravel(),np.repeat(mid,2,0));v=np.maximum(val,1)[:,None]
    vp=(Q/np.maximum(fv,1)[:,None]+2*Rm/v+(v-3)*A)/v
    be=E[edge];bn=np.zeros_like(A);np.add.at(bn,be.ravel(),A[be[:,::-1]].reshape(-1,A.shape[1]));bc=np.bincount(be.ravel(),minlength=n)
    vp=np.where((bc==2)[:,None],.75*A+.125*bn,np.where((bc>0)[:,None],A,vp))
    i=np.arange(len(F));c=n+len(E)+i;e=n+inv;pe=np.roll(e,1,1)
    F2=np.stack([F,e,np.repeat(c[:,None],4,1),pe],2).reshape(-1,4)
    um=UV.mean(1,keepdims=True).repeat(4,1);ue=(UV+np.roll(UV,-1,1))/2;U2=np.stack([UV,ue,um,np.roll(ue,1,1)],2).reshape(-1,4,2)
    return F2,np.concatenate([vp,ep,fp]),U2
tris=lambda F:np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]])
def normals(P,T):
    n=np.zeros_like(P);c=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    for k in range(3):np.add.at(n,T[:,k],c)
    return norm(n)

C=V[F].mean(1);U=VT[FT].mean(1)
sh,el,wr=REST[BONE['upperArmL']],REST[BONE['foreArmL']],REST[BONE['handL']];armT=lambda P:((P-sh)@(el-sh))/((el-sh)@(el-sh))
bag=(C[:,1]>1.5)&(((U[:,0]<.17)&(U[:,1]>.35)&(U[:,1]<.47))|((U[:,0]>.74)&(U[:,1]>.85)))
KEEP={'head':body&~bag&(C[:,1]>1.415)&(abs(C[:,0])<.118),'arm':body&(C[:,0]>.2)&(armT(C)>.30)&(C[:,1]>.8),'leg':body&(C[:,0]>.01)&(C[:,1]>.415)&(C[:,1]<.885)}

V=faceShape(V);OFF=np.stack([AFR,ASI],1) # what a trait can add to each point
AW,AH=2048,1024
# picture layout: part of the source picture -> place in ours (x, y, width, height); the head lies on its side already
ATLAS={'head':((.634,.176,.998,.857),(0,0,1664,888),1),'neck':((.203,.022,.559,.170),(0,892,900,130),0),
 'leg':((.383,.518,.653,.775),(1670,0,376,352),0),'hand':((.566,.798,.768,.993),(1670,356,376,362),0),'arm':((.556,.104,.756,.268),(1670,722,376,300),0)}
def place(uv,reg):
    (a,b,c,d),(x,y,w,h),turned=ATLAS[reg];s=(uv[...,0]-a)/(c-a);t=(uv[...,1]-b)/(d-b)
    if turned:s,t=t,1-s # face the right way up is not needed, only wide
    return np.stack([x+s*w,y+t*h],-1)
def region(part):
    u=VT[FT[KEEP[part]]].mean(1)
    if part=='head':return np.where(u[:,0]>.62,0,1),('head','neck')
    if part=='arm':return np.where(u[:,1]>.7,0,1),('hand','arm')
    return np.zeros(len(u),int),('leg',)

def ridge(P,a,b,r,h,snap=None):
    a,b=np.array(a,float),np.array(b,float)
    if snap is not None:a,b=[snap[np.argmin(((snap-q)**2).sum(1))] for q in (a,b)]
    t=np.clip(((P-a)@(b-a))/((b-a)@(b-a)),0,1);return h*np.exp(-(np.linalg.norm(P-a-t[:,None]*(b-a),axis=1)/r)**2)*np.sin(np.pi*np.clip(t*.86+.07,0,1))**.5
def along(P,b0,b1,off,t):return b0+(b1-b0)*t+np.array(off)
def relief(P,part,snap):
    r=lambda a,b,w,h:ridge(P,a,b,w,h,snap)
    if part=='head':
        o=0
        for s in (1,-1):
            o=o+r((s*.060,1.628,.035),(s*.014,1.485,.075),.0085,.0045)-r((s*.040,1.60,.075),(s*.003,1.49,.085),.007,.0016) # neck muscle and the hollow in front
            o=o+r((s*.020,1.476,.08),(s*.11,1.49,.05),.008,.0045)-r((s*.035,1.495,.07),(s*.10,1.505,.04),.012,.0035)      # collarbone
            o=o-r((s*.0165,1.647,.158),(s*.028,1.618,.148),.0032,.0011)                                                 # fold beside the nose
            o=o-r((s*.019,1.6815,.156),(s*.040,1.674,.146),.0022,.0002)                                                  # under the eye
        return o+r((0,1.545,.10),(0,1.527,.10),.011,.0035)-r((0,1.6335,.167),(0,1.6255,.170),.0022,.0007)               # Adam's apple, lip groove
    if part=='arm':
        d=norm(el-sh);e=norm(wr-el);q=lambda b,d,L,t,o:b+d*L*t+np.array(o)*.05;Lu=np.linalg.norm(el-sh);Lf=np.linalg.norm(wr-el)
        return r(q(sh,d,Lu,.25,(.2,.1,.95)),q(sh,d,Lu,.85,(.2,-.1,.95)),.024,.0068)+r(q(sh,d,Lu,.2,(.3,.2,-.95)),q(sh,d,Lu,.8,(.4,.3,-.8)),.024,.0064)\
          -r(q(sh,d,Lu,.3,(.75,.6,.1)),q(sh,d,Lu,.9,(.75,.6,.1)),.008,.0030)+r(q(el,e,Lf,-.12,(.7,.5,.3)),q(el,e,Lf,.5,(.3,.8,.3)),.017,.0066)\
          +r(q(el,e,Lf,.02,(-.5,-.6,.5)),q(el,e,Lf,.55,(-.4,-.6,.3)),.018,.0054)-r(q(el,e,Lf,.05,(.2,.1,.9)),q(el,e,Lf,.45,(.1,.3,.9)),.008,.0026)\
          +r(q(el,e,Lf,.55,(-.3,-.4,.8)),q(el,e,Lf,1.,(-.1,-.3,.6)),.0035,.0011)+r(q(el,e,Lf,.6,(-.6,-.5,.4)),q(el,e,Lf,1.,(-.4,-.5,.3)),.0035,.0010)+r(q(sh,d,Lu,.95,(.2,.15,-.95)),q(el,e,Lf,.08,(.2,.2,-.95)),.010,.0030)-r(q(sh,d,Lu,.98,(-.35,-.2,.95)),q(sh,d,Lu,.98,(.45,.1,.95)),.006,.0014)
    k=REST[BONE['shinL']];h=REST[BONE['thighL']];a=REST[BONE['footL']];y=lambda t:h+(k-h)*t
    return r(y(.30)+[.0,0,.09],y(.82)+[.0,0,.08],.026,.0045)+r(y(.35)+[.055,0,.05],y(.86)+[.04,0,.05],.022,.0045)+r(y(.55)+[-.05,0,.05],y(.92)+[-.036,0,.045],.020,.0062)\
      -r(y(.40)+[.032,0,.08],y(.88)+[.026,0,.06],.009,.0026)-r(y(.45)+[-.030,0,.08],y(.90)+[-.022,0,.06],.009,.0026)\
      +r(k+[0,.022,.07],k+[0,-.006,.07],.019,.0052)-r(k+[.030,.02,.05],k+[.028,-.02,.05],.010,.0030)-r(k+[-.030,.02,.05],k+[-.028,-.02,.05],.010,.0030)\
      +r(k+[0,-.038,.06],k+[0,-.055,.06],.010,.0032)+r(k+(a-k)*.18+[.02,0,.04],k+(a-k)*.55+[.02,0,.04],.018,.0030)

def build(part):
    m=KEEP[part];F0=F[m];UV=VT[FT[m]];reg,names=region(part);UV=np.stack([place(UV,n) for n in names])[reg,np.arange(len(UV))]
    ids,inv=np.unique(F0,return_inverse=True);F0=inv.reshape(-1,4);A=np.concatenate([V[ids],W0[ids],OFF[ids].reshape(len(ids),-1)],1);out=[]
    snap=V[ids]
    for _ in range(2):
        F0,A,UV=subdivide(F0,A,UV);P=A[:,:3];T=tris(F0);N=normals(P,T)
        P=P+N*relief(P,part,snap)[:,None];P=seal(P) if part=='head' else P;o=dict(P=P,F=F0,T=T,N=normals(P,T),W=A[:,3:24],O=A[:,24:].reshape(-1,2,3),UV=UV,TU=np.concatenate([UV[:,[0,1,2]],UV[:,[0,2,3]]]))
        out.append(o)
    h=out[1];h['dN']=np.stack([normals(h['P']+h['O'][:,k],h['T'])-h['N'] for k in range(2)],1);h['tree']=BVHTree.FromPolygons(h['P'].tolist(),h['T'].tolist())
    return out
PARTS={p:build(p) for p in KEEP}
# eyeballs: a little smaller than the source's, set for the wider lids
EYES=[(np.array([s*.0312,1.6888,.1366]),.0148) for s in (1,-1)]
for p,(a,b) in PARTS.items():print(p,'high',len(b['T']))

def carry(h,Q): # closest point on the high mesh and everything it carries
    t=[h['tree'].find_nearest(Vector(q)) for q in Q];i=np.array([x[2] for x in t]);c=np.array([x[0] for x in t]);T=h['T'][i];a,b,d=[h['P'][T[:,k]] for k in range(3)]
    v0,v1,v2=b-a,d-a,c-a;d00,d01,d11=(v0*v0).sum(1),(v0*v1).sum(1),(v1*v1).sum(1);d20,d21=(v2*v0).sum(1),(v2*v1).sum(1);q=np.maximum(d00*d11-d01*d01,1e-20)
    y=(d11*d20-d01*d21)/q;z=(d00*d21-d01*d20)/q;w=np.clip(np.stack([1-y-z,y,z],1),0,1);w/=w.sum(1,keepdims=True)
    get=lambda A:(A[T]*w.reshape(w.shape+(1,)*(A.ndim-1))).sum(1)
    return c,get

def decimate(o,count,keep=None): # -> points and corners with picture coordinates
    me=bpy.data.meshes.new('m');me.from_pydata(o['P'].tolist(),[],o['F'].tolist());uv=me.uv_layers.new(name='uv');uv.data.foreach_set('uv',(o['UV']/[AW,AH]).reshape(-1).astype(np.float32))
    ob=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(ob)
    d=ob.modifiers.new('d','DECIMATE');d.ratio=count/(2*len(o['F']));d.use_collapse_triangulate=True
    if keep is not None:
        g=ob.vertex_groups.new(name='k')
        for i,w in enumerate(keep):g.add([i],float(w),'REPLACE')
        d.vertex_group='k';d.vertex_group_factor=1.
    e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();e.calc_loop_triangles()
    P=np.array([v.co for v in e.vertices]);T=np.array([t.vertices for t in e.loop_triangles]);L=np.array([t.loops for t in e.loop_triangles]);U=np.zeros(2*len(e.loops),np.float32);e.uv_layers[0].data.foreach_get('uv',U);U=U.reshape(-1,2)[L]*[AW,AH]
    bpy.data.objects.remove(ob);return P,T,U
def low(part,count,keep=None):
    a,h=PARTS[part];P,T,U=decimate(a,count,keep);print(part,count,'->',len(T))
    key=np.concatenate([T.reshape(-1,1),np.round(U.reshape(-1,2)*2)],1);k,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    P=P[T.reshape(-1)[first]];U=U.reshape(-1,2)[first];c,get=carry(h,P)
    return dict(P=P,T=inv.reshape(-1,3),U=U,N=norm(get(h['N'])),W=get(h['W']),O=get(h['O']),dN=get(h['dN']))
flip=np.array([-1,1,1]);swap=[BONE[n[:-1]+{'L':'R','R':'L'}[n[-1]]] if n[-1] in 'LR' else i for n,i in BONE.items()]
def mirror(o):
    q=dict(o);q.update(P=o['P']*flip,N=o['N']*flip,O=o['O']*flip,dN=o['dN']*flip,W=o['W'][:,swap],T=o['T'][:,::-1]);return q
def join(L):
    n=np.cumsum([0]+[len(o['P']) for o in L]);q={k:np.concatenate([o[k] for o in L]) for k in L[0] if k!='T'};q['T']=np.concatenate([o['T']+a for o,a in zip(L,n)]);return q

# ---------- file format
b64=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
def extras(o,**more):
    O,d=o['O'],o['dN']*.1;return {'xA':np.c_[O[:,0],d[:,0,0]],'xB':np.c_[O[:,1],d[:,0,1]],'xC':np.c_[d[:,0,2],d[:,1]],**more}
def pack(o,ex=None,size=(AW,AH)):
    i=np.argsort(-o['W'],1)[:,:4];w=np.take_along_axis(o['W'],i,1);w=np.where(w<.02,0,w);w=w/w.sum(1,keepdims=True);q=np.floor(w*255).astype(int);q[:,0]+=255-q.sum(1);assert (q.sum(1)==255).all() and q.min()>=0
    u=np.clip(o['U']/np.array(size),0,1);assert len(o['P'])<65536 and abs(o['P']).max()<2.04
    r={'pos':b64(np.round(o['P']*16000).astype(np.int16)),'nor':b64(np.round(o['N']*127).astype(np.int8)),'uv':b64(np.round(u*65535).astype(np.uint16)),'bone':b64(i.astype(np.uint8)),'wgt':b64(q.astype(np.uint8)),'idx':b64(o['T'].astype(np.uint16))}
    if ex:
        r['extra']={}
        for n,a in ex.items():
            a=np.asarray(a,float);a=a[:,None] if a.ndim==1 else a;k=min(100000,int(32000/max(abs(a).max(),1e-6)));r['extra'][n]={'n':a.shape[1],'k':k,'d':b64(np.round(a*k).astype(np.int16))}
        assert len(ex)<=6
    return r
OUT={'lods':[{},{},{}],'textures':{}}
def webp(name,a,q):
    b=io.BytesIO();Image.fromarray(np.clip(np.round(a),0,255).astype(np.uint8)).save(b,'WEBP',quality=q,method=6,use_sharp_yuv=True);OUT['textures'][name]='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode();print('picture',name,a.shape,len(b.getvalue())//1024,'KB')

want=[(5600,1500,430),(1350,330,75),(440,130,40)]
SKIN=[]
for l in range(3):
    face=PARTS['head'][0]['P'];keep=None
    arm=low('arm',want[1][l]);leg=low('leg',want[2][l]);SKIN.append(join([low('head',want[0][l],keep),arm,mirror(arm),leg,mirror(leg)]))
    OUT['lods'][l]['skin']=pack(SKIN[l],extras(SKIN[l]));print('lod',l,'skin',len(SKIN[l]['T']),len(SKIN[l]['P']))

# ---------- how much open sky each point sees, for creases, nostrils, ears and eye corners
def rays(n):
    k=np.arange(n)+.5;z=np.sqrt(1-k/n);a=k*2.399963;r=np.sqrt(k/n);return np.stack([r*np.cos(a),r*np.sin(a),z],1) # cosine weighted
def openness(P,N,trees,far=.12,n=40,balls=()):
    d=rays(n);out=np.ones(len(P));h=np.where(abs(N[:,:1])<.9,np.array([[1,0,0.]]),np.array([[0,1,0.]]));t=norm(np.cross(h,N));b=np.cross(N,t)
    for i in range(len(P)):
        o=P[i]+N[i]*.0006;D_=d[:,:1]*t[i]+d[:,1:2]*b[i]+d[:,2:]*N[i];s=0.
        for v in D_:
            hit=None
            for tr in trees:
                q=tr.ray_cast(o,v,far)[3]
                if q is not None and (hit is None or q<hit):hit=q
            for c,r in balls:
                m=c-o;k=m@v
                if k>0 and m@m-k*k<r*r:hit=min(hit or 9,k)
            if hit is not None:s+=1-(hit/far)**.8
        out[i]=1-s/n
    return out
cache=WORK+'openness.npz';sig=float(sum(o[1]['P'].sum() for o in PARTS.values()));z=np.load(cache) if os.path.exists(cache) else None
if z is None or abs(float(z['sig'])-sig)>1e-9:
    ao={};
    for p in PARTS:
        lo,h=PARTS[p];q=openness(lo['P'],lo['N'],[h['tree']],far=.10 if p=='head' else .05,balls=EYES if p=='head' else ());ao[p]=q
    np.savez(cache,sig=sig,**ao);z=np.load(cache)
for p in PARTS: # taken on the middle level, spread to the fine one
    lo,h=PARTS[p];h['AO']=subdivide(lo['F'],z[p][:,None],lo['UV'])[1][:,0]

# ---------- pictures
def raster(uv,att,size=(AH,AW)): # uv (n,3,2) in pixels, att (n,3,k) -> picture, covered
    H,W_=size;out=np.zeros((H*W_,att.shape[2]),np.float32);cov=np.zeros(H*W_,bool)
    lo=np.floor(uv.min(1)-.5).astype(int);hi=np.ceil(uv.max(1)+.5).astype(int);side_=np.maximum(hi-lo,1).max(1)
    for a in (2,4,8,16,32,64,128,256):
        sel=np.where((side_<=a)&(side_>a//2 if a>2 else True))[0]
        for s in range(0,len(sel),max(1,4000000//(a*a))):
            t=sel[s:s+max(1,4000000//(a*a))];gx,gy=np.meshgrid(np.arange(a+1),np.arange(a+1));x=lo[t][:,None,0]+gx.ravel();y=lo[t][:,None,1]+gy.ravel()
            p=uv[t];A,B,C_=p[:,0],p[:,1],p[:,2];X=x+.5;Y=y+.5;den=(B[:,1]-C_[:,1])*(A[:,0]-C_[:,0])+(C_[:,0]-B[:,0])*(A[:,1]-C_[:,1]);den=np.where(abs(den)<1e-12,1e-12,den)
            w0=((B[:,1]-C_[:,1])[:,None]*(X-C_[:,:1])+(C_[:,0]-B[:,0])[:,None]*(Y-C_[:,1:]))/den[:,None];w1=((C_[:,1]-A[:,1])[:,None]*(X-C_[:,:1])+(A[:,0]-C_[:,0])[:,None]*(Y-C_[:,1:]))/den[:,None];w2=1-w0-w1
            ok=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4)&(x>=0)&(y>=0)&(x<W_)&(y<H);i,j=np.where(ok);k=y[i,j]*W_+x[i,j];w=np.stack([w0[i,j],w1[i,j],w2[i,j]],1)
            out[k]=(att[t[i]]*w[:,:,None]).sum(1);cov[k]=True
    return out.reshape(H,W_,-1),cov.reshape(H,W_)
def half(a):return (a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
def fill(a,m): # spread known pixels into the gaps, coarse to fine
    a=np.asarray(a,np.float32);sq=a.ndim==2;a=a[:,:,None] if sq else a;w=m.astype(np.float32)[:,:,None];L=[(a*w,w)]
    while min(L[-1][0].shape[:2])>2 and all(s%2==0 for s in L[-1][0].shape[:2]):L.append((half(L[-1][0]),half(L[-1][1])))
    c=L[-1][0]/np.maximum(L[-1][1],1e-6)
    for x,q in L[-2::-1]:
        e=np.pad(c,((1,1),(1,1),(0,0)),'edge').repeat(2,0).repeat(2,1);u=(e[1:-1,1:-1]+e[:-2,1:-1]+e[1:-1,:-2]+e[:-2,:-2]+e[2:,1:-1]+e[1:-1,2:]+e[2:,2:]+e[:-2,2:]+e[2:,:-2])/9;u=u[1:-1,1:-1];c=np.where(q>1e-3,x/np.maximum(q,1e-3),u)*np.minimum(q,1)+u*(1-np.minimum(q,1))
    c=np.where(m[:,:,None],a,c);return c[:,:,0] if sq else c
def blur(a,s): # gaussian
    r=int(s*3+1);k=np.exp(-.5*(np.arange(-r,r+1)/s)**2);k/=k.sum()
    for ax in (0,1):
        p=np.pad(a,[(r,r) if i==ax else (0,0) for i in range(a.ndim)],'edge').astype(np.float32);o=np.zeros_like(a,np.float32)
        for i,q in enumerate(k):o+=q*np.take(p,np.arange(i,i+a.shape[ax]),ax)
        a=o
    return a
def noise(size,cell,seed=1): # smooth random picture, about -1..1
    q=np.random.default_rng(seed).normal(size=(size[0]//cell+3,size[1]//cell+3)).astype(np.float32)
    im=Image.fromarray(q).resize((q.shape[1]*cell,q.shape[0]*cell),Image.BICUBIC);return np.asarray(im)[cell:cell+size[0],cell:cell+size[1]]

hiU=np.concatenate([PARTS[p][1]['TU'] for p in PARTS]);cat=lambda k:np.concatenate([PARTS[p][1][k][PARTS[p][1]['T']] for p in PARTS])
m,COV=raster(hiU,np.concatenate([cat('P'),cat('N'),cat('AO')[:,:,None]],2));PX=m[:,:,:3];NX=m[:,:,3:6];AO=fill(m[:,:,6],COV);PF=fill(PX,COV)
isHead=np.zeros((AH,AW),bool);isHead[:890,:1667]=True;HEADPX=COV&isHead
# the surface the game shades (lod 0), with the same frame as perturb() in the renderer
nh=len(low('head',want[0][0])['P']);first=SKIN[0];Lp=[low('head',want[0][0]),low('arm',want[1][0]),low('leg',want[2][0])]
g=[]
for o in Lp:
    q,u=o['P'][o['T']],o['U'][o['T']];e1,e2=q[:,1]-q[:,0],q[:,2]-q[:,0];d1,d2=u[:,1]-u[:,0],u[:,2]-u[:,0];det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1];det=np.where(abs(det)<1e-9,1e-9,det)
    du=(e1*d2[:,1:]-e2*d1[:,1:])/det[:,None];dv=(e2*d1[:,:1]-e1*d2[:,:1])/det[:,None] # change of position per pixel
    nn=norm(np.cross(e1,e2));area=np.einsum('ij,ij->i',np.cross(du,dv),nn);area=np.where(abs(area)<1e-14,1e-14,area)
    gu=np.cross(dv,nn)/area[:,None];gv=np.cross(nn,du)/area[:,None];g.append(np.concatenate([o['N'][o['T']],np.repeat(gu[:,None],3,1),np.repeat(gv[:,None],3,1)],2))
low_,lc=raster(np.concatenate([o['U'][o['T']] for o in Lp]),np.concatenate(g))
n0=norm(low_[:,:,:3]);gu,gv=[a-n0*(a*n0).sum(2,keepdims=True) for a in (low_[:,:,3:6],low_[:,:,6:9])];s=np.maximum(np.linalg.norm(gu,axis=2),np.linalg.norm(gv,axis=2))[:,:,None]+1e-9
M=np.stack([gu/s,gv/s,n0],3);ok=COV&lc&(abs(np.linalg.det(M))>.05);t=np.zeros((AH,AW,3),np.float32);t[:,:,2]=1;t[ok]=np.linalg.solve(M[ok],norm(NX[ok])[:,:,None])[:,:,0]
t=t/np.maximum(t[:,:,2:],.25);flat=np.clip(t[:,:,:2],-1.5,1.5);flat=fill(flat,ok);SCALE=fill(s[:,:,0],ok);RU=fill(np.linalg.norm(gu,axis=2)/s[:,:,0],ok);RV=fill(np.linalg.norm(gv,axis=2)/s[:,:,0],ok)

# photographs -> our layout
def photo(name):
    f_=[x for x in os.listdir(D+'pack/skins/'+name) if x.endswith('.png')][0];im=Image.open(D+'pack/skins/'+name+'/'+f_).convert('RGB');out=np.zeros((AH,AW,3),np.float32)
    for (a,b,c,d),(x,y,w,h),turned in ATLAS.values():
        q=im.crop([round(v*2048) for v in (a,b,c,d)]);q=q.transpose(Image.ROTATE_90) if turned else q;out[y:y+h,x:x+w]=np.asarray(q.resize((w,h),Image.LANCZOS))
    return (out/255)**2.2

# where hair grows on the head: height above the hairline, in metres, all the way round
def hairline(P):
    x,y,z=abs(P[...,0]),P[...,1],P[...,2];a=np.degrees(np.arctan2(x,z-.045))
    Y=np.interp(a,[0,12,24,33,41,48,55,59,64,84,91,100,107,116,126,140,180],[1.7545,1.7555,1.7590,1.7575,1.7480,1.7330,1.7170,1.700,1.673,1.671,1.698,1.703,1.690,1.662,1.646,1.634,1.621])
    return (y-Y)*np.interp(a,[0,33,45,60,75,100,115,130,180],[1,.95,.7,.55,.6,.9,.75,.65,1])
def earMask(P):
    x,y,z=abs(P[...,0]),P[...,1],P[...,2];back=np.interp(y,[1.640,1.650,1.662,1.685,1.697],[.058,.052,.044,.039,.048]);front=np.interp(y,[1.640,1.660,1.685,1.692,1.698],[.071,.070,.069,.065,.058])
    return smooth(.0655,.0690,x)*smooth(1.632,1.640,y)*smooth(1.7000,1.6965,y)*smooth(front+.003,front,z)*smooth(back-.004,back-.001,z)
def beardZone(P): # full beard: cheeks, jaw, chin, moustache, upper neck
    x,y,z=abs(P[...,0]),P[...,1],P[...,2]
    line=np.interp(x,[0,.018,.028,.040,.052,.062,.072],[1.637,1.636,1.628,1.632,1.647,1.668,1.690]) # upper edge
    far=smooth(.018,.045,x);d=smooth(.004+.004*far,-.004-.020*far,y-line)*smooth(1.550,1.578,y-.45*np.clip(.10-z,0,.06))*smooth(.046,.074,z+.25*(1.69-y))
    lips=np.exp(-((x/.0245)**4+((y-1.6170)/.0088)**4));under=np.exp(-(((x-.013)/.007)**2+((y-1.6035)/.0045)**2))*.6
    groove=np.exp(-((x/.0035)**2+((y-1.632)/.005)**2))*.5
    return np.clip(d*(1+.7*smooth(1.620,1.625,y)*smooth(.034,.026,x))*(1-np.minimum(1,lips*1.35))*(1-under)*(1-groove),0,1)*(1-earMask(P))
HL=np.where(isHead,hairline(PF),-.1);EARS=np.where(isHead,earMask(PF),0);BEARD=np.where(isHead,beardZone(PF),0)
SCALP=smooth(-.004,.003,HL)*(1-EARS)
WHITE=np.array([.3,.55,.15],np.float32)
face=HEADPX&(PF[:,:,2]>.10)&(HL<-.012)&(PF[:,:,1]>1.58)
def relight(name,hair): # brightness relative to the person's average skin, with scalp hair and other marks painted out
    p=photo(name);l=p@WHITE;bad=(HL>-(.022 if hair else .010))&(EARS<.5)&isHead
    if hair:
        dark=isHead&(HL>-.05)&(PF[:,:,2]<.125)&(EARS<.5)&(l<.62*np.median(l[face]));bad|=blur(dark.astype(np.float32),5)>.08
    bad&=isHead;g=COV&~bad;ref=l[face].mean();q=fill(l,g);grain=l-blur(l,3);cheek=grain[face].std()
    soft=smooth(0,1,blur(bad.astype(np.float32),4));tex=noise((AH,AW),2,3)*.6+noise((AH,AW),4,4)*.5
    q=q*(1-soft)+(blur(q,7)+tex*cheek*.8)*soft
    print(name,'mean',ref.round(3),'limbs',(l[COV&~isHead].mean()/ref).round(2));return q/ref,p
dark_,pd=relight('young_african_male',1);light,pl=relight('young_caucasian_male',0);mid,pm=relight('middleage_caucasian_male',0)
def even(q): # keep each limb near the face's tone, so the exact skin tone holds everywhere
    b=q.copy()
    for part,(s_,(x,y,w,h),t_) in ATLAS.items():
        if part in('head','neck'):continue
        c=COV[y:y+h,x:x+w];r=np.median(q[y:y+h,x:x+w][c]);b[y:y+h,x:x+w]/=(r/.97)**.85
    return b
dark_,light,mid=even(dark_),even(light),even(mid)
# lid margins and the lash line
eyeD=np.min([np.linalg.norm(PF-c,axis=2)-r for c,r in EYES],0);inLid=np.where(isHead,smooth(.0042,.0008,eyeD),0)
x_=abs(PF[:,:,0]);lash=np.where(isHead,smooth(.0030,.0010,eyeD)*smooth(1.6895,1.6905,PF[:,:,1])*smooth(.0165,.020,x_),0)
rg=pl[:,:,0]/np.maximum(pl[:,:,1],1e-4);base=np.median(rg[face]);RED=fill(np.clip((rg/base-1)/1.1,0,1),COV&~((HL>-.012)&(EARS<.5)));RED*=1-SCALP
blush=lambda c,r,k,b=True:k*blob(PF.reshape(-1,3),c,r,b).reshape(AH,AW)
RED=np.where(isHead,np.clip(RED+blush((.045,1.655,.125),(.018,.016,.04),.13)+blush((0,1.645,.178),(.014,.012,.02),.15,False)+EARS*.16,0,1),RED)
knuckle=np.zeros((AH,AW),np.float32)
lipM=np.where(isHead,np.clip((RED-.28)/.35,0,1)*np.exp(-((x_/.027)**6+((PF[:,:,1]-1.6165)/.0125)**6)),0)
WET=np.clip(lipM+inLid*.9,0,1)
# brows from the pack, laid along the ridge above the eye
def browPicture(k):
    a=np.asarray(Image.open(D+'pack/eyebrows/eyebrow%03d/eyebrow%03d.png'%(k,k)))[:,:,3].astype(np.float32)/255;top=a[:np.where(a.sum(1)>0)[0].mean().astype(int)+2];r=np.where(a.max(1)>.2)[0];cut=np.argmin(a.sum(1)[r[0]+40:r[-1]-40])+r[0]+40;a=a[:cut]
    r=np.where(a.max(1)>.15)[0];c=np.where(a.max(0)>.15)[0];return a[r[0]:r[-1]+1,c[0]:c[-1]+1]
def look(a,s,t): # sample picture a at 0..1 coordinates, 0 outside
    h,w=a.shape;X=s*(w-1);Y=t*(h-1);ok=(X>=0)&(Y>=0)&(X<w-1)&(Y<h-1);X=np.clip(X,0,w-1.01);Y=np.clip(Y,0,h-1.01);i=X.astype(int);j=Y.astype(int);u=X-i;v=Y-j
    return ((a[j,i]*(1-u)+a[j,i+1]*u)*(1-v)+(a[j+1,i]*(1-u)+a[j+1,i+1]*u)*v)*ok
def browAt(P,k,y0,tall,arch,w=.0415):
    a=browPicture(k);h=w*a.shape[0]/a.shape[1]*tall;x=abs(P[...,0]);z=P[...,2];arc=(x-.0125)+np.clip(.156-z,0,.03)*.45*smooth(.03,.05,x)
    a=a[:,::-1] if a[:,:9].sum()<a[:,-9:].sum() else a
    return look(a,arc/w,1-(P[...,1]-y0+.0026-arch*np.sin(np.pi*np.clip(arc/w,0,1))-.0034*(np.clip(arc/w,0,1)-.5))/h)*(z>.1)
BROW=[np.where(isHead,browAt(PF,k,y,t,a),0) for k,y,t,a in ((4,1.6995,2.0,-.0014),(12,1.7000,1.75,.0002))] # inner end lowest: raised inner ends look sad

# short hairs drawn one by one: scalp and beard
GU,GV=[fill(low_[:,:,i],lc) for i in (slice(3,6),slice(6,9))]
def hairs(weight,count,length,width,flow,seed):
    from PIL import ImageDraw
    r=np.random.default_rng(seed);K=2;im=Image.new('L',(1664*K,890*K));d=ImageDraw.Draw(im);w=(weight[:890,:1664]*HEADPX[:890,:1664]/np.maximum(SCALE[:890,:1664],1)**2*1e6).ravel();c=np.cumsum(w);i=np.searchsorted(c,r.random(count)*c[-1]);y,x=np.divmod(i,1664)
    P=PF[y,x];v=flow(P)+r.normal(size=P.shape)*.28;n=NX[y,x];v=norm(v-n*(v*n).sum(1,keepdims=True));px=np.stack([(GU[y,x]*v).sum(1),(GV[y,x]*v).sum(1)],1)*length*(r.random(count)*.6+.7)[:,None]
    px*=np.minimum(1,26/np.maximum(np.linalg.norm(px,axis=1),1e-6))[:,None]
    for a,b,e,f_,s in zip(x+r.random(count),y+r.random(count),px[:,0],px[:,1],r.integers(120,256,count)):d.line([(a*K,b*K),((a+e)*K,(b+f_)*K)],fill=int(s),width=width)
    o=np.zeros((AH,AW),np.float32);o[:890,:1664]=np.asarray(im.resize((1664,890),Image.BOX),np.float32)/255;return o
crown=np.array([.006,1.795,.02])
scalpFlow=lambda P:norm(P-crown)*[1,1,1]+np.array([0,-.35,.25]);beardFlow=lambda P:np.stack([np.sign(P[:,0])*.35,-np.ones(len(P)),-.25*np.ones(len(P))],1)
SH=hairs(smooth(-.012,-.004,HL)*(1-EARS),46000,.0048,2,scalpFlow,1);BH=hairs(smooth(0,.5,np.where(isHead,beardZone(PF*[1,1,1]-[0,.006,0]),0)+BEARD),26000,.0042,2,beardFlow,2)
HAIRS=np.maximum(SH,BH*(HL<0))

# fine relief: pores and creases read from the photographs, plus lines the photographs do not have
grain=lambda q,a:np.clip(q-blur(q,a),-.12,.12)
hp=(grain(light,2.2)*.45+grain(mid,3.5)*.55)*(1-inLid)*(1-SCALP)+grain(dark_,2.5)*.2*(1-SCALP)
pore=noise((AH,AW),2,5)*.5+noise((AH,AW),3,6)*.5;hgt=hp*.0010+pore*.000030*np.where(isHead,1+1.2*np.exp(-((x_/.03)**2+((PF[:,:,1]-1.65)/.03)**2)),1)+HAIRS*.00016
lipline=np.sin(PF[:,:,0]*2600+noise((AH,AW),16,8)*1.5)*lipM*.00006;hgt=hgt+lipline
for yy,am in ((1.727,.00010),(1.7345,.00013),(1.742,.00009)):hgt=hgt-np.where(isHead,np.exp(-((PF[:,:,1]-yy-.002*np.cos(PF[:,:,0]*70)-noise((AH,AW),64,int(yy*1e4))*.0008)/.0009)**2)*smooth(.036,.018,x_)*am*(PF[:,:,2]>.12),0)
gx=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))/2*SCALE*RU;gy=(np.roll(hgt,-1,0)-np.roll(hgt,1,0))/2*SCALE*RV
# height moves against its own slope; the frame's axes are scaled by the larger one
Nm=np.stack([flat[:,:,0]-np.clip(gx,-.6,.6),flat[:,:,1]-np.clip(gy,-.6,.6)],2);Nm/=np.sqrt(1+(Nm**2).sum(2,keepdims=True))
enc=lambda r:np.clip(r/2.6,0,1)**.5*255
lashK=1-.62*lash
webp('skinTone',np.stack([enc(fill(q,COV)*lashK) for q in (dark_,light,mid)],2),84)
webp('skinShape',np.concatenate([Nm*127.5+127.5,(AO**1.0*255)[:,:,None]],2),88)
webp('skinMask',np.stack([RED*255,np.clip(BROW[0],0,1)*255,HAIRS*255],2),84)
webp('skinMask2',np.stack([np.clip(np.where(EARS>.25,-.1,HL)/.24+.5,0,1)*255,np.clip(BROW[1],0,1)*255,WET*255],2),84)

# ---------- eyeballs: a dome with a raised cornea; the picture is one real eyeball, the iris colour comes from the player
eye=Image.open(D+'pack/eyes/materials/grey_eye.png').convert('RGB');a=np.asarray(eye).astype(np.float32);half_=a[512:,:600].sum(2);y,x=np.where(half_<110);cx,cy=np.median(x),np.median(y)+512
webp('skinEye',np.asarray(eye.crop([int(cx-292),int(cy-292),int(cx+292),int(cy+292)]).resize((256,256),Image.LANCZOS)),82)
def eyeball(k,rings,seg):
    c,r=EYES[k];P=[[0,0,1.045]];T=[]
    for i in range(1,rings+1):
        a=math.radians(78)*(i/rings)**1.0
        for j in range(seg):
            b=2*math.pi*j/seg;P.append([math.sin(a)*math.cos(b),math.sin(a)*math.sin(b),math.cos(a)+.045*float(smooth(.42,.1,math.sin(a)))])
    for j in range(seg):T.append([0,1+j,1+(j+1)%seg])
    for i in range(rings-1):
        for j in range(seg):q=[1+i*seg+j,1+i*seg+(j+1)%seg];T+=[[q[0],q[0]+seg,q[1]+seg],[q[0],q[1]+seg,q[1]]]
    P=np.array(P);T=np.array(T);n=len(P);W=np.zeros((n,21));W[:,BONE['head']]=1;o=OFF[group('helper-l-eye' if k==0 else 'helper-r-eye')].mean(0)
    return dict(P=P*r*[1.13,1,1]+c,N=normals(P,T),T=T,U=(P[:,:2]*.5+.5),W=W,O=np.repeat(o[None],n,0),dN=np.zeros((n,2,3)))
for l,(r,s_) in enumerate([(9,17),(5,12),(2,6)]):
    o=join([eyeball(0,r,s_),eyeball(1,r,s_)]);OUT['lods'][l]['eyes']=pack(o,extras(o),(1,1));print('lod',l,'eyes',len(o['T']))

# ---------- hair cards: locks of drawn strands. r = brightness, g = coverage, b = strand number (moves the highlight)
def strandPicture():
    from PIL import ImageDraw
    r=np.random.default_rng(11);K=3;W_,H=1024,512;L=[Image.new('L',(W_*K,H*K),v) for v in (110,0,128)];D_=[ImageDraw.Draw(i) for i in L]
    def lock(x0,w,n,wave,clump,ends,thick=2.2,fray=.10): # columns of the picture, root at the top
        for i in range(n):
            u=r.random();b=int(60+190*r.random()**.8);sid=int(r.integers(0,256));y0=.24*r.random()**1.2;end=max(y0+.3,1-ends*r.random()**1.3);ph=r.random()*6.3 if wave[2] else 0;off=r.normal()*fray;y=np.linspace(y0,end,46)
            x=.5+(u-.5)*(.93-clump*y**1.4)+off*y**2*.6+wave[0]*np.sin(y*wave[1]*6.283+ph)*(.15+y)*(1 if not wave[2] else 1)
            q=[(float((x0+np.clip(a,.02,.98)*w)*K),float(c*(H-6)*K)) for a,c in zip(x,y)]
            for k in range(len(q)-1):
                t=max(1,int(round(thick*K/2*(1 if k<30 else 1-(k-30)/22))));f=.62+.38*min(1,y[k]*3)
                D_[0].line(q[k:k+2],fill=int(b*f),width=t);D_[1].line(q[k:k+2],fill=255,width=t);D_[2].line(q[k:k+2],fill=sid,width=t)
    for i in range(3):lock(i*128,128,70,(.012+.008*i,1.2,0),.24+.12*i,.70,1.6,.08)          # 0-2 straight locks
    lock(384,128,70,(.045,1.2,0),.18,.62,1.8,.09);lock(512,128,70,(.070,1.6,0),.14,.62,1.8,.09) # 3-4 wavy
    lock(640,128,34,(.03,1.3,1),.2,.75,1.6,.2)                                         # 5 sparse flyaways
    for i in range(330): # 6 curls: rings and hooks, for tight hair
        x,y=768+r.random()*256,r.random()*256;a=r.random()*6.3;R0=r.uniform(7,17);b=int(r.integers(60,256));sid=int(r.integers(0,256));g=abs(np.array([x-896,y-128]))
        if (g/118).max()+R0/118>1.02:continue
        t=np.linspace(0,r.uniform(3.5,7.5),16);q=[(float((x+math.cos(a+k)*R0*(1-.05*k))*K),float((y+math.sin(a+k)*R0*.8*(1-.05*k))*K)) for k in t]
        for d,v in zip(D_,(b,255,sid)):d.line(q,fill=v,width=int(2.1*K),joint='curve')
    yy,xx=np.mgrid[0:256*K,0:256*K]/(256.*K);q=(yy*5+abs(xx-.5)*1.5)%1;rope=(np.sin(q*math.pi)**.6*(.75+.25*np.sin(xx*140+yy*30)))*255
    L[0].paste(Image.fromarray(rope.astype(np.uint8)),(768*K,256*K));L[1].paste(255,(768*K,256*K,1024*K,512*K));L[2].paste(Image.fromarray((q*255).astype(np.uint8)),(768*K,256*K))
    a=[np.asarray(i.resize((W_,H),Image.BOX),np.float32) for i in L];m=a[1]>40;return np.stack([fill(a[0],m),a[1],fill(a[2],m)],2)
webp('skinHair',strandPicture(),84)

hs=PARTS['head'][1];HP,HN,HT=hs['P'],hs['N'],hs['T'];tree=hs['tree'];cen=HP[HT].mean(1);triN=np.cross(HP[HT[:,1]]-HP[HT[:,0]],HP[HT[:,2]]-HP[HT[:,0]]);triA=np.linalg.norm(triN,axis=1)/2
OUTER=cen[:,1]>1.56
def roots(weight,count,r): # even spread: many tries, keep those far from earlier ones
    w=triA*weight(cen)*OUTER;i=r.choice(len(HT),count*7,p=w/w.sum());a,b=r.random((2,len(i)));k=a+b>1;a=np.where(k,1-a,a);b=np.where(k,1-b,b);t=HT[i]
    P=HP[t[:,0]]*(1-a-b)[:,None]+HP[t[:,1]]*a[:,None]+HP[t[:,2]]*b[:,None];N=norm(HN[t[:,0]]*(1-a-b)[:,None]+HN[t[:,1]]*a[:,None]+HN[t[:,2]]*b[:,None])
    keep=[0];D2=((P-P[0])**2).sum(1)
    for _ in range(count-1):j=int(np.argmax(D2));keep.append(j);D2=np.minimum(D2,((P-P[j])**2).sum(1))
    return P[keep],N[keep]
def skull(q):
    c,n,i,d=tree.find_nearest(Vector(q));c=np.array(c);n=np.array(n);return c,n,float((q-c)@n)
SCALPV=(hairline(HP)>-.001)&(earMask(HP)<.3)&(HP[:,1]>1.6)
STREE=BVHTree.FromPolygons(HP.tolist(),HT[SCALPV[HT].all(1)].tolist()) # the hairy part only, for volume and lift
def soft(P,N,kind): # locks are lit as one rounded head of hair, not as single cards
    k=((kind<.5)|(kind==2))[:,None]*(P[:,1]>1.6)[:,None]*(abs(P[:,2:])<.5);return norm(N+k*2.6*norm(P-np.array([0,1.705,.035])))
class Cards:
    def __init__(s):s.P=[];s.N=[];s.U=[];s.T=[];s.R=[];s.X=[];s.n=0
    def strip(s,line,side,nrm,w,tile,root,rnd,kind=0,taper=.38,t0=0.):
        m=len(line);t=np.linspace(0,1,m);x0,y0,x1,y1=tile;ww=w*(1-(1-taper)*t**2)
        for sgn in (-1,1):
            s.P.append(line+side*(sgn*ww/2)[:,None]);s.N.append(norm(nrm+side*sgn*.22));s.U.append(np.stack([np.full(m,(x0 if sgn<0 else x1)),y0+(y1-y0)*(t0+(1-t0)*t)],1));s.X.append(np.stack([np.full(m,kind),t,np.full(m,rnd)],1));s.R.append(np.repeat(root[None],m,0))
        a,b=s.n,s.n+m;s.T+=[[a+i,b+i,b+i+1] for i in range(m-1)]+[[a+i,b+i+1,a+i+1] for i in range(m-1)];s.n+=2*m
    def mesh(s,P,N,U,T,root,kind=0,t=1.,rnd=.5):
        s.P.append(P);s.N.append(N);s.U.append(U);s.T+=(np.asarray(T)+s.n).tolist();s.R.append(root if len(root)==len(P) else np.repeat(root[None],len(P),0));s.X.append(np.stack([np.full(len(P),kind),np.broadcast_to(t,len(P)),np.broadcast_to(rnd,len(P))],1));s.n+=len(P)
    def done(s,part='head'):
        P=np.concatenate(s.P);R_=np.concatenate(s.R);c,get=carry(PARTS[part][1],R_);n=len(P);X=np.concatenate(s.X)
        W=np.zeros((n,21));W[:,BONE['head']]=1
        if part!='head':W=get(PARTS[part][1]['W'])
        return dict(P=P,N=soft(P,norm(np.concatenate(s.N)),X[:,0]),U=np.concatenate(s.U),T=np.array(s.T),W=W,O=get(PARTS[part][1]['O'])*(1 if part=='head' else 0),dN=np.zeros((n,2,3)),X=X)
TILE=lambda i:(i*.125+.006,.004,i*.125+.119,.985)
CURL=(.754,.006,.996,.494);ROPE=(.75,.5,1.,1.)
def grow(c,P,N,flow,length,width,seg,tiles,r,lift=.4,hug=None,wave=0.,roll=.35,gravity=0.,kind=0,taper=.38):
    """one lock per root: starts along the skin's outward direction and turns into the flow; stays 'hug' metres off the skull"""
    for p,n in zip(P,N):
        L=length(p,r) if callable(length) else length*r.uniform(.8,1.2);d=norm(np.array(flow(p,n,r),float));lf=lift(p) if callable(lift) else lift;q=p-n*.001;line=[q];nr=[n];w_=width*r.uniform(.8,1.25);ph=r.random()*6.3
        for i in range(seg):
            k=(i+.5)/seg;cp,cn,h=skull(q);d=norm(np.array(flow(q,cn,r) if callable(flow) and i else d,float)) if i else d;v=norm(d-cn*(d@cn)*(1 if hug else 0)+cn*lf*(1-k)**1.3+np.array([0,-gravity*k,0]))
            q=q+v*L/seg;cp,cn,h=skull(q);o=(hug(p,k) if callable(hug) else hug) if hug else .0015
            if h<o:q=q+cn*(o-h)*(1. if h<.002 else .8)
            line.append(q+np.cross(v,cn)*math.sin(ph+k*6.3*1.2)*wave*k);nr.append(cn)
        if earMask(np.array([skull(v)[0] for v in line])).max()>.3:continue # no locks across the ear
        line=np.array(line);nr=np.array(nr);t=np.gradient(line,axis=0);sd=norm(np.cross(t,nr));a=r.normal()*roll;up_=norm(np.cross(sd,t));sd=norm(sd*math.cos(a)+up_*math.sin(a));t_=tiles[r.integers(len(tiles))];x0,y0,x1,y1=TILE(t_)
        if r.random()<.5:x0,x1=x1,x0
        c.strip(line,sd,norm(nr+norm(np.cross(sd,t))*np.sign((norm(np.cross(sd,t))*nr).sum(1,keepdims=True))*.12),w_,(x0,y0,x1,y1),p,r.random(),kind,taper)
top=lambda y,s=.012:(lambda P:smooth(y-s,y+s,P[...,1])*(hairline(P)>.001)*(earMask(P)<.2))
allover=lambda P:(hairline(P)>.002)*(earMask(P)<.2)*1.
def tangent(d,n):d=np.array(d,float);return d-n*(d@n)
def styles(l):
    """the eight cuts at one level of detail"""
    q=[1,.34,.0][l];wide=[1,1.75,3][l];seg=lambda s:max(1,[s,max(1,s-1),1][l]);n=lambda k:max(12,int(k*q));S_=[]
    r=np.random.default_rng(100);c=Cards() # 0 textured crop
    P,N=roots(top(1.738,.010),n(430),r);j=lambda p,m,r:tangent([r.normal()*.38+p[0]*3,.25*(p[2]>.11),1+r.normal()*.25],m)
    grow(c,P,N,j,lambda p,r:r.uniform(.026,.042)*(1.1 if p[2]>.1 else .42+.58*smooth(1.738,1.768,p[1])),.0125*wide,seg(3),(0,1,0,3),r,lift=lambda p:.75 if p[2]>.09 else .15+.45*smooth(1.745,1.77,p[1]),hug=lambda p,k:.002+(.002+.007*(1-k))*smooth(1.738,1.768,p[1])+.004*(p[2]>.09));S_.append(c)
    r=np.random.default_rng(101);c=Cards() # 1 curly crown over a taper
    shell(c,lambda P:top(1.716,.012)(P)>.3,[(.0028,.10),(.0056,.28),(.0084,.46),(.0112,.64),(.0140,.82),(.0165,1.)] if l==0 else [(.0045,.2),(.0095,.6),(.0145,1.)],[250,120,60][l],7,lambda P,h:h*(.30+.70*smooth(1.712,1.768,P[:,1])),lambda P:smooth(-.003,.012,hairline(P))*smooth(1.711,1.734,P[:,1]))
    P,N=roots(lambda P:top(1.745,.010)(P)*(hairline(P)>.014),n(420),r)
    for p,m in zip(P,N):
        h_=smooth(1.712,1.768,p[1]);o=r.uniform(.70,1.02)*.0165*(.30+.70*h_);u=norm(m+r.normal(size=3)*.9);a=norm(np.cross(u,r.normal(size=3)));b=np.cross(u,a);s=r.uniform(.0032,.0050)*wide**.7
        x,y,z,w=CURL;k=r.uniform(.36,.50);x+=r.random()*(z-x)*(1-k);y+=r.random()*(w-y)*(1-k);dx=(z-x if 0 else (.242*k));dy=.488*k;C_=p+m*o
        c.mesh(np.array([C_-a*s-b*s,C_+a*s-b*s,C_+a*s+b*s,C_-a*s+b*s]),norm(np.array([m*.8+(-a-b)*.35,m*.8+(a-b)*.35,m*.8+(a+b)*.35,m*.8+(b-a)*.35])),np.array([[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]]),[[0,1,2],[0,2,3]],p,2,o/.0165,r.random())
    S_.append(c)
    r=np.random.default_rng(102);c=Cards();PX_=-.036 # 2 side part and quiff
    P,N=roots(lambda P:allover(P)*(.45+.55*smooth(1.70,1.74,P[...,1]))*smooth(1.655,1.672,P[...,1]),n(440),r)
    def f2(p,m,r):
        t=smooth(1.735,1.755,p[1]);fr=smooth(.085,.12,p[2]);s_=1 if p[0]>PX_ else -1
        d=np.array([s_*(.95-.35*fr),.10+.35*fr,-.45-.25*fr])*t+np.array([-0.15*s_,-1,-.75])*(1-t);return tangent(d+r.normal(size=3)*.10,m)
    grow(c,P,N,f2,lambda p,r:(.018+.036*smooth(1.725,1.755,p[1])+.010*smooth(.09,.12,p[2]))*r.uniform(.85,1.1),.0125*wide,seg(3),(0,1,2,0,3),r,lift=lambda p:.10+1.35*smooth(.095,.13,p[2])*smooth(1.735,1.75,p[1]),hug=lambda p,k:.002+(.006+.016*smooth(.07,.125,p[2]))*smooth(1.725,1.758,p[1])*math.sin(min(1,k*1.25)*2.2)**.6,roll=.22);S_.append(c)
    r=np.random.default_rng(103);c=Cards() # 3 buzz cut: thin layers of upright stubble
    shell(c,lambda P:hairline(P)>-.004,[(.0011,.35),(.0021,.7),(.0030,1.)] if l==0 else [(.0036,.55)],[420,170,60][l],3);S_.append(c)
    r=np.random.default_rng(104);c=Cards() # 4 swept back under a headband
    P,N=roots(lambda P:allover(P)*smooth(1.640,1.655,P[...,1]),n(410),r)
    grow(c,P,N,lambda p,m,r:tangent(np.array([p[0]*1.5*(p[2]<.05),-.55*smooth(.06,-.03,p[2])-.25*(abs(p[0])>.055),-1])+r.normal(size=3)*.06,m),lambda p,r:r.uniform(.05,.075) if p[1]>1.722 or p[2]<.015 else .016,.0130*wide,seg(3),(0,1,2,0,4),r,lift=lambda p:.5*smooth(.1,.13,p[2])+.2,hug=lambda p,k:.0025+.007*smooth(1.72,1.77,p[1])*(1-smooth(.06,.10,p[2])*.7)+.003*k,roll=.2);band(c,l);S_.append(c)
    r=np.random.default_rng(105);c=Cards() # 5 locks
    P,N=roots(lambda P:allover(P)*(P[...,1]>1.655),[52,34,0][l],r)
    for p,m in zip(P,N):rope(c,p,m,r,[6,3,2][l],[4,3,3][l])
    S_.append(c)
    r=np.random.default_rng(106);c=Cards();K_=np.array([0,1.806,-.030]) # 6 top knot over an undercut
    P,N=roots(top(1.722,.008),n(270),r)
    grow(c,P,N,lambda p,m,r:tangent(K_-p,m)+r.normal(size=3)*.0015,lambda p,r:max(.02,np.linalg.norm(K_-p)*r.uniform(.95,1.1)),.0135*wide,seg(4),(0,1,2),r,lift=.16,hug=lambda p,k:.003+.006*k,roll=.15);knot(c,K_,r,l);S_.append(c)
    r=np.random.default_rng(107);c=Cards() # 7 wavy mop
    P,N=roots(lambda P:allover(P)*(P[...,1]>1.655),n(450),r);cr=np.array([.012,1.79,.0])
    grow(c,P,N,lambda p,m,r:tangent((p-cr)*[1,.6,1.15]*9+np.array([.20,-.30,.12])+r.normal(size=3)*.075,m),lambda p,r:r.uniform(.052,.082)*(1. if p[1]>1.72 else .55),.0125*wide,seg(3),(0,3,1),r,lift=.45,hug=lambda p,k:.003+.012*smooth(1.66,1.74,p[1])*(1-.35*k),wave=.0025,roll=.20,gravity=.3,taper=.18);S_.append(c)
    return S_
def shell(c,inside,layers,count,kind,thick=None,mask=lambda P:smooth(-.004,.017,hairline(P)),zone=lambda P:P[:,1]>1.6):
    lo=PARTS['head'][0];keep=inside(lo['P'])&(earMask(lo['P'])<.3)&zone(lo['P'])&(lo['P'][:,1]>1.55);F_=lo['F'][keep[lo['F']].all(1)];o=dict(P=lo['P'],F=F_,UV=lo['UV'][keep[lo['F']].all(1)]);P,T,U=decimate(o,count)
    used,inv=np.unique(T,return_inverse=True);P=P[used];T=inv.reshape(-1,3);cp,get=carry(hs,P);N=norm(get(HN))
    for h,t in layers:
        off=thick(P,h) if thick is not None else np.full(len(P),h);c.mesh(P+N*off[:,None],N,np.stack([P[:,0]*4+.5,P[:,1]*0+t],1),T,P,kind,t,mask(P))
def band(c,l): # a ring of cloth just behind the hairline
    m=[40,16,8][l];a=np.linspace(0,2*math.pi,m,endpoint=False);ring=[]
    for k in a:
        d=np.array([math.sin(k),0,math.cos(k)]);y=1.752-.034*(1-math.cos(k))/2-.006*abs(math.sin(k));o=np.array([0,y,.05]);h=tree.ray_cast(Vector(o+d*.3),Vector(-d))[0];ring.append(np.array(h))
    ring=np.array(ring);n=norm((ring-[0,1.73,.05])*[1,.0,1]);n=norm(n+[0,.25,0]);g=[(-.0085,.15),(-.0065,.95),(.0065,1.),(.0085,.2)] if l<2 else [(-.008,1.),(.008,1.)];g=[(a_,b*([.0045,.0055,.0110][l]+.0075*(1-np.cos(a)[:,None])/2+.003*abs(np.sin(a)[:,None]))) for a_,b in g]
    P=np.concatenate([ring+n*b+np.array([0,a_,0]) for a_,b in g]);N=np.concatenate([norm(n+np.array([0,a_*40,0])) for a_,b in g]);T=[]
    for i in range(len(g)-1):
        for j in range(m):x,y=i*m+j,i*m+(j+1)%m;T+=[[x,y,y+m],[x,y+m,x+m]]
    c.mesh(P,N,np.stack([np.tile(np.arange(m)/m,len(g)),np.repeat(np.linspace(0,1,len(g)),m)],1),T,np.tile(ring,(len(g),1)),4)
def rope(c,p,n,r,seg,sides):
    back=smooth(.13,-.02,p[2]);L=(.080+.055*back+.02*smooth(1.70,1.77,p[1]))*r.uniform(.85,1.15);q=p-n*.002;line=[q];d0=norm(np.array([p[0]*7+r.normal()*.12,.25-1.1*back,-.55-.35*(p[2]>.05)+.35*back])) ;rad=r.uniform(.0056,.0072)
    for i in range(seg):
        k=(i+1)/seg;_,cn,h=skull(q);v=norm(norm(tangent(d0,cn))*(1-k)**.7*1.1+cn*.16*(1-k)**2+np.array([0,-1.9*k,0])+r.normal(size=3)*.04);q=q+v*L/seg;cp,cn,h=skull(q)
        if h<rad*1.25:q=q+cn*(rad*1.25-h)
        line.append(q)
    line=np.array(line);t=norm(np.gradient(line,axis=0));a=norm(np.cross(t,[.3,.2,1.]));b=np.cross(t,a);P=[];N=[];U=[];T=[];R_=np.linspace(1,.72,seg+1)*rad;R_[-1]*=.45;R_[0]*=.8
    for i in range(seg+1):
        for j in range(sides+1):w=2*math.pi*j/sides;v=a[i]*math.cos(w)+b[i]*math.sin(w);P.append(line[i]+v*R_[i]);N.append(v);U.append([ROPE[0]+.004+(ROPE[2]-ROPE[0]-.008)*(.5+.5*math.cos(w)) ,ROPE[1]+.006+.488*(i/seg)])
    for i in range(seg):
        for j in range(sides):x=i*(sides+1)+j;y=x+sides+1;T+=[[x,x+1,y+1],[x,y+1,y]]
    c.mesh(np.array(P),np.array(N),np.array(U),T,p,5,np.repeat(np.linspace(.25,1,seg+1),sides+1),r.random())
def knot(c,K_,r,l):
    m=[90,26,0][l];R0=.024
    for i in range(m): # locks wound round a ball
        ax=norm(np.array([r.normal()*.35,1,r.normal()*.35]));a0=r.random()*6.3;y=r.uniform(-.75,.85);u=norm(np.cross(ax,[1,.1,0]));v=np.cross(ax,u);s=np.linspace(0,1.25,[4,3,2][l]);rr=math.sqrt(1-y*y);R1=R0*r.uniform(.92,1.08)
        nn=np.array([(u*math.cos(a0+q)+v*math.sin(a0+q))*rr+ax*y for q in s]);line=K_+[0,.012,0]+nn*R1*[1,.86,1];t=np.gradient(line,axis=0);c.strip(line,norm(np.cross(t,nn)),nn,.0125*[1,1.7,2][l],TILE(r.integers(3)),K_,r.random(),0,1.,.05)
def ball(c,K_,R0): # simple solid for the distance
    P=[[math.sin(a)*math.cos(b),math.cos(a),math.sin(a)*math.sin(b)] for a in (.5,1.57,2.6) for b in np.arange(5)*1.2566];P=np.array(P);T=[]
    for i in range(2):
        for j in range(5):x,y=i*5+j,i*5+(j+1)%5;T+=[[x,y,y+5],[x,y+5,x+5]]
    T+=[[0,2,1],[0,3,2],[0,4,3]];c.mesh(K_+P*R0,P,np.full((15,2),.5),T,np.repeat(K_[None],15,0),6)
def solid(): # far away: one closed volume per cut
    zone=[(lambda P:top(1.742)(P)>.5,lambda P,h:.006+.008*smooth(1.74,1.77,P[:,1])),(lambda P:top(1.722)(P)>.5,lambda P,h:.004+.020*smooth(1.71,1.765,P[:,1])),(lambda P:hairline(P)>.002,lambda P,h:.002+.016*smooth(1.72,1.76,P[:,1])*(1+.5*smooth(.08,.12,P[:,2]))),
     (lambda P:hairline(P)>.002,lambda P,h:P[:,0]*0+.006),(lambda P:hairline(P)>.002,lambda P,h:.003+.009*smooth(1.70,1.76,P[:,1])),(lambda P:hairline(P)>.002,lambda P,h:.008+.010*smooth(1.70,1.76,P[:,1])),(lambda P:top(1.722)(P)>.5,lambda P,h:P[:,0]*0+.007),(lambda P:hairline(P)>-.010,lambda P,h:.008+.018*smooth(1.66,1.75,P[:,1]))]
    o=[]
    for k,(a,b) in enumerate(zone):
        c=Cards();shell(c,a,[(0,1.)],[60,70,80,60,70,70,50,90][k],6,b)
        if k==4:band(c,2)
        if k==6:ball(c,np.array([0,1.806,-.036]),.026)
        if k==5:
            r=np.random.default_rng(5);P,N=roots(lambda P:allover(P)*(P[...,1]<1.72)*(P[...,2]<.06),12,r)
            for p,m in zip(P,N):rope(c,p,m,r,2,3)
        o.append(c)
    return o
HAIR=[styles(0),styles(1),solid()]
# lashes, beard locks and the referee's watch share one part; the shader folds away what a person does not have
def fuzz(l):
    r=np.random.default_rng(300);c=Cards();h=PARTS['head'][1];E=np.sort(np.concatenate([h['T'][:,[0,1]],h['T'][:,[1,2]],h['T'][:,[2,0]]]),1);E,k=np.unique(E,axis=0,return_counts=True);b=np.unique(E[k==1]);m=[10,5][l];x0,y0,x1,y1=TILE(5)
    for s_,(c0,R0) in zip((1,-1),EYES):
        q=h['P'][b];q=q[(np.linalg.norm(q-c0,axis=1)<.021)&(q[:,2]>.12)];x=q[:,0]*s_;lo,hi=x.min(),x.max();line=[]
        for up_ in (1,0):
            g=np.linspace(lo+.0012,hi-.0003,m);pts=np.array([(lambda w:w[np.argmax(w[:,1]*(1 if up_ else -1))])(q[abs(x-v)<=max(.0016,np.sort(abs(x-v))[2])]) for v in g]);t=np.linspace(0,1,m)[:,None];L=[.0036,.0018][1-up_]*(.55+.75*t)
            d=norm(np.array([0,0,1.])+np.array([0,.45 if up_ else -.55,0])+np.array([s_*.75,0,0])*(t-.35));P=np.concatenate([pts+[0,0,-.0002],pts+d*L]);n=np.tile([0,.3,1.],(2*m,1));T=[]
            for i in range(m-1):T+=[[i,i+1,i+m+1],[i,i+m+1,i+m]]
            u=x0+(x1-x0)*t[:,0];c.mesh(P,n,np.concatenate([np.stack([u,np.full(m,.12)],1),np.stack([u,np.full(m,.80 if up_ else .7)],1)]),T,np.tile(pts,(2,1)),0,np.repeat([0.,1.],m))
    shell(c,lambda P:beardZone(P)>.04,[(.0012,.30),(.0024,.65),(.0036,1.)] if l==0 else [(.0022,.6)],[190,90][l],1,lambda P,h:h*(.6+.7*smooth(1.612,1.590,P[:,1])),lambda P:beardZone(P)*smooth(1.690,1.655,P[:,1])*(1-np.exp(-(P[:,0]/.007)**2)*smooth(1.619,1.624,P[:,1])),lambda P:P[:,1]<1.70)
    head_=c.done();c=Cards();q=joint('wrist.L');e=norm(wr-el);o=el+(wr-el)*.93;out=norm(np.cross(joint('finger2-1.L')-q,joint('finger5-1.L')-q));out=norm(out-e*(out@e));o,n,_,_=PARTS['arm'][1]['tree'].ray_cast(Vector(o+out*.08),Vector(-out));o=np.array(o);a=e;b_=np.cross(out,a);m=[14,8][l];g=np.arange(m)*2*math.pi/m
    ring=lambda R1,z:np.array([o+(a*math.cos(k)+b_*math.sin(k))*R1+out*z for k in g]);v=np.array([a*math.cos(k)+b_*math.sin(k) for k in g]);P=np.concatenate([ring(.0195,-.004),ring(.0195,.0065),ring(.0170,.0082),ring(.0170,.0078),[o+out*.0078]]);N=np.concatenate([v,norm(v+out),norm(v*.3+out),np.tile(out,(m+1,1))]);T=[]
    for k in range(2):
        for j in range(m):x,y=k*m+j,k*m+(j+1)%m;T+=[[x,y,y+m],[x,y+m,x+m]]
    T+=[[3*m+j,3*m+(j+1)%m,4*m] for j in range(m)];c.mesh(P,N,np.concatenate([np.stack([np.cos(g),np.sin(g)],1)]*4+[[[0,0]]])*.5+.5,T,o,3,np.r_[np.zeros(3*m),np.ones(m+1)]);w=c.done('arm');w['O']=w['O']*0;return join([head_,w])
for l in (0,1):
    o=fuzz(l);OUT['lods'][l]['fuzz']=pack(o,extras(o,xF=o['X']),(1,1));print('lod',l,'fuzz',len(o['T']),'triangles')
for l,S_ in enumerate(HAIR):
    for k,c in enumerate(S_):
        o=c.done();OUT['lods'][l]['hair%d'%k]=pack(o,{'xA':o['O'][:,0],'xB':o['O'][:,1],'xF':o['X']},(1,1));print('lod',l,'hair%d'%k,len(o['T']),'triangles')

# ---------- checks and output
for l,L in enumerate(OUT['lods']):
    names={'skin','eyes',*('hair%d'%k for k in range(8))}|({'fuzz'} if l<2 else set());assert set(L)==names,set(L)
    count={n:len(base64.b64decode(q['idx']))//6 for n,q in L.items()};worst=sum(v for n,v in count.items() if not n.startswith('hair'))+max(v for n,v in count.items() if n.startswith('hair'));print('lod',l,'one player at most',worst,'triangles');assert worst<=[13200,3600,1000][l]
    for q in L.values():assert np.frombuffer(base64.b64decode(q['idx']),np.uint16).max()<len(base64.b64decode(q['pos']))//6
data=json.dumps(OUT,separators=(',',':'));print('skin.json',round(len(data)/1e6,2),'MB');assert len(data)<4.2e6
open(HERE+'/skin.json','w').write(data)
