// Reduce the foliage of a scanned tree to leaf clusters.
//
//   sprigs <mesh.bin> <out.raw> <cell> <tile> <extinction>
//
// Reads the mesh written by trees.py. Foliage is gathered into cells; every
// occupied cell becomes one camera-facing sprig. Four typical cells are drawn
// as sprig pictures. Output: int32 clusters, then per cluster position[3],
// radius, visibility[4], normal[3], picture; then four pictures of tile*tile
// records of eight floats (albedo rgb, coverage, picture-space normal, depth).
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define SS 4
#define GRID 72
#define RAYS 256
#define PICTURES 4
typedef struct {int w,h;unsigned char *t;} Tex;
typedef struct {float p[3],area;int id;} Cell;
static float *grid,lo=-.9f,step=1.8f/GRID;
static int nv,nt,nx,*F;
static float *P,*N,*U;
static Tex *X;
static float len(const float *v){return sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);}
static int at(float x,float y,float z){
  int i=(x-lo)/step,j=(y+.3f)/step,k=(z-lo)/step;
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
static int order(const void *a,const void *b){
  float d=((const Cell*)b)->area-((const Cell*)a)->area;
  return d>0?1:d<0?-1:0;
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
  float cell=atof(argv[3]),extinction=atof(argv[5]);
  int tile=atoi(argv[4]),size=tile*SS,n=2.2f/cell+1;
  Cell *cells=calloc((long)n*n*n,sizeof(Cell));
  grid=calloc(GRID*GRID*GRID,4);
  double crown[4]={0};
  for(int i=0;i<nt;i++){
    const int *f=F+5*i;
    float a[3],b[3],c[3],m[3],uv[2]={0,0};
    for(int k=0;k<3;k++){
      a[k]=P[3*f[1]+k]-P[3*f[0]+k];b[k]=P[3*f[2]+k]-P[3*f[0]+k];
      m[k]=(P[3*f[0]+k]+P[3*f[1]+k]+P[3*f[2]+k])/3;
    }
    for(int k=0;k<3;k++){uv[0]+=U[2*f[k]]/3;uv[1]+=U[2*f[k]+1]/3;}
    c[0]=a[1]*b[2]-a[2]*b[1];c[1]=a[2]*b[0]-a[0]*b[2];c[2]=a[0]*b[1]-a[1]*b[0];
    float cover=f[4]?texel(X+f[3],uv[0],uv[1])[3]/255.f:.5f,area=.5f*len(c)*cover;
    int g=at(m[0],m[1],m[2]);
    if(g>=0)grid[g]+=area/(step*step*step);
    if(f[4]!=1)continue;
    int x=(m[0]+1.1f)/cell,y=(m[1]+.3f)/cell,z=(m[2]+1.1f)/cell;
    if(x<0||y<0||z<0||x>=n||y>=n||z>=n)continue;
    Cell *q=cells+((long)z*n+y)*n+x;
    for(int k=0;k<3;k++){q->p[k]+=m[k]*area;crown[k]+=m[k]*area;}
    q->area+=area;crown[3]+=area;
  }
  for(int k=0;k<3;k++)crown[k]/=crown[3];
  int count=0;
  double total=0;
  for(long i=0;i<(long)n*n*n;i++)if(cells[i].area>0){
    Cell q=cells[i];
    for(int k=0;k<3;k++)q.p[k]/=q.area;
    total+=q.area;
    cells[count++]=q;
  }
  qsort(cells,count,sizeof(Cell),order);
  double sum=0;
  int keep=0;
  while(keep<count&&sum<.975*total)sum+=cells[keep++].area;
  float typical=cells[keep/3].area;
  FILE *out=fopen(argv[2],"wb");
  fwrite(&keep,4,1,out);
  for(int i=0;i<keep;i++){
    Cell *q=cells+i;
    float o[12]={q->p[0],q->p[1],q->p[2],cell*fminf(1.12f,fmaxf(.62f,sqrtf(q->area/typical)))};
    for(int k=0;k<RAYS;k++){
      float y=1-2*(k+.5f)/RAYS,r=sqrtf(1-y*y),a=k*2.39996323f,d[3]={r*cosf(a),y,r*sinf(a)},s=0;
      for(float t=cell*.35f;t<1.7f;t+=step*.7f){
        int g=at(q->p[0]+d[0]*t,q->p[1]+d[1]*t,q->p[2]+d[2]*t);
        if(g<0)break;
        s+=grid[g]*step*.7f;
      }
      float v=expf(-extinction*s);
      o[4]+=v/RAYS;
      for(int j=0;j<3;j++)o[5+j]+=3*v*d[j]/RAYS;
    }
    float c[3]={q->p[0]-crown[0],q->p[1]-crown[1],q->p[2]-crown[2]},l=len(c)+1e-5f;
    for(int k=0;k<3;k++)o[8+k]=c[k]/l;
    o[11]=(i*7)%PICTURES;
    fwrite(o,4,12,out);
  }
  typedef struct {float z,a[3],n[3];} Sample;
  Sample *buf=malloc(sizeof(Sample)*size*size);
  for(int v=0;v<PICTURES;v++){
    Cell *q=cells+(int)(keep*(.06f+.07f*v));
    float az=atan2f(q->p[0]-crown[0],q->p[2]-crown[2]),half=cell*.86f;
    float b[3]={sinf(az)*.96f,.28f,cosf(az)*.96f},r[3]={cosf(az),0,-sinf(az)};
    float u[3]={b[1]*r[2]-b[2]*r[1],b[2]*r[0]-b[0]*r[2],b[0]*r[1]-b[1]*r[0]};
    for(long i=0;i<(long)size*size;i++)buf[i].z=-9;
    for(int i=0;i<nt;i++){
      const int *f=F+5*i;
      if(!f[4])continue;
      float s[3][3],far=0;
      for(int k=0;k<3;k++){
        const float *p=P+3*f[k];
        float e[3]={p[0]-q->p[0],p[1]-q->p[1],p[2]-q->p[2]};
        far=fmaxf(far,len(e));
        s[k][0]=(.5f+.5f*(e[0]*r[0]+e[1]*r[1]+e[2]*r[2])/half)*size;
        s[k][1]=(.5f-.5f*(e[0]*u[0]+e[1]*u[1]+e[2]*u[2])/half)*size;
        s[k][2]=e[0]*b[0]+e[1]*b[1]+e[2]*b[2];
      }
      if(far>half)continue;
      float area=(s[1][0]-s[0][0])*(s[2][1]-s[0][1])-(s[2][0]-s[0][0])*(s[1][1]-s[0][1]);
      if(fabsf(area)<1e-7f)continue;
      int xa=fmaxf(0,ceilf(fminf(s[0][0],fminf(s[1][0],s[2][0]))-.5f)),xb=fminf(size-1,floorf(fmaxf(s[0][0],fmaxf(s[1][0],s[2][0]))-.5f));
      int ya=fmaxf(0,ceilf(fminf(s[0][1],fminf(s[1][1],s[2][1]))-.5f)),yb=fminf(size-1,floorf(fmaxf(s[0][1],fmaxf(s[1][1],s[2][1]))-.5f));
      for(int y=ya;y<=yb;y++)for(int x=xa;x<=xb;x++){
        float px=x+.5f,py=y+.5f;
        float w1=((px-s[0][0])*(s[2][1]-s[0][1])-(s[2][0]-s[0][0])*(py-s[0][1]))/area;
        float w2=((s[1][0]-s[0][0])*(py-s[0][1])-(px-s[0][0])*(s[1][1]-s[0][1]))/area,w0=1-w1-w2;
        if(w0<0||w1<0||w2<0)continue;
        float z=w0*s[0][2]+w1*s[1][2]+w2*s[2][2];
        Sample *o=buf+(long)y*size+x;
        if(z<=o->z)continue;
        const float *ua=U+2*f[0],*ub=U+2*f[1],*uc=U+2*f[2];
        const unsigned char *t=texel(X+f[3],w0*ua[0]+w1*ub[0]+w2*uc[0],w0*ua[1]+w1*ub[1]+w2*uc[1]);
        if(t[3]<118)continue;
        o->z=z;
        float m[3];
        for(int k=0;k<3;k++){
          float c=t[k]/255.f;
          o->a[k]=c*c;
          m[k]=w0*N[3*f[0]+k]+w1*N[3*f[1]+k]+w2*N[3*f[2]+k];
        }
        float d=m[0]*b[0]+m[1]*b[1]+m[2]*b[2],l=(len(m)+1e-6f)*(d<0?-1:1);
        o->n[0]=(m[0]*r[0]+m[1]*r[1]+m[2]*r[2])/l;
        o->n[1]=(m[0]*u[0]+m[1]*u[1]+m[2]*u[2])/l;
        o->n[2]=d/l;
      }
    }
    for(int y=0;y<tile;y++)for(int x=0;x<tile;x++){
      float o[8]={0},m=0;
      for(int j=0;j<SS;j++)for(int i=0;i<SS;i++){
        Sample *s=buf+(long)(y*SS+j)*size+x*SS+i;
        if(s->z<-8)continue;
        m++;o[7]+=s->z/half;
        for(int k=0;k<3;k++){o[k]+=s->a[k];o[4+k]+=s->n[k];}
      }
      if(m){
        for(int k=0;k<8;k++)o[k]/=m;
        o[3]=m/(SS*SS);
      }
      fwrite(o,4,8,out);
    }
  }
  fclose(out);
  fprintf(stderr,"%d of %d cells\n",keep,count);
  return 0;
}
