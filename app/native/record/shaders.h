// GLES 3.0 port of the Rhine archive's local-space lighting. All draws share
// the same projection and depth buffer, including the moving selected record.
constexpr char vertex[] = R"gl(#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in float material;
layout(location=3) in vec4 center;
uniform vec3 rightAxis, upAxis, toward, aim;
uniform vec4 lens;
uniform vec3 lamp;
uniform float detail, yaw;
out vec3 local, N, rel;
out float fog;
flat out float part, selected;
void main() {
  float a = center.w > .5 ? yaw : 0.;
  mat3 rot=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a));
  vec3 p=pos;
  // Show a real disc emerging from the sleeve. It slides into the spindle as
  // the case turns toward the listener, sharing the same mesh in both views.
  if(material>=22.) p+=vec3(0.,1.47,.162)*(1.-smoothstep(.22,.83,detail));
  // The original engravings sit beneath a transparent optical cover. Place
  // those thin meshes on its outer surface in this single-depth-pass port.
  if(center.w>.5 && detail>.01 && (material==13. || material==14. ||
      material==20. || material==21.)) p.z+=.077;
  vec3 v=rot*p + center.xyz-aim;
  float z=lens.x-dot(v,toward);
  vec2 xy=vec2(dot(v,rightAxis)/lens.z,dot(v,upAxis))*2.*lens.x/lens.y;
  xy -= vec2(.16,.20)*z*lens.w;
  gl_Position=vec4(xy, (305.*z-3000.)/295.,z);
  local=pos;
  rel=rot*pos+center.xyz-lamp;
  N=rot*normal;
  fog=z-lens.x;
  part=material;
  selected=center.w;
}
)gl";

constexpr char fragment[] = R"gl(#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D shell, artwork;
uniform sampler3D field;
uniform float night, angle, detail, artReady;
uniform vec3 paper, accent;
in vec3 local,N,rel;
in float fog;
flat in float part, selected;
out vec4 outColor;
vec3 display(vec3 radiance) {
  vec3 x=max(vec3(.001),radiance*1.7);
  vec3 y=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);
  return clamp(1.055*pow(max(y,vec3(0.)),vec3(.416667))-.055,0.,1.);
}
void main(){
  vec3 n=normalize(N);
  vec3 an=abs(n);
  int face;
  vec2 uv;
  vec3 f=clamp((local+vec3(2.5,0.,.13))/vec3(5.,3.7,.34),0.,1.);
  if (an.z>an.x && an.z>an.y) {
    face=n.z>0.?2:5;
    uv=vec2(face==2?0.:452.,0.)+447.*f.xy;
  } else if (an.x>an.y) {
    face=n.x>0.?0:3;
    uv=vec2(face==0?904.:964.,0.)+vec2(55.,447.)*f.zy;
  } else {
    face=n.y>0.?1:4;
    uv=vec2(face==1?0.:452.,452.)+vec2(447.,55.)*f.xz;
  }
  vec4 base=texture(shell,(uv+vec2(.5,.5+512.*night))/1024.);
  vec3 coord=clamp((rel.xzy+vec3(9.,7.,.4))/vec3(18.,14.,5.2),0.,1.);
  vec3 lit=texture(field,(coord*vec3(47.,47.,23.)+vec3(48.*float(face)+.5,.5,.5))/vec3(288.,48.,24.)).rgb*4.;
  float warm=night*1.12+.26;
  vec3 rad=base.rgb*4.+lit*warm;
  rad+=accent*base.a*max(selected,0.)*(.48+1.45*night);
  vec3 rgb=display(rad);
  if(selected<.5) {
    // Tinted paper inserts underneath a clear case. Small moulded lips, two
    // narrow hinge slots and a printed index break up the repeated spines.
    float seed=-selected;
    vec3 dye=mix(vec3(.40,.56,.65),accent,.25+.65*seed);
    if(seed<.27) dye=mix(dye,vec3(.84,.47,.42),.51);
    if(seed>.79) dye=mix(dye,vec3(.98,.85,.56),.61);
    vec3 sleeve=mix(rgb,dye,.27)*(.72+.26*seed);
    float edge=min(f.z,1.-f.z);
    float along=an.y>an.x?f.x:f.y;
    if(an.z<.78) {
      float stripe=smoothstep(.08,.16,edge);
      float endcap=smoothstep(.032,.044,min(along,1.-along));
      float tab=step(.075,along)*step(along,.115+.12*seed);
      float label=step(.34,along)*step(along,.54+.16*seed);
      float bars=step(.79,along)*step(along,.90)*step(.48,fract(along*64.));
      vec3 inner=mix(sleeve*.61,dye,.20+.12*seed);
      inner=mix(inner,dye*1.14,tab);
      inner=mix(inner,mix(vec3(.87),paper,.33),.60*(label+bars)*step(.24,edge));
      inner*=.7+.3*endcap;
      sleeve=mix(sleeve*.33,inner,stripe);
      sleeve+=vec3(.44,.45,.46)*(1.-smoothstep(.016,.082,edge));
      sleeve+=.14*(1.-smoothstep(.018,.075,abs(f.z-.74)));
    } else {
      float radius=length(local.xy-vec2(0.,1.85));
      sleeve*=.62+.38*smoothstep(1.48,1.57,radius);
      sleeve+=.13*(1.-smoothstep(.01,.053,abs(radius-1.56)));
    }
    rgb=mix(sleeve,paper,.08+night*.08);
    rgb=mix(rgb,paper,max(smoothstep(1.,17.,fog)*.84,smoothstep(.52,.98,detail)));
  } else {
    // Front artwork stays centred on the physical spindle. The protective
    // cover, screws and screen-printed rim do not rotate with the record.
    vec2 q=local.xy-vec2(0.,1.85);
    float r=length(q);
    vec2 p=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q;
    float sheen=.5+.5*cos(atan(q.y,q.x)*4.5+r*2.);
    vec3 metal=mix(vec3(.31,.30,.28),vec3(.88,.84,.72),.48+.24*n.y+.18*n.x+.10*sheen);
    vec3 c=metal*vec3(.89,.92,.96);
    if(part==0. || part==3.) {
      float edge=exp(-abs(local.x+2.28)*1.35);
      c=mix(vec3(.35,.33,.31),vec3(.98,.865,.665),edge*.78+.16*(1.-f.x));
      c+=vec3(.06,.058,.052)*pow(max(0.,1.-abs(q.y)*.47),2.);
      float rim=min(2.5-abs(q.x),1.85-abs(q.y));
      if (rim<.056) c=metal*(rim<.023?1.32:.65);
      if (part==3.) c=vec3(.55,.49,.42);
    }
    if (part==4. || part==18.) c=vec3(.28,.26,.22);
    if (part==13.) c=mix(vec3(.86,.83,.74),vec3(.40,.34,.27),1.-f.x);
    if (part==14. || part==20.) c=vec3(.93,.89,.78);
    if (part==12. || part==19.) c=vec3(.84,.73,.55);
    if (part==16.) c=metal*1.25;
    // The print, silver rim and hub are three physical annuli, behind the shell.
    if(part==18. || (part<22. && local.z>.053 && r<1.574 && r>.081)) discard;
    if(part<22.) {
      vec3 tint=mix(paper,accent,.38);
      c=mix(c,c*mix(tint,vec3(1.),.43),.9);
      if (part==0. && local.z>.16 && r>1.59) {
        c*=.92+.08*smoothstep(1.6,1.7,r);
      }
    }
    if(part==22.) {
      vec2 tc=clamp(.5+p*vec2(1.,-1.)/3.02,.001,.999);
      vec3 printColor=texture(artwork,tc*vec2(1.,.8)).rgb;
      vec3 vinyl=vec3(.075,.09,.105)+.086*sheen+.032*sin(r*180.);
      float preview=1.-smoothstep(.20,.86,detail);
      vec3 label=mix(vinyl,accent*(.77+.19*sheen),preview*(1.-smoothstep(.53,.56,r)));
      vec3 printInk=mix(label,printColor,artReady*.96);
      float rim=smoothstep(mix(1.51,.92,preview),mix(1.53,.95,preview),r);
      c=mix(printInk,vinyl,preview*rim)+.043*sheen;
      c+=accent*.16*preview*pow(sheen,6.);
      c+=.19*preview*(1.-smoothstep(.005,.020,abs(r-1.43)));
    }
    if(part==23. || part==24.) c=metal*mix(.88,1.2,abs(n.z));
    if (part<22. && local.z>.16) {
      vec2 pt=vec2(f.x,1.-f.y)*vec2(1000.,740.);
      vec2 d=pt-vec2(902.5,601.5);
      float globe=min(abs(length(d)-27.5),abs(length(d*vec2(2.39,1.))-27.5));
      if(abs(d.x)<27.5) globe=min(globe,abs(d.y));
      if(abs(pt.x-887.5)<12.5 && abs(pt.y-656.5)<2.5) globe=0.;
      vec2 crosshair=abs(abs(pt-vec2(502.5,372.5))-vec2(427.5,312.5));
      if(max(crosshair.x,crosshair.y)<10.) globe=min(globe,min(crosshair.x,crosshair.y));
      c=mix(c,vec3(.95,.95,.89),.86*(1.-smoothstep(.45,2.3,globe)));
      vec2 uvLabel=(pt-vec2(64.,72.))/vec2(160.,44.);
      if(artReady>.5 && all(greaterThanEqual(uvLabel,vec2(0.))) &&
         all(lessThanEqual(uvLabel,vec2(1.))))
        c=texture(artwork,vec2(uvLabel.x,.8+.2*uvLabel.y)).rgb;
    }
    rgb=c;
  }
  outColor=vec4(rgb,1.);
}
)gl";
