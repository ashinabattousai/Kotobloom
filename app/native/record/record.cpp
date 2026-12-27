#include <GLES3/gl3.h>
#include <android/asset_manager_jni.h>
#include <android/log.h>
#include <jni.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstring>
#include <memory>
#include <mutex>
#include <vector>
#include "shaders.h"

namespace {
using namespace std;
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float a)const{return {x*a,y*a,z*a};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    V unit()const{return *this*(1.f/sqrtf(max(.00001f,dot(*this))));}
};
float sat(float a){return clamp(a,0.f,1.f);}
float smooth(float a){a=sat(a);return a*a*(3-2*a);}
float mix(float a,float b,float t){return a+(b-a)*t;}
float wave(float d){
    // SceneMotion::settlingWave, at the end of the original archive shot.
    float age=1.51f-abs(d)*.065f;
    float env=max(-.42f,2.15f-.17f*(sqrtf(d*d+1)-1));
    return env*(smooth(age/.62f)+.18f*sinf(age*5.1f)*expf(-max(age,0.f)*1.3f)*smooth(age/.16f));
}
struct State {float row=0,yaw=0; bool detail=false, spin=false; int song=0;};
struct Cover {int w=0,h=0,id=0;vector<unsigned char> rgba;};
struct Card {V at;float selected;};
struct Camera {
    V right,up,toward,aim;
    float distance,span,aspect,offset;
    void set(float aspectRatio,float detail,float yaw,V selected) {
        aspect=aspectRatio;
        V start={-.672f,.298f,.678f};
        V end={sinf(yaw),0,cosf(yaw)};
        toward=(start*(1-detail)+end*detail).unit();
        right=V{0,1,0}.cross(toward).unit();
        up=toward.cross(right);
        distance=mix(140,72,detail);
        // A wide panel has less headroom above the raised disc. Use the
        // same framing in rendering and hit testing, preserving portrait.
        float wide=smooth((aspect-.84f)/.54f);
        span=mix(max(7.33f+1.5f*wide,8.2f/aspect),max(5.9f+.8f*wide,6.3f/aspect),detail);
        offset=1-smooth((detail-.25f)/.55f);
        V home=V{0,-4.6f+wave(0)+.4f+1.85f,-2.17f}+up*(mix(-.205f,.035f,wide)*span);
        V zoom=selected+V{0,1.85f,0}+up*(mix(-.202f,-.055f,wide)*span);
        aim=home*(1-detail)+zoom*detail;
    }
    // Test the support points of the complete sleeve against the four
    // homogeneous side planes of the vertex shader, before instancing.
    bool visible(V at) const {
        V p=at+V{0,1.85f,.04f}-aim;
        float z=distance-p.dot(toward);
        auto outside=[&](V axis,float limit){
            V plane=axis+toward*limit;
            float radius=2.51f*abs(plane.x)+1.86f*abs(plane.y)+.18f*abs(plane.z);
            return p.dot(axis)-z*limit>radius;
        };
        V x=right*(2*distance/(span*aspect)),y=up*(2*distance/span);
        return !outside(x,1+.16f*offset)&&!outside(x*(-1),1-.16f*offset)&&
               !outside(y,1+.20f*offset)&&!outside(y*(-1),1-.20f*offset);
    }
    // Same camera for picking and drawing. Intersect the real case bounds.
    float hit(V at,float x,float y,bool active,float yaw,float detail) const {
        V o=aim+toward*distance-at;
        V ray=(right*(x/1080-.5f*aspect+.08f*aspect*offset)+up*(.5f-y/1080+.10f*offset))*span-toward*distance;
        float disc=3;
        if(active){
            // Undo the vertex shader's yaw, then hit the moving circular face.
            auto local=[&](V p){return V{cosf(yaw)*p.x-sinf(yaw)*p.z,p.y,
                                         sinf(yaw)*p.x+cosf(yaw)*p.z};};
            o=local(o);ray=local(ray);
            float raised=1-smooth((detail-.22f)/.61f);
            if(abs(ray.z)>1e-6f){
                float t=(.105f+.162f*raised-o.z)/ray.z;
                V p=o+ray*t;
                if(t>=0 && hypotf(p.x,p.y-1.85f-1.47f*raised)<=1.58f)disc=t;
            }
            if(detail>.5f)return disc;
        } else if(detail>.5f)return 3;
        float near=0,far=2;
        auto slab=[&](float p,float d,float a,float b){
            if(abs(d)<1e-7f)return p>=a && p<=b;
            float t1=(a-p)/d,t2=(b-p)/d;
            near=max(near,min(t1,t2));far=min(far,max(t1,t2));
            return far>=near;
        };
        return slab(o.x,ray.x,-2.5f,2.5f)&&slab(o.y,ray.y,0,3.7f)&&slab(o.z,ray.z,-.14f,.22f)?min(near,disc):disc;
    }
};
struct Hit {V at;int row;bool active;float yaw,detail;};
// Publish only immutable snapshots between Flutter's UI isolate and the GL thread.
mutex lockState;
State state;
Cover pending;
Camera lastCamera{};
vector<Hit> hits;
int generation=0;
atomic<int> theme{0};
using Asset=unique_ptr<AAsset,decltype(&AAsset_close)>;
Asset asset(AAssetManager* m,const char* name){
    return Asset(AAssetManager_open(m,name,AASSET_MODE_BUFFER),AAsset_close);
}
GLuint shader(GLenum type,const char* source){
    GLuint id=glCreateShader(type);
    glShaderSource(id,1,&source,nullptr); glCompileShader(id);
    GLint ok=0;glGetShaderiv(id,GL_COMPILE_STATUS,&ok);
    if(!ok){
        char msg[1024]{};glGetShaderInfoLog(id,sizeof(msg),nullptr,msg);
        __android_log_print(ANDROID_LOG_ERROR,"RecordGL","%s",msg);
        glDeleteShader(id);return 0;
    }
    return id;
}
struct Mesh {
    GLuint vao=0,instances=0;
    GLsizei count=0;
    bool load(AAssetManager* am,const char* name) {
        auto f=asset(am,name);
        if(!f || AAsset_getLength(f.get())<8)return false;
        auto raw=static_cast<const unsigned char*>(AAsset_getBuffer(f.get()));
        if(!raw)return false;
        uint32_t sizes[2];memcpy(sizes,raw,8);
        size_t bytes=size_t(sizes[0])*28;
        if(8+bytes+size_t(sizes[1])*4!=size_t(AAsset_getLength(f.get())))return false;
        return init(raw+8,bytes,raw+8+bytes,sizes[1]);
    }
    // Only the nearest sleeves expose the tiny latches. Use the same
    // exterior dimensions, normals, lighting and printed surface elsewhere.
    bool envelope(){
        struct Vertex {V p,n; float part;};
        Vertex vertices[24]; unsigned indices[36];
        for(int side=0;side<6;side++){
            int axis=side/2,a=(axis+1)%3,b=(axis+2)%3;
            float sign=(side%2)?1.f:-1.f;
            for(int i=0;i<4;i++){
                float pos[3]={},normal[3]={};
                normal[axis]=pos[axis]=sign;
                pos[a]=(i&1)?1.f:-1.f;
                pos[b]=(i&2)?1.f:-1.f;
                vertices[side*4+i]={{2.5f*pos[0],1.85f*(pos[1]+1),.038f+.168f*pos[2]},
                    {normal[0],normal[1],normal[2]},side==5?0.f:1.f};
            }
            const int order[]={0,1,2,2,1,3};
            for(int i=0;i<6;i++)indices[side*6+i]=side*4+order[i];
        }
        return init(vertices,sizeof(vertices),indices,36);
    }
    bool init(const void* vertices,size_t bytes,const void* indices,GLsizei size){
        count=size;
        GLuint vbo,ebo;
        glGenVertexArrays(1,&vao);glBindVertexArray(vao);
        glGenBuffers(1,&vbo);glBindBuffer(GL_ARRAY_BUFFER,vbo);
        glBufferData(GL_ARRAY_BUFFER,bytes,vertices,GL_STATIC_DRAW);
        glGenBuffers(1,&ebo);glBindBuffer(GL_ELEMENT_ARRAY_BUFFER,ebo);
        glBufferData(GL_ELEMENT_ARRAY_BUFFER,count*4,indices,GL_STATIC_DRAW);
        for(int i=0;i<3;i++){
            glEnableVertexAttribArray(i);
            glVertexAttribPointer(i,i==2?1:3,GL_FLOAT,GL_FALSE,28,reinterpret_cast<void*>(i*12L));
        }
        glGenBuffers(1,&instances); glBindBuffer(GL_ARRAY_BUFFER,instances);
        glEnableVertexAttribArray(3);glVertexAttribPointer(3,4,GL_FLOAT,GL_FALSE,16,nullptr);
        glVertexAttribDivisor(3,1);glBindVertexArray(0);
        return glGetError()==GL_NO_ERROR;
    }
    void draw(const Card* cards,size_t n){
        glBindVertexArray(vao);glBindBuffer(GL_ARRAY_BUFFER,instances);
        glBufferData(GL_ARRAY_BUFFER,n*sizeof(Card),cards,GL_STREAM_DRAW);
        glDrawElementsInstanced(GL_TRIANGLES,count,GL_UNSIGNED_INT,nullptr,n);
    }
};
struct Renderer {
    GLuint program=0,artwork=0;
    Mesh rack,hero,distant;
    float detail=0,turn=0,spin=0,clock=0,angle=0,phase=0,lastRow=0;
    int image=-1,song=-1;
    Camera cam{};
    float pulseStart=-4,pulseRow=0;
    int previousFocus=-1;
    vector<Card> cards,nearby;
    vector<Hit> pick;
    GLint loc(const char* name){return glGetUniformLocation(program,name);}
    void vector3(const char* name,V v){glUniform3f(loc(name),v.x,v.y,v.z);}
    GLuint texture(GLenum kind,int unit,const char* name) {
        GLuint id;glGenTextures(1,&id);glActiveTexture(GL_TEXTURE0+unit);glBindTexture(kind,id);
        glTexParameteri(kind,GL_TEXTURE_MIN_FILTER,GL_LINEAR);glTexParameteri(kind,GL_TEXTURE_MAG_FILTER,GL_LINEAR);
        glTexParameteri(kind,GL_TEXTURE_WRAP_S,GL_CLAMP_TO_EDGE);glTexParameteri(kind,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
        if(kind==GL_TEXTURE_3D)glTexParameteri(kind,GL_TEXTURE_WRAP_R,GL_CLAMP_TO_EDGE);
        glUniform1i(loc(name),unit);return id;
    }
    bool init(AAssetManager* am) {
        auto v=shader(GL_VERTEX_SHADER,vertex),f=shader(GL_FRAGMENT_SHADER,fragment);
        if(!v||!f)return false;
        program=glCreateProgram();glAttachShader(program,v);glAttachShader(program,f);
        glLinkProgram(program);glDeleteShader(v);glDeleteShader(f);
        GLint ok=0;glGetProgramiv(program,GL_LINK_STATUS,&ok);
        if(!ok)return false;
        glUseProgram(program);
        if(!rack.load(am,"record/rack.bin")||!distant.envelope())return false;
        auto shell=asset(am,"record/archive-baked-surface.bin");
        auto field=asset(am,"record/archive-baked-light.bin");
        if(!shell || !field || AAsset_getLength(shell.get())!=4194304 || AAsset_getLength(field.get())!=1327104)return false;
        texture(GL_TEXTURE_2D,0,"shell");
        glTexImage2D(GL_TEXTURE_2D,0,GL_SRGB8_ALPHA8,1024,1024,0,GL_RGBA,GL_UNSIGNED_BYTE,AAsset_getBuffer(shell.get()));
        texture(GL_TEXTURE_3D,1,"field");
        glTexImage3D(GL_TEXTURE_3D,0,GL_SRGB8_ALPHA8,288,48,24,0,GL_RGBA,GL_UNSIGNED_BYTE,AAsset_getBuffer(field.get()));
        artwork=texture(GL_TEXTURE_2D,2,"artwork");
        uint32_t black=0xff000000;
        glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,1,1,0,GL_RGBA,GL_UNSIGNED_BYTE,&black);
        glEnable(GL_DEPTH_TEST);glDepthFunc(GL_LEQUAL);
        cards.reserve(225);nearby.reserve(6);pick.reserve(45);
        return glGetError()==GL_NO_ERROR;
    }
    bool draw(AAssetManager* am,int w,int h,bool dark,float dt){
        State s;
        {
            lock_guard<mutex> guard(lockState);
            s=state;
            if(pending.id==s.song && !pending.rgba.empty() && (image!=pending.id || revision!=generation)){
                upload=pending;revision=generation;
            }
        }
        if(!upload.rgba.empty()){
            glActiveTexture(GL_TEXTURE2);glBindTexture(GL_TEXTURE_2D,artwork);
            glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,upload.w,upload.h,0,GL_RGBA,GL_UNSIGNED_BYTE,upload.rgba.data());
            image=upload.id;upload=Cover{};
        }
        dt=clamp(dt,0.f,.05f);clock+=dt;
        if(song!=s.song){angle=0;spin=0;song=s.song;}
        spin=mix(spin,s.spin?.314159f:0.f,1-expf(-13*dt));angle+=spin*dt;
        phase=sat(phase+(s.detail?1.f:-1.f)*dt*1.32f);
        float lift=smooth(phase*1.47f);
        detail=smooth((phase-.20f)*1.25f);
        turn=mix(turn,s.yaw,1-expf(-13*dt));
        if(!hero.vao && !hero.load(am,"record/case.bin"))return false;
        int focus=int(roundf(s.row));
        if(focus!=previousFocus) {
            if(previousFocus!=-1) {pulseStart=clock;pulseRow=focus;}
            previousFocus=focus;
        }
        V mainAt{};
        cards.clear();nearby.clear();pick.clear();
        if(abs(lastRow-s.row)>.0001f)lastMotion=clock;
        lastRow=s.row;
        for(int lane=-2;lane<=2;lane++) {
            float strength=.25f+.75f*expf(-lane*lane/(2*.55f*.55f));
            for(int k=-21;k<=21;k++) {
                float d=focus+k-s.row;
                bool active=!k&&!lane;
                if(!active && detail>=.999f)continue;
                float breath=.075f*sinf(clock*.7854f+d*.30f-lane*.45f)+.027f*sinf(clock*.4833f-d*.17f+lane*.30f);
                float y=-4.6f+wave(d)*strength+breath*.42f;
                float age=clock-pulseStart;
                if(age<3.2f){
                    float ripple=hypotf(focus+k-pulseRow,lane*2.2f)-age*8;
                    y+=.25f*(1-detail)*smooth(age/.2f)*expf(-age*1.15f)*cosf(ripple*.58f)
                       *expf(-ripple*ripple/23.12f);
                }
                // Cross the fractional row boundary without popping the outgoing case.
                if(lane==0)y+=1.64f*(1-smooth(abs(d)))*(1-lift);
                // Vary the height very slightly, fixed to each sleeve during a pan.
                float ink = (unsigned((focus+k)*2654435761u + lane*7919u)>>16)/65535.f;
                y+=(ink-.5f)*.095f*(1-lift);
                if(active)y+=4.05f*lift;
                V pos{lane*5.2f,y,d*.74f-2.17f};
                if(active)mainAt=pos;
                if(!lane)pick.push_back({pos,focus+k,active,turn,detail});
                if(!active)(!lane && abs(k)<=3 ? nearby : cards).push_back({pos,-ink});
            }
        }
        cam.set(float(w)/h,detail,turn,mainAt);
        glViewport(0,0,w,h);
        // Same tape colours as the Android header and the Flutter transport.
        constexpr int palettes[][3]={{0xeef3ff,0x101c32,0x578ff2},{0xfff2d9,0x321d16,0xf4ad60},
            {0xfff0ff,0x251e40,0xd697ef},{0xedf8ff,0x112741,0x68b4fc},
            {0xfff7f1,0x0b0709,0xe60012},{0xe4f8ff,0x06123c,0x00ccff}};
        const int* palette=palettes[clamp(theme.load()>>1,0,5)];
        auto colour=[](int rgb)->V{return V{float(rgb>>16),float(rgb>>8&255),float(rgb&255)}*(1.f/255);};
        V paper=colour(palette[dark?1:0]);
        vector3("paper",paper);vector3("accent",colour(palette[2]));
        glClearColor(paper.x,paper.y,paper.z,1);
        glClear(GL_COLOR_BUFFER_BIT|GL_DEPTH_BUFFER_BIT);
        vector3("rightAxis",cam.right);vector3("upAxis",cam.up);vector3("toward",cam.toward);
        vector3("aim",cam.aim);vector3("lamp",mainAt);
        glUniform4f(loc("lens"),cam.distance,cam.span,cam.aspect,cam.offset);
        glUniform1f(loc("night"),dark?1.f:0.f);glUniform1f(loc("detail"),detail);
        glUniform1f(loc("yaw"),turn);glUniform1f(loc("angle"),angle);
        glUniform1f(loc("artReady"),s.song==image?1:0);
        Card actor{mainAt,1};
        hero.draw(&actor,1);
        if(!nearby.empty())rack.draw(nearby.data(),nearby.size());
        cards.erase(remove_if(cards.begin(),cards.end(),[&](const Card& c){
            return !cam.visible(c.at);
        }),cards.end());
        if(!cards.empty())distant.draw(cards.data(),cards.size());
        {
            lock_guard<mutex> guard(lockState);
            lastCamera=cam;
            hits=pick;
        }
        return glGetError()==GL_NO_ERROR;
    }
    // A fresh scene has not been scrolled yet. Let the first Flutter layout
    // share the GPU with the idle rack until there is real row movement.
    float lastMotion=-1.f;
    int revision=-1;
    Cover upload;
};
thread_local unique_ptr<Renderer> scene;
}
extern "C" __attribute__((visibility("default"))) void record_sync(double row,double yaw,int detail,int spin,int song){
    lock_guard<mutex> guard(lockState);
    state={float(row),float(yaw),bool(detail),bool(spin),song};
}
extern "C" __attribute__((visibility("default"))) void record_cover(const unsigned char* rgba,int w,int h,int id){
    if(!rgba || w<=0 || h<=0 || w>1024 || h>1024)return;
    Cover next{w,h,id,vector<unsigned char>(rgba,rgba+w*h*4)};
    lock_guard<mutex> guard(lockState);
    pending=std::move(next);generation++;
}
extern "C" __attribute__((visibility("default"))) int record_pick(double x,double y){
    lock_guard<mutex> guard(lockState);
    float nearest=3;
    int row=-1;
    for(auto& h:hits){
        float d=lastCamera.hit(h.at,x,y,h.active,h.yaw,h.detail);
        if(d<nearest){nearest=d;row=h.row;}
    }
    return row;
}
extern "C" JNIEXPORT jboolean JNICALL
Java_com_kotobloom_app_RecordSurface_create(JNIEnv* env,jclass,jobject assets){
    scene=make_unique<Renderer>();
    return scene->init(AAssetManager_fromJava(env,assets));
}
extern "C" JNIEXPORT jint JNICALL
Java_com_kotobloom_app_RecordSurface_frame(JNIEnv* env,jclass,jobject assets,jint w,jint h,jboolean dark,jfloat dt){
    if(!scene || !scene->draw(AAssetManager_fromJava(env,assets),w,h,dark,dt))return -1;
    return scene->clock-scene->lastMotion<.55f || (scene->phase>0&&scene->phase<1) ||
           (scene->phase>0 && abs(scene->spin)>.001f) || abs(scene->turn)>.001f ? 1:0;
}

extern "C" JNIEXPORT void JNICALL
Java_com_kotobloom_app_RecordSurface_publishTheme(JNIEnv*,jclass,jint value){
    theme.store(value);
}
extern "C" __attribute__((visibility("default"))) int record_theme(){
    return theme.load();
}
