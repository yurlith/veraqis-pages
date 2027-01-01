# Terminal lab (paused, not part of the site yet)

Заготовка настоящего терминала: Linux 6.12 загружается на виртуальном процессоре, который написан на обычном JavaScript. Работа приостановлена 31 декабря 2026 года. На сайте этого кода пока нет.

## What is here

| Folder | Content |
|---|---|
| `engine/cpu.js` | RISC-V processor (rv32ima, supervisor mode, Sv32 paging) in plain JavaScript, no WebAssembly, no generated code |
| `engine/machine.js` | The computer round it: memory, two serial lines, interrupt controller, four virtio network cards, firmware calls |
| `build/boot.mjs` | Boots the kernel in Node: `node boot.mjs [seconds] [text to type]` |
| `build/build.sh` | Builds the network programs as static files |
| `build/mkroot.sh` | Packs the file system of the machine |
| `build/configs/` | Kernel and BusyBox configuration |
| `build/patches/` | Our change to ppp 2.4.9: the PPPoE plugin is linked in |

## State

- Boots to a shell in Node in 0.6 to 0.8 seconds (measured on a server, not on a phone).
- All four network cards are found by the kernel.
- The network programs (ip, bridge, tc, ss, nft, tcpdump, dnsmasq, pppd, pppoe, WireGuard, bird, iperf3, ethtool, nano) compile. They have not been tried inside the machine yet.

## Still to do

1. Worker, so that the page stays responsive.
2. Terminal window with a key row for phones.
3. Saved image of a booted machine, to start at once.
4. A cable or a switch between two machines.
5. Speed and memory on a real phone.

## To build it again

No binaries and no third-party sources are stored here. Needed in `build/`:

- `linux-6.12/` from kernel.org with `configs/linux-6.12.config`;
- `src/` with the source archives of Ubuntu 24.04 (`apt-get source busybox iproute2 nftables libnftnl libmnl tcpdump libpcap dnsmasq ppp rp-pppoe ethtool iperf3 dropbear wireguard nano ncurses bird2`);
- `zv/`, a Python environment with the `ziglang` package (the compiler);
- `dtc` and `riscv64-linux-gnu-gcc` on the computer.

The network exists only inside the page. Linux and the programs keep their own licences (mostly GPL); before a built image is published, its sources must be offered with it.
