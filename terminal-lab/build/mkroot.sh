#!/bin/bash
# the file system of the small machine: a cpio archive
cd /home/claude/vm; R=root; rm -rf $R; mkdir -p $R/{bin,sbin,etc,proc,sys,dev,run,tmp,root,home/user,var/log,var/lib/misc,usr/bin,usr/sbin,srv/www}
cp src/busybox-1.36.1/busybox $R/bin/busybox; riscv64-linux-gnu-strip $R/bin/busybox
for l in $(make -C src/busybox-1.36.1 -s busybox.links >/dev/null 2>&1; cat src/busybox-1.36.1/busybox.links); do [ -e $R$l ] || ln -s /bin/busybox $R$l; done
for t in ${TOOLS:-ip bridge tc ss nft tcpdump dnsmasq pppd pppoe pppoe-server ethtool iperf3 wg nano bird birdcl dropbearmulti} vqseed vqzero; do [ -f out/$t ] && { rm -f $R/{bin,sbin,usr/bin,usr/sbin}/$t; cp out/$t $R/usr/sbin/$t; }; done
[ -f $R/usr/sbin/dropbearmulti ] && for n in dropbear dbclient ssh dropbearkey; do ln -sf dropbearmulti $R/usr/sbin/$n; done; rm -rf $R/var/run; ln -s /run $R/var/run; mkdir -p $R/etc/ppp $R/etc/dropbear $R/var/lock $R/usr/share/udhcpc $R/root/.ssh; chmod 700 $R/root/.ssh; rm -f $R/usr/bin/pscan
[ -d files ] && cp -r files/. $R/; ln -sf /sbin/init $R/init
(cd $R && find . | LC_ALL=C sort | cpio -o -H newc -R 0:0 --quiet) > initrd.cpio; ls -la initrd.cpio
