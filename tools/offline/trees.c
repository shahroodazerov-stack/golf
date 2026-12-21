// Orthographic G-buffer baker for scanned trees.
//
//   trees <mesh.bin> <out.raw> <views> <tile> <elevation degrees>
//
// mesh.bin (written by trees.py): int32 vertices, triangles, textures; for each
// texture int32 width, height and RGBA8 texels (linear albedo, coverage); then
// float32 position[3], normal[3], uv[2] per vertex; then int32 a,b,c,texture
// and kind (0 wood, 1 foliage, 2 twigs) per triangle. The tree stands on the origin, y up,
// one unit tall.
//
// out.raw holds, per view, tile*tile records of twelve floats: albedo rgb,
// coverage, tree-space normal xyz, depth, and the first two bands of the
// visibility of the sky through the crown.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define SS 4
#define GRID 72
#define RAYS 128
typedef struct {int w,h;unsigned char *t;} Tex;
typedef struct {float z,a[3],n[3];int leaf;} Sample;
static float *grid,lo=-.9f,cell=1.8f/GRID;
static int nv,nt,nx;
static float *P,*N,*U;
static int *F;
static Tex *X;
static float len(const float *v){return sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);}
static int at(float x,float y,float z){
  int i=(x-lo)/cell,j=(y+.3f)/cell,k=(z-lo)/cell;
  if(i<0||j<0||k<0||i>=GRID||j>=GRID||k>=GRID)return -1;
  return (k*GRID+j)*GRID+i;
}
static const unsigned char *texel(const Tex *t,float u,float v){
  u-=floorf(u);v-=floorf(v);
  int x=u*t->w,y=v*t->h;
  if(x>=t->w)x=t->w-1;
  if(y>=t->h)y=t->h-1;
  return t->t+4*(y*t->w+x);
}
static void density(void){
  grid=calloc(GRID*GRID*GRID,4);
  for(int i=0;i<nt;i++){
    const int *f=F+5*i;
    float a[3],b[3],c[3],m[3],uv[2]={0,0};
    for(int k=0;k<3;k++){
      a[k]=P[3*f[1]+k]-P[3*f[0]+k];b[k]=P[3*f[2]+k]-P[3*f[0]+k];
      m[k]=(P[3*f[0]+k]+P[3*f[1]+k]+P[3*f[2]+k])/3;
    }
    for(int k=0;k<3;k++){uv[0]+=U[2*f[k]]/3;uv[1]+=U[2*f[k]+1]/3;}
    c[0]=a[1]*b[2]-a[2]*b[1];c[1]=a[2]*b[0]-a[0]*b[2];c[2]=a[0]*b[1]-a[1]*b[0];
    int g=at(m[0],m[1],m[2]);
    if(g<0)continue;
    float cover=f[4]?texel(X+f[3],uv[0],uv[1])[3]/255.f:.5f;
    grid[g]+=.5f*len(c)*cover;
  }
  float volume=cell*cell*cell;
  for(int i=0;i<GRID*GRID*GRID;i++)grid[i]/=volume;
}
static float march(const float *p,const float *d,float k){
  float sum=0,step=cell*.9f;
  for(float t=cell*.8f;t<1.7f;t+=step){
    int g=at(p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t);
    if(g<0)break;
    sum+=grid[g]*step;
    if(sum*k>6)break;
  }
  return expf(-k*sum);
}
int main(int argc,char **argv){
  FILE *in=fopen(argv[1],"rb");
  int head[3];
  if(!in||fread(head,4,3,in)!=3)return 1;
  nv=head[0];nt=head[1];nx=head[2];
  X=calloc(nx,sizeof(Tex));
  for(int i=0;i<nx;i++){
    if(fread(&X[i].w,4,2,in)!=2)return 1;
    X[i].t=malloc(4*X[i].w*X[i].h);
    if(fread(X[i].t,4*X[i].w,X[i].h,in)!=(size_t)X[i].h)return 1;
  }
  P=malloc(12l*nv);N=malloc(12l*nv);U=malloc(8l*nv);F=malloc(20l*nt);
  if(fread(P,12,nv,in)!=(size_t)nv||fread(N,12,nv,in)!=(size_t)nv||fread(U,8,nv,in)!=(size_t)nv||fread(F,20,nt,in)!=(size_t)nt)return 1;
  int views=atoi(argv[3]),tile=atoi(argv[4]),size=tile*SS;
  float el=atof(argv[5])*M_PI/180,extinction=argc>6?atof(argv[6]):.5f;
  density();
  // Centre of the crown, for a normal that wraps around the whole canopy.
  double crown[4]={0};
  for(int k=0;k<GRID;k++)for(int j=0;j<GRID;j++)for(int i=0;i<GRID;i++){
    double w=grid[(k*GRID+j)*GRID+i];
    crown[0]+=w*(lo+(i+.5)*cell);crown[1]+=w*(-.3+(j+.5)*cell);crown[2]+=w*(lo+(k+.5)*cell);crown[3]+=w;
  }
  for(int i=0;i<3;i++)crown[i]/=crown[3];
  float dirs[RAYS][3];
  for(int i=0;i<RAYS;i++){
    float y=1-2*(i+.5f)/RAYS,r=sqrtf(1-y*y),a=i*2.39996323f;
    dirs[i][0]=r*cosf(a);dirs[i][1]=y;dirs[i][2]=r*sinf(a);
  }
  FILE *out=fopen(argv[2],"wb");
  Sample *buf=malloc(sizeof(Sample)*size*size);
  float *rec=malloc(48l*tile*tile);
  for(int view=0;view<views;view++){
    float az=2*M_PI*view/views;
    // The camera looks along -b. Right and up span the tile.
    float b[3]={sinf(az)*cosf(el),sinf(el),cosf(az)*cosf(el)};
    float r[3]={cosf(az),0,-sinf(az)};
    float u[3]={-sinf(az)*sinf(el),cosf(el),-cosf(az)*sinf(el)};
    for(long i=0;i<(long)size*size;i++)buf[i].z=-9;
    for(int i=0;i<nt;i++){
      const int *f=F+5*i;
      float s[3][3];
      for(int k=0;k<3;k++){
        const float *p=P+3*f[k];
        float q[3]={p[0],p[1]-.5f,p[2]};
        s[k][0]=(.5f+(q[0]*r[0]+q[1]*r[1]+q[2]*r[2])/1.12f)*size;
        s[k][1]=(.5f-(q[0]*u[0]+q[1]*u[1]+q[2]*u[2])/1.12f)*size;
        s[k][2]=q[0]*b[0]+q[1]*b[1]+q[2]*b[2];
      }
      float area=(s[1][0]-s[0][0])*(s[2][1]-s[0][1])-(s[2][0]-s[0][0])*(s[1][1]-s[0][1]);
      if(fabsf(area)<1e-7f)continue;
      float x0=fminf(s[0][0],fminf(s[1][0],s[2][0])),x1=fmaxf(s[0][0],fmaxf(s[1][0],s[2][0]));
      float y0=fminf(s[0][1],fminf(s[1][1],s[2][1])),y1=fmaxf(s[0][1],fmaxf(s[1][1],s[2][1]));
      int xa=fmaxf(0,ceilf(x0-.5f)),xb=fminf(size-1,floorf(x1-.5f));
      int ya=fmaxf(0,ceilf(y0-.5f)),yb=fminf(size-1,floorf(y1-.5f));
      for(int y=ya;y<=yb;y++)for(int x=xa;x<=xb;x++){
        float px=x+.5f,py=y+.5f;
        float w1=((px-s[0][0])*(s[2][1]-s[0][1])-(s[2][0]-s[0][0])*(py-s[0][1]))/area;
        float w2=((s[1][0]-s[0][0])*(py-s[0][1])-(px-s[0][0])*(s[1][1]-s[0][1]))/area;
        float w0=1-w1-w2;
        if(w0<0||w1<0||w2<0)continue;
        float z=w0*s[0][2]+w1*s[1][2]+w2*s[2][2];
        Sample *o=buf+(long)y*size+x;
        if(z<=o->z)continue;
        const float *ua=U+2*f[0],*ub=U+2*f[1],*uc=U+2*f[2];
        const unsigned char *t=texel(X+f[3],w0*ua[0]+w1*ub[0]+w2*uc[0],w0*ua[1]+w1*ub[1]+w2*uc[1]);
        if(t[3]<118)continue;
        o->z=z;o->leaf=f[4];
        for(int k=0;k<3;k++){
          float c=t[k]/255.f;
          o->a[k]=c*c;
          o->n[k]=w0*N[3*f[0]+k]+w1*N[3*f[1]+k]+w2*N[3*f[2]+k];
        }
        float d=o->n[0]*b[0]+o->n[1]*b[1]+o->n[2]*b[2],l=len(o->n)*(d<0?-1:1);
        if(l)for(int k=0;k<3;k++)o->n[k]/=l;
      }
    }
    #pragma omp parallel for schedule(dynamic,4)
    for(int y=0;y<tile;y++)for(int x=0;x<tile;x++){
      float *o=rec+12*(y*tile+x),n=0,z=0;
      memset(o,0,48);
      for(int j=0;j<SS;j++)for(int i=0;i<SS;i++){
        Sample *s=buf+(long)(y*SS+j)*size+x*SS+i;
        if(s->z<-8)continue;
        n++;z+=s->z;
        for(int k=0;k<3;k++){o[k]+=s->a[k];o[4+k]+=s->n[k];}
      }
      if(!n)continue;
      for(int k=0;k<3;k++)o[k]/=n;
      z/=n;
      o[3]=n/(SS*SS);o[7]=z;
      float p[3],c[3],sx=((x+.5f)/tile-.5f)*1.12f,sy=(.5f-(y+.5f)/tile)*1.12f;
      for(int k=0;k<3;k++)p[k]=r[k]*sx+u[k]*sy+b[k]*z;
      p[1]+=.5f;
      for(int k=0;k<3;k++)c[k]=p[k]-crown[k];
      float l=len(c)+1e-5f,m=len(o+4)+1e-5f;
      for(int k=0;k<3;k++)o[4+k]=.62f*o[4+k]/m+.58f*c[k]/l;
      m=len(o+4)+1e-5f;
      for(int k=0;k<3;k++)o[4+k]/=m;
      for(int k=0;k<RAYS;k++){
        float t=march(p,dirs[k],extinction);
        o[8]+=t/RAYS;
        for(int q=0;q<3;q++)o[9+q]+=3*t*dirs[k][q]/RAYS;
      }
    }
    fwrite(rec,48,(long)tile*tile,out);
    fprintf(stderr,"view %d\n",view);
  }
  fclose(out);
  return 0;
}
