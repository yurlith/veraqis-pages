// gives this machine its own random numbers after it was woken from the shared image
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <fcntl.h>
#include <sys/ioctl.h>
#include <linux/random.h>
int main(int c, char **v) { struct { int bits, size; unsigned char b[64]; } e = { 512, 64, {0} }; if (c < 2) return 1; for (size_t i = 0; i < 64 && v[1][i * 2] && v[1][i * 2 + 1]; i++) { char h[3] = { v[1][i * 2], v[1][i * 2 + 1], 0 }; e.b[i] = (unsigned char)strtoul(h, 0, 16); } int f = open("/dev/urandom", O_RDWR); if (f < 0 || ioctl(f, RNDADDENTROPY, &e) || ioctl(f, RNDRESEEDCRNG)) { perror("vqseed"); return 1; } return 0; }
