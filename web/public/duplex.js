/* Genie Live — 24 kHz mono, 20 ms per call. Residual control after platform AEC.
   Uses a compact trained acoustic classifier. Intended interruption requires a
   second, semantic decision. Always send clean, including during playback. */
(()=>{
'use strict';
const NET=[[-5.845944,-4.659823,-4.628177,-4.653181,-4.594584,-4.795571,-4.689878,-4.976077,-4.919719,-4.884522,-4.560218,-5.008815,-4.817278,-4.722626,-4.830877,-5.519787,0.2296,0.223212,3.263733,2.34833,-8.695999,0.386573,0.624867,0.541719,0.434193,0.284284,0.144274,0.023381,-0.064293],[3.270116,3.214343,3.188747,2.910561,2.745959,2.677281,2.607508,2.607471,2.489495,2.433255,2.330577,2.54716,2.666827,2.687305,2.826104,3.075462,0.195921,0.191464,1.446819,0.912534,2.271099,0.629274,0.445524,0.437181,0.421288,0.421051,0.378716,0.345293,0.332899],[[-0.103775,-0.27878,-0.070695,-0.01048,-0.437163,-0.046832,-0.469484,-0.020341,0.096852,0.215546,0.170986,0.151003,-0.248549,0.136661,-0.022055,0.133895,-0.153742,-0.284853,-0.234555,-0.030299,-0.255668,-1.146541,0.069129,0.055367,-0.262152,-0.242845,-0.072398,0.162321,-0.277304],[-0.226634,0.411128,0.485912,-0.007725,0.104262,-0.122642,-0.289541,0.043203,-0.342002,0.339247,-0.135927,0.13816,0.221962,-0.106475,-0.132964,0.130713,0.181581,0.288105,0.298801,-0.029741,-0.258822,-0.175819,0.028149,0.017508,-0.016848,0.229255,-0.341966,0.156367,-0.208502],[0.404959,0.670169,0.592351,0.537442,0.395878,0.173784,-0.042479,0.077919,0.064508,0.103658,-0.158061,0.568381,0.214118,0.192457,0.11136,0.519803,0.498028,-0.239927,-0.053166,0.173708,0.136719,0.352314,-0.255483,0.075718,0.434637,0.530449,0.57164,0.111027,0.132358],[0.2304,0.633731,-0.164065,0.067824,0.27005,-0.171252,-0.168755,0.204585,-0.211224,0.097241,-0.346472,-0.09656,0.26126,-0.215781,-0.18717,0.091337,-0.460783,-0.219105,-0.285077,-0.391483,0.375166,0.122142,0.384895,0.417489,0.197457,0.298082,0.06802,-0.4301,-0.239281],[-0.247009,-0.292075,-0.136486,-0.349272,0.201096,-0.1091,-0.312406,-0.15102,0.120441,0.233353,-0.215978,-0.044111,-0.049574,-0.1614,-0.187508,-0.101097,0.073619,-0.597232,0.481572,-0.413184,-0.147394,-0.570937,-0.045827,0.087747,-0.181239,-0.466775,-0.479708,0.123207,-0.000921],[-0.332165,0.189571,0.045485,-0.512746,-0.434005,-0.39368,-0.073437,0.248279,-0.240222,-0.012386,-0.220918,0.09065,-0.108648,-0.128006,0.126487,0.4,-0.299353,0.030422,-0.228133,-0.615926,0.169669,-0.455849,0.262759,0.484318,0.346352,-0.313269,-0.445624,-0.307739,-0.084712],[0.109698,0.290865,0.324278,0.223528,0.172432,0.318021,-0.006574,-0.111829,0.332715,-0.212851,-0.587481,-0.448174,-0.515096,-0.42438,-0.442192,-0.110228,0.006964,0.128925,-0.32357,0.166565,-0.248109,0.219861,0.181106,0.315691,0.391743,-0.324416,-0.314363,-0.155473,0.037926],[-0.340843,-0.505614,0.083996,0.553357,0.223566,0.500979,-0.024735,0.139725,0.420356,0.017074,0.091659,0.240804,-0.04728,0.124426,-0.430582,-0.569844,-0.253183,0.161898,0.096625,0.542515,0.069263,0.369903,-0.092952,-0.189876,-0.095904,-0.066973,-0.514236,-0.31084,0.413868],[0.19455,0.165715,0.12155,-0.130057,0.055242,-0.066328,0.246913,0.213819,-0.258423,-0.346616,0.224356,0.001091,-0.109103,0.050756,-0.155783,0.490142,0.19325,0.074849,0.026363,0.328508,0.469744,0.375479,-0.596388,0.208199,0.336507,0.229802,0.034988,-0.056282,0.136217],[0.195814,0.280513,-0.091097,0.32609,0.374457,0.072799,0.074478,0.541669,0.393854,0.142893,-0.142933,0.191229,-0.335104,-0.464879,-0.126557,-0.042021,-0.365109,-0.085284,0.310151,0.047672,-0.179521,0.200425,0.362093,0.410873,-0.041808,0.044804,0.431907,-0.155166,-0.194222],[-0.180153,-0.194259,-0.070572,0.04905,-0.007577,-0.050293,-0.138378,-0.396503,-0.39035,0.03029,0.368963,0.402007,0.475387,0.364227,-0.161874,-0.121523,-0.108763,0.170597,0.23633,-0.00429,0.277285,0.028895,0.689225,-0.244923,0.203801,0.317657,0.18392,-0.174966,0.112875],[0.083054,-0.222283,-0.154487,0.055604,-0.041465,0.379465,0.490517,0.133289,0.199038,0.159424,0.231171,-0.161468,-0.115197,-0.225668,-0.067177,-0.456586,0.091323,-0.252631,0.092003,-0.093473,0.179682,-0.546717,0.076282,0.077453,-0.013378,0.053147,-0.691294,0.002046,0.27147],[-0.350099,0.313058,0.203277,0.123809,0.157079,0.124283,-0.117858,0.064956,-0.200914,-0.073123,0.230003,0.44509,0.36617,0.316768,0.051364,0.098747,0.007052,-0.009211,-0.046881,0.385663,0.273469,-0.666457,-0.273813,0.268221,-0.053229,0.269784,0.174451,-0.260337,-0.059526],[0.266213,-0.05591,0.075576,-0.191188,0.004625,0.18798,-0.268879,-0.350213,0.214797,-0.049545,-0.061546,0.04612,-0.040953,0.099776,0.056497,0.53494,-0.031264,0.24698,-0.121237,-0.321981,0.183154,-0.419083,-0.079215,0.402134,-0.114253,0.127369,-0.01752,0.274049,0.03816],[-0.138093,0.259447,0.469179,0.390172,0.152974,0.08471,0.232847,0.114091,-0.385626,0.008317,0.018979,-0.104348,0.007708,0.036492,0.169815,-0.019167,-0.234985,0.149594,0.023565,0.162398,-0.361521,-0.440819,-0.381923,-0.102651,0.433541,0.209676,0.201327,0.073492,-0.303292],[-0.141946,-0.093382,0.098512,-0.069234,-0.067835,0.020032,-0.089452,0.045754,-0.376277,-0.128339,-0.179069,-0.727181,-0.344352,0.221981,0.683297,-0.0222,0.171983,-0.011645,0.416985,0.058317,-0.0081,-0.180842,-0.069312,-0.071185,0.062203,0.196842,0.153931,-0.393157,0.200735],[-0.31899,0.058386,0.434896,0.39311,0.065988,0.243372,0.127958,0.123656,-0.010258,-0.099223,0.408721,0.080029,-0.042579,-0.157503,0.079797,0.117661,-0.19913,0.238152,0.122143,0.361639,0.1153,-0.051743,0.54792,0.258839,0.598604,-0.035919,-0.421473,-0.385605,-0.434683],[-0.19421,-0.476388,0.156151,0.191918,-0.139419,-0.257776,-0.11233,-0.140422,-0.166287,-0.059188,-0.416878,0.157515,-0.159806,-0.060359,-0.380891,0.145343,-0.140582,0.030127,-0.445431,0.00031,-0.12521,0.0183,0.343345,-0.201025,-0.458809,-0.11359,-0.763589,-0.53735,0.053372],[0.033015,0.116229,0.034132,-0.300086,-0.285444,0.096709,0.506146,0.441745,0.090821,-0.589086,-0.26537,-0.455334,-0.04737,-0.106411,0.108684,-0.038154,0.157779,0.147422,0.271363,-0.037233,-0.161237,0.009833,-0.007728,0.302457,-0.289936,-0.441748,-0.228957,0.615303,0.056448],[0.048455,0.03712,0.314699,0.458943,0.00105,0.044436,0.349915,0.236141,-0.028122,0.252271,0.403621,0.279779,0.378206,0.203842,-0.407626,-0.06905,0.013257,-0.00366,-0.192185,-0.292265,0.430941,-0.267347,0.117743,0.186325,-0.208592,0.11121,0.392913,-0.05799,0.199185],[0.241226,0.322905,-0.164913,-0.190637,-0.200371,-0.387209,-0.396094,0.116984,0.112429,-0.039594,0.550314,0.662858,0.039291,0.060818,-0.288129,-0.24608,-0.467612,0.105895,0.052974,-0.068219,-0.058333,0.379011,0.576701,-0.511116,-0.385873,0.048468,0.166766,-0.288226,0.041469],[-0.175083,-0.521439,-0.266725,-0.691175,0.030026,0.103629,0.307636,0.067895,-0.042071,0.17465,-0.039316,0.038745,0.108092,-0.346934,-0.4664,-0.219444,-0.252383,-0.183282,0.002752,0.381095,-0.364034,0.461368,-0.193984,-0.168261,-0.229881,-0.267522,-0.468497,0.223948,-0.303897],[-0.228817,-0.103536,0.189665,-0.080419,0.089117,-0.157603,-0.486982,-0.284897,0.206814,-0.383337,0.357299,-0.055455,-0.274882,-0.0117,-0.235736,-0.19991,0.05084,0.254287,-0.047167,-0.159553,-0.53034,-0.046673,0.288453,-0.18911,0.377271,0.047943,-0.384995,-0.485823,-0.246525],[-0.332906,0.12752,-0.094316,-0.086859,-0.321214,-0.231163,-0.08577,-0.042876,-0.218559,-0.099108,0.385137,-0.284588,-0.044813,-0.252175,-0.127953,0.619298,0.252707,0.146667,-0.483249,-0.084366,0.302317,-0.850675,0.075253,0.280872,-0.06688,-0.054925,-0.007913,0.007777,0.035036]],[0.206038,-0.035322,-0.132083,0.162652,-0.335399,-0.207416,0.209105,-0.108835,-0.022949,0.043963,0.064849,-0.394841,0.296388,0.403964,0.428439,0.649595,0.166738,0.030522,0.382721,-0.078536,0.200489,-0.45748,0.619178,-0.064071],[[-0.620947,0.211671,0.254261,0.128193,-0.581721,0.129647,0.043812,0.140632,-0.010724,0.000214,0.2052,0.426754,0.14506,0.078433,0.546274,0.431238,0.257094,-0.061445,0.483744,-0.446521,0.61733,-0.924059,0.746678,-0.587909],[0.256187,0.020776,-0.631316,0.252683,-0.331653,0.603059,-0.243052,-0.191775,0.026835,-0.638683,0.007803,0.038902,0.773798,0.565702,-0.300131,-0.115827,-0.223029,0.369021,-0.315283,0.249168,0.281759,-0.824468,0.432486,0.712732],[-0.075742,0.388364,0.437987,-0.428066,0.339668,0.122808,-0.989068,-0.544771,-0.27243,0.528021,0.386483,-0.896753,-0.125439,0.182718,0.156972,0.542464,-0.325959,0.454156,0.523527,0.058853,0.789237,0.408769,0.120896,-0.774686],[0.009875,0.704254,0.363709,0.117009,-0.270331,-0.051403,0.540651,0.480678,-0.686419,0.169736,0.695513,-0.168596,0.243885,-0.575886,0.329172,0.599999,0.671775,-0.21038,0.761452,-0.140028,0.348578,-0.530651,0.348633,-0.539334],[0.155613,-0.509233,0.602569,0.529634,0.225217,0.60627,-0.035326,-0.668984,-0.020881,0.023556,-0.594428,0.115803,-0.223965,0.047952,-0.324211,-0.315765,0.407745,0.65481,-0.055107,0.546316,-0.292737,-0.298434,-0.355047,0.179075],[0.4621,-0.340623,0.330914,-0.126077,0.36774,-0.410288,0.335584,0.179905,0.581315,-0.021539,-0.412477,-0.06323,0.241153,-0.064359,-0.02885,-0.493603,-0.095676,-0.313667,-0.85078,0.356128,-0.173006,0.337157,-0.241176,0.229863],[0.188289,0.121804,0.449134,-0.423786,0.582367,-0.073862,0.505719,-0.143263,0.121732,0.013271,-0.402531,0.300424,0.196716,0.007877,-0.038015,-0.376684,-0.386453,-0.012351,-0.261862,0.580553,-0.107241,0.546335,-0.455249,0.304144],[0.589923,-0.025276,-0.312584,-0.490881,-0.56277,-0.136289,0.045193,-0.359566,-0.275531,0.106359,-0.462979,0.056545,-0.194267,0.080521,0.024654,-0.336013,-0.399207,0.242654,0.440097,0.163741,0.052867,-0.254601,-0.373943,0.278076],[0.658408,-0.337369,0.02027,0.141719,0.44864,0.627341,0.213625,-0.472468,0.072262,0.175905,-0.114856,0.52779,0.349437,0.199988,-0.419521,-0.290635,0.192148,0.098888,-0.487997,0.720417,-0.707203,0.064214,-0.190881,0.122248],[0.319618,-0.4536,0.520921,0.618721,0.49492,0.463449,-0.075168,0.181295,0.455111,-0.138121,-0.672416,0.016275,0.389727,0.169365,-0.557211,-0.45395,-0.342765,0.244434,-0.253849,0.375082,-0.481784,0.461894,0.272184,0.155655]],[0.732011,-0.043285,0.089087,-0.08481,-0.280171,-0.064377,-0.072238,-0.158349,0.028512,-0.391241],[[0.738062,-1.361374,1.996212,0.902438,-1.114887,-0.823741,-0.582117,-0.994393,-0.745166,-1.105029]],[0.162598]];
const L=480,N=512,TAU=2*Math.PI,EPS=1e-12,CLAMP=x=>Math.min(1,Math.max(0,x));
const A=n=>new Float64Array(n);
const bands=[0,2,4,6,9,13,18,25,33,44,58,79,100,130,170,220,256];
const cos=A(256),sin=A(256),hann=A(L),rev=new Uint16Array(N);
for(let i=0;i<N;i++){
  if(i<L)hann[i]=.5-.5*Math.cos(TAU*i/(L-1));
  if(i<256){cos[i]=Math.cos(TAU*i/N);sin[i]=-Math.sin(TAU*i/N)}
  let b=0;for(let j=0;j<9;j++)b=b*2+((i>>j)&1);rev[i]=b;
}
function dense(x,w,b,y,rectify){
  for(let i=0;i<w.length;i++){
    const row=w[i];let s=b[i];
    for(let j=0;j<row.length;j++)s+=x[j]*row[j];
    y[i]=rectify?Math.max(0,s):s;
  }
}
class Confidence {
  constructor(){this.r=A(N);this.q=A(N);this.p=A(256);this.x=A(29);this.y=A(24);this.z=A(10);this.o=A(1)}
  predict(a) {
    const {r,q,p,x}=this;
    let sum=0,peak=0,cross=0,s1=0,s2=0,sub=0;
    q.fill(0);r.fill(0);
    for(let i=0;i<L;i++){
      const v=a[i],val=v*v;
      r[rev[i]]=hann[i]*v;peak=Math.max(peak,val);sum+=val;sub+=val;
      if(i&&v*a[i-1]<0)cross++;
      if(i%120===119){const t=Math.log(sub/120+1e-10);s1+=t;s2+=t*t;sub=0}
    }
    if(sum<1e-7){this.purity=0;return 0}
    for(let width=2;width<=N;width*=2){
      const half=width/2;
      for(let i=0;i<N;i+=width){
        for(let j=i,k=0;j<i+half;j++,k+=N/width){
          const h=j+half,tr=r[h]*cos[k]-q[h]*sin[k],ti=q[h]*cos[k]+r[h]*sin[k];
          r[h]=r[j]-tr;q[h]=q[j]-ti;r[j]+=tr;q[j]+=ti;
        }
      }
    }
    let area=0,top=0,h=0,flat=0;
    for(let i=0;i<256;i++){p[i]=r[i]*r[i]+q[i]*q[i]+EPS;area+=p[i]}
    for(let j=0;j<16;j++){
      let v=0;
      for(let i=bands[j];i<bands[j+1];i++){
        const t=p[i]/area;top=Math.max(top,t);h-=t*Math.log(t);flat+=Math.log(t+1e-8);v+=t;
      }
      x[j]=Math.log(v+1e-6);
    }
    let narrow=0;
    for(let i=1;i<255;i++)narrow=Math.max(narrow,p[i-1]+p[i]+p[i+1]);
    this.purity=narrow/area;
    const mean=sum/L+EPS;
    x[16]=cross/(L-1);x[17]=top;x[18]=h;x[19]=Math.log1p(peak/mean);x[20]=flat/256;
    x[21]=Math.sqrt(Math.max(0,s2*.25-s1*s1/16));
    for(let j=0,k=1;j<7;j++,k*=2){
      let u=0;for(let i=k;i<L;i++)u+=a[i]*a[i-k];
      x[22+j]=u/(L-k)/mean;
    }
    const [mu,sd,w,b,w2,b2,w3,b3]=NET;
    for(let j=0;j<29;j++)x[j]=(x[j]-mu[j])/sd[j];
    dense(x,w,b,this.y,true);dense(this.y,w2,b2,this.z,true);dense(this.z,w3,b3,this.o,false);
    return 1/(1+Math.exp(-this.o[0]));
  }
}
const maxDelay=12480,taps=96,H=maxDelay+6*L,off=H-L;
function energy(x,start=0,n=x.length){
  let sum=0;for(let i=start;i<start+n;i++)sum+=x[i]*x[i];return sum;
}
function score(ref,mic,lag){
  let ab=0,aa=EPS,bb=EPS;
  for(let i=0;i<L;i++){
    const j=off+i-lag;
    const a=ref[j]-.76*ref[j-1],b=mic[i]-(i?.76*mic[i-1]:0);
    aa+=a*a;bb+=b*b;ab+=a*b;
  }
  return Math.abs(ab)/Math.sqrt(aa*bb);
}
function coarse(x,y){
  let prev=0;
  for(let i=0;i<y.length;i++){
    const j=i*4, v=x[j]+x[j+1]+x[j+2]+x[j+3];
    y[i]=v-.85*prev;prev=v;
  }
}
globalThis.Duplex=class Duplex {
  constructor(sampleRate=24000) {
    if(sampleRate!==24000)throw Error('Duplex requires mono 24 kHz');
    this.model=new Confidence();
    this.reset();
  }
  reset(){
    this.far=A(H);this.rough=A(H/4);this.near=A(L/4);this.coeff=A(taps);
    this.echoes=[];this.maybeDelay=-1;this.maybeAt=0;
    this.lag=-1;this.lagScore=0;this.missing=true;this.age=0;
    this.vote=0;this.hold=0;this.latch=false;this.idle=0;this.gain=1;
    this.noise=1e-7;this.tail=0;this.wasPlaying=false;this.ticks=0;this.leak=.10;this.locked=0;this.tone=0;
  }
  reference(x){
    if(!x||x.length!==L)throw Error('Reference requires 480 float samples');
    this.far.copyWithin(0,L);this.far.set(x,off);this.missing=false;
    if(energy(x)>1e-6)this.tail=31;
    else if(this.tail>0)this.tail--;
  }
  // Estimate sparse, delayed wall reflections from the residual without running
  // a long dense adaptive filter on every sample. Require independent evidence
  // on repeated frames before retaining a secondary path.
  _reflect(clean,en,err){
    if(this.echoes.length>=2||this.ticks%3||this.lag<0||this.lagScore<.54||err<.003*en||err<.00001)return;
    const ref=this.far,a=this.rough,b=this.near;
    coarse(ref,a);coarse(clean,b);
    const n=b.length,origin=off/4,bb=energy(b)+EPS;
    let best=0,pos=0;
    const begin=origin-Math.ceil((this.lag+taps)/4),end=begin-432;
    let aa=energy(a,begin,n)+EPS;
    for(let j=begin;j>=end;j--){
      let dot=0
      for(let k=0;k<n;k+=4)dot+=a[j+k]*b[k]+a[j+k+1]*b[k+1]+a[j+k+2]*b[k+2]+a[j+k+3]*b[k+3];
      const v=dot*dot/(Math.max(aa,EPS)*bb);
      if(v>best&&aa>.001){best=v;pos=4*(origin-j)}
      aa+=a[j-1]*a[j-1]-a[j+n-1]*a[j+n-1];
    }
    if(best<.19)return;
    let delay=0,peak=0
    for(let k=Math.max(this.lag+taps,pos-6);k<=pos+6;k++){
      const s=score(ref,clean,k)
      if(s>peak){peak=s;delay=k}
    }
    if(peak<.48||this.echoes.some(e=>Math.abs(e.delay-delay)<8))return;
    if(Math.abs(this.maybeDelay-delay)>1||this.ticks-this.maybeAt>18){
      this.maybeDelay=delay;this.maybeAt=this.ticks;return;
    }
    let cross=0,power=EPS;
    for(let i=0;i<L;i++){const a=ref[off+i-delay];cross+=clean[i]*a;power+=a*a}
    if(power>.002&&Math.abs(cross/power)<.9) this.echoes.push({delay,g:cross/power});
    this.maybeDelay=-1;
  }
  _align(mic,en){
    const ref=this.far,old=this.lag;
    let current=old<0?0:score(ref,mic,old);
    this.lagScore=current;
    // Correct small sample offsets before discarding an otherwise valid
    // echo path. One sample still matters for consonants and transients.
    if(old>=0&&current<.67){
      let peak=current,pos=-1;
      for(let k=Math.max(0,old-2);k<=Math.min(maxDelay,old+2);k++){
        const s=score(ref,mic,k)
        if(s>peak){peak=s;pos=k}
      }
      if(peak>.66&&peak>current+.14){this._lock(mic,ref,pos,peak);return}
    }
    if(current>.5){this.age=0;return}
    this.age++;
    // Delay search over 520 ms. Coarse, whitened, decimated normalized
    // correlation then a sample-accurate refinement at the strongest peak.
    if(en<2e-5||(old<0&&this.ticks%2===0&&en<.008)||(old>=0&&this.locked>2&&this.age<3&&this.ticks%4))return;
    const a=this.rough,b=this.near;
    coarse(ref,a);coarse(mic,b);
    const n=b.length,start=off/4;
    let best=0,delay=0,aa=energy(a,start,n)+EPS;
    const bb=energy(b)+EPS;
    for(let j=start;j>=start-maxDelay/4;j--){
      let dot=0;
      for(let k=0;k<n;k+=4)dot+=a[j+k]*b[k]+a[j+k+1]*b[k+1]+a[j+k+2]*b[k+2]+a[j+k+3]*b[k+3];
      const v=dot*dot/(Math.max(aa,EPS)*bb);
      if(v>best&&aa>.00001){best=v;delay=4*(start-j)}
      aa+=a[j-1]*a[j-1]-a[j+n-1]*a[j+n-1];
    }
    if(best<.115)return;
    let pos=-1,confidence=current;
    for(let k=Math.max(0,delay-6);k<=Math.min(maxDelay,delay+6);k++){
      const t=score(ref,mic,k);
      if(t>confidence){pos=k;confidence=t}
    }
    if(pos>=0&&confidence>(old>=0&&this.locked>4 ? .70 : .46)&&confidence>current+.11){
      this._lock(mic,ref,pos,confidence);
    }
  }
  _lock(mic,ref,pos,confidence){
    this.leak=.10;this.locked=0;this.echoes=[];this.maybeDelay=-1;this.lag=pos;this.lagScore=confidence;this.age=0;
    this.coeff.fill(0);
    let dot=0,pow=EPS;
    for(let i=0;i<L;i++){const a=ref[off+i-pos];pow+=a*a;dot+=mic[i]*a}
    this.coeff[0]=Math.min(3,Math.max(-3,dot/pow));
  }
  process(mic,playing=false){
    if(!mic||mic.length!==L)throw Error('Mic requires 480 float samples');
    if(this.missing){this.far.copyWithin(0,L);this.far.fill(0,off);this.tail=Math.max(0,this.tail-1)}
    this.missing=true;this.ticks++;
    const en=energy(mic),clean=new Float32Array(L);
    let echo=0,extra=0;
    this.lagScore=0;
    if(this.tail>0)this._align(mic,en);
    if(this.lag>=0&&this.tail>0&&en>1e-9){
      const ref=this.far,c=this.coeff,start=off-this.lag;
      let power=energy(ref,start-taps,taps);
      const step=(this.locked>4?.04:.24)*CLAMP((this.lagScore-.33)/.5);
      let err=0,estimate=0,agreement=0;
      for(let i=0;i<L;i++){
        const j=start+i;
        power+=ref[j]*ref[j]-ref[j-taps]*ref[j-taps];
        let prediction=0;
        for(let k=0;k<taps;k++)prediction+=ref[j-k]*c[k];
        let aux=0;
        for(let k=0;k<this.echoes.length;k++){
          const e=this.echoes[k],v=ref[off+i-e.delay]
          prediction+=v*e.g;aux+=v*v
        }
        const residual=mic[i]-prediction;
        if(step&&power>.00001){
          const change=step*residual/(.0005+power+aux);
          for(let k=0;k<taps;k++)c[k]+=ref[j-k]*change;
          for(let k=0;k<this.echoes.length;k++){
            const e=this.echoes[k]
            e.g+=ref[off+i-e.delay]*change;
          }
        }
        clean[i]=residual;err+=residual*residual;
        estimate+=prediction*prediction;agreement+=mic[i]*prediction;
      }
      this._reflect(clean,en,err);
      const corr=agreement/Math.sqrt(en*estimate+EPS);
      if(err>1.08*en){clean.set(mic);if(this.age>(this.hold>0?35:5)){this.lag=-1;this.coeff.fill(0)}}
      else echo=CLAMP(Math.max(this.lagScore*.94,corr));
      // Decrease the masking threshold after prolonged strong cancellation.
      // Previously quiet residuals growing quickly suggest near-end activity.
      if(corr>.74){
        const ratio=err/(en+EPS);
        this.locked++;
        if(this.locked>6&&this.leak<.035)
          extra=CLAMP((ratio-2.8*this.leak-.028)/.105);
        this.leak+=(ratio-this.leak)*(ratio<this.leak?.2:.04);
        this.leak=Math.min(.2,Math.max(.005,this.leak));
      }
      if(this.age>40&&echo<.12){this.lag=-1;this.coeff.fill(0)}
    }else clean.set(mic);
    const power=energy(clean)/L;
    let conf=this.model.predict(clean);
    // Spectral concentration persisting across frames is unlikely to be a new turn.
    this.tone=this.model.purity>.72?Math.min(6,this.tone+1):Math.max(0,this.tone-1);
    if(this.tone>1)conf*=.18;
    const residualNoise=power/(this.noise+1e-9);
    // Freeze the adaptive noise floor through speech. No microphone muting.
    if(conf<.18||power<this.noise)this.noise+=.04*(Math.min(power,2e-4)-this.noise);
    const reliability=CLAMP((Math.log10(residualNoise+.01)+.12)/.95);
    const near=Math.max(extra,CLAMP((.985-echo)/.16));
    const probability=CLAMP(conf*(.55+.45*reliability)*near);
    // Residual echo attenuation follows coherence, independent of VAD.
    const target=1-.972*CLAMP((echo-.83)/.15)*(1-extra);
    for(let i=0;i<L;i++){
      this.gain+=(target-this.gain)*(target<this.gain?.045:.026);
      clean[i]=Math.min(1,Math.max(-1,clean[i]*this.gain));
    }
    if(!playing)this.latch=false;
    if(playing&&!this.wasPlaying)this.vote=0;
    this.wasPlaying=!!playing;
    const good=probability>.61&&power>2.5e-7;
    this.vote=good?Math.min(8,this.vote+probability):Math.max(0,this.vote-.78);
    if(good&&this.vote>1.62)this.hold=6;
    else if(this.hold>0)this.hold--;
    if(good)this.idle=0;else if(++this.idle>=10)this.latch=false;
    const interrupt=!!(playing&&!this.latch&&this.vote>=3.6&&good);
    if(interrupt)this.latch=true;
    return {clean,probability,echo,interrupt,speech:this.hold>0};
  }
};
})();
