# Player movement: motion capture clips and key poses, retargeted to the 21-bone rig and packed into motion.json.
# python -I motionBake.py <blend dir> <clip cache dir>     (missing clips are downloaded; CMU motion capture database, free to use)
import sys,os,json,base64,urllib.request,numpy as np
BLEND,CACHE=sys.argv[1],sys.argv[2];HERE=os.path.dirname(os.path.abspath(__file__));os.makedirs(CACHE,exist_ok=True)
rig=json.load(open(BLEND+'/rig.json'));BN=rig['bones'];REST=np.array(rig['rest']);PAR=rig['parent'];B={b:i for i,b in enumerate(BN)}
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
smooth=lambda x:(lambda t:t*t*(3-2*t))(np.clip(x,0,1))

# ---- quaternions (x y z w) and small helpers
def qm(a,b):
    a,b=np.asarray(a),np.asarray(b);v=a[...,3:]*b[...,:3]+b[...,3:]*a[...,:3]+np.cross(a[...,:3],b[...,:3])
    return np.concatenate([v,a[...,3:]*b[...,3:]-(a[...,:3]*b[...,:3]).sum(-1,keepdims=True)],-1)
qc=lambda q:np.asarray(q)*[-1,-1,-1,1]
def qr(q,v):
    q,v=np.asarray(q),np.asarray(v);t=2*np.cross(q[...,:3],v);return v+q[...,3:]*t+np.cross(q[...,:3],t)
def qmat(M):
    M=np.asarray(M);out=np.zeros(M.shape[:-2]+(4,));f=out.reshape(-1,4)
    for i,m in enumerate(M.reshape(-1,3,3)):
        t=[1+m[0,0]-m[1,1]-m[2,2],1-m[0,0]+m[1,1]-m[2,2],1-m[0,0]-m[1,1]+m[2,2],1+m.trace()];k=int(np.argmax(t));s=.5/np.sqrt(t[k])
        f[i]=[[t[0]*s,(m[0,1]+m[1,0])*s,(m[0,2]+m[2,0])*s,(m[2,1]-m[1,2])*s],[(m[0,1]+m[1,0])*s,t[1]*s,(m[1,2]+m[2,1])*s,(m[0,2]-m[2,0])*s],[(m[0,2]+m[2,0])*s,(m[1,2]+m[2,1])*s,t[2]*s,(m[1,0]-m[0,1])*s],[(m[2,1]-m[1,2])*s,(m[0,2]-m[2,0])*s,(m[1,0]-m[0,1])*s,t[3]*s]][k]
    return out
def qa(axis,deg):a=np.radians(np.asarray(deg,float))/2;return np.concatenate([np.sin(a)[...,None]*np.asarray(axis,float),np.cos(a)[...,None]],-1)
X,Y,Z=np.eye(3);qx=lambda d:qa(X,d);qy=lambda d:qa(Y,d);qz=lambda d:qa(Z,d)
def nlerp(a,b,t):
    b=np.where((a*b).sum(-1,keepdims=True)<0,-b,b);return unit(a+(b-a)*t)
def qpow(q,t):
    q=np.where(q[...,3:]<0,-q,q);h=np.arccos(np.clip(q[...,3:],-1,1));return np.concatenate([unit(q[...,:3])*np.sin(h*t),np.cos(h*t)],-1)
def frame(d,n):n=unit(n-d*(n*d).sum(-1,keepdims=True));return np.stack([d,n,np.cross(d,n)],-1)
def between(d0,n0,d,n):return qmat(frame(unit(d),n)@np.swapaxes(frame(unit(np.asarray(d0,float)),np.asarray(n0,float)),-1,-2))
def euler(p=0,y=0,r=0):return qm(qm(qy(y),qx(p)),qz(r)) # degrees: pitch forward +, yaw to the left +, roll towards the right -x +

# ---- pose vector (77): pelvis position, pelvis turn, 12 local turns, then per leg: ankle position, foot turn, knee direction, toe bend
UP=['spine','chest','neck','head','clavicleL','upperArmL','foreArmL','handL','clavicleR','upperArmR','foreArmR','handR']
SIZE=77;LEG=(55,66);Q=lambda k:3+4*k
QUATS=[Q(k) for k in range(13)]+[58,69]
off={b:REST[i]-(REST[PAR[i]] if PAR[i]>=0 else 0) for i,b in enumerate(BN)}
ARM={}
for s in 'LR':
    u=unit(off['foreArm'+s]);f=unit(off['hand'+s]);ARM[s]=(u,f,unit(np.cross(u,f)))
SOLE={'L':np.array([[.005,-.074,-.052],[.014,-.074,.145],[.004,-.074,.196]])};SOLE['R']=SOLE['L']*[-1,1,1] # heel, ball, toe end from the ankle
BALL=1
def mirror(P):
    M=P.copy()
    def pos(a,b):M[...,a:a+3]=P[...,b:b+3]*[-1,1,1]
    def quat(a,b):M[...,a:a+4]=P[...,b:b+4]*[1,-1,-1,1]
    pos(0,0)
    for k in range(5):quat(Q(k),Q(k))
    for k in range(4):quat(Q(5+k),Q(9+k));quat(Q(9+k),Q(5+k))
    for a,b in(LEG,LEG[::-1]):pos(a,b);quat(a+3,b+3);pos(a+7,b+7);M[...,a+10]=P[...,b+10]
    return M
def tidy(P): # neighbouring frames use the same quaternion sign; everything is normalised
    for q in QUATS:
        P[:,q:q+4]=unit(P[:,q:q+4])
        for i in range(1,len(P)):
            if (P[i,q:q+4]*P[i-1,q:q+4]).sum()<0:P[i,q:q+4]*=-1
    return P
def mixed(a,b,t):
    r=a+(b-a)*t
    for q in QUATS:r[...,q:q+4]=nlerp(a[...,q:q+4],b[...,q:q+4],t)
    return r
def lowest(P,l):
    s='LR'[l];a=LEG[l];return np.stack([(P[...,a:a+3]+qr(P[...,a+3:a+7],SOLE[s][k]))[...,1] for k in range(3)],-1).min(-1)

# ---- capture files
def load(name):
    p=f'{CACHE}/{name}.bvh'
    if not os.path.exists(p):urllib.request.urlretrieve(f"https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{int(name.split('_')[0]):03d}/{name}.bvh",p)
    head,data=open(p).read().split('MOTION');names=[];par=[];of=[];ch=[];st=[]
    for l in head.splitlines():
        w=l.split()
        if not w:continue
        if w[0] in('ROOT','JOINT'):par.append(st[-1] if st else -1);names.append(w[1]);st.append(len(names)-1);of.append(None);ch.append(None)
        elif w[0]=='End':st.append(None)
        elif w[0]=='OFFSET' and st[-1] is not None:of[st[-1]]=[float(x) for x in w[1:]]
        elif w[0]=='CHANNELS':ch[st[-1]]=w[2:]
        elif w[0]=='}':st.pop()
    m=data.split('\n',3);n=int(m[1].split(':')[1]);dt=float(m[2].split(':')[1]);D=np.array(m[3].split(),float).reshape(n,-1)
    P=np.zeros((n,len(names),3));G=np.zeros((n,len(names),4));c=0
    for j in range(len(names)):
        q=np.tile([0,0,0,1.],(n,1));p=np.tile(np.array(of[j]),(n,1))
        for k in ch[j]:
            v=D[:,c];c+=1;ax='XYZ'.index(k[0])
            if k.endswith('position'):p[:,ax]=v
            else:q=qm(q,qa(np.eye(3)[ax],v))
        if par[j]<0:P[:,j]=p;G[:,j]=q
        else:a=par[j];P[:,j]=P[:,a]+qr(G[:,a],p);G[:,j]=qm(G[:,a],q)
    return {k:i for i,k in enumerate(names)},P,G,dt
def capture(name,a=0,b=None,yaw=None,step=1):
    """Frames a..b of a clip as pose vectors, facing +z, feet on y=0. Returns poses, world path of the pelvis (metres) and seconds per frame."""
    I,P,G,dt=load(name);side={'L':'Left','R':'Right'}
    leg=sum(np.linalg.norm(P[0,I['Left'+x]]-P[0,I['Left'+y]]) for x,y in(('UpLeg','Leg'),('Leg','Foot')))
    k=(np.linalg.norm(off['shinL'])+np.linalg.norm(off['footL']))/leg
    T0=P[0]*k;P=P[1:]*k;D=qm(G[1:],qc(G[:1]))          # D: turn of every bone since the T pose
    if yaw is None:v=P[-1,0]-P[0,0];yaw=np.degrees(np.arctan2(v[0],v[2]))
    q=qy(-yaw);P=qr(q,P);D=qm(q,D);sl=slice(a,b,step)
    # the floor under this subject: height of the resting ankle and the tilt of a resting foot
    rest={}
    for s in 'LR':
        an,to=P[:,I[side[s]+'Foot']],P[:,I[side[s]+'ToeBase']];sp=np.linalg.norm(np.gradient(to,dt,axis=0),axis=1)+np.linalg.norm(np.gradient(an,dt,axis=0),axis=1)
        on=(sp<np.quantile(sp,.12)+.05)&(an[:,1]<np.quantile(an[:,1],.35));f=D[on,I[side[s]+'Foot']]
        fz=qr(f,Z).mean(0);fx=qr(f,X).mean(0);rest[s]=(np.quantile(an[on,1],.3),np.degrees(np.arctan2(fz[1],np.hypot(fz[0],fz[2]))),np.degrees(np.arctan2(fx[1],np.hypot(fx[0],fx[2]))))
    P=P[sl];D=D[sl];n=len(P);out=np.zeros((n,SIZE));floor=np.mean([rest[s][0] for s in 'LR'])-.074
    hip=.5*(P[:,I['LeftUpLeg']]+P[:,I['RightUpLeg']]);path=hip.copy();out[:,1]=hip[:,1]-floor
    g={};g['pelvis']=D[:,I['Hips']];g['spine']=nlerp(D[:,I['LowerBack']],D[:,I['Spine']],.5);g['chest']=D[:,I['Spine1']];g['head']=D[:,I['Head']];g['neck']=nlerp(g['chest'],g['head'],.5)
    for s in 'LR':
        w=side[s];u0,f0,n0=ARM[s];sg=1 if s=='L' else -1
        g['clavicle'+s]=qm(g['chest'],qpow(qm(qc(D[:,I['Spine1']]),D[:,I[w+'Shoulder']]),.6))
        U=unit(P[:,I[w+'ForeArm']]-P[:,I[w+'Arm']]);F=unit(P[:,I[w+'Hand']]-P[:,I[w+'ForeArm']])
        n_=np.cross(U,F)+.12*qr(D[:,I[w+'Arm']],-sg*Y);g['upperArm'+s]=between(u0,n0,U,n_);g['foreArm'+s]=between(f0,n0,F,n_);g['hand'+s]=g['foreArm'+s]
        a=LEG[s=='R'];H,K,A=P[:,I[w+'UpLeg']],P[:,I[w+'Leg']],P[:,I[w+'Foot']]
        out[:,a:a+3]=A-[0,floor,0];out[:,[a,a+2]]-=path[:,[0,2]]
        out[:,a]+=(sg*(.1124-abs(T0[I['LeftUpLeg'],0]-T0[I['RightUpLeg'],0])/2))
        out[:,a+3:a+7]=qm(D[:,I[w+'Foot']],qm(qx(rest[s][1]),qz(-rest[s][2])))
        lat=unit(qr(D[:,I[w+'UpLeg']],X)+qr(D[:,I[w+'Leg']],X));out[:,a+7:a+10]=unit(np.cross(unit(A-H),lat))
        z=qr(D[:,I[w+'ToeBase']],Z);z0=qr(D[:,I[w+'Foot']],Z);out[:,a+10]=np.clip(np.arcsin(np.clip(z[:,1],-1,1))-np.arcsin(np.clip(z0[:,1],-1,1)),0,.9)
    out[:,Q(0):Q(0)+4]=g['pelvis'];up={'spine':'pelvis','chest':'spine','neck':'chest','head':'neck'}
    for k_,b_ in enumerate(UP):
        pa=up.get(b_) or BN[PAR[B[b_]]];out[:,Q(k_+1):Q(k_+1)+4]=qm(qc(g[pa]),g[b_])
    return tidy(out),path,dt*step

def resample(P,t):
    i=np.clip(np.floor(t).astype(int),0,len(P)-2);f=(t-i)[:,None];return tidy(mixed(P[i],P[i+1],f))
N=48 # frames per stride
def gait(name,a,b,left=True,off_=.4,plant=True):
    """One stride (two steps) from frame a to b, starting when the left foot lands; both halves are averaged with their mirror image."""
    P,path,dt=capture(name,0,None);v=(path[b]-path[a])/(b-a)
    P[:,[0,2]]=path[:,[0,2]]-path[a,[0,2]]-np.arange(-a,len(P)-a)[:,None]*v[[0,2]]
    for l in LEG:P[:,[l,l+2]]+=P[:,[0,2]]
    C=resample(P,a+np.arange(N+1)/N*(b-a));end,C=C[-1:],C[:-1];w=(np.arange(N)/N-.5)[:,None]
    d=C[:1]-end
    for q in QUATS:
        if (end[0,q:q+4]*C[0,q:q+4]).sum()<0:d[0,q:q+4]=C[0,q:q+4]+end[0,q:q+4]
    C=tidy(C+d*w)
    if not left:C=mirror(C)
    C=tidy(mixed(C,mirror(np.roll(C,-N//2,0)),.5))
    C[:,[0,2]]-=C[:,[0,2]].mean(0);stride=np.linalg.norm(v[[0,2]])*(b-a)
    return lower(land(C,stride,off_)),stride,(b-a)*dt
def land(C,stride,off_):
    """During contact the ball of the foot moves back exactly with the ground and the sole touches it."""
    n=len(C);u=np.arange(n)/n
    for l in(0,1):
        a=LEG[l];ph=(u-(.5 if l else 0))%1;w=smooth((off_-ph)/.07)*(ph<off_)+smooth(1-(1-ph)/.05)*(ph>=.95)
        ball=C[:,a:a+3]+qr(C[:,a+3:a+7],SOLE['LR'[l]][BALL]);mid=(ph>.03)&(ph<off_*.75);line=ball[mid,2].mean()+stride*(ph[mid].mean()-np.where(ph>.9,ph-1,ph))
        C[:,a+2]+=(line-ball[:,2])*w
        x=ball[mid,0].mean();C[:,a]+=(x-ball[:,0])*w
        low=lowest(C,l);C[:,a+1]+=np.where(low<0,-low,-low*w)
    return C
def reach(C): # longest stretch of hip to ankle, to keep a trace of knee bend
    m=0
    for l,s in enumerate('LR'):
        h=C[:,:3]+qr(C[:,3:7],off['thigh'+s]);m=max(m,np.linalg.norm(C[:,LEG[l]:LEG[l]+3]-h,axis=1).max())
    return m/(np.linalg.norm(off['shinL'])+np.linalg.norm(off['footL']))
def lower(C,most=.985): # hip height that leaves this much knee bend at the longest reach
    for step in (.004,-.004):
        while (reach(C)-most)*step>0:C[:,1]-=step
    return C
clips={}
def put(name,P,**meta):clips[name]=(tidy(np.array(P,float)),meta)

def still(name,a,b,feet,fps=12,fade=1.2):
    """A standing passage as a loop. feet: where to stand, per foot (x, z, turn out in degrees)."""
    I,P,G,dt=load(name);D=qm(G[1+a:1+b,I['Hips']],qc(G[:1,I['Hips']]));f=qr(D,Z).mean(0);yaw=np.degrees(np.arctan2(f[0],f[2]))
    C,path,dt=capture(name,a,b,yaw);mid=.5*sum(C[:,l:l+3:2]+path[:,[0,2]] for l in LEG)
    C[:,[0,2]]=path[:,[0,2]]-mid.mean(0);C[:,[0,2]]=(C[:,[0,2]]-C[:,[0,2]].mean(0))*.9+C[:,[0,2]].mean(0)*[.4,0]+[0,.012]
    for l,(x,z,out) in zip(LEG,feet):
        C[:,l]=x;C[:,l+2]=z;C[:,l+1]=.074;C[:,l+3:l+7]=qy(out);C[:,l+7:l+10]=unit(qr(qy(out*.8),Z));C[:,l+10]=0
    n=int((b-a)*dt*fps);F=int(fade*fps);C=resample(C,np.arange(n)/fps/dt);w=smooth(np.arange(F)/F)[:,None]
    return tidy(np.vstack([mixed(C[-F:],C[:F],w),C[F:-F]]))
IDLE=(('idle0','82_08',0,497,((.13,.03,14),(-.12,-.03,-12))),('idle1','82_08',509,1050,((.12,-.04,10),(-.15,.05,-18))),('idle2','77_02',334,937,((.16,.02,16),(-.16,-.02,-16))),('idle3','40_11',154,665,((.13,.06,14),(-.14,-.04,-20))))
for name,*r in IDLE:put(name,lower(still(*r),.990),fps=12)
for name,*r in(('walk','35_01',13,152,True,.55),('jog','35_17',32,122,True,.34),('run','16_45',12,98,False,.28)):
    C,D,_=gait(*r);put(name,C,stride=D)

# Sprint: the run with a shorter contact, higher heels and knees, more lean and a bigger arm swing
def spread(C,q,k): # exaggerate a joint's swing around its average
    m=unit(C[:,q:q+4].mean(0));C[:,q:q+4]=qm(m,qpow(qm(qc(m),C[:,q:q+4]),k))
def sprint():
    C=clips['run'][0].copy();n=len(C);u=np.arange(n)/n;D=3.7;f0,f1=.28,.215
    for l in(0,1):
        a=LEG[l];ph=(u-(.5 if l else 0))%1;src=np.where(ph<f1,ph*f0/f1,f0+(ph-f1)*(1-f0)/(1-f1));k=((src+(.5 if l else 0))%1)*n
        i=np.floor(k).astype(int)%n;t=(k-np.floor(k))[:,None];leg=mixed(clips['run'][0][i],clips['run'][0][(i+1)%n],t)[:,a:a+11]
        fly=np.sin(np.pi*np.clip((src-f0)/(1-f0),0,1));leg[:,1]+=.115*fly**1.5;leg[:,2]=leg[:,2]*1.02+.09*np.sin(np.pi*np.clip((src-.5)/.5,0,1))
        C[:,a:a+11]=leg
    for q,k in((Q(0),1.25),(Q(1),1.2),(Q(2),1.25),(Q(6),1.35),(Q(10),1.35),(Q(7),1.1),(Q(11),1.1)):spread(C,q,k)
    C[:,Q(0):Q(0)+4]=qm(qx(5),C[:,Q(0):Q(0)+4]);C[:,Q(1):Q(1)+4]=qm(qx(3),C[:,Q(1):Q(1)+4]);C[:,Q(3):Q(3)+4]=qm(qx(-6),C[:,Q(3):Q(3)+4])
    return lower(land(tidy(C),D,f1),.99),D
C,D=sprint();put('sprint',C,stride=D)

# Running arms against the legs: the right hand comes up to the chest as the left foot lands while the left elbow is behind the back
def arms(C,mid,swing,bend,more):
    n=len(C);g=qm(C[:,Q(0):Q(0)+4],qm(C[:,Q(1):Q(1)+4],C[:,Q(2):Q(2)+4]))
    for l,s in enumerate('LR'):
        d=1-2*l;q=Q(5+4*l);u0,f0,n0=ARM[s];w=-d*np.cos(2*np.pi*(np.arange(n)/n+.03));front=(w+1)/2
        a=np.radians(mid+swing*w);out=np.radians(14-9*front);U=np.stack([d*np.sin(out),-np.cos(a)*np.cos(out),np.sin(a)*np.cos(out)],-1)
        b=np.radians(bend+more*w);side=np.stack([0*a,np.sin(a),np.cos(a)],-1);inward=np.radians(3+13*front)[:,None] # towards the chest in front, straight past the hip behind
        F=unit(U*np.cos(b)[:,None]+(unit(side)*np.cos(inward)-d*X*np.sin(inward))*np.sin(b)[:,None]);N_=np.cross(U,F)
        chest=C[:,q:q+4];ug=between(u0,n0,U,N_);fg=between(f0,n0,F,N_) # both in the chest's frame
        C[:,q+4:q+8]=qm(qc(chest),ug);C[:,q+8:q+12]=qm(qc(ug),fg);C[:,q+12:q+16]=euler(4,0,0)
    return tidy(C)
for name,*how in(('jog',-14,27,88,8),('run',-14,41,92,12),('sprint',-12,53,94,14)):clips[name]=(arms(clips[name][0],*how),clips[name][1])

# ---- key poses
def leg(at,turn=(0,0,0),knee=(0,0,1),toe=0):return np.r_[at,euler(*turn),unit(np.array(knee,float)),toe]
def key(pelvis,turn=(0,0,0),spine=(0,0,0),chest=(0,0,0),neck=(0,0,0),head=(0,0,0),L=None,R=None,hL=None,hR=None,eL=(.5,-.3,-1),eR=(-.5,-.3,-1),wL=(0,0,0),wR=(0,0,0),cL=(0,0,0),cR=(0,0,0)):
    """Pelvis place and turn, bends (pitch, yaw, roll), legs, wrist places hL/hR with elbow directions eL/eR (all in body space), wrist bends, shoulder lifts."""
    P=np.zeros(SIZE);P[:3]=pelvis;g=euler(*turn);P[3:7]=g;o=np.array(pelvis,float)
    for k,b,e in((1,'spine',spine),(2,'chest',chest)):
        o=o+qr(g,off[b]);q=euler(*e);P[Q(k):Q(k)+4]=q;g=qm(g,q)
    P[Q(3):Q(3)+4]=euler(*neck);P[Q(4):Q(4)+4]=euler(*head)
    for s,k,h,e,w,c in(('L',5,hL,eL,wL,cL),('R',9,hR,eR,wR,cR)):
        q=euler(*c);cg=qm(g,q);sh=o+qr(g,off['clavicle'+s])+qr(cg,off['upperArm'+s]);u0,f0,n0=ARM[s];a,b=(np.linalg.norm(off[x+s]) for x in('foreArm','hand'))
        v=np.array(h,float)-sh;d=np.clip(np.linalg.norm(v),.12,(a+b)*.995);v=unit(v);e=np.array(e,float);e=unit(e-v*(e@v));c1=(a*a+d*d-b*b)/(2*a*d);U=v*c1+e*np.sqrt(max(0,1-c1*c1));F=unit(v*d-U*a);n=np.cross(e,v)
        ug=between(u0,n0,U,n);fg=between(f0,n0,F,n)
        for j,x in enumerate((q,qm(qc(cg),ug),qm(qc(ug),fg),euler(*w))):P[Q(k+j):Q(k+j)+4]=x
    P[LEG[0]:LEG[0]+11]=L;P[LEG[1]:LEG[1]+11]=R;return P
def film(keys,fps=30,loop=False,end=None):
    """Smooth curve through (time, pose) keys."""
    t=np.array([k[0] for k in keys],float);K=tidy(np.array([k[1] for k in keys]));n=int(round((t[-1] if end is None else end)*fps))+(0 if loop else 1);out=[]
    sl=np.zeros_like(K)
    for i in range(1,len(K)-1):
        a,b=(K[i]-K[i-1])/(t[i]-t[i-1]),(K[i+1]-K[i])/(t[i+1]-t[i]);h=np.where(a*b>0,2*a*b/np.where(np.abs(a+b)<1e-9,1,a+b),0);sl[i]=h # no overshoot between keys
    if loop:sl[0]=sl[-1]=0
    for f in range(n):
        x=f/fps;i=int(np.clip(np.searchsorted(t,x,'right')-1,0,len(t)-2));d=t[i+1]-t[i];u=np.clip((x-t[i])/d,0,1)
        out.append(K[i]*(2*u**3-3*u*u+1)+sl[i]*d*(u**3-2*u*u+u)+K[i+1]*(-2*u**3+3*u*u)+sl[i+1]*d*(u**3-u*u))
    return tidy(np.array(out))
# Kick from capture: the strike of clip 11_01 (right foot). The body sits a little ahead so the boot meets the game's ball.
def strike():
    c,a,b=410,374,448;P,path,dt=capture('11_01');i=np.arange(len(P))-c;v=(path[c+10]-path[a])/(c+10-a)
    for k,push in((0,.10),(2,.17)):
        P[:,k]=np.clip(path[:,k]-path[c,k]-np.clip(i,-99,10)*v[k],-.12,.12)*.6+push
        for l in LEG:P[:,l+k]+=P[:,k]
    near=np.exp(-(i/16.)**2);R=LEG[1];d=P[c,R:R+3]-[-.17,.215,.49];P[:,R:R+3]-=near[:,None]*d
    print('strike shift',d.round(2));return lower(tidy(P[a:b+1:2]),.99),(c-a)/2
C,at=strike();put('kick',C,once=1,contact=at,fps=60)

# Side-foot pass: a smaller swing with the foot turned out, toe up
def push():
    K=clips['kick'][0].copy();n=len(K);t=(np.arange(n)-at)/60;R=LEG[1];calm=K[int(at)].copy();calm[LEG[1]:LEG[1]+3]=[-.15,.12,.40];C=mixed(K,calm[None],np.full((n,1),.38));near=np.exp(-(t/.11)**2)[:,None]
    C[:,R+1]=.10+(C[:,R+1]-.10)*.55;C[:,R:R+3]+=near*(np.array([-.16,.17,.50])-C[int(at),R:R+3])
    C[:,R+3:R+7]=nlerp(C[:,R+3:R+7],np.tile(euler(-8,-62,0),(n,1)),near);C[:,R+7:R+10]=unit(C[:,R+7:R+10]*(1-near)+near*unit(np.array([-.75,0,.65])))
    return lower(tidy(C),.99)
put('pass',push(),once=1,contact=at,fps=60)

# Keeper waiting for a shot, and an outfield player on his toes
def low_stance(y,lean,w,out,h,stag=0,head=0,sway=.012):
    k=[]
    for t,s,b in((0,0,0),(.45,1,1),(.9,0,0),(1.35,-1,1),(1.8,0,0)):
        k.append((t,key((sway*s,y-.012*b,-.035),(lean,0,-1.5*s),(lean*.4,0,1*s),(lean*.35,0,1*s),(-lean*.35,0,0),(-lean*.95+head,0,0),
        leg((w,.074,.02+stag),(0,out,0),(.35,0,1)),leg((-w,.074,.02-stag),(0,-out,0),(-.35,0,1)),
        (h[0]+.01*s,h[1]-.012*b,h[2]),(-h[0]+.01*s,h[1]-.012*b,h[2]),(.5,-.5,-1),(-.5,-.5,-1),(-14,0,0),(-14,0,0))))
    return film(k,12,True)
put('set',low_stance(.80,20,.27,16,(.40,.93,.34)),fps=12)
put('alert',low_stance(.875,12,.17,12,(.33,.93,.21),.07),fps=12)

# Slide tackle on the right hip: left leg stretched along the grass, right leg folded under, right hand down. Time runs from the start of the slide.
put('slide',film([
 (0,key((0,.80,.02),(8,0,2),(8,0,0),(6,0,0),(-4,0,0),(-6,0,0),leg((.12,.12,.42),(-14,0,0),(0,.3,1)),leg((-.13,.17,-.36),(48,0,0),(-.15,0,1),.3),(.42,1.02,-.18),(-.38,.98,.30),(1,-.2,-1),(-1,-.3,-.6))),
 (.08,key((-.03,.47,-.06),(-22,-8,8),(8,0,0),(10,4,0),(6,0,0),(8,0,0),leg((.12,.13,.68),(-28,4,0),(.1,1,.4)),leg((-.17,.12,.04),(62,20,-20),(-.7,.35,.7),.2),(.56,.98,-.10),(-.46,.42,-.32),(.6,-.4,-1),(-.5,.5,-1))),
 (.17,key((-.05,.165,-.10),(-46,-14,17),(12,4,-5),(16,8,-7),(12,0,-3),(14,8,-4),leg((.09,.125,.80),(-40,6,8),(.1,1,.25)),leg((-.02,.105,.27),(58,74,-24),(-1,.12,.25),.2),(.50,.80,-.12),(-.44,.055,-.50),(.6,-.5,-.9),(-.5,.5,-.9),(0,0,0),(-62,0,0))),
 (.36,key((-.05,.160,-.08),(-38,-16,18),(14,4,-6),(18,10,-8),(10,0,-3),(12,8,-4),leg((.08,.12,.81),(-34,8,8),(.1,1,.25)),leg((0,.105,.25),(58,78,-24),(-1,.12,.25),.2),(.52,.70,.10),(-.46,.055,-.44),(.6,-.5,-.9),(-.5,.5,-.9),(0,0,0),(-62,0,0))),
 (.55,key((-.03,.43,-.05),(22,-6,8),(16,2,-4),(14,4,-4),(-8,0,0),(-16,0,0),leg((.15,.08,.42),(-2,6,0),(.15,.6,1)),leg((-.11,.10,.13),(16,-14,-4),(-.45,.5,1),.25),(.38,.66,.42),(-.42,.16,.06),(.7,-.4,-.8),(-.6,.5,-.7),(0,0,0),(-50,0,0)))],30),once=1,fps=30)

# Keeper's dive towards his right (-x). 0..1 is take-off to full stretch, 1..2 the landing and getting a knee under him.
SETK=key((0,.80,-.03),(20,0,0),(8,0,0),(7,0,0),(-7,0,0),(-19,0,0),leg((.27,.074,.02),(0,16,0),(.35,0,1)),leg((-.27,.074,.02),(0,-16,0),(-.35,0,1)),(.40,.93,.34),(-.40,.93,.34),(.5,-.5,-1),(-.5,-.5,-1))
put('dive',film([
 (0,key((-.10,.72,-.03),(18,0,14),(6,0,2),(6,0,0),(-4,0,-4),(-16,0,-8),leg((.36,.09,.02),(8,10,-6),(.2,0,1),.2),leg((-.22,.074,.03),(0,-30,0),(-.6,0,1)),(.12,1.02,.42),(-.50,.92,.34),(.6,-.6,-.6),(-.6,-.8,-.4))),
 (.45,key((-.16,.80,0),(8,-6,46),(2,0,2),(0,0,2),(0,0,-10),(-6,-10,-8),leg((.47,.50,-.04),(40,10,-30),(-.2,.3,1),.2),leg((.22,.12,.02),(42,-30,0),(-.3,.5,1),.5),(-.52,1.46,.32),(-.86,1.18,.24),(.2,.6,-.8),(-.2,-.8,-.6))),
 (1,key((-.05,.86,.02),(0,-10,78),(-4,0,-5),(-6,4,-6),(0,0,-10),(-8,-14,-6),leg((.60,.78,-.30),(48,0,-70),(-.1,.55,1),.2),leg((.80,.60,-.10),(62,0,-80),(-.1,-.1,1),.2),(-1.0,1.24,.10),(-1.05,1.07,.13),(.1,1,-.3),(-.1,-1,-.3),(0,0,0),(0,0,0),(0,0,10),(0,0,-10))),
 (1.42,key((-.10,.215,.02),(2,-6,86),(0,0,3),(0,0,2),(4,0,-8),(4,-8,-10),leg((.54,.42,.14),(40,0,-62),(-.2,.9,1),.2),leg((.74,.14,-.12),(60,0,-86),(0,-.05,1),.2),(-.93,.36,.22),(-1.0,.14,.24),(.2,1,-.2),(-.2,-.3,-1))),
 (1.62,key((-.12,.24,0),(8,-4,70),(4,0,-4),(4,0,-8),(6,0,-8),(0,-6,-10),leg((.40,.20,.32),(10,20,-30),(.3,1,.7),.1),leg((.44,.12,-.24),(66,10,-60),(.4,0,1),.3),(-.44,.16,.44),(-.66,.10,.30),(.5,.8,-.3),(-.7,.5,-.6),(-40,0,0),(-50,0,0))),
 (1.82,key((-.10,.37,-.04),(34,4,36),(8,0,-6),(6,0,-8),(-6,0,-4),(-14,0,-6),leg((.36,.09,.26),(4,34,-6),(.8,.3,.8)),leg((.12,.12,-.40),(66,4,-24),(.5,0,1),.5),(-.02,.10,.56),(-.50,.09,.42),(.7,.4,-.6),(-.8,.3,-.6),(-60,0,0),(-60,0,0))),
 (2,key((-.06,.475,-.08),(46,6,14),(6,0,-4),(4,0,-4),(-10,0,-2),(-26,0,-4),leg((.33,.074,.26),(0,36,0),(.85,.2,.8)),leg((-.10,.125,-.47),(64,-6,-4),(.15,0,1),.55),(.36,.60,.34),(-.34,.09,.50),(.9,.2,-.5),(-.9,.1,-.6),(0,0,0),(-65,0,0))),
 (2.4,key((-.02,.62,-.06),(38,2,2),(8,0,0),(6,0,0),(-10,0,0),(-26,0,0),leg((.30,.074,.20),(0,26,0),(.6,0,1)),leg((-.24,.15,-.20),(34,-14,0),(-.1,0,1),.4),(.42,.74,.40),(-.42,.52,.44),(.6,-.3,-1),(-.6,-.3,-1))),
 (3,SETK)],24),once=1,fps=24)

# Leap for a header; the game adds the height. 0..1 follows the time in the air, contact at .5
def jump_leg(x,y,z,p,k=(0,0,1),toe=.1):return leg((x,.074+y,z),(p,8 if x>0 else -8,0),k,toe)
put('leap',film([
 (0,key((0,.76,-.04),(20,0,0),(10,0,0),(8,0,0),(-8,0,0),(-18,0,0),leg((.13,.09,.05),(10,8,0),(.2,0,1),.15),leg((-.13,.09,-.08),(14,-8,0),(-.2,0,1),.25),(.40,.80,-.38),(-.40,.80,-.38),(.5,.2,-1),(-.5,.2,-1))),
 (.2,key((0,.95,0),(2,0,0),(0,0,0),(-2,0,0),(-2,0,0),(-10,0,0),jump_leg(.13,.20,.18,30,(.1,0,1)),jump_leg(-.12,.02,-.14,52),(.46,1.26,.28),(-.50,1.06,.12),(.7,-.8,-.5),(-.7,-.6,-.7))),
 (.42,key((0,.965,.03),(-7,0,0),(-9,0,0),(-12,0,0),(6,0,0),(-2,0,0),jump_leg(.13,.26,-.16,52,(.15,0,1)),jump_leg(-.14,.30,-.26,60,(-.15,0,1)),(.52,1.20,.18),(-.56,1.06,-.02),(.6,-.8,-.7),(-.6,-.6,-.9))),
 (.56,key((0,.965,0),(2,0,0),(0,0,0),(2,0,0),(0,0,0),(-4,0,0),jump_leg(.13,.20,-.10,46),jump_leg(-.14,.24,-.16,52),(.47,1.06,.10),(-.50,1.00,-.10),(.6,-.6,-.9),(-.6,-.5,-1))),
 (.8,key((0,.955,-.02),(6,0,0),(2,0,0),(2,0,0),(0,0,0),(-4,0,0),jump_leg(.14,.05,.04,34),jump_leg(-.15,.07,-.05,38),(.46,1.04,.14),(-.48,1.02,.06),(.6,-.5,-.9),(-.6,-.5,-.9))),
 (1,key((0,.82,-.04),(16,0,0),(6,0,0),(6,0,0),(-4,0,0),(-12,0,0),leg((.16,.074,.05),(2,10,0),(.25,0,1)),leg((-.17,.074,-.05),(4,-10,0),(-.25,0,1),.05),(.46,.98,.20),(-.46,.98,.20),(.7,-.4,-.9),(-.7,-.4,-.9)))],24),once=1,fps=24)

# Bicycle kick: seconds since the start; the left boot meets the ball at .29 behind and above the head
put('bike',film([
 (0,key((0,.80,-.04),(-4,0,0),(4,0,0),(4,0,0),(-6,0,0),(-20,0,0),leg((.13,.074,.06),(0,8,0),(.2,0,1)),leg((-.13,.074,-.02),(0,-8,0),(-.2,0,1)),(.42,.80,.10),(-.42,.80,.10),(.5,.1,-1),(-.5,.1,-1))),
 (.09,key((0,1.08,-.02),(-34,0,0),(-4,0,0),(-2,0,0),(8,0,0),(-4,0,0),leg((.13,.30,.36),(40,4,0),(.1,.3,1),.3),leg((-.13,.98,.56),(6,-4,0),(-.1,.9,.6)),(.62,1.40,.10),(-.62,1.40,.10),(.6,-.8,-.4),(-.6,-.8,-.4))),
 (.18,key((0,1.36,-.02),(-70,0,0),(-2,0,0),(0,0,0),(12,0,0),(4,0,0),leg((.13,1.34,.66),(0,0,0),(.1,1,.2),.1),leg((-.14,1.96,.42),(-36,-4,0),(-.1,.6,-.8)),(.74,1.30,-.30),(-.74,1.30,-.30),(.5,-.9,0),(-.5,-.9,0))),
 (.29,key((0,1.42,-.03),(-88,0,0),(6,0,0),(8,0,0),(16,0,0),(14,0,0),leg((.12,2.06,-.42),(-118,0,0),(.1,.7,-.5)),leg((-.16,1.42,.72),(-20,-4,0),(-.15,1,.1)),(.78,1.18,-.44),(-.78,1.18,-.44),(.4,-.9,.2),(-.4,-.9,.2))),
 (.38,key((0,1.22,-.05),(-92,0,0),(10,0,0),(10,0,0),(18,0,0),(16,0,0),leg((.12,1.98,-.30),(-112,0,0),(.1,.7,-.3)),leg((-.17,1.02,.66),(-6,-4,0),(-.15,1,.2)),(.74,.86,-.42),(-.74,.86,-.42),(.4,-.8,.3),(-.4,-.8,.3))),
 (.50,key((0,.62,-.05),(-82,0,0),(14,0,0),(14,0,0),(20,0,0),(16,0,0),leg((.14,1.16,.52),(-40,4,0),(.1,1,-.2)),leg((-.16,.50,.62),(-6,-6,0),(-.15,1,.2)),(.64,.18,-.36),(-.64,.18,-.36),(.5,.2,.6),(-.5,.2,.6))),
 (.58,key((0,.19,-.03),(-74,0,0),(16,0,0),(16,0,0),(20,0,0),(16,0,0),leg((.15,.50,.66),(-24,6,0),(.1,1,0)),leg((-.17,.12,.56),(-10,-8,0),(-.15,1,.2)),(.62,.07,-.26),(-.62,.07,-.26),(.6,.3,-.6),(-.6,.3,-.6))),
 (.78,key((0,.22,-.02),(-34,0,0),(16,0,0),(18,0,0),(6,0,0),(2,0,0),leg((.15,.12,.50),(-14,8,0),(.15,1,.4)),leg((-.17,.10,.36),(-4,-8,0),(-.15,1,.5)),(.44,.08,-.34),(-.44,.08,-.34),(.5,.3,-.9),(-.5,.3,-.9),(-50,0,0),(-50,0,0)))],50),once=1,fps=50,contact=.29)

# Turn a hand so that fingers and palm point as given (body space); the forearm shares the twist
def palm(P,s,fingers,inside):
    k=5 if s=='L' else 9;g=P[3:7]
    for j in(1,2,k,k+1):g=qm(g,P[Q(j):Q(j)+4])
    u0,f0,n0=ARM[s];rel=qm(qc(qm(g,P[Q(k+2):Q(k+2)+4])),between(f0,n0 if s=='L' else -n0,np.array(fingers,float),np.array(inside,float)))
    d=rel[:3]@f0;tw=unit(np.r_[f0*d,rel[3]]);half=qpow(tw,.5);P[Q(k+2):Q(k+2)+4]=qm(P[Q(k+2):Q(k+2)+4],half);P[Q(k+3):Q(k+3)+4]=qm(qc(half),rel);return P
# Goal celebrations in seconds. Flights follow gravity; between them the boots stay flat on their spot.
def stand(P,yaw=0,x=0,z=0): # the same pose turned about the spot and set down somewhere else
    P=P.copy();q=qy(yaw)
    for a in(0,*LEG):P[...,a:a+3]=qr(q,P[...,a:a+3])+[x,0,z]
    for a in(3,*(l+3 for l in LEG)):P[...,a:a+4]=qm(q,P[...,a:a+4])
    for l in LEG:P[...,l+7:l+10]=qr(q,P[...,l+7:l+10])
    return P
def hop(P,fps,*flights):
    for a,b in flights:
        t=np.arange(len(P))/fps;y=4.9*np.clip(t-a,0,None)*np.clip(b-t,0,None)
        for k in(0,*LEG):P[:,k+1]+=y
    return P
def feet(w=.16,z=.03,out=14):return leg((w,.074,z),(0,out,0),(.3,0,1)),leg((-w,.074,-z),(0,-out,0),(-.3,0,1))
def tips(w=.15,z=.03):return leg((w,.16,z),(38,10,0),(.2,0,1),.5),leg((-w,.16,-z),(38,-10,0),(-.2,0,1),.5)
def tuck(l=.12,r=.24,w=.14):return leg((w,.074+l,-.06),(38,8,0),(.2,0,1),.1),leg((-w,.074+r,-.20),(54,-8,0),(-.2,0,1),.1)
V=24
def arrive(T,v,y0,y1,pose,bank=12): # a run of T seconds that starts along the pitch (heading y0) and curves towards the camera (y1); every boot stays where it lands
    J,D=clips['jog'][0].copy(),clips['jog'][1]['stride']*.72;J[:,[l+2 for l in LEG]]*=.72;n=int(round((T+.3)*V))+1;t=np.arange(n)/V;d=v*np.where(t<.2,t*t/.4,t-.1);u=(d/D+.55)%1;x=u*len(J);i=np.floor(x).astype(int)
    C=mixed(J[i%len(J)],J[(i+1)%len(J)],(x-i)[:,None]);y=y0+(y1-y0)*smooth((t/(T+.3)-.25)/.75);r=np.radians(y);way=np.stack([np.cumsum(np.sin(r)*np.gradient(d)),np.cumsum(np.cos(r)*np.gradient(d))],1);turn=qy(y)
    C[:,:3]=qr(turn,C[:,:3]);tilt=-bank*np.sign(y1-y0)*np.sin(np.pi*np.clip((t/(T+.3)-.25)/.75,0,1));C[:,[0,2]]-=np.sin(np.radians(tilt))[:,None]*.6*np.stack([np.cos(r),-np.sin(r)],1);C[:,3:7]=qm(turn,qm(qz(tilt),C[:,3:7]));C[:,[0,2]]+=way
    for l,a in enumerate(LEG):
        at=C[:,a:a+3]+0;at=qr(turn,at);at[:,[0,2]]+=way;ph=(u-(.5 if l else 0))%1;on=(ph<.34)|(ph>.97);lock=np.zeros((n,3));known=[]
        runs=np.split(np.arange(n),np.flatnonzero(np.diff(on.astype(int)))+1)
        for g in runs:
            if on[g[0]]:
                m=g[len(g)//2];known.append(g);lx,lz=C[g,a],C[g,a+2];sx,sz=qr(turn[m],np.stack([lx,0*lx,lz],1))[:,[0,2]].T
                f=ph[g]-np.where(ph[g]>.9,1,0);fm=f[len(g)//2];lock[g,0]=way[m,0]+sx+np.sin(r[m])*D*(f-fm)-at[g,0];lock[g,1]=way[m,1]+sz+np.cos(r[m])*D*(f-fm)-at[g,2];lock[g,2]=y[m]-y[g]
        for g in runs:
            if not on[g[0]]:
                b=lock[g[0]-1] if g[0] else 0*lock[0];e=lock[g[-1]+1] if g[-1]+1<n else 0*lock[0];lock[g]=b+(e-b)*smooth((np.arange(len(g))+1)/(len(g)+1))[:,None]
        C[:,a:a+3]=at;C[:,a]+=lock[:,0];C[:,a+2]+=lock[:,1];C[:,a+3:a+7]=qm(qy(y+lock[:,2]),C[:,a+3:a+7]);C[:,a+7:a+10]=qr(turn,C[:,a+7:a+10])
    C[:,Q(5):Q(13)]=pose[Q(5):Q(13)];w=np.sin(2*np.pi*u)[:,None]
    for q,g in((Q(6),1),(Q(10),1)):C[:,q:q+4]=qm(qx(5*w[:,0]*g),C[:,q:q+4])
    C[:,Q(1):Q(1)+4]=qm(qx(-5),C[:,Q(1):Q(1)+4]);return tidy(C),way[-1]
def then(C,K,T,gap=.3): # from the run C into the film K, whose first frame is at T+gap; the boots step over
    a=int(round(T*V));m=int(round(gap*V));w=smooth(np.arange(m)/m)[:,None];A_=C[a:a+m];B_=np.repeat(K[:1],m,0);M_=mixed(A_,B_,w)
    for l in LEG:M_[:,l+1]+=np.minimum(.12,.3*np.linalg.norm(A_[:,l:l+3:2]-B_[:,l:l+3:2],axis=1))*np.sin(np.pi*w[:,0])
    return tidy(np.vstack([C[:a],M_,K]))
UP1=((.34,1.62,.30),(-.26,2.02,.16))
# 0: runs with one arm raised, jumps and punches the air, then points to the sky with a hand on the heart
POINT=dict(hL=(.10,1.30,.21),hR=(-.24,2.04,.10),eL=(1,-.5,-.2),eR=(-1,0,-.2))
C,end=arrive(.75,1.9,108,20,key((0,.95,0),hL=(.36,1.10,.22),hR=(-.26,2.0,.16),eL=(.5,-.6,-.9),eR=(-1,0,-.2)),8)
put('goal0',then(C,hop(stand(film([
 (0,key((0,.76,-.05),(24,0,0),(8,0,0),(6,0,0),(-8,0,0),(-14,0,0),*feet(),(.36,.86,-.22),(-.36,.86,-.22),(.4,.2,-1),(-.4,.2,-1))),
 (.10,key((0,.74,-.05),(24,0,0),(8,0,0),(6,0,0),(-8,0,0),(-14,0,0),*feet(),(.36,.88,-.24),(-.38,.86,-.20),(.4,.2,-1),(-.4,.2,-1))),
 (.25,key((0,1.03,.02),(4,0,0),(-2,0,0),(-4,0,0),(-4,0,0),(-10,0,0),*tips(),(.34,1.30,.28),(-.30,1.72,.30),(.6,-.6,-.6),(-1,-.2,-.2))),
 (.49,key((0,1.00,0),(-3,4,0),(-5,4,0),(-6,4,0),(-4,0,0),(-12,0,0),*tuck(.10,.28),(.34,1.16,.22),(-.22,2.06,.12),(.5,-.6,-.9),(-1,0,-.1))),
 (.73,key((0,1.00,-.01),(6,0,0),(0,0,0),(-2,0,0),(-4,0,0),(-10,0,0),*tips(.17),(.42,1.12,.16),(-.36,1.84,.16),(.5,-.6,-.9),(-1,0,-.1))),
 (.87,key((0,.78,-.05),(22,0,0),(6,0,0),(4,0,0),(-6,0,0),(-16,0,0),*feet(.17),(.44,.98,.14),(-.46,1.36,.24),(.5,-.6,-.9),(-1,-.4,-.4))),
 (1.15,key((.01,.92,-.02),(0,0,-2),(-3,0,1),(-7,0,1),(-6,0,0),(-20,0,0),*feet(.17),**POINT)),
 (1.45,key((0,.895,-.02),(1,0,0),(-3,0,0),(-6,0,0),(-6,0,0),(-18,0,0),*feet(.17),**POINT)),
 (1.75,key((-.01,.925,-.02),(-1,0,2),(-3,0,-1),(-8,0,-1),(-6,0,0),(-20,0,0),*feet(.17),**POINT))],V,end=2.0),15,end[0]+.02,end[1]+.03),V,(.25,.73)),.75),once=1,fps=V)
# 1: three quick steps and a slide on both knees, chest out, then fists on the grass spot
def knees(z,lean,y=.43,s=0):return dict(pelvis=(0,y,z),turn=(lean,0,s),L=leg((.20,.085,z-.27),(160,-8,0),(.28,0,1)),R=leg((-.20,.085,z-.27),(160,8,0),(-.28,0,1)))
WIDE=dict(hL=(.66,1.16,.02),hR=(-.66,1.16,.02),eL=(.2,-1,-.5),eR=(-.2,-1,-.5))
C,end=arrive(.38,2.3,92,92,key((0,.95,0),hL=(.50,1.10,.12),hR=(-.50,1.10,.12),eL=(.4,-.7,-.8),eR=(-.4,-.7,-.8)),0);z=end[0]
F=lambda y,x=.30,f=.30:dict(hL=(x,y,f),hR=(-x,y,f),eL=(.6,-.8,-.4),eR=(-.6,-.8,-.4))
def kn(x,lean,arms,y=.43,s=0,back=0,head=-10,yaw=35):
    return stand(key(**knees(0,lean,y,s),spine=(back,0,-s*.5),chest=(back,0,-s*.5),neck=(-4,0,0),head=(head,0,0),**arms),yaw,x,-.05)
put('goal1',then(C,film([
 (0,kn(z+.10,4,dict(hL=(.52,.92,-.10),hR=(-.52,.92,-.10),eL=(.4,-.4,-1),eR=(-.4,-.4,-1)),.44,yaw=84)),
 (.18,kn(z+.42,-12,dict(hL=(.62,1.04,-.14),hR=(-.62,1.04,-.14),eL=(.3,-.8,-.6),eR=(-.3,-.8,-.6)),.40,0,-5,-6,70)),
 (.45,kn(z+.68,-16,dict(hL=(.68,1.12,-.10),hR=(-.68,1.12,-.10),eL=(.2,-1,-.5),eR=(-.2,-1,-.5)),.40,0,-6,-10,48)),
 (.80,kn(z+.79,-14,dict(hL=(.60,1.34,-.02),hR=(-.60,1.34,-.02),eL=(.3,-1,-.3),eR=(-.3,-1,-.3)),.41,0,-6,-12)),
 (1.10,kn(z+.8,-4,F(1.38,.34,.10),.44,0,-3,-14)),(1.32,kn(z+.8,14,F(.82,.32,.26),.41,0,5,-14)),
 (1.56,kn(z+.8,-3,F(1.36,.34,.12),.44,0,-3,-14)),(1.78,kn(z+.8,15,F(.80,.32,.26),.41,0,5,-14)),
 (2.1,kn(z+.8,-9,dict(hL=(.42,1.52,.02),hR=(-.42,1.52,.02),eL=(.8,-.6,-.2),eR=(-.8,-.6,-.2)),.45,0,-5,-14)),
 (2.4,kn(z+.8,-8,dict(hL=(.44,1.50,.02),hR=(-.44,1.50,.02),eL=(.8,-.6,-.2),eR=(-.8,-.6,-.2)),.44,0,-5,-12))],V,end=2.4),.38,.22),once=1,fps=V)
# 2: double fist pump out of bent knees, a leap, and more pumps
def both(P,f,n): # both hands: direction of the fingers and of the palms, given for the left
    for k,x in(('L',1),('R',-1)):palm(P,k,(f[0]*x,*f[1:]),(n[0]*x,*n[1:]))
    return P
def pump(y,lean,up,s=0,w=.22,x=.29): # up 0: fists pulled down to the waist, 1: up in front of the face
    P=key((0,y,-.04),(lean,0,s),(lean*.35,0,-s*.5),(lean*.25,0,-s*.5),(-lean*.3,0,0),(-lean*.7-4,0,0),*feet(w,.04,18),(x+.03*(1-up),y+.16+.42*up,.20+.12*up),(-x-.03*(1-up),y+.16+.42*up,.20+.12*up),(.45,-.8*up+.3*(1-up),-.3-.7*(1-up)),(-.45,-.8*up+.3*(1-up),-.3-.7*(1-up)))
    return both(P,(-.1,.9*up-.1,.35+.65*(1-up)),(-1,0,-.1))
put('goal2',hop(film([
 (0,pump(.88,8,.8)),(.20,pump(.82,10,1)),(.40,pump(.71,22,0)),(.62,pump(.83,8,1)),(.82,pump(.72,22,0)),
 (1.0,key((0,.72,-.06),(27,0,0),(9,0,0),(7,0,0),(-8,0,0),(-18,0,0),*feet(.22,.04,18),(.38,.84,-.24),(-.38,.84,-.24),(.4,.2,-1),(-.4,.2,-1))),
 (1.15,key((0,1.03,.01),(3,0,0),(-2,0,0),(-4,0,0),(-4,0,0),(-10,0,0),*tips(.18),(.34,1.62,.34),(-.34,1.62,.34),(.9,-.4,-.2),(-.9,-.4,-.2))),
 (1.41,key((0,1.00,0),(-5,0,0),(-6,0,0),(-8,0,0),(-2,0,0),(-12,0,0),*tuck(.20,.28,.17),(.30,2.02,.16),(-.30,2.02,.16),(.8,-.6,.2),(-.8,-.6,.2))),
 (1.67,key((0,1.00,-.01),(6,0,0),(0,0,0),(-2,0,0),(-4,0,0),(-10,0,0),*tips(.21),(.40,1.70,.20),(-.40,1.70,.20),(.9,-.4,-.2),(-.9,-.4,-.2))),
 (1.81,pump(.74,20,.5,0,.22,.36)),(2.06,pump(.87,4,1,2)),(2.28,pump(.77,17,.1,-2)),(2.52,pump(.88,3,1,-2)),(2.74,pump(.78,17,.1,2)),(3,pump(.89,2,1))],V),V,(1.15,1.67)),once=1,fps=V)
# 3: swings out with arms wide like a glider, then stands before the crowd and calls for noise
C,end=arrive(1.05,1.65,112,15,key((0,.95,0),hL=(.74,1.46,.0),hR=(-.74,1.46,.0),eL=(.1,-.6,-1),eR=(-.1,-.6,-1)),15)
def call(y,h,x,f,lean=-4,s=0):return key((.02*s,y,-.03),(lean,0,-1.5*s),(-3,0,s),(-7,0,s),(-3,0,0),(-10,4*s,0),*feet(.21,.03,20),(x,h,f),(-x,h,f),(.4,-1,-.3),(-.4,-1,-.3),(-20,0,0),(-20,0,0))
put('goal3',then(C,stand(film([
 (0,key((0,.77,-.05),(20,0,0),(6,0,0),(4,0,0),(-6,0,0),(-16,0,0),*feet(.21,.03,20),(.60,1.02,.10),(-.60,1.02,.10),(.3,-.6,-1),(-.3,-.6,-1))),
 (.25,call(.90,1.34,.68,.04)),(.50,call(.92,1.42,.70,.04,-6,1)),(.72,call(.86,1.12,.60,.20,2)),(.95,call(.92,1.60,.58,.12,-5,-1)),(1.17,call(.86,1.14,.60,.20,2)),(1.4,call(.925,1.62,.58,.12,-6)),(1.6,call(.92,1.58,.60,.10,-6))],V,end=1.7),8,end[0]+.01,end[1]+.03),1.05),once=1,fps=V)
# Team-mates, as loops: a jump with both arms up; pumping one fist with bent knees; bouncing with arms open for a hug
LOW=lambda **k:key((0,.75,-.05),(24,0,0),(8,0,0),(6,0,0),(-8,0,0),(-14,0,0),*feet(),**k)
UPW=dict(hL=(.32,2.0,.14),hR=(-.32,2.0,.14),eL=(.8,-.5,.2),eR=(-.8,-.5,.2))
JOY0=key((0,.90,-.02),(4,0,0),(0,0,0),(-3,0,0),(-4,0,0),(-10,0,0),*feet(),(.34,1.74,.22),(-.34,1.74,.22),(.7,-1,0),(-.7,-1,0))
put('joy0',hop(film([(0,JOY0),(.22,LOW(hL=(.38,.88,-.18),hR=(-.38,.88,-.18),eL=(.4,.2,-1),eR=(-.4,.2,-1))),
 (.38,key((0,1.03,.01),(3,0,0),(-2,0,0),(-4,0,0),(-4,0,0),(-10,0,0),*tips(),(.36,1.60,.32),(-.36,1.60,.32),(.9,-.4,-.2),(-.9,-.4,-.2))),
 (.61,key((0,1.00,0),(-3,0,0),(-4,0,0),(-6,0,0),(-4,0,0),(-12,0,0),*tuck(.14,.24),**UPW)),
 (.84,key((0,1.00,-.01),(6,0,0),(0,0,0),(-2,0,0),(-4,0,0),(-10,0,0),*tips(.16),(.38,1.80,.16),(-.38,1.80,.16),(.9,-.4,-.2),(-.9,-.4,-.2))),
 (.98,key((0,.78,-.05),(22,0,0),(6,0,0),(4,0,0),(-6,0,0),(-16,0,0),*feet(),(.38,1.42,.34),(-.38,1.42,.34),eL=(.6,-1,-.1),eR=(-.6,-1,-.1))),(1.375,JOY0)],V,True),V,(.38,.84)),fps=V)
def fist(y,lean,up,s):
    P=key((-.03*s,y,-.03),(lean,8*s,2*s),(lean*.3,4*s,0),(lean*.3,4*s,0),(-lean*.3,-6*s,0),(-lean*.6-4,-6*s,0),*feet(.19,.05,16),(.35,y+.20,.22),(-.30,y+.12+.62*up,.16+.12*up),(.4,-.5,-1),(-.45,-.8*up+.3*(1-up),-.2-.8*(1-up)))
    return palm(P,'R',(.1,.95*up-.1,.3+.7*(1-up)),(1,0,-.1))
put('joy1',film([(0,fist(.88,4,1,0)),(.25,fist(.76,20,0,1)),(.5,fist(.87,4,.95,.3)),(.75,fist(.77,18,0,1)),(1.125,fist(.88,4,1,0))],V,True),fps=V)
def bounce(y,lean,f=0,l=None):return key((0,y,-.02),(lean,0,0),(lean*.3,0,0),(0,0,0),(-lean*.3,0,0),(-lean*.6-4,0,0),*(l or feet()),hL=(.40+f,y+.44+f,.46-f),hR=(-.40-f,y+.44+f,.46-f),eL=(.6,-1,-.1),eR=(-.6,-1,-.1))
put('joy2',hop(film([(0,bounce(.90,6)),(.2,bounce(.79,17,.04)),(.33,bounce(1.02,5,.06,tips())),(.48,bounce(.99,2,.10,tuck(.07,.13))),(.63,bounce(1.0,5,.06,tips(.16))),(.76,bounce(.82,15,.02)),(1.125,bounce(.90,6))],V,True),V,(.33,.63)),fps=V)

# The spinning leap with the wide landing: seconds since the goal, height and turn come from the game
wideL=lambda x,z=0:(leg((x,.074,z),(0,26,0),(.5,0,1)),leg((-x,.074,z),(0,-26,0),(-.5,0,1)))
put('spin',film([
 (0,key((0,.93,-.01),(3,0,0),(2,0,0),(2,0,0),(-2,0,0),(-4,0,0),*wideL(.13),(.26,.88,.10),(-.26,.88,.10),(.4,-.2,-1),(-.4,-.2,-1))),
 (.22,key((0,.72,-.06),(26,0,0),(10,0,0),(8,0,0),(-8,0,0),(-22,0,0),*wideL(.15),(.36,.80,-.36),(-.36,.80,-.36),(.4,.4,-1),(-.4,.4,-1))),
 (.42,key((0,.955,0),(-2,0,0),(-4,0,0),(-6,0,0),(-2,0,0),(-8,0,0),jump_leg(.13,.42,.20,24,(.1,0,1)),jump_leg(-.12,.02,-.08,50),(.30,1.86,.18),(-.30,1.86,.18),(1,0,-.2),(-1,0,-.2))),
 (.72,key((0,.965,0),(-4,0,0),(-6,0,0),(-8,0,0),(0,0,0),(-6,0,0),jump_leg(.13,.16,-.10,50),jump_leg(-.13,.12,-.04,46),(.62,1.76,.06),(-.62,1.76,.06),(.6,-.6,-.5),(-.6,-.6,-.5))),
 (.96,key((0,.92,-.02),(4,0,0),(0,0,0),(-2,0,0),(0,0,0),(-6,0,0),leg((.33,.12,.02),(14,20,0),(.4,0,1),.1),leg((-.33,.12,.02),(14,-20,0),(-.4,0,1),.1),(.74,1.22,.02),(-.74,1.22,.02),(.2,1,-.5),(-.2,1,-.5))),
 (1.10,key((0,.74,-.05),(20,0,0),(4,0,0),(0,0,0),(-6,0,0),(-16,0,0),*wideL(.42),(.56,.76,-.30),(-.56,.76,-.30),(.6,.3,-.6),(-.6,.3,-.6))),
 (1.32,key((0,.82,-.03),(4,0,0),(-4,0,0),(-10,0,0),(0,0,0),(-10,0,0),*wideL(.42),(.62,.84,-.26),(-.62,.84,-.26),(.6,.3,-.6),(-.6,.3,-.6))),
 (1.6,key((0,.83,-.03),(3,0,0),(-4,0,0),(-11,0,0),(0,0,0),(-9,0,0),*wideL(.42),(.61,.85,-.27),(-.61,.85,-.27),(.6,.3,-.6),(-.6,.3,-.6)))],30),once=1,fps=30)

# Two-handed throw-in: 0 holding the ball up, then back over the head and through. One-handed keeper's throw.
FEET=(leg((.13,.074,.16),(0,6,0),(.1,0,1)),leg((-.13,.085,-.18),(14,-8,0),(-.1,0,1),.25))
put('throw',film([
 (0,key((0,.93,.0),(-3,0,0),(-6,0,0),(-8,0,0),(2,0,0),(0,0,0),*FEET,(.12,1.84,.20),(-.12,1.84,.20),(1,0,.1),(-1,0,.1))),
 (.07,key((0,.92,.05),(2,0,0),(-6,0,0),(-10,0,0),(4,0,0),(2,0,0),*FEET,(.12,1.90,.12),(-.12,1.90,.12),(1,.1,.2),(-1,.1,.2))),
 (.18,key((0,.91,.09),(12,0,0),(8,0,0),(10,0,0),(-6,0,0),(-10,0,0),*FEET,(.14,1.62,.66),(-.14,1.62,.66),(1,-.1,0),(-1,-.1,0))),
 (.42,key((0,.91,.07),(12,0,0),(8,0,0),(8,0,0),(-6,0,0),(-12,0,0),*FEET,(.26,.98,.50),(-.26,.98,.50),(.8,-.2,-.7),(-.8,-.2,-.7)))],30),once=1,fps=30)
put('sling',film([
 (0,key((0,.90,.0),(-4,-26,4),(-4,-10,2),(-6,-10,2),(2,20,0),(0,20,0),*FEET,(.42,1.42,.36),(-.44,1.62,-.32),(.6,-.8,0),(-1,.2,.2))),
 (.08,key((0,.90,.06),(4,6,2),(0,6,2),(0,8,0),(0,-8,0),(-4,-6,0),*FEET,(.46,1.12,.18),(-.40,1.92,.12),(.7,-.6,-.4),(-1,.2,0))),
 (.18,key((0,.89,.10),(12,24,-2),(8,12,-2),(10,12,-2),(-6,-20,0),(-10,-18,0),*FEET,(.42,.92,-.14),(-.10,1.50,.68),(.6,-.2,-.8),(-1,-.1,0))),
 (.42,key((0,.90,.08),(10,14,0),(6,8,0),(8,8,0),(-6,-12,0),(-10,-12,0),*FEET,(.34,.92,.06),(.02,.94,.44),(.6,-.2,-.8),(-.8,-.2,-.6)))],30),once=1,fps=30)

# Referee: feet side by side, leaning back a little, right arm straight up with the card, left arm down
def booking(y,s,h):return key((.004*s,.945-y,-.03),(-5,0,0),(-2,0,.6*s),(-2,2,0),(4,0,0),(5,0,0),leg((.15,.074,.0),(0,14,0),(.2,0,1)),leg((-.15,.074,.0),(0,-14,0),(-.2,0,1)),(.27,.85,.06+.01*s),(-.25,h,.10),(.25,0,-1),(-1,0,-.2),(0,0,0),(0,0,0),(0,0,0),(0,0,-14))
put('card',film([(0,booking(0,0,2.0)),(.7,booking(.004,1,2.015)),(1.5,booking(0,0,2.0)),(2.3,booking(.004,-1,1.99)),(3,booking(0,0,2.0))],10,True),fps=10)

# Waiting: weight on one leg, with both hands or one hand on the hips. The body sways slowly.
def waiting(w,hL,hR,eL,eR,hips):
    k=[]
    for t,m in((0,0),(1.6,1),(3.2,.2),(4.8,-.8),(6.4,0)):
        x=w*(.062+.008*m);k.append((t,key((x,.945-.004*abs(m),-.01),(-2,3*w,-4.5*w),(1,-1*w,3.5*w),(2,-1*w,2.5*w),(-1,0,-.7*w),(-1,3*m,-.6*w),
        leg((.115,.074,-.02 if w>0 else .09),(0,8 if w>0 else 26,0),(.1 if w>0 else .4,0,1)),leg((-.115,.074,.09 if w>0 else -.02),(0,-26 if w>0 else -8,0),(-.4 if w>0 else -.1,0,1)),
        (hL[0]+x,hL[1],hL[2]),(hR[0]+x,hR[1],hR[2]),eL,eR)))
        for s in hips:palm(k[-1][1],s,(-.22 if s=='L' else .22,-.55,.8),(-.9 if s=='L' else .9,-.3,-.35))
    return film(k,12,True)
put('hips',waiting(1,(.243,1.045,.02),(-.243,1.045,.02),(1,0,-.45),(-1,0,-.45),'LR'),fps=12)
put('easy',waiting(1,(.24,.80,.05),(-.243,1.045,.02),(.3,0,-1),(-1,0,-.45),'R'),fps=12)

def save():
    json.dump({'k':10000,'clips':{k:{'n':len(P),**{a:round(float(b),4) for a,b in m.items()},'d':base64.b64encode(np.clip(np.round(P*10000),-32767,32767).astype('<i2').tobytes()).decode()} for k,(P,m) in clips.items()}},open(HERE+'/motion.json','w'))
    print('motion.json',os.path.getsize(HERE+'/motion.json')//1024,'KB')
save()
