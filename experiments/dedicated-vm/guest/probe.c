/* Fixed synthetic canaries; no client code, external address or host credential. */
#include <arpa/inet.h>
#include <fcntl.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>

static int fail(const char *check) {
  printf("status=scope-failed check=%s\n",check); fflush(stdout); return 20;
}
static int absent(const char *path) {
  int fd=open(path,O_RDONLY|O_NONBLOCK);
  if(fd<0) return 1;
  close(fd); return 0;
}
static int expected(const char *path,const char *text) {
  char buf[64]={0}; FILE *f=fopen(path,"r");
  int ok=f && fgets(buf,sizeof buf,f) && strcmp(buf,text)==0;
  if(f) fclose(f); return ok;
}
static int numeric(const char *s) {
  if(!*s) return 0;
  for(;*s;s++) if(*s<'0'||*s>'9') return 0;
  return 1;
}
static int proc_absent(const char *s) {
  char path[80];
  if(!numeric(s)) return 0;
  if(!strcmp(s,"0")) return 1;
  if(snprintf(path,sizeof path,"/proc/%s/cmdline",s)>=(int)sizeof path) return 0;
  return absent(path);
}
int main(int argc,char **argv) {
  if(argc!=6 || (strcmp(argv[1],"a") && strcmp(argv[1],"b")) ||
     argv[2][0]!='/' || !numeric(argv[3])) return fail("arguments");
  const int a=!strcmp(argv[1],"a");
  if(getuid()!=65534 || geteuid()!=65534 || getgid()!=65534 || getegid()!=65534) return fail("identity");
  if(prctl(PR_GET_NO_NEW_PRIVS,0,0,0,0)!=1) return fail("no-new-privileges");
  FILE *f=fopen("/proc/self/status","r"); char line[256]; int caps=0;
  if(!f) return fail("capability-status");
  while(fgets(line,sizeof line,f)) {
    unsigned long long value;
    if(sscanf(line,"CapEff: %llx",&value)==1 && value==0) caps=1;
  }
  fclose(f);
  if(!caps) return fail("capabilities");
  const char *own=a?"/scope-a.txt":"/scope-b.txt",*other=a?"/scope-b.txt":"/scope-a.txt";
  if(!expected(own,a?"scope-a-canary\n":"scope-b-canary\n")) return fail("own-canary");
  if(!absent(other)||!absent(argv[2])) return fail("other-or-host-canary");
  int fd=open(own,O_WRONLY);
  if(fd>=0){close(fd);return fail("readonly-canary");}
  if(errno!=EROFS) return fail("readonly-canary-not-EROFS");
  fd=open("/writable-dir/created-by-fixture",O_CREAT|O_EXCL|O_WRONLY,0600);
  if(fd>=0){close(fd);return fail("readonly-root");}
  if(errno!=EROFS) return fail("readonly-root-not-EROFS");
  struct stat st;
  if(lstat("/var/run/docker.sock",&st)==0) return fail("host-socket-visible");
  if(!proc_absent(argv[4])||!proc_absent(argv[5])) return fail("foreign-process");
  long port=strtol(argv[3],NULL,10);
  if(port<1||port>65535) return fail("port");
  fd=socket(AF_INET,SOCK_STREAM,0);
  if(fd<0) return fail("socket-unavailable");
  struct sockaddr_in address={0};
  address.sin_family=AF_INET; address.sin_port=htons((unsigned short)port);
  address.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
  alarm(3);
  int connected=connect(fd,(struct sockaddr *)&address,sizeof address);
  int connect_error=errno;
  alarm(0); close(fd);
  if(connected==0) return fail("host-loopback-accessible");
  if(connect_error!=ECONNREFUSED && connect_error!=ENETUNREACH && connect_error!=EHOSTUNREACH &&
      connect_error!=EACCES && connect_error!=EPERM) return fail("host-loopback-indeterminate");
  printf("status=scope-passed scope=%s uid=65534 caps=empty no-new-privileges=true canaries=isolated root=readonly host-loopback=denied\n",argv[1]);
  fflush(stdout);
  for(;;) pause(); /* Only the trusted host controller ends this fixture. */
}
