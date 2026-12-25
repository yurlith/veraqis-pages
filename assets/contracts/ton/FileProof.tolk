// SPDX-License-Identifier: MIT
// File proof for TON: a public list of file fingerprints with the time of the block.
// Entries can only be added. Nobody can change or delete one. There is no owner.
// Template file-proof@1 by VERAQIS, https://veraqis.tech/contracts/builder/
//
// How to stamp a file: send 0.05 Gram (the coin of TON) to the contract with the fingerprint (64 hex characters, SHA-256) as the comment.
// About 0.02 Gram of it stays in the contract and pays the network's storage rent, the unused rest comes back.
tolk 1.5

const RENT_PER_STAMP = grams("0.02")
const MIN_VALUE = grams("0.04")

const ERROR_NOT_A_FINGERPRINT = 101
const ERROR_ALREADY_STAMPED = 102
const ERROR_TOO_LITTLE_MONEY = 103

struct First {
    author: address
    time: uint64
}

struct Storage {
    passport: uint256                  // SHA-256 of the description file this contract was made from
    total: uint64
    first: map<uint256, First>         // who stamped a file first, and when
    times: map<uint256, uint64>        // when an author stamped a file; the key is hash(file, author)
}

fun Storage.load() {
    return Storage.fromCell(contract.getData())
}

fun Storage.save(self) {
    contract.setData(self.toCell())
}

fun keyOf(file: uint256, author: address): uint256 {
    return beginCell().storeUint(file, 256).storeAddress(author).endCell().hash()
}

/// Reads exactly 64 hex characters, small or capital.
fun readFingerprint(mutate text: slice): uint256 {
    var file: int = 0;
    repeat (64) {
        assert (text.remainingBitsCount() >= 8) throw ERROR_NOT_A_FINGERPRINT;
        val c = text.loadUint(8);
        var digit: int = -1;
        if (c >= 48 && c <= 57) { digit = c - 48; }
        if (c >= 97 && c <= 102) { digit = c - 87; }
        if (c >= 65 && c <= 70) { digit = c - 55; }
        assert (digit >= 0) throw ERROR_NOT_A_FINGERPRINT;
        file = file * 16 + digit;
    }
    assert (text.isEmpty() && file != 0) throw ERROR_NOT_A_FINGERPRINT;
    return file;
}

fun onInternalMessage(in: InMessage) {
    var body = in.body;
    assert (body.remainingBitsCount() >= 32 && body.loadUint(32) == 0) throw ERROR_NOT_A_FINGERPRINT;
    val file = readFingerprint(mutate body);
    assert (in.valueCoins >= MIN_VALUE) throw ERROR_TOO_LITTLE_MONEY;

    var storage = Storage.load();
    val now = blockchain.now();
    assert (storage.times.addIfNotExists(keyOf(file, in.senderAddress), now)) throw ERROR_ALREADY_STAMPED;
    storage.first.addIfNotExists(file, { author: in.senderAddress, time: now });
    storage.total += 1;
    storage.save();

    reserveGramsOnBalance(contract.getOriginalBalance() - in.valueCoins + RENT_PER_STAMP, RESERVE_MODE_EXACT_AMOUNT);
    val change = createMessage({
        bounce: false,
        value: 0,
        dest: in.senderAddress,
    });
    change.send(SEND_MODE_CARRY_ALL_BALANCE | SEND_MODE_IGNORE_ERRORS);
}

fun onBouncedMessage(_in: InMessageBounced) {
}

get fun passport(): uint256 {
    return Storage.load().passport
}

get fun total(): int {
    return Storage.load().total
}

/// Time when this author stamped this file, 0 = never.
get fun timeOf(file: uint256, author: address): int {
    val r = Storage.load().times.get(keyOf(file, author));
    return r.isFound ? r.loadValue() : 0
}

/// Who stamped this file first, and when. No author and 0 = nobody.
get fun firstStamp(file: uint256): (address?, int) {
    val r = Storage.load().first.get(file);
    if (!r.isFound) { return (null, 0) }
    val f = r.loadValue();
    return (f.author, f.time)
}
