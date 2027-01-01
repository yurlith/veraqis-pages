// fills the free memory with zeroes and leaves, so that the saved image of the machine stays small
#include <stdlib.h>
#include <string.h>
#include <sys/sysinfo.h>
#include <sys/mman.h>
int main(void) { struct sysinfo i; sysinfo(&i); long n = (long)i.freeram * i.mem_unit - (1400 << 10); if (n <= 0) return 0; char *p = mmap(0, n, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); if (p == MAP_FAILED) return 1; for (long k = 0; k < n; k += 4096) ((volatile char *)p)[k] = 0; return 0; }
