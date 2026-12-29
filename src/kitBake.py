# Kit of the players and the referee: patterns, cloth simulation, detail levels and fold maps -> kit.json
# Run: python kitBake.py <folder with rig.json and foundation.npz> [cache folder]
import sys,os,json,math,base64,io,numpy as np,bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));D=sys.argv[1] if len(sys.argv)>1 else HERE
rig=json.load(open(D+'/rig.json'));BONES=rig['bones'];REST=np.array(rig['rest']);PARENT=rig['parent'];B={n:i for i,n in enumerate(BONES)}
F=np.load(D+'/foundation.npz');V=F['V'];W=F['W']
def faces_of(group,g=None):
    o=[]
    for l in open(D+'/../mh/base.obj'):
        if l.startswith('g '):g=l[2:].strip()
        elif l.startswith('f ') and g==group:o.append([int(x.split('/')[0])-1 for x in l.split()[1:]])
    return o
BODY=faces_of('body')
unit=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-12)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def bvh(P,faces):return BVHTree.FromPolygons([Vector(p) for p in P],faces)
def nearest(tree,P):
    c=np.empty((len(P),3));n=np.empty((len(P),3));f=np.empty(len(P),int)
    for i,p in enumerate(P):a,b,k,_=tree.find_nearest(Vector(p));c[i]=a;n[i]=b;f[i]=k
    return c,n,f
def signed(tree,P):
    c,n,f=nearest(tree,P);d=P-c;return np.einsum('ij,ij->i',d,n),c,n,f

# ---- posing: directions of the limbs, the same for the simulation, the checks and the test page
def minrot(a,b):
    a,b=unit(np.asarray(a,float)),unit(np.asarray(b,float));v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c+1e-9)
def euler(x=0,y=0,z=0):
    x,y,z=np.radians([x,y,z]);cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
CHILD={'upperArm':'foreArm','foreArm':'hand','thigh':'shin','shin':'foot'}
def pose(p):
    """p: {'pelvis':[ex,ey,ez], 'spine'.., 'move':[x,y,z], 'upperArmL':[dx,dy,dz] (direction of the limb), 'clavicleL':[ex,ey,ez] ...} -> 21 skin matrices"""
    R=[None]*21;T=[None]*21;M=np.zeros((21,3,4))
    for b,n in enumerate(BONES):
        q=PARENT[b];Rp=np.eye(3) if q<0 else R[q];T[b]=REST[b]+np.array(p.get('move',[0,0,0])) if q<0 else T[q]+Rp@(REST[b]-REST[q])
        k=n[:-1]
        if n in p and k in CHILD:
            d=REST[B[CHILD[k]+n[-1]]]-REST[b];R[b]=minrot(Rp@d,p[n])@Rp
        else:R[b]=Rp@euler(*p[n]) if n in p else Rp
        M[b,:,:3]=R[b];M[b,:,3]=T[b]-R[b]@REST[b]
    return M
def skin(M,P,w):
    m=np.einsum('nb,bij->nij',w,M);return np.einsum('nij,nj->ni',m[:,:,:3],P)+m[:,:,3]
def unskin(M,P,w):
    m=np.einsum('nb,bij->nij',w,M);return np.linalg.solve(m[:,:,:3],(P-m[:,:,3])[:,:,None])[:,:,0]
def mirror(p):
    o={}
    for k,v in p.items():
        if k[-1] in 'LR' and k[:-1]+'L' in B:o[k[:-1]+('R' if k[-1]=='L' else 'L')]=[-v[0],v[1],v[2]] if k[:-1] in CHILD else [v[0],-v[1],-v[2]]
        else:o[k]=v
    return o
both=lambda p:{**mirror({k:v for k,v in p.items() if k[-1]=='L'}),**p}
RELAX=both({'upperArmL':[.27,-1,.0],'foreArmL':[.12,-1,.25],'thighL':[.07,-1,.02],'shinL':[.03,-1,-.05]})
SIMPOSE={**RELAX,'pelvis':[0,-4,0],'spine':[1,5,-1.5],'chest':[1,7,-1]}
POSES={'hip':{**RELAX,'upperArmR':[-.55,-.75,-.35],'foreArmR':[.75,-.62,.10]},'hipback':{**RELAX,'upperArmR':[-.45,-.65,-.60],'foreArmR':[.70,-.70,.10]},'apose':{},'relaxed':RELAX,
 'sprint':{'pelvis':[8,-6,0],'spine':[4,6,0],'chest':[4,10,0],'move':[0,-.02,0],'thighL':[.05,-.35,.95],'shinL':[.02,-.97,-.30],'thighR':[-.05,-.85,-.52],'shinR':[-.02,-.35,-.95],
  'upperArmL':[.28,-.75,-.62],'foreArmL':[.1,-.35,.95],'upperArmR':[-.25,-.85,.50],'foreArmR':[.2,.45,.85]},
 'keeper':both({'pelvis':[14,0,0],'spine':[6,0,0],'chest':[4,0,0],'move':[0,-.16,0],'thighL':[.62,-.75,.42],'shinL':[.22,-.93,-.38],'upperArmL':[.80,-.55,.35],'foreArmL':[.45,-.35,.85]}),
 'overhead':both({'clavicleL':[0,0,24],'upperArmL':[.32,1,.05],'foreArmL':[.05,1,.1],'thighL':[.10,-1,.02],'shinL':[.04,-1,-.05]}),
 'kick':{'pelvis':[-12,14,0],'spine':[4,-8,0],'chest':[8,-18,0],'thighR':[.10,-.12,1],'shinR':[.08,.10,1],'thighL':[.10,-1,-.12],'shinL':[.05,-.98,-.18],'upperArmL':[.72,-.35,.62],'foreArmL':[.1,-.2,1],'upperArmR':[-.80,-.30,-.55],'foreArmR':[-.75,-.55,.1]}}

# ---- grids of a garment: patches of vertex ids that share their borders
class Net:
    def __init__(s):s.p=[];s.key={};s.patch=[]
    def grid(s,name,pos,keys,uv,uv2,flip,mask=0.,**k): # pos: rows x cols x 3, keys: ids of shared borders
        r,c=pos.shape[:2];ids=np.empty((r,c),int)
        for j in range(r):
            for i in range(c):
                key=keys(j,i) if keys else None;key=key if key is not None else (name,j,i)
                if key not in s.key:s.key[key]=len(s.p);s.p.append(pos[j,i])
                ids[j,i]=s.key[key]
        s.patch.append(dict(name=name,ids=ids,uv=uv,uv2=uv2,flip=flip,mask=mask,**k));return ids
    def done(s):
        s.p=np.array(s.p);q=[]
        for a in s.patch:
            i=a['ids'];x=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4);q.append(x[:,::-1] if a['flip'] else x)
        s.quads=np.concatenate(q);e=np.sort(np.concatenate([s.quads[:,[k,(k+1)%4]] for k in range(4)]),1);s.edges=np.unique(e,axis=0);s.deg=np.bincount(s.edges.ravel(),minlength=len(s.p))[:,None]
        return s
    def lap(s,x):
        o=np.zeros_like(x);np.add.at(o,s.edges[:,0],x[s.edges[:,1]]);np.add.at(o,s.edges[:,1],x[s.edges[:,0]]);return o/s.deg
    def soften(s,x,n,k=.6):
        for _ in range(n):x=x*(1-k)+k*s.lap(x)
        return x
    def fair(s,x,n): # low-pass that keeps the volume
        for _ in range(n):x=x+.5*(s.lap(x)-x);x=x-.53*(s.lap(x)-x)
        return x
    def normals(s,x):
        q=s.quads;c=np.cross(x[q[:,2]]-x[q[:,0]],x[q[:,3]]-x[q[:,1]]);n=np.zeros_like(x)
        for k in range(4):np.add.at(n,q[:,k],c)
        return unit(n)
def body_weights(P,n,net,tree=None,extra=None):
    tree=tree or BODYTREE;_,_,f=nearest(tree,P);w=np.array([W[BODY[k]].mean(0) for k in f]);return net.soften(w,n)
BODYTREE=bvh(V,BODY)

def cloth(net,P0,frames,bodyat,bodyfaces,pins=None,seams=None,**k):
    """Blender cloth over a moving body. bodyat(t) for t in 0..1 gives its vertices"""
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.gravity=(0,-9.81*k.get('gravity',1),0);sc.frame_start=1;sc.frame_end=frames
    def add(n,p,f):
        m=bpy.data.meshes.new(n);m.from_pydata([tuple(x) for x in p],[],[list(map(int,x)) for x in f]);m.update();o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);return o
    used=sorted({i for f in bodyfaces for i in f});to={i:j for j,i in enumerate(used)};body=add('body',bodyat(0)[used],[[to[i] for i in f] for f in bodyfaces])
    body.shape_key_add(name='Basis');N=k.get('steps',8);move=k.get('move',.55)
    for j in range(1,N+1):
        key=body.shape_key_add(name=f'k{j}');key.data.foreach_set('co',bodyat(j/N)[used].astype('f4').ravel())
        for t,v in ((j-1,0.),(j,1.),(j+1,0. if j<N else 1.)):key.value=v;key.keyframe_insert('value',frame=1+frames*move*t/N)
    act=body.data.shape_keys.animation_data.action
    try:curves=act.fcurves
    except AttributeError:curves=act.layers[0].strips[0].channelbags[0].fcurves
    for c in curves:
        for q in c.keyframe_points:q.interpolation='LINEAR'
    body.modifiers.new('c','COLLISION');body.collision.thickness_outer=k.get('gap',.004);body.collision.cloth_friction=k.get('friction',8);body.collision.damping=.5
    o=add('cloth',P0,net.quads);m=o.modifiers.new('cloth','CLOTH');s=m.settings;c=m.collision_settings
    s.quality=k.get('quality',10);s.mass=k.get('mass',.15);s.air_damping=k.get('air',1.5)
    s.tension_stiffness=s.compression_stiffness=k.get('stretch',40);s.shear_stiffness=k.get('shear',10);s.bending_stiffness=k.get('bend',.3);s.bending_model='ANGULAR'
    s.tension_damping=s.compression_damping=s.shear_damping=k.get('damp',10);s.bending_damping=.5
    c.collision_quality=k.get('cq',4);c.distance_min=.002;c.use_self_collision=k.get('self',False);c.self_distance_min=.0025
    if pins is not None:
        g=o.vertex_groups.new(name='pin')
        for i in np.nonzero(pins>0)[0]:g.add([int(i)],float(pins[i]),'REPLACE')
        s.vertex_group_mass='pin';s.pin_stiffness=k.get('pin',1);o.shape_key_add(name='Basis');key=o.shape_key_add(name='goal');key.data.foreach_set('co',k['goal'].astype('f4').ravel())
        for t,v in ((.25,0.),(move,1.)):key.value=v;key.keyframe_insert('value',frame=1+frames*t)
        m.point_cache.frame_start=1
    m.point_cache.frame_end=frames
    for f in range(1,frames+1):
        sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());x=np.empty(len(P0)*3,'f4');e.data.vertices.foreach_get('co',x);return x.reshape(-1,3).astype(float)

NA,NH,NB,NS=48,72,36,36;NK=24 # columns per quarter, rows to the armpit, rows of the armhole, rows of the sleeve, neckline columns per quarter
HEM,PIT,TOP=.885,1.278,1.552
def curve(pts,n): # smooth curve through points, equal steps
    p=np.array(pts,float);t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];m=np.gradient(p,t,axis=0) if len(p)>2 else np.repeat([(p[1]-p[0])/t[1]],2,0)
    s=np.linspace(0,t[-1],600);k=np.clip(np.searchsorted(t,s,side='right')-1,0,len(t)-2);h=(t[k+1]-t[k])[:,None];u=((s-t[k])/h[:,0])[:,None]
    c=(2*u**3-3*u**2+1)*p[k]+(u**3-2*u**2+u)*h*m[k]+(3*u**2-2*u**3)*p[k+1]+(u**3-u**2)*h*m[k+1]
    return equal(c,n)
def equal(c,n):
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];s=np.linspace(0,t[-1],n+1);return np.stack([np.interp(s,t,c[:,k]) for k in range(3)],1)
def ease_in(y,ys,v): # smooth interpolation of a measurement over the height
    m=np.gradient(v,ys);k=np.clip(np.searchsorted(ys,y,side='right')-1,0,len(ys)-2);h=ys[k+1]-ys[k];u=(y-ys[k])/h
    return (2*u**3-3*u**2+1)*v[k]+(u**3-2*u**2+u)*h*m[k]+(3*u**2-2*u**3)*v[k+1]+(u**3-u**2)*h*m[k+1]
def ring(y): # quarter outline of the hanging body part, front and back halves share the side point
    Y=np.array([.88,.98,1.10,1.20,1.278]);a=ease_in(y,Y,np.array([.194,.186,.173,.183,.197]));f=ease_in(y,Y,np.array([.160,.158,.155,.160,.166]));b=ease_in(y,Y,np.array([-.105,-.104,-.078,-.081,-.091]))
    c=.028;t=np.linspace(0,np.pi/2,400);e=2/2.35;x=a*np.sin(t)**e;z=np.cos(t)**e;return [equal(np.stack([x,0*x+y,c+(d-c)*z],1),NA) for d in (f,b)]
def coons(bottom,top,left,right): # rows go bottom -> top
    r,c=len(left),len(bottom);u=np.linspace(0,1,c)[None,:,None];v=np.linspace(0,1,r)[:,None,None]
    return (1-v)*bottom[None]+v*top[None]+(1-u)*left[:,None]+u*right[:,None]-((1-u)*(1-v)*bottom[0]+u*(1-v)*bottom[-1]+(1-u)*v*top[0]+u*v*top[-1])
def out(P,ease): # keep a distance to the bind-pose body
    d,c,n,_=signed(BODYTREE,P);k=d<ease;P=P.copy();P[k]=c[k]+n[k]*ease;return P
HOLE=.18
def template():
    net=Net();rows=[ring(HEM+(PIT-HEM)*j/NH) for j in range(NH+1)]
    tip=np.array([.196,1.492,.018]);neck=np.array([.078,1.545,.018])
    necks=[curve([[0,1.487,.100],[.034,1.497,.090],[.064,1.522,.062],neck],NK),curve([[0,1.548,-.040],[.036,1.549,-.031],[.066,1.549,-.008],neck],NK)]
    slope=curve([neck,[.138,1.517,.018],tip],NA-NK);arm=[]
    for f in (0,1):
        P0=rows[NH][f][-1];hole=curve([P0,[.176,1.318,.100],[.168,1.375,.112],[.176,1.44,.086],tip] if f==0 else [P0,[.180,1.318,-.045],[.172,1.375,-.066],[.180,1.44,-.052],tip],NB);arm.append(hole)
    uscale=.25
    for sx in (1,-1):
        for f in (0,1):
            S_=np.array([sx,1,1]);nm=('L' if sx>0 else 'R')+'fb'[f];P=np.array([r[f] for r in rows])
            U=lambda q:(q if f==0 else .5-q) if sx>0 else (1-q if f==0 else .5+q)
            g=np.linspace(0,uscale,NA+1);uvl=np.stack([np.repeat(U(g)[None],NH+1,0),np.repeat(((P[:,0,1]-HEM)/(TOP-HEM))[:,None],NA+1,1)],-1)
            def kl(j,i,s=nm[0],f=f):
                if i==0:return('c',f,j)
                if i==NA:return('side',s,j)
                if j==NH:return('chest',s,f,i)
            net.grid('low'+nm,P*S_,kl,uvl,None,(sx>0)==(f==1),kind='body')
            top=np.concatenate([necks[f],slope[1:]]);line=curve([P[-1,0],(P[-1,0]+necks[f][0])/2+[0,0,.004 if f==0 else -.010],necks[f][0]],NB)
            Q=coons(P[-1],top,line,arm[f])
            for _ in range(30): # taut surface over the shoulders, a little off the body
                q=out(Q.reshape(-1,3),.007).reshape(Q.shape);q[1:-1,1:-1]=.5*q[1:-1,1:-1]+.125*(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:]);q[0]=P[-1];q[:,-1]=arm[f];q[-1]=top;q[:,0,0]=0;Q=q
            xs=P[-1,:,0];ux=np.interp(Q[...,0],xs,g);k=smooth(0,10,np.arange(NB+1))[:,None];ux=ux*k+g[None]*(1-k)
            j0=int(ux[:,NA].argmin());m=smooth(j0,NB,np.arange(NB+1))[j0:,None];ux[j0:]*=(ux[j0,NA]*(1-m)+HOLE*m)/ux[j0:,NA:] # the pattern meets the sleeve in one line, the same in front and behind
            uvu=np.stack([U(ux),np.minimum((Q[...,1]-HEM)/(TOP-HEM),1-24/512)],-1)
            def ku(j,i,s=nm[0],f=f):
                if j==0:return kl(NH,i,s,f) if 0<i<NA else (('c',f,NH) if i==0 else ('side',s,NH))
                if j==NB and i>=NK:return('slope',s,i) if i<NA else ('hole',s,NB)
                if i==0:return('cu',f,j)
                if j==NB:return('neck',s,f,i)
                if i==NA:return('hole',s,j if f==0 else 2*NB-j)
            net.grid('up'+nm,Q*S_,ku,uvu,None,(sx>0)==(f==1),kind='body')
        s='LR'[sx<0];hole=np.concatenate([arm[0],arm[1][::-1][1:]]);a,b=REST[B['upperArmL']],REST[B['foreArmL']];ax=unit(b-a)
        # sleeve: the loop turns from the armhole to a round opening around the arm
        side=unit(np.cross(ax,[0,0,1]));side=side if side[1]>0 else -side;fr=np.cross(side,ax);fr=fr if fr[2]>0 else -fr;m=np.arange(2*NB+1)/(2*NB)*2*np.pi;L=.195;end=np.array([a+ax*(L-.010*np.cos(t)*0)+(-side*np.cos(t)*.061+fr*np.sin(t)*.060)+side*.004 for t in m])
        t=np.linspace(0,1,NS+1)[:,None,None];Q=hole[None]*(1-t)+end[None]*t
        for _ in range(24):
            q=out(Q.reshape(-1,3),.007).reshape(Q.shape);r=np.roll(q[:,:-1],1,1),np.roll(q[:,:-1],-1,1);w=q.copy();w[1:-1,:-1]=.5*q[1:-1,:-1]+.125*(q[:-2,:-1]+q[2:,:-1]+r[0][1:-1]+r[1][1:-1]);w[:,-1]=w[:,0];w[0]=hole;Q=w
        uvs=np.stack(np.meshgrid(np.linspace(.02,.23,2*NB+1),np.linspace(.6,.3,NS+1)),-1)
        def ks(j,i,s=s):
            if j==0:
                return ('side',s,NH) if i in(0,2*NB) else ('hole',s,i)
            if i==2*NB:return('sl',s,j,0)
            return('sl',s,j,i)
        net.grid('sleeve'+s,Q*np.array([sx,1,1]),ks,uvs,None,sx>0,mask=1.,kind='sleeve')
    net.done();x=net.p;free=smooth(1.20,1.29,x[:,1])[:,None]*(net.deg>3)
    for i in range(160): # one smooth sewn surface across the seams
        x=x+free*.6*(net.lap(x)-x)
        if i%4==3:x=np.where(net.deg>3,out(x,.008),x)
    net.p=x;ups=[a for a in net.patch if a['name'].startswith('up')];run=[np.r_[np.zeros((1,NA+1)),np.cumsum(np.linalg.norm(np.diff(x[a['ids']],axis=0),axis=-1),0)] for a in ups];most=max(r.max() for r in run);pit=(PIT-HEM)/(TOP-HEM)
    for a,r in zip(ups,run): # height on the painted shirt follows the cloth over the shoulder
        a['uv'][...,1]=pit+r*(1-24/512-pit)/most
    return net

def bind(k):
    b=B[k];return list(unit(REST[B[CHILD[k[:-1]]+k[-1]]]-REST[b])) if k[:-1] in CHILD else [0,0,0]
def lerp(a,b,t):return {k:[(1-t)*p+t*q for p,q in zip(a.get(k,bind(k)),b.get(k,bind(k)))] for k in {**a,**b}}

# ---- detail levels, baked maps, file format
from PIL import Image
def cat(P,j,i): # smooth sampling of a vertex grid
    r,c=P.shape[:2];j0=np.floor(j).astype(int);i0=np.floor(i).astype(int);u=(j-j0)[...,None] if P.ndim>2 else j-j0;v=(i-i0)[...,None] if P.ndim>2 else i-i0
    w=lambda t:(-.5*t+t*t-.5*t**3,1-2.5*t*t+1.5*t**3,.5*t+2*t*t-1.5*t**3,-.5*t*t+.5*t**3);A,C=w(u),w(v)
    return sum(A[a]*C[b]*P[np.clip(j0+a-1,0,r-1),np.clip(i0+b-1,0,c-1)] for a in range(4) for b in range(4))
def tangent_maps(net,x,base,nb):
    """fold normals per patch vertex in the frame that the shader's screen-space perturb() rebuilds from uv2"""
    n=net.normals(x)
    for a in net.patch:
        i=a['ids'];P=base[i];U=a['uv2'];N=nb[i];Pi=np.gradient(P,axis=1);Pj=np.gradient(P,axis=0);Ui=np.gradient(U,axis=1);Uj=np.gradient(U,axis=0)
        E,Fm,G=(Pi*Pi).sum(-1),(Pi*Pj).sum(-1),(Pj*Pj).sum(-1);det=np.maximum(E*G-Fm*Fm,1e-14)
        g=[((G*Ui[...,k]-Fm*Uj[...,k])/det)[...,None]*Pi+((E*Uj[...,k]-Fm*Ui[...,k])/det)[...,None]*Pj for k in(0,1)]
        s=np.maximum(np.linalg.norm(g[0],axis=-1),np.linalg.norm(g[1],axis=-1))[...,None]+1e-9;M=np.stack([g[0]/s,g[1]/s,N],-1)+1e-6*np.eye(3)
        m=np.linalg.solve(M,n[i][...,None])[...,0];m[...,2]=np.maximum(m[...,2],.15);a['tan']=unit(m)
def deepen(net,x,k,n=30): # stronger folds: push the relief away from its own soft average
    b=net.fair(x,1);b=net.soften(b,n,.5);d=x-b;N=net.normals(b);h=(d*N).sum(1,keepdims=True);free=(net.deg>3);return x+free*N*np.clip(h*(k-1),-.008,.008)
def cavity(net,x,n=10): # light ridges, dark valleys
    b=net.soften(x,n,.5);h=((x-b)*net.normals(b)).sum(1,keepdims=True);h=np.where(net.deg>3,h,0);return np.clip(net.soften(h,1,.5)[:,0]/.0011,-1,1)
def folds_ao(net,x,rays=56,reach=.07):
    trees={};of=np.empty(len(x),object) # sleeves and body shade themselves only, the arm moves
    for kind in sorted({a['kind'] for a in net.patch}): # fixed order: the armhole seam belongs to the last one
        q=np.concatenate([np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4) for i in (a['ids'] for a in net.patch if a['kind']==kind)]);trees[kind]=bvh(x,q.tolist());of[np.unique(q)]=kind
    n=net.normals(x);g=(np.arange(rays)+.5)/rays;ph=np.pi*(1+5**.5)*np.arange(rays);d=np.stack([np.sqrt(g)*np.cos(ph),np.sqrt(g)*np.sin(ph),np.sqrt(1-g)],1);o=np.empty(len(x))
    for i in range(len(x)):
        a=n[i];t=unit(np.cross(a,[0,1,0] if abs(a[1])<.9 else [1,0,0]));b=np.cross(a,t);R=d@np.stack([t,b,a]);p=Vector(x[i]+a*.0012);h=0.
        tree=trees[of[i]]
        for r in R:
            l=tree.ray_cast(p,Vector(r),reach)[3]
            if l is not None:h+=1-l/reach
        o[i]=1-h/rays
    return o
def paint_map(patches,size,up=7):
    """patches: (uv grid, field grid) -> image, gaps filled from the borders"""
    w,h=size;acc=np.zeros((h*w,4));
    for U,Fd in patches:
        r,c=U.shape[:2];j,i=np.meshgrid(np.linspace(0,r-1,(r-1)*up+1),np.linspace(0,c-1,(c-1)*up+1),indexing='ij')
        q=cat(Fd,j,i);u=np.stack([np.clip(j,0,r-1),np.clip(i,0,c-1)]);j0=np.minimum(np.floor(j).astype(int),r-2);i0=np.minimum(np.floor(i).astype(int),c-2);a,b=(j-j0)[...,None],(i-i0)[...,None]
        t=(1-a)*(1-b)*U[j0,i0]+(1-a)*b*U[j0,i0+1]+a*(1-b)*U[j0+1,i0]+a*b*U[j0+1,i0+1]
        k=np.clip((t[...,1]*h).astype(int),0,h-1)*w+np.clip((t[...,0]*w).astype(int),0,w-1)
        for z in range(q.shape[-1]):acc[:,z]+=np.bincount(k.ravel(),q[...,z].ravel(),minlength=h*w)
        acc[:,3]+=np.bincount(k.ravel(),minlength=h*w)
    acc=acc.reshape(h,w,4);full=acc[...,3]>0;im=np.where(full[...,None],acc[...,:3]/np.maximum(acc[...,3:],1),0);m=full.astype(float)
    for _ in range(24): # grow into the gaps so that small mip levels stay clean
        s=np.zeros_like(im);t=np.zeros_like(m)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):s+=np.roll(im*m[...,None],(dy,dx),(0,1));t+=np.roll(m,(dy,dx),(0,1))
        new=(m==0)&(t>0);im[new]=s[new]/t[new][:,None];m[new]=1
    im[m==0]=[0,0,1];return im
def webp(im,q=90):
    b=io.BytesIO();Image.fromarray(im).save(b,'WEBP',quality=q,method=6);d=b.getvalue();back=np.asarray(Image.open(io.BytesIO(d)).convert('RGB')).astype(float);e=np.abs(back-im)
    print('  webp KB',len(d)//1024,'mean error of 255',e.mean((0,1)).round(2));return 'data:image/webp;base64,'+base64.b64encode(d).decode()
def pack_maps(im):return np.clip(np.stack([im[...,0]*.5+.5,im[...,1]*.5+.5,im[...,2]],-1)*255+.5,0,255).astype(np.uint8)
class Part: # one mesh of one detail level
    def __init__(s,extras):s.v=[];s.n=[];s.uv=[];s.w=[];s.f=[];s.ex={k:[] for k in extras};s.c=0
    def add(s,v,n,uv,w,f,**ex):
        v=np.asarray(v,float);s.v.append(v);s.n.append(n);s.uv.append(uv);s.w.append(w);s.f.append(np.asarray(f,int).reshape(-1,3)+s.c);s.c+=len(v)
        for k in s.ex:e=np.asarray(ex[k],float);s.ex[k].append(np.broadcast_to(e,(len(v),e.shape[-1])) if e.ndim else np.full((len(v),1),float(e)))
    def grid(s,P,N,UV,Wt,flip,**ex):
        r,c=P.shape[:2];i=np.arange(r*c).reshape(r,c);q=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4);q=q[:,::-1] if flip else q
        # split along the shorter diagonal: keeps folds crisp
        X=P.reshape(-1,3);d=np.linalg.norm(X[q[:,0]]-X[q[:,2]],axis=1)<=np.linalg.norm(X[q[:,1]]-X[q[:,3]],axis=1);t=np.concatenate([np.where(d[:,None],q[:,[0,1,2]],q[:,[0,1,3]]),np.where(d[:,None],q[:,[0,2,3]],q[:,[1,2,3]])])
        s.add(X,N.reshape(-1,3),UV.reshape(-1,2),Wt.reshape(-1,21),t,**{k:(e.reshape(-1,e.shape[-1]) if getattr(e,'ndim',0)>1 else e) for k,e in ex.items()})
    def done(s):
        v,n,uv,w,f=map(np.concatenate,(s.v,s.n,s.uv,s.w,s.f));ex={k:np.concatenate(e) for k,e in s.ex.items()}
        a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]];f=f[np.linalg.norm(np.cross(b-a,c-a),axis=1)>1e-9]
        key=np.round(np.concatenate([v*2e4,n*60,uv*2e4]+[e*4e3 for e in ex.values()],1)).astype(np.int64);_,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
        o=np.argsort(i);rank=np.empty_like(o);rank[o]=np.arange(len(o));i=i[o];f=rank[inv][f]
        s.V,s.N,s.UV,s.W,s.F,s.E=v[i],unit(n[i]),uv[i],w[i],f,{k:e[i] for k,e in ex.items()};return s
    def json(s,scale={}):
        b=lambda a,t:base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode();assert len(s.V)<65536 and np.abs(s.V).max()<2.04 and s.UV.min()>=-1e-6 and s.UV.max()<=1+1e-6,(len(s.V),s.UV.min(),s.UV.max())
        o=np.argsort(-s.W,1)[:,:4];w=np.take_along_axis(s.W,o,1);w=w/w.sum(1,keepdims=True)*255;q=np.floor(w).astype(int);left=255-q.sum(1);r=np.argsort(-(w-q),1);
        for k in range(4):q[np.arange(len(q)),r[:,k]]+=(left>k)
        assert (q.sum(1)==255).all()
        return dict(pos=b(np.round(s.V*16000),'<i2'),nor=b(np.round(s.N*127),'i1'),uv=b(np.round(np.clip(s.UV,0,1)*65535),'<u2'),bone=b(o,'u1'),wgt=b(q,'u1'),idx=b(s.F.ravel(),'<u2'),extra={k:dict(n=e.shape[1],k=scale.get(k,16000),d=b(np.round(e*scale.get(k,16000)),'<i2')) for k,e in s.E.items()})

ATLAS=(1024,1024)
def finish_shirt(net,xs,w,under=None):
    Mr=pose(SIMPOSE);x=unskin(Mr,xs,w)
    pit=np.exp(-((np.abs(x[:,0])-.185)/.05)**2-((x[:,1]-1.34)/.095)**2)[:,None];x=x+0
    for _ in range(22):q=net.fair(x,1);x=x+(q-x)*np.clip(pit*1.6,0,1)
    x=net.fair(x,4);
    N0=net.normals(x);body=np.zeros(len(x));
    for a in net.patch:
        if a['kind']=='body':body[a['ids']]=1
    for sx in (1,-1): # drag lines that fan out from the armpits over the chest and the shoulder blades
        for front,(px,py),amp,seed in ((1,(.178,1.325),.0021,1.),(0,(.180,1.33),.0018,4.)):
            dx=(px-sx*x[:,0]);dy=x[:,1]-py;r=np.hypot(dx,dy);ang=np.arctan2(dy,dx);side=smooth(-.2,.35,N0[:,2]*(1 if front else -1))
            g=(np.sin(ang*8.5+seed+sx*.7+2.2*np.sin(r*13+seed))+.5*np.sin(ang*15+3*seed+sx+1.4*np.sin(r*21)))*amp;x=x+N0*(g*body*side*smooth(.012,.05,r)*smooth(.23,.09,r)*smooth(-1.5,-.6,ang)*smooth(1.9,1.2,ang))[:,None]
    x=deepen(net,x,1.7);d,c,n,_f=signed(BODYTREE,x);u=(d<.0045)&(d>-.02);x[u]=c[u]+n[u]*.0045;x=net.fair(x,2)
    if under: # stay outside the shorts
        t=bvh(*under);low=x[:,1]<1.06
        for _ in range(3):
            d,c,n,_f=signed(t,x[low]);u=(np.abs(d)<.03)&(d<.0045);g=x[low];g[u]=c[u]+n[u]*.0045;x[low]=g;x[low]=net.fair(x,1)[low]
    base=net.fair(x,14);nb=net.normals(base);ao=folds_ao(net,skin(Mr,x,w));ao=net.soften(np.clip(ao,.3,1)[:,None],2)[:,0]*.8*(1+.24*cavity(net,x))
    for a in net.patch:
        if a['kind']=='sleeve':
            left=a['name'][-1]=='L';r,c=a['ids'].shape;u,v=np.meshgrid(np.linspace(0,1,c),np.linspace(0,1,r));a['uv2']=np.stack([(.012 if left else .43)+.40*u,.66+.20*v],-1)
        else:a['uv2']=np.stack([a['uv'][...,0],(1-a['uv'][...,1])*.64],-1)
    tangent_maps(net,x,base,nb)
    im=paint_map([(a['uv2'],np.concatenate([a['tan'][...,:2],ao[a['ids']][...,None]],-1)) for a in net.patch],ATLAS)
    lods=[]
    neck=np.concatenate([[p['ids'][NB,:NK+1] for p in net.patch if p['name']==q][0][::d] for q,d in(('upLf',1),('upLb',-1),('upRb',1),('upRf',-1))]);nu=np.concatenate([[p['uv'][NB,:NK+1,0] for p in net.patch if p['name']==q][0][::d] for q,d in(('upLf',1),('upLb',-1),('upRb',1),('upRf',-1))])
    keep=np.r_[True,np.diff(neck)!=0];neck,nu=neck[keep],nu[keep] # closed loop, first = last = front centre
    for l,s in enumerate((3,6,12)):
        X=base if l==0 else net.fair(base,(0,14,40)[l]);N=net.normals(X);X=X+N*((0,.0022,.0045)[l]+(l==2)*.014*(smooth(1.28,1.36,X[...,1])*smooth(.03,.08,np.abs(X[...,0])))[...,None]);p=Part(['uvFold','aKit'])
        for a in net.patch:
            i=a['ids'][::s,::s];sl=a['kind']=='sleeve';r,c=i.shape;t=np.repeat(np.linspace(0,1,r)[:,None],c,1);k=np.stack([np.full((r,c),1. if sl else 0.),t],-1);U,U2=a['uv'][::s,::s],a['uv2'][::s,::s]
            p.grid(X[i],N[i],U,w[i],a['flip'],uvFold=U2,aKit=k)
            if (sl or a['name'].startswith('low')) and l<2: # turned-in edge gives the cloth a thickness
                e=-1 if sl else 0;b,inn=a['ids'][e],a['ids'][-4 if sl else 3];q0,q1=X[b][::s],(X[inn]-N[inn]*.0035)[::s];mid=q0-N[b][::s]*.003
                P=np.stack([q0,mid,q1]);k2=np.stack([np.full(P.shape[:2],3.),np.full(P.shape[:2],1. if sl else 0.)],-1);nn=np.stack([N[b][::s],N[b][::s]*.2+unit(q0-q1),-N[b][::s]])
                p.grid(P,unit(nn),np.repeat(U[e][None],3,0),np.stack([w[b][::s],w[b][::s],w[inn][::s]]),a['flip'] if sl else not a['flip'],uvFold=np.repeat(U2[e][None],3,0),aKit=k2)
        # collar: a folded band that leans to the neck
        cs=(3,6,12)[l];c=net.fair(x,6)[neck];c=(c+0);A=np.array([0,1.50,.030]);ax=unit(np.array([0,1,.30]));tn=unit(np.roll(c[:-1],-1,0)-np.roll(c[:-1],1,0));tn=np.r_[tn,tn[:1]]
        o=c-A;o=o-(o@ax)[:,None]*ax;o=unit(o);o=unit(o-(o*tn).sum(1)[:,None]*tn);up=unit(ax-(tn@ax)[:,None]*tn-.42*o)
        prof=[(.0005,-.004),(.0022,.001),(.0024,.008),(.0014,.0135),(-.0006,.0150),(-.0022,.0135),(-.0028,.004),(-.003,-.012)] if l==0 else [(.0005,-.004),(.0024,.006),(-.0006,.0150),(-.004,.002)] if l==1 else [(0,-.002),(0,.0145)]
        P=np.array([c+o*a+up*b for a,b in prof]);q=P.reshape(-1,3)
        P=out(q,.0022).reshape(P.shape) if l<2 else P;P=P[:,::cs];P[:,-1]=P[:,0]
        dv=np.gradient(P,axis=0);du=np.gradient(P,axis=1);du[:,0]=du[:,-1]=(P[:,1]-P[:,-2])/2;n=unit(np.cross(du,dv));n*=np.sign((n[1 if l<2 else 0]*o[::cs]).sum());m=len(prof)
        px=np.linspace(19,3,m)[:,None]*np.ones(P.shape[1]);U=np.stack([np.repeat(nu[::cs][None],m,0),1-px/512],-1)
        p.grid(P,n,U,np.repeat(w[neck][::cs][None],m,0),False,uvFold=[.93,.76],aKit=np.stack([np.full(P.shape[:2],2.),np.repeat(np.linspace(0,1,m)[:,None],P.shape[1],1)],-1))
        p.done();lods.append(p)
    return lods,im,x

# ---- shorts: two tubes that share the centre seam down to the crotch
MC,R1,R2=96,36,36;WAIST,CROTCH,SEAM=1.035,.832,.652
def shorts_template():
    net=Net();h=np.linspace(0,1,MC+1)*np.pi # 0 = centre front, pi/2 = outside, pi = centre back
    for sx in (1,-1):
        rows=[]
        # centre seam: front and back run down and meet under the body
        fr=curve([[0,WAIST,.150],[0,.97,.147],[0,.90,.136],[0,.852,.090],[0,CROTCH,.020]],R1);bk=curve([[0,WAIST,-.088],[0,.97,-.112],[0,.90,-.098],[0,.850,-.050],[0,CROTCH,.020]],R1)
        for j in range(R1+R2+1):
            t=j/R1;y=WAIST+(CROTCH-WAIST)*t if t<1 else CROTCH+(SEAM-CROTCH)*(j-R1)/R2;e=2/2.3
            if j<=R1:
                a=np.interp(y,[CROTCH,.90,.98,WAIST],[.215,.203,.188,.168]);c0,c1=fr[j],bk[j]
                open_=np.stack([a*np.sin(h)**e,np.where(h<np.pi/2,c0[1],c1[1])*0+y+((c0[1]+(c1[1]-c0[1])*h/np.pi)-y)*(np.cos(h)**2)**1.5,(c0[2]+c1[2])/2+(c0[2]-c1[2])/2*np.sign(np.cos(h))*np.abs(np.cos(h))**e],1)
            k=np.clip((y-SEAM)/(CROTCH-SEAM),0,1);rx,rz=.098+.010*k,.101+.010*k;cx,cz=.134-.024*k,.036-.002*k;g=h*2 # leg ring starts at the inner thigh, goes forward, outside, back
            ringp=np.stack([cx-rx*np.cos(g),np.full(MC+1,y),cz+rz*np.sin(g)],1)
            if j<=R1:m=smooth(.45,1.,t);p=open_*(1-m)+ringp*m;p[0],p[-1]=c0,c1
            else:p=ringp;u=(j-R1)/R2;m=smooth(.35,0,u);p=p*(1-m)+m*(ringp+(np.array([0,CROTCH,.02])-np.array([ringp[0,0],CROTCH,cz]))*(np.maximum(0,np.cos(g/1))[:,None]**2)*(1-u)*.9)
            rows.append(p)
        P=np.array(rows);s='LR'[sx<0]
        def key(j,i,s=s):
            if j==R1 and i in(0,MC):return('K',)
            if j<R1 and i in(0,MC):return('seam',i,j)
            if j>R1 and i in(0,MC):return('in',s,j)
        U=np.stack(np.meshgrid(np.linspace(0,1,MC+1),np.linspace(0,1,R1+R2+1)),-1);uv=U*[.49,1]+[0 if sx>0 else .51,0];uv2=U*[.47,.60]+[.01 if sx>0 else .52,.01]
        net.grid('leg'+s,P*[sx,1,1],key,uv,uv2,sx>0,kind='leg'+s)
    net.done();x=net.p;top=np.concatenate([a['ids'][0] for a in net.patch]);end=np.concatenate([a['ids'][-1] for a in net.patch]);free=np.ones((len(x),1));free[top]=0;free[end]=0
    for i in range(70):
        x=x+free*.6*(net.lap(x)-x)
        if i%4==3:x=out(x,.006)
    net.p=x;net.top=top;return net
def sim_shorts(frames=80,**k):
    n=shorts_template();w=body_weights(n.p,30,n);R=dict(RELAX)
    M=[{},{'thighL':[.10,-.55,.75],'shinL':[.05,-1,-.3],'thighR':[-.10,-.9,-.35],'shinR':[-.05,-.6,-.7]},{'thighR':[-.10,-.62,.70],'shinR':[-.05,-1,-.3],'thighL':[.10,-.92,-.3],'shinL':[.05,-.6,-.7]},
       {'thighL':[.12,-1,.10],'shinL':[.05,-1,-.05],'thighR':[-.12,-1,-.05],'shinR':[-.05,-1,-.05]}]
    def at(t):q=t*(len(M)-1);i=min(int(q),len(M)-2);return skin(pose(lerp(M[i],M[i+1],q-i)),V,W)
    keep=[f for f in BODY if all(.40<V[i][1]<1.12 and W[i][[7,8,15,16]].sum()<.3 for i in f)]
    pins=smooth(WAIST-.035,WAIST-.015,n.p[:,1]);x=cloth(n,n.p,frames,at,keep,pins=pins,goal=n.p,pin=1.,**k);return n,x,w,pose(M[-1])
def finish_shorts(net,xs,w,M):
    x=net.fair(unskin(M,xs,w),4);d,c,n,_=signed(BODYTREE,x);tuck=(smooth(.905,.955,x[:,1])*np.clip(d-.0035,0,None))[:,None];x=x-n*tuck # lies flat under the shirt
    x=net.soften(x,3,.5)*smooth(.88,.92,x[:,1:2])+x*(1-smooth(.88,.92,x[:,1:2]));x=deepen(net,x,1.5);d,c,n,_f=signed(BODYTREE,x);u=(d<.0035)&(d>-.02);x[u]=c[u]+n[u]*.0035;base=net.fair(x,12);nb=net.normals(base);ao=net.soften(np.clip(folds_ao(net,x),.3,1)[:,None],2)[:,0]*.8*(1+.24*cavity(net,x))
    for a in net.patch:a['uv2']=np.stack([a['uv'][...,0]*.98+.01,.008+a['uv'][...,1]*.40],-1)
    tangent_maps(net,x,base,nb);fields=[(a['uv2'],np.concatenate([a['tan'][...,:2],ao[a['ids']][...,None]],-1)) for a in net.patch];lods=[]
    for l,s in enumerate((3,6,12)):
        X=base if l==0 else net.fair(base,(0,10,30)[l]);N=net.normals(X);X=X+N*((0,.0012,.005)[l]+(l==2)*.009*smooth(.88,.83,X[...,1:2]));p=Part(['uvFold'])
        for a in net.patch:
            i=a['ids'][::s,::s];p.grid(X[i],N[i],a['uv'][::s,::s],w[i],a['flip'],uvFold=a['uv2'][::s,::s])
            if l<2:
                b,inn=a['ids'][-1],a['ids'][-4];q0,q1=X[b][::s],(X[inn]-N[inn]*.004)[::s];P=np.stack([q0,q0-N[b][::s]*.0035,q1]);nn=np.stack([N[b][::s],N[b][::s]*.2+unit(q0-q1),-N[b][::s]])
                p.grid(P,unit(nn),np.stack([a['uv'][-1][::s]]*3),np.stack([w[b][::s]]*3),a['flip'],uvFold=np.stack([a['uv2'][-1][::s]]*3))
        lods.append(p.done())
    return lods,fields

# ---- socks: knee length over shin guards
def noise(seed,n):r=np.random.default_rng(seed).normal(size=n);return r
def sock_net():
    C,yb,yt=96,.060,.478;tree=BODYTREE;net=Net();rows=np.linspace(yt,yb,145);a,b=REST[B['shinL']],REST[B['footL']];th=np.linspace(0,2*np.pi,C+1)
    axis=lambda y:np.array([np.interp(y,[.07,.30,.536],[.209,.187,.158]),y,np.interp(y,[.07,.30,.536],[.018,.004,.030])])
    R=np.empty((len(rows),C+1))
    for j,y in enumerate(rows):
        c=axis(y)
        for i,t in enumerate(th):
            d=Vector((np.sin(t),0,np.cos(t)));h=tree.ray_cast(Vector(c),d,.12);R[j,i]=h[3] if h[3] is not None else np.nan
    m=np.isnan(R);R[m]=.05
    for _ in range(10):
        q=R.copy();q[:,:-1]=.5*R[:,:-1]+.25*(np.roll(R[:,:-1],1,1)+np.roll(R[:,:-1],-1,1));q[:,-1]=q[:,0];q[1:-1]=.5*q[1:-1]+.25*(q[:-2]+q[2:]);R=q
    Y=rows[:,None];T=th[None]
    # the instep runs forward at the ankle: keep the tube round there, the boot covers the rest
    low=smooth(.115,.075,Y);R=R*(1-low)+low*np.minimum(R,.052+.004*np.cos(T))
    guard=.0052*smooth(.150,.185,Y)*smooth(.408,.375,Y)*smooth(1.05,.62,np.abs((T+np.pi)%(2*np.pi)-np.pi));base=R+.0030+guard
    ph=noise(4,40);w1=smooth(.215,.12,Y);wr=0
    for k in range(7): # rings that sag around the ankle, broken up along the way round
        f=1+k%3;wr=wr+np.sin(Y*(150+37*k)+1.3*np.sin(T*f+ph[k])+ph[k+9]*3)*(.5+.5*np.sin(T*(1+k%2)+ph[k+20]*4))
    wr=np.maximum(wr,-.6)*.00105*w1
    calf=.00045*np.sin(Y*170+2.*np.sin(T+1.)+np.sin(2*T))*smooth(.30,.40,Y)*smooth(.445,.42,Y)
    lip=.0032*smooth(.4385,.4405,Y);rib=.00035*np.cos(T*32)*smooth(.4385,.4405,Y)
    hi,lo=base+wr+calf+lip+rib,base+wr*.55+lip*1.
    at=lambda r:np.stack([np.interp(Y[:,0],[.07,.30,.536],[.209,.187,.158])[:,None]+r*np.sin(T),np.repeat(Y,C+1,1),np.interp(Y[:,0],[.07,.30,.536],[.018,.004,.030])[:,None]+r*np.cos(T)],-1)
    out_=[]
    for sx in (1,-1):
        s='LR'[sx<0];key=lambda j,i,s=s:(s,j,i%C);U=np.stack(np.meshgrid(np.linspace(0,1,C+1),np.linspace(0,1,len(rows))),-1)
        net.grid('sock'+s,at(hi)*[sx,1,1],key,U*[.5,1]+[0 if sx>0 else .5,0],U*[.225,.40]+[.53 if sx>0 else .765,.425],sx>0,kind='sock'+s)
        out_.append(at(lo)*[sx,1,1])
    net.done();bs=net.p.copy()
    for a,p in zip(net.patch,out_):bs[a['ids']]=p
    bs=out(bs,.0026);d=np.maximum(0,.0026-signed(BODYTREE,net.p)[0]);net.p=net.p+net.normals(bs)*d[:,None];return net,bs,rows
def finish_socks():
    net,base,rows=sock_net();x=net.p;nb=net.normals(net.fair(base,2));w=body_weights(base,20,net);ao=net.soften(np.clip(folds_ao(net,x,40,.03),.4,1)[:,None],1)[:,0]*.8*(1+.2*cavity(net,x,6))
    tangent_maps(net,x,net.fair(base,2),nb);fields=[(a['uv2'],np.concatenate([a['tan'][...,:2],ao[a['ids']][...,None]],-1)) for a in net.patch];lods=[]
    pick=lambda ys:np.unique([int(np.argmin(np.abs(rows-y))) for y in ys])
    for l,(ys,s) in enumerate((([.478,.4745,.460,.4405,.4380,.420,.390,.360,.32,.28,.24,.21,.185,.165,.148,.132,.116,.10,.085,.060],4),([.478,.4405,.4380,.39,.32,.24,.18,.12,.060],8),([.478,.39,.28,.17,.060],16))):
        N=nb if l==0 else net.normals(net.fair(base,20));p=Part(['uvFold']);r=pick(ys)
        for a in net.patch:
            i=a['ids'][r][:,::s];P=base[i]+N[i]*(0,.002,.0075)[l];P[0]-=N[i[0]]*.002 # rolled top edge
            p.grid(P,N[i],a['uv'][r][:,::s],w[i],a['flip'],uvFold=a['uv2'][r][:,::s])
            if l==0:
                t=a['ids'][0][::s];q0=P[0];P2=np.stack([q0-N[t]*.0035-[0,.014,0],q0]);p.grid(P2,np.stack([N[t]*.3+[0,1,0]]*2),np.stack([a['uv'][0][::s]]*2),np.stack([w[t]]*2),a['flip'],uvFold=np.stack([a['uv2'][0][::s]]*2))
        lods.append(p.done())
    return lods,fields

# ---- boots: designed on a last, 286 mm long, soleplate and studs
BC,BR=96,36;SOLE=.0042
def loop(pts,n): # closed smooth curve, equal steps
    p=np.array(pts,float);q=np.concatenate([p[-3:],p,p[:4]]);c=curve_dense(q);t0,t1=c[1][3],c[1][3+len(p)];s=np.linspace(t0,t1,1200);d=np.stack([np.interp(s,c[2],c[0][:,k]) for k in range(q.shape[1])],1);return equal(d,n) if q.shape[1]==3 else d
def curve_dense(p):
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];m=np.gradient(p,t,axis=0);s=np.linspace(0,t[-1],3000);k=np.clip(np.searchsorted(t,s,side='right')-1,0,len(t)-2);h=(t[k+1]-t[k])[:,None];u=((s-t[k])/h[:,0])[:,None]
    return (2*u**3-3*u**2+1)*p[k]+(u**3-2*u**2+u)*h*m[k]+(3*u**2-2*u**3)*p[k+1]+(u**3-u**2)*h*m[k+1],t,s
RIDGE=([.02,.06,.08,.10,.12,.14,.16,.18,.20,.215,.228,.237],[.104,.099,.0925,.0820,.0715,.0625,.0555,.0495,.0430,.0360,.0265,.013])
def boot_upper():
    # sole outline from the toe over the outside (+x) to the heel and back on the inside
    o=loop([[-.006,0,.2375],[.0170,0,.230],[.0360,0,.213],[.0470,0,.190],[.0520,0,.160],[.0510,0,.130],[.0475,0,.095],[.0405,0,.060],[.0355,0,.025],[.0335,0,-.005],[.0280,0,-.032],[.0150,0,-.0475],[0,0,-.0505],[-.0150,0,-.0475],[-.0285,0,-.032],[-.0340,0,-.005],[-.0345,0,.025],[-.0340,0,.060],[-.0365,0,.095],[-.0455,0,.130],[-.0500,0,.160],[-.0485,0,.190],[-.0430,0,.214],[-.0280,0,.231]],BC)
    c=loop([[-.006,.0945,.083],[.012,.0915,.079],[.028,.082,.064],[.0385,.071,.040],[.0405,.0655,.015],[.036,.0665,-.014],[.022,.0755,-.036],[0,.083,-.044],[-.022,.0755,-.036],[-.037,.0675,-.014],[-.0425,.067,.015],[-.0405,.0725,.040],[-.031,.083,.064],[-.020,.0915,.079]],BC)
    arch=lambda z:.0035*np.exp(-((z-.055)/.042)**2);o[:,1]=SOLE+arch(o[:,2]);P=np.empty((BR+1,BC+1,3));t=np.linspace(0,1,260)[:,None]
    rid=lambda z:np.interp(z,*RIDGE);ox=np.array(o)
    lat,med=o[:BC//2+1],o[BC//2:][::-1];wl=lambda z:np.interp(z,lat[::-1,2],lat[::-1,0]);wm=lambda z:np.interp(z,med[::-1,2],med[::-1,0])
    for i in range(BC+1):
        a,b=c[i],o[i];f=np.sin(t*np.pi/2);g=np.cos(t*np.pi/2)**.85;q=np.empty((260,3));q[:,[0,2]]=(a+(b-a)*f)[:,[0,2]];side=b[1]+(a[1]-b[1])*g[:,0]
        d=unit(np.array([b[0]-0,0,b[2]-min(max(b[2],-.01),.17)]));q+=d*(.0045*np.sin(np.pi*np.clip(t*1.05-.05,0,1))) # the wall bulges a little over the sole
        z=q[:,2];mid=-.008+.006*smooth(.16,.23,z);h=q[:,0]-mid;w=np.where(h>0,wl(np.minimum(z,.2362))-mid,mid-wm(np.minimum(z,.2362)));r=np.clip(np.abs(h)/np.maximum(w,1e-4),0,1);sol=SOLE+arch(z);top=sol+(rid(z)-sol)*(1-r**2.9)**(1/2.5)
        m=smooth(.045,.095,z);q[:,1]=side*(1-m)+m*np.where(np.arange(260)/259>.985,b[1],top);q[0]=a;q[-1]=b
        P[:,i]=equal(q,BR)
    P[:,-1]=P[:,0];Q=P.copy()
    for it in range(26):
        if it%5==4:Q[1:-1]=(out((Q[1:-1]+[.2085,0,0]).reshape(-1,3),.0062)-[.2085,0,0]).reshape(Q[1:-1].shape)
        L=.25*(np.roll(Q[:,:-1],1,1)+np.roll(Q[:,:-1],-1,1))[1:-1]+.25*(Q[:-2,:-1]+Q[2:,:-1]);Q[1:-1,:-1]=.45*Q[1:-1,:-1]+.55*L;Q[:,-1]=Q[:,0]
    return Q,o
def heights(w,h):
    """relief of the upper in metres: u around from the toe, v from the collar to the sole"""
    u,v=np.meshgrid((np.arange(w)+.5)/w,(np.arange(h)+.5)/h);d=np.abs(((u+.5)%1)-.5);lat=u<.5;H=np.zeros((h,w));A=np.ones((h,w))
    knit=smooth(.20,.165,v+.10*smooth(.10,0,d));H+=knit*(.00028*np.cos(u*2*np.pi*110)+.0006)
    def ridge(f,wd,k):nonlocal H,A;H=H+k*np.exp(-(f/wd)**2);A=A*(1-.35*np.exp(-(f/(wd*1.6))**2))
    ridge(v-(.20-.10*smooth(.10,0,d)),.010,.0007)
    # side panel: a seam that sweeps from the laces to the heel, with a row of stitches
    s=.36+.30*smooth(.10,.40,d);ridge(v-s,.008,.0006);st=np.exp(-((v-s-.022)/.006)**2)*(np.sin(u*2*np.pi*170)>-.2);H-=.0004*st;A*=1-.25*st
    s2=smooth(.345,.355,d);H+=.0007*s2*smooth(.18,.24,v) # heel counter
    grip=smooth(.27,.22,d)*smooth(.42,.50,v)*smooth(.95,.88,v);H+=grip*.00042*np.maximum(0,np.sin((v*.9+d*1.25)*2*np.pi*17))**2 # raised ribs on the striking area
    th=smooth(.052,.046,d)*smooth(.12,.16,v)*smooth(.66,.62,v);H-=th*.0011;A*=1-.4*th # lace opening
    H+=smooth(.90,.93,v)*.0005;A*=1-.5*smooth(.90,1.0,v);return H,A
def finish_boots():
    Q,o=boot_upper();lods=[];bx=.2085;W0=np.zeros(21)
    def weights(P,s): # P in the frame of the left foot
        w=np.zeros((len(P),21));toe=smooth(.120,.185,P[:,2])*.9;sh=.55*smooth(.050,.098,P[:,1])*smooth(.10,.05,P[:,2]);w[:,B['toe'+s]]=toe;w[:,B['shin'+s]]=sh;w[:,B['foot'+s]]=1-toe-sh;return w
    U=np.stack(np.meshgrid(np.linspace(0,1,BC+1),np.linspace(0,1,BR+1)),-1);uf=lambda U:np.stack([.012+U[...,0]*.476,.43+U[...,1]*.255],-1);gu,gv=np.gradient(Q,axis=1),np.gradient(Q,axis=0);gu[:,0]=gu[:,-1]=(Q[:,1]-Q[:,-2])/2;Nq=unit(np.cross(gv,gu));Nq*=np.sign((Nq[20,30]*[1,.3,0]).sum())
    half=[0,2,4,6,8,10,13,16,20,25,30,36,42,48];ring_=lambda h:np.array(h+[BC-i for i in h[-2::-1]]) # most columns go round the toe
    for l,(cs,rl) in enumerate(((ring_(half),[0,1,3,6,10,14,18,22,26,30,33,36]),(ring_([0,4,8,13,21,34,48]),[0,6,14,24,31,36]),(ring_([0,7,20,48]),[0,14,28,36]))):
        p=Part(['uvFold','aKit'])
        for sx in (1,-1):
            s='LR'[sx<0];S_=np.array([sx,1,1]);put=lambda P:(P+[bx,0,0])*S_
            def grid(P,N,uv,fold,kind,flip):r=P.shape[:2];p.grid(put(P),N*S_,uv,weights(P.reshape(-1,3),s),flip^(sx<0),uvFold=fold,aKit=np.stack([np.full(r,kind),np.full(r,float(sx))],-1))
            def grid_(P,N,uv,fold,kind): # winding from the normals
                a,b,c=P[0,0],P[0,1],P[1,1]
                if np.linalg.norm(np.cross(b-a,c-a))<1e-9:a,b,c=P[0,1],P[0,2],P[1,2]
                grid(P,N,uv,fold,kind,bool((np.cross(b-a,c-a)*N.mean((0,1))).sum()<0) if kind!=0 else FL)
            P=Q[rl][:,cs];N=Nq[rl][:,cs];q=np.cross(P[2,4%P.shape[1]]-P[1,4%P.shape[1]],P[2,5%P.shape[1]]-P[1,4%P.shape[1]]);i=P.shape[1]//4;a,b,c=P[1,i],P[1,i+1],P[2,i+1];FL=bool((np.cross(b-a,c-a)*N[1,i]).sum()<0)
            grid(P,N,U[rl][:,cs],uf(U[rl][:,cs]),0.,FL)
            if l==0: # collar edge turned in
                c0=Q[0,cs];n0=unit(c0-[0,.08,.02]);n0[:,1]=0;P2=np.stack([c0-n0*.0035-[0,.010,0],c0-n0*.0022+[0,.0016,0],c0]);grid(P2,np.stack([-unit(n0),0*n0+[0,1,0],unit(n0+[0,1,0])]),np.stack([U[0,cs]]*3)*[1,0]+[0,.02],uf(np.stack([U[0,cs]]*3)),0.,FL)
            # soleplate: rim, rounded edge and bottom
            e=o[cs].copy();d=unit(e-np.stack([0*e[:,0],e[:,1],np.clip(e[:,2],-.01,.18)],1));y=e[:,1];rim=np.stack([e+d*.0002+[0,.0012,0],e+d*.0016,e+d*.0010-[0,.0060,0]] if l<2 else [e,e-[0,.0060,0]]);nn=np.stack([d+[0,.8,0],d,d*.6-[0,.7,0]] if l<2 else [d,d-[0,.5,0]])
            uu=np.stack([U[0,cs]*[1,0]+[0,v] for v in ((.2,.5,.8) if l<2 else (.3,.8))]);grid(rim,unit(nn),uu,np.full(uu.shape,.985),1.,FL)
            b=rim[-1];mid=np.stack([b[:,0]*.0-.002,b[:,1]-.0006,np.clip(b[:,2],-.022,.205)],1);half=(b+mid)/2;half[:,1]=b[:,1]-.0004;bot=np.stack([b,half,mid] if l==0 else [b,mid]);grid(bot,np.zeros(bot.shape)+[0,-1,0],np.stack([bot[...,0]*8+.5,bot[...,2]*3+.2],-1),np.full(bot.shape[:2]+(2,),.985),2.,FL)
            if l<2:
                n=6 if l==0 else 4
                for x,z,r in ((.021,-.028,.0072),(-.021,-.028,.0072),(.022,.012,.0068),(-.022,.012,.0068),(.036,.112,.0066),(-.030,.118,.0066),(.039,.150,.0066),(-.037,.156,.0066),(.028,.190,.0062),(-.027,.194,.0062),(.000,.135,.0055),(.000,.212,.0050)):
                    a=np.linspace(0,2*np.pi,n+1);ring=np.stack([np.sin(a),0*a,np.cos(a)*1.25],1);y0=SOLE-.0055+arch_(z);P3=np.stack([ring*r+[x,y0,z],ring*r*.62+[x,-.0135,z]]+([ring*0+[x,-.0138,z]] if l==0 else []));grid(P3,np.stack([ring*.9+[0,.2,0]]*2+([ring*0+[0,-1,0]] if l==0 else [])),np.zeros(P3.shape[:2]+(2,))+.5,np.full(P3.shape[:2]+(2,),.985),3.,FL)
            if l==0: # laces lie on the tongue
                for k,(r0,dr) in enumerate(((9,1.6),(11.5,-1.6),(14,1.6),(16.5,-1.6),(19,1.6))):
                    q=np.linspace(-5.2,5.2,6);rr=r0+dr*q/5.2*.6;pt=samp(Q,rr,q%BC);nr=samp(Nq,rr,q%BC);ax=unit(np.gradient(pt,axis=0));sd=np.cross(ax,nr);wd=.0026;hgt=.0022*np.cos(np.linspace(-1,1,6)*1.35)[:,None]+.0002
                    P4=np.stack([pt-sd*wd+nr*(hgt*.25),pt+nr*hgt,pt+sd*wd+nr*(hgt*.25)]);nn=np.stack([nr-sd,nr,nr+sd]);uu=np.stack([np.stack([np.linspace(0,1,6),np.full(6,v)],1) for v in (0,.5,1)]);a,b_,c=P4[0,2],P4[0,3],P4[1,3];grid(P4,unit(nn),uu,np.full(uu.shape,.985),4.,bool((np.cross(b_-a,c-a)*nr[2]).sum()<0))
        lods.append(p.done())
    # relief of the upper as fold map: normals in the frame of the uv gradients
    w,h=488,261;H,A=heights(w,h);j,i=np.meshgrid((np.arange(h)+.5)/h*BR,(np.arange(w)+.5)/w*BC,indexing='ij');su=np.linalg.norm(cat(gu,j,i),axis=-1)*BC/w;sv=np.linalg.norm(cat(gv,j,i),axis=-1)*BR/h
    k=1.;n=unit(np.stack([-np.gradient(H,axis=1)/np.maximum(su,2e-4)*k,-np.gradient(H,axis=0)/np.maximum(sv,2e-4)*k,np.ones_like(H)],-1))
    return lods,[('image',(12,440),np.concatenate([n[...,:2],A[...,None]*.8],-1))]
arch_=lambda z:.0035*np.exp(-((z-.055)/.042)**2)
def samp(G,r,c):
    c=np.asarray(c,float);r=np.asarray(r,float);X=np.concatenate([G[:,-4:-1],G,G[:,1:4]],1);return cat(X,r,c+3)

# ---- keeper: padded gloves and long sleeves
def finish_hands():
    gl=[[],[],[]];tree=None
    a,b=REST[B['foreArmL']],REST[B['handL']];ax=unit(b-a) # along the forearm
    keep=[f for f in BODY if all(V[i][0]>.3 and (V[i]-b)@ax>-.075 for i in f)];used=sorted({i for f in keep for i in f});to={i:j for j,i in enumerate(used)}
    P=V[used];hand=W[used,B['handL']]>.5;tip=P[np.argmax((P-b)@ax)]
    q=P[hand];c=q.mean(0);u,s_,vt=np.linalg.svd(q-c,full_matrices=False);fing=vt[0]*np.sign(vt[0]@ax);n=vt[2] # n: across the palm
    # palm side: the thumb and the curl of the fingers lie on it
    curl=q[(q-c)@fing>.05];n=n*np.sign(((curl-c)@n).mean()+1e-9);wide=np.cross(n,fing)
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
    m=bpy.data.meshes.new('g');m.from_pydata([tuple(p) for p in P],[],[[to[i] for i in f] for f in keep]);o=bpy.data.objects.new('g',m);sc.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent();bpy.ops.mesh.select_all(action='DESELECT');bpy.ops.mesh.select_non_manifold();bpy.ops.mesh.edge_face_add();bpy.ops.object.mode_set(mode='OBJECT')
    x=o.modifiers.new('s','SUBSURF');x.levels=1;bpy.ops.object.modifier_apply(modifier='s')
    me=o.data;N=np.array([v.normal for v in me.vertices]);X=np.array([v.co for v in me.vertices]);t=(X-b)@ax;f=smooth(-.03,.03,t);long_=np.clip((X-c)@fing,0,1);grow=.0062+.0036*f+.0026*np.clip(N@n,0,1)*f+.0018*np.clip(-N@n,0,1)*f+.0035*smooth(-.025,-.07,t)
    X=X+N*grow[:,None]+fing*(long_*.10)[:,None]
    r=1/6.5;u=(X-c)@fing-.012;h=(X-c)@n;g=np.maximum(u,0)/r;far=u>.05;flat=(X-c)[far]@n # relaxed fingers: bent along an arc towards the palm
    X=X+fing*((r-h)*np.sin(g)-np.maximum(u,0))[:,None]+n*((r-h)*(1-np.cos(g)))[:,None]
    print('palm faces',n.round(2),'fingers',fing.round(2),'tips move mm',(1000*((X-c)[far]@n-flat)).mean().round(1))
    kn=np.abs(u)<.012;print('tips past knuckles towards palm mm',(1000*(((X-c)[far]@n).mean()-((X-c)[kn]@n).mean())).round(1),'before',(1000*(flat.mean()-h[kn].mean())).round(1))
    assert ((X-c)[far]@n).mean()>((X-c)[kn]@n).mean()+.005 and n@np.array([-1,0,0])>.3,'glove fingers must bend towards the palm, and the palm faces the body'
    me.vertices.foreach_set('co',X.ravel())
    x=o.modifiers.new('r','REMESH');x.mode='VOXEL';x.voxel_size=.0034;bpy.ops.object.modifier_apply(modifier='r');x=o.modifiers.new('m','SMOOTH');x.iterations=5;x.factor=.5;bpy.ops.object.modifier_apply(modifier='m')
    base=o.data.copy()
    for l,goal in enumerate((1250,330,110)):
        o.data=base.copy();x=o.modifiers.new('d','DECIMATE');x.ratio=goal/max(1,sum(len(p.vertices)-2 for p in base.polygons));bpy.ops.object.modifier_apply(modifier='d');me=o.data;me.calc_loop_triangles()
        X=np.array([v.co for v in me.vertices]);N=np.array([v.normal for v in me.vertices]);T=np.array([t.vertices for t in me.loop_triangles]);t=(X-b)@ax
        ends=(X[T].mean(1)-b)@ax>-.066;T=T[ends] # open towards the arm
        p=Part(['uvFold','aKit'])
        for sx in (1,-1):
            w=np.zeros((len(X),21));h=smooth(-.045,.0,t);w[:,B['hand'+'LR'[sx<0]]]=h;w[:,B['foreArm'+'LR'[sx<0]]]=1-h
            uv=np.stack([np.clip(.5+(X-b)@wide/.26,0,1),np.clip(((X-b)@ax+.08)/.32,0,1)],1);p.add(X*[sx,1,1],N*[sx,1,1],uv,w,T if sx>0 else T[:,::-1],uvFold=np.stack([.02+uv[:,0]*.40,.72+uv[:,1]*.26],1),aKit=np.stack([N@n,t],1))
        gl[l]=p.done()
    return gl
def finish_sleeves():
    pts=np.array([REST[B['upperArmL']],REST[B['foreArmL']],REST[B['handL']]]);L1=np.linalg.norm(pts[1]-pts[0]);L2=np.linalg.norm(pts[2]-pts[1]);C=48
    hi=np.linspace(.115,L1+L2-.022,97);G=np.empty((len(hi),C+1,3));Rr=np.empty((len(hi),C+1))
    cen=lambda t:pts[0]+(pts[1]-pts[0])*min(t/L1,1)+(pts[2]-pts[1])*max(0,(t-L1)/L2);d0,d1=unit(pts[1]-pts[0]),unit(pts[2]-pts[1]);side=unit(np.cross(d0,d1));th=np.linspace(0,2*np.pi,C+1);D=[]
    for j,t in enumerate(hi):
        k=smooth(L1-.05,L1+.05,t);d=unit(d0*(1-k)+d1*k);c=cen(t)+(-.010*np.exp(-((t-L1)/.05)**2))*unit(d1-d0)*-1;e1=side;e2=np.cross(d,e1);D.append((c,e1,e2))
        for i,a in enumerate(th):
            r=e1*np.cos(a)+e2*np.sin(a);h=BODYTREE.ray_cast(Vector(c),Vector(r),.10);Rr[j,i]=h[3] if h[3] is not None else .05
    for _ in range(8):q=Rr.copy();q[:,:-1]=.5*Rr[:,:-1]+.25*(np.roll(Rr[:,:-1],1,1)+np.roll(Rr[:,:-1],-1,1));q[1:-1]=.5*q[1:-1]+.25*(q[2:]+q[:-2]);q[:,-1]=q[:,0];Rr=q
    T=hi[:,None];wr=(np.sin(T*95+2.2*np.sin(th+.6)+1.1*np.sin(2*th))*(.5+.5*np.sin(th*1+T*20))*.0034*np.exp(-((T-L1)/.085)**2)+np.sin(T*130+1.7*np.sin(th+2.)+.8*np.sin(3*th))*.0024*smooth(L1+.08,L1+L2-.03,T))
    # the fabric stands off a little under the upper arm and tapers to the cuff
    Rr=Rr+.0058+.003*smooth(L1+.02,.12,T)-.0015*smooth(L1+L2-.06,L1+L2-.02,T)+wr
    for j,(c,e1,e2) in enumerate(D):G[j]=c+Rr[j][:,None]*(e1*np.cos(th)[:,None]+e2*np.sin(th)[:,None])
    N=unit(np.cross(np.gradient(G,axis=1),np.gradient(G,axis=0)));N[:,0]=N[:,-1]=unit(N[:,0]+N[:,-1]);N*=np.sign(((G[9]-D[9][0])*N[9]).sum());net=None
    net=Net();U=np.stack(np.meshgrid(np.linspace(0,1,C+1),np.linspace(0,1,len(hi))),-1);a,b,c=G[5,3],G[5,4],G[6,4];fl=bool((np.cross(b-a,c-a)*N[5,3]).sum()<0)
    for sx in (1,-1):
        s='LR'[sx<0];net.grid('k'+s,G*[sx,1,1],lambda j,i,s=s:(s,j,i%C),U,U*[.225,.145]+[.53 if sx>0 else .765,.842],fl^(sx<0),kind='k'+s)
    net.done();x=net.p;base=net.fair(x,10);nb=net.normals(base);w=body_weights(x,14,net);ao=net.soften(np.clip(folds_ao(net,x,40,.03),.4,1)[:,None],1)[:,0]*.8*(1+.2*cavity(net,x,6));tangent_maps(net,x,base,nb)
    fields=[(a['uv2'],np.concatenate([a['tan'][...,:2],ao[a['ids']][...,None]],-1)) for a in net.patch];lods=[]
    for rs,cs in ((4,4),(12,6),(32,12)):
        p=Part(['uvFold'])
        for a in net.patch:i=a['ids'][::rs,::cs];p.grid(base[i],nb[i],a['uv'][::rs,::cs],w[i],a['flip'],uvFold=a['uv2'][::rs,::cs])
        lods.append(p.done())
    return lods,fields

# ---- write kit.json
def wear_map(all_fields,size=(1024,1024)):
    im=paint_map([f for f in all_fields if not isinstance(f[0],str)],size)
    for f in all_fields:
        if isinstance(f[0],str):
            (x,y),d=f[1],f[2];h,w=d.shape[:2]
            for _ in range(1):im[y-4:y+h+4,x-4:x+w+4]=np.pad(d,((4,4),(4,4),(0,0)),'edge')
    im[-26:,-26:]=[0,0,.8];return im
def write_kit(parts,maps,path):
    lods=[{n:p[l].json({'uvFold':32000,'aKit':8000}) for n,p in parts.items()} for l in range(3)]
    for l in range(3):
        c={n:len(p[l].F) for n,p in parts.items()};print('lod',l,c,'outfield',sum(v for n,v in c.items() if n not in('gloves','ksleeves')))
    s=json.dumps({'lods':lods,'textures':{k:webp(pack_maps(v),92) for k,v in maps.items()}},separators=(',',':'));open(path,'w').write(s);print('KB',len(s)//1024);assert len(s)<2.6e6
def check(parts): # cloth against the body in every test pose
    for name,ps in POSES.items():
        M=pose(ps);X=skin(M,V,W);t=bvh(X,BODY);r=[]
        for n,p in parts.items():
            q=p[0];k=np.ones(len(q.V),bool)
            if n=='shirt':k=q.E['aKit'][:,0]<1.5
            if n=='boots':k=q.E['aKit'][:,0]<.5
            x=skin(M,q.V[k],q.W[k]);d=signed(t,x)[0];d=d[np.abs(d)<.05];r.append(f'{n} {1000*d.min():.0f}mm {100*(d<-.001).mean():.1f}%')
        print(name.ljust(9),' | '.join(r));assert name not in('apose','relaxed') or signed(t,skin(M,parts['shirt'][0].V,parts['shirt'][0].W)[parts['shirt'][0].E['aKit'][:,0]<1.5])[0].min()>-.002,'the shirt enters the resting body'

# ---- the shirt gives way to a raised thigh: the same sums as drape() in kitMaterial.js, here for the checks
def drape(M,X,front,side,inn): # inn: the turned-in edge stays a little further inside
    P=M[0,:,:3];X=(X-M[0,:,3])@P;D=np.zeros_like(X) # into the frame of the pelvis
    for b,s in((9,1),(17,-1)):
        a=unit(P.T@(M[b,:,:3]@np.array([.098*s,-.992,.082])));n=unit(np.cross(a,[1,0,0]));o=np.cross(n,a);q=X-[.1124*s,.9667,0];u=q@o;t=q@a;h=q@n;v=np.abs(u)
        on=smooth(.985,.88,-a[1])*smooth(-.07,.02,t)*smooth(.52,.42,t)
        e=.130*(1-.30*smooth(.03,.11,v)-.70*smooth(.09,.21,v))*(1-.60*smooth(.94,.34,-a[1])*smooth(.13,-.02,t))-h-inn;d=front*on*np.minimum(.5*(e+np.sqrt(e*e+.0004)),.26)
        l=.105*np.sqrt(np.clip(1-(h/.14)**2,0,1))-u*s-inn;w=np.clip(side*s,0,1)*on*np.minimum(.5*(l+np.sqrt(l*l+.0001)),.06)
        D+=d[:,None]*(n+.45*a)+(w*s)[:,None]*o
    return D
def draped(M,p):
    x=np.abs(p.V[:,0]);kind,row=np.round(p.E['aKit'][:,0]),p.E['aKit'][:,1];k=smooth(1.42,1.36,p.V[:,1])*((kind==0)|(kind==3)&(row<.5));side=smooth(.12,.17,x);front=smooth(-.05,.05,p.V[:,2])*(1-.8*side)
    X=skin(M,p.V,p.W);return X+drape(M,X,k*front,k*side*np.sign(p.V[:,0]),.0025*(1-(p.N*unit(p.V*[1,0,1])).sum(1)))@M[0,:,:3].T
def cut_waist(shirt,shorts,under=.032,front=.092): # the shorts end 3 cm above the hem at the back, where they poked through in leans, and 9 cm above it in front, where a raised thigh lifts the hem
    s=shirt[0];h=(s.E['aKit'][:,0]<.5)&(s.V[:,1]<.93);x=s.V[h];a=np.arctan2(x[:,0],x[:,2]);hem=np.array([x[np.abs((a-t+np.pi)%(2*np.pi)-np.pi)<.2][:,1].min() for t in np.linspace(-np.pi,np.pi,73)]);print('hem height',hem.min().round(3),hem.max().round(3))
    for p in shorts:
        top=np.interp(np.arctan2(p.V[:,0],p.V[:,2]),np.linspace(-np.pi,np.pi,73),hem)+under+(front-under)*smooth(-.1,.5,p.V[:,2]/np.maximum(np.hypot(p.V[:,0],p.V[:,2]),1e-6));n=len(p.F);p.F=p.F[~(p.V[:,1]>top)[p.F].all(1)];u=np.unique(p.F);m=np.zeros(len(p.V),int);m[u]=np.arange(len(u))
        p.V,p.N,p.UV,p.W,p.F=p.V[u],p.N[u],p.UV[u],p.W[u],m[p.F];p.E={k:e[u] for k,e in p.E.items()};p.V=p.V-p.N*(.003*smooth(-.045,-.02,p.V[:,1]-top[u]))[:,None];print('shorts triangles',n,'->',len(p.F))
LEANS={'bend40':dict(pelvis=[8,0,0],spine=[16,0,0],chest=[16,0,0]),'back25':dict(pelvis=[-5,0,0],spine=[-10,0,0],chest=[-10,0,0]),'twist':dict(pelvis=[10,-15,5],spine=[8,18,-6],chest=[6,20,-6])}
def check_waist(shirt,shorts): # shorts that show through the front of the shirt, although they lie under it (a thigh lifted higher folds onto the belly: judge that by pictures)
    for name,q in {'relaxed':{},'keeper':POSES['keeper'],**{f'lift{a}':{'thighL':[.05,-np.cos(np.radians(a)),np.sin(np.radians(a))]} for a in(30,60)}}.items():
        M=pose({**POSES['relaxed'],**q});o=[]
        for a,b in zip(shirt,shorts):
            k=(a.V[:,1]<1.4)&(a.E['aKit'][:,0]!=1);t=bvh(draped(M,a),a.F[k[a.F].all(1)].tolist());z=(b.V[:,1]>.90)&(b.V[:,2]>.03);d=signed(t,skin(M,b.V[z],b.W[z]))[0];d=d[np.abs(d)<.08];o.append((d>.003).mean());assert o[-1]<.15,'the shorts come through the shirt'
        print('waist',name.ljust(9),' | '.join('%4.1f%%'%(100*v) for v in o))

# ---- shirt simulation: the wearer twists and swings the arms, then stands relaxed
def sim_shirt(frames=90,tw=1.2,lift=.014,**k):
    n=template();w=body_weights(n.p,40,n)
    bn=np.zeros_like(V)
    for f in BODY:
        c=np.cross(V[f[2]]-V[f[0]],V[f[3 if len(f)>3 else 1]]-V[f[1 if len(f)>3 else 0]]) if len(f)>3 else np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]])
        bn[f]+=c
    bn=unit(bn);Vh=V+bn*(.005*smooth(1.06,1.02,V[:,1])*smooth(.5,.3,W[:,[7,8,15,16]].sum(1)))[:,None]
    MOVES=[{},{**both({'upperArmL':[.85,-.40,.45],'foreArmL':[.5,-.2,.8]}),'pelvis':[0,-6*tw,2*tw],'spine':[5,8*tw,-3*tw],'chest':[5,9*tw,-3*tw]},{**both({'upperArmL':[.40,-.9,-.25],'foreArmL':[.2,-.9,.4]}),'pelvis':[0,5*tw,-2*tw],'spine':[2,-7*tw,3*tw],'chest':[2,-9*tw,3*tw]},SIMPOSE]
    def at(t):q=t*(len(MOVES)-1);i=min(int(q),len(MOVES)-2);return skin(pose(lerp(MOVES[i],MOVES[i+1],q-i)),Vh,W)
    keep=[f for f in BODY if all(V[i][1]>.70 and V[i][1]<1.62 and W[i][[8,16]].sum()<.5 for i in f)]
    return cloth(n,n.p,frames,at,keep,pins=.3*smooth(HEM+.10,HEM,n.p[:,1]),goal=n.p*[.99,1,1]+[0,lift,0],**k),w
# ---- bake. The two simulations take about 5 minutes and are kept in the cache folder; delete the .npz files to run them again
CACHE=sys.argv[2] if len(sys.argv)>2 else D+'/kitcache';os.makedirs(CACHE,exist_ok=True)
def cached(name,make):
    p=f'{CACHE}/{name}.npz'
    if not os.path.exists(p):np.savez(p,**make())
    return np.load(p)
q=cached('shorts',lambda:dict(zip('xwM',sim_shorts(80,bend=8.,gravity=2.,friction=10.)[1:])))
z=cached('shirt',lambda:dict(zip('xw',sim_shirt(bend=8.,steps=12,move=.6,pin=.15,gravity=2.,friction=20.))))
SO,f1=finish_shorts(shorts_template(),q['x'],q['w'],q['M'])
net=template();w0=z['w'];xb=unskin(pose(SIMPOSE),z['x'],w0);tr=bvh(SO[0].V,SO[0].F.tolist());_,_,fi=nearest(tr,xb);ws=SO[0].W[SO[0].F[fi]].mean(1);k=(smooth(1.02,.95,net.p[:,1])*(1-.88*smooth(0,.06,net.p[:,2])*smooth(.23,.15,np.abs(net.p[:,0]))))[:,None] # the hem rides on the shorts at the back and the sides; in front it hangs from the waist and drape() lays it over the thigh
w1=net.soften(w0*(1-k)+ws*k,3)
SH,im,_=finish_shirt(net,skin(pose(SIMPOSE),xb,w1),w1,(SO[0].V,SO[0].F.tolist()))
cut_waist(SH,SO);check_waist(SH,SO)
SK,f2=finish_socks();BO,f3=finish_boots();GL=finish_hands();KS,f4=finish_sleeves()
P=dict(shirt=SH,shorts=SO,socks=SK,boots=BO,gloves=GL,ksleeves=KS);wm=wear_map(f1+f2+f3+f4);
write_kit(P,dict(kitFold=im,kitWear=wm),HERE+'/kit.json');check(P)
def m4(p):
    M=pose(p);o=[]
    for b in range(21):R=M[b,:,:3];t=M[b,:,3]+R@REST[b];o.append([*R[:,0],0,*R[:,1],0,*R[:,2],0,*t,1])
    return [[round(float(v),5) for v in m] for m in o]
json.dump({k:m4(p) for k,p in {**POSES,**{f'{n}_{b}':{**POSES[b],**q} for n,q in LEANS.items() for b in('relaxed','sprint','kick')}}.items()},open(CACHE+'/poses.json','w'))
