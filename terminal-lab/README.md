# Terminal lab: how the Linux on /terminal/ is made

На странице https://veraqis.tech/terminal/ru/ работают два компьютера с настоящим Linux. Здесь лежит всё, чем собран их образ: настройки ядра, сценарии и наши вспомогательные программы.

The page itself lives on the `main` branch: `terminal/` and `assets/machine/`.

| File | What it does |
|---|---|
| `build/configs/` | Configuration of Linux 6.12 and BusyBox 1.36.1 |
| `build/build.sh` | Builds the network programs as static files |
| `build/files/` | Start scripts of the machine and the helper that answers the page |
| `build/vqseed.c`, `build/vqzero.c` | Own random numbers for each machine; clears free memory before the image is kept |
| `build/mkroot.sh` | Packs the file system. For the page: `TOOLS="ip tcpdump nano" ./mkroot.sh` |
| `build/snap.mjs` | Boots the machine, waits until it is ready and keeps it: `node snap.mjs linux.bin` |
| `build/boot.mjs`, `build/pair.mjs` | One machine, or two machines and a cable, in Node |
| `build/term_check.mjs` | Compares our terminal window with xterm.js |
| `build/patches/` | Our change to ppp 2.4.9 (not used on the page yet) |

## Sources

No third-party sources are stored here. Needed in `build/`:

- `linux-6.12/` with `configs/linux-6.12.config`: https://github.com/torvalds/linux/tree/v6.12
- `src/` with the source archives of Ubuntu 24.04: `apt-get source busybox iproute2 libmnl tcpdump libpcap nano ncurses`, and for the programs that are not used yet `nftables libnftnl dnsmasq ppp rp-pppoe ethtool iperf3 dropbear wireguard bird2`
- `zv/`, a Python environment with the package `ziglang`, which is the compiler and brings musl
- `dtc` and `riscv64-linux-gnu-gcc` on the computer

Linux, BusyBox and iproute2 are under GPL-2.0, nano under GPL-3.0, libmnl under LGPL-2.1, tcpdump and libpcap under BSD, ncurses and musl under MIT. They were built without changes to their source code.

## Not used yet

Built, but not tried inside the machine: bridge, tc, ss, nft, dnsmasq, pppd, pppoe, WireGuard, bird, iperf3, ethtool.
