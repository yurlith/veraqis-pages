# Terminal lab: how the Linux on /terminal/ and in the course «Интернет своими руками» is made

На странице https://veraqis.tech/terminal/ru/ и в курсе https://veraqis.tech/academy/ru/net-hands/ работают компьютеры с настоящим Linux. Здесь лежит всё, чем собраны их образы: настройки ядра, сценарии, заплатки и наши вспомогательные программы.

The pages themselves live on the `main` branch: `terminal/`, `academy/net-hands/` and `assets/machine/`. There are two images: `linux.bin` (small, for /terminal/) and `net.bin` (all network programs, for the course).

| File | What it does |
|---|---|
| `build/configs/` | Configuration of Linux 6.12 and BusyBox 1.36.1 |
| `build/build.sh` | Builds the network programs as static files |
| `build/files/` | Start scripts of the machine and the helper that answers the page |
| `build/vqseed.c`, `build/vqzero.c` | Own random numbers for each machine; clears free memory before the image is kept |
| `build/mkroot.sh` | Packs the file system. For /terminal/: `TOOLS="ip tcpdump nano" ./mkroot.sh`, for the course: `./mkroot.sh` |
| `build/snap.mjs` | Boots the machine, waits until it is ready and keeps it: `node snap.mjs linux.bin` or `net.bin` |
| `build/boot.mjs`, `build/pair.mjs` | One machine, or two machines and a cable, in Node |
| `build/term_check.mjs` | Compares our terminal window with xterm.js |
| `build/patches/` | Our changes: ppp 2.4.9 (PPPoE built in), BusyBox 1.36.1 (`ping` shows errors reported on the way, such as “Time to live exceeded”) |
| `build/net_check.mjs`, `build/net_try.mjs` | Play the steps of a lesson on real machines in Node; try commands on a network |

## Sources

No third-party sources are stored here. Needed in `build/`:

- `linux-6.12/` with `configs/linux-6.12.config`: https://github.com/torvalds/linux/tree/v6.12
- `src/` with the source archives of Ubuntu 24.04: `apt-get source busybox iproute2 libmnl tcpdump libpcap nano ncurses nftables libnftnl dnsmasq ppp rp-pppoe ethtool iperf3 dropbear wireguard bird2`
- `zv/`, a Python environment with the package `ziglang`, which is the compiler and brings musl
- `dtc` and `riscv64-linux-gnu-gcc` on the computer

Linux, BusyBox, iproute2, nftables, dnsmasq, ppp, rp-pppoe, ethtool, wireguard-tools and bird are under GPL-2.0 (some of them “or later”), nano under GPL-3.0, libmnl under LGPL-2.1, libnftnl under GPL-2.0, tcpdump, libpcap and iperf3 under BSD licences, dropbear, ncurses and musl under MIT. Apart from the patches above they were built without changes to their source code. BusyBox is built with `-DBB_GLOBAL_CONST=` (see `configs/`), because clang otherwise drops writes to its “constant” globals.
