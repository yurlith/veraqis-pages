#!/usr/bin/env python3
"""Checks VERAQIS contract descriptions and file proofs without the website. Python 3.8+, no other packages, no network.

  python3 check.py proof proof.json file              is this exactly the file from the proof?
  python3 check.py contract description.json templates.json [0xADDRESS]
                                                      which address belongs to these terms, and is it the one I was given?

templates.json: https://veraqis.tech/assets/contracts/templates.json
This is a second implementation, written apart from the one on the page, so that the two can check each other.
Whether something is really written in a network can only be seen in that network's explorer."""
import calendar, hashlib, json, re, sys, time

def canonical(value):  # RFC 8785 for text, whole numbers, true/false/null, lists and objects with ASCII keys
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()

def keccak256(data):  # the hash of Ethereum addresses (not the same padding as SHA3-256)
    mask, rate, state = 2**64 - 1, 136, [0] * 25
    rot = lambda x, n: ((x << n) | (x >> (64 - n))) & mask if n else x
    msg = bytearray(data) + b"\x01" + bytes(-(len(data) + 1) % rate); msg[-1] |= 0x80
    for at in range(0, len(msg), rate):
        for i in range(rate // 8): state[i] ^= int.from_bytes(msg[at + 8 * i:at + 8 * i + 8], "little")
        lfsr = 1
        for _ in range(24):
            c = [state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20] for x in range(5)]
            state = [state[i] ^ c[(i + 4) % 5] ^ rot(c[(i + 1) % 5], 1) for i in range(25)]
            x, y, cur = 1, 0, state[1]
            for t in range(24):
                x, y = y, (2 * x + 3 * y) % 5
                cur, state[x + 5 * y] = state[x + 5 * y], rot(cur, (t + 1) * (t + 2) // 2 % 64)
            state = [state[i] ^ (~state[i // 5 * 5 + (i + 1) % 5] & state[i // 5 * 5 + (i + 2) % 5]) for i in range(25)]
            for j in range(7):
                if lfsr & 1: state[0] ^= 1 << ((1 << j) - 1)
                lfsr = (lfsr << 1) ^ (0x171 if lfsr & 0x80 else 0)
    return b"".join(x.to_bytes(8, "little") for x in state[:4])

def checksum(address):  # EIP-55
    a = address.lower().replace("0x", ""); h = keccak256(a.encode()).hex()
    return "0x" + "".join(c.upper() if int(h[i], 16) > 7 else c for i, c in enumerate(a))

def constructor_data(template, terms, fingerprint):  # Solidity ABI encoding
    head, tail, count = b"", b"", len(template["fields"])
    word = lambda n: int(n).to_bytes(32, "big")
    for f in template["fields"]:
        v, kind = terms.get(f["id"]), f["input"]
        if kind == "passport": head += fingerprint
        elif kind == "address": head += word(int(v or "0x0", 16))
        elif kind == "amount":
            whole, _, frac = v.partition("."); head += word(int(whole + frac.ljust(terms[f["scaledBy"]] if "scaledBy" in f else 0, "0")))
        elif kind == "date": head += word(calendar.timegm(time.strptime(v, "%Y-%m-%dT%H:%M:%SZ")))
        elif kind == "text":
            b = v.encode(); head += word(32 * count + len(tail)); tail += word(len(b)) + b + bytes(-len(b) % 32)
        else: head += word(v or 0)
    return head + tail

def address_of(description, templates):
    template = next(t for t in templates["templates"] if t["id"] == description["template"])
    terms = {**description["parties"], **description["conditions"], **description["deadlines"]}
    fingerprint = hashlib.sha256(canonical(description)).digest()
    code = bytes.fromhex(template["bytecode"][2:]) + constructor_data(template, terms, fingerprint)
    factory = bytes.fromhex(templates["factory"]["address"][2:])
    return checksum(keccak256(b"\xff" + factory + fingerprint + keccak256(code))[12:].hex()), fingerprint.hex()

def check_proof(proof, path):
    if proof.get("format") != "veraqis.proof/1" or not re.fullmatch("[0-9a-f]{64}", str(proof.get("sha256"))): raise ValueError("not a proof file")
    h, size = hashlib.sha256(), 0
    with open(path, "rb") as f:
        for part in iter(lambda: f.read(1 << 20), b""): h.update(part); size += len(part)
    return h.hexdigest() == proof["sha256"] and size == proof["size"]

def main(a):
    read = lambda p: json.load(open(p, encoding="utf-8"))
    if len(a) == 3 and a[0] == "proof":
        proof = read(a[1]); ok = check_proof(proof, a[2]); print("MATCH: this is exactly the file from the proof" if ok else "NO MATCH: the file or the proof was changed")
        for x in proof["anchors"]: print("  look up in an explorer:", x["chain"], x["ref"])
        return 0 if ok else 1
    if len(a) in (3, 4) and a[0] == "contract":
        address, fingerprint = address_of(read(a[1]), read(a[2])); print("description fingerprint", fingerprint); print("address on EVM networks ", address)
        if len(a) == 3: return 0
        ok = a[3].lower() == address.lower(); print("MATCH: this address belongs to exactly these terms" if ok else "NO MATCH: do not send money there"); return 0 if ok else 1
    print(__doc__); return 2

if __name__ == "__main__": sys.exit(main(sys.argv[1:]))
