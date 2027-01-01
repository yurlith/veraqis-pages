#!/bin/bash
# reference run: same kernel and file system on QEMU
exec qemu-system-riscv32 -M virt -cpu rv32,c=false,f=false,d=false,zfa=false,sstc=false,zba=false,zbb=false,zbc=false,zbs=false,zawrs=false -m 32M -nographic -kernel linux-6.12/arch/riscv/boot/Image -initrd initrd.cpio -append "console=ttyS0 ${APP:-}" -netdev user,id=n0 -device virtio-net-device,netdev=n0
