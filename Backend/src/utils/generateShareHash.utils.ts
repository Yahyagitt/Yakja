import crypto from 'crypto'//built-in node.js module

function generateShareId() {
    return crypto.randomBytes(16).toString('hex')
}

export default generateShareId

/*
A byte contains 8 bits.
So randomBytes(16) generates 16 bytes = 128 bits.

.toString("hex") converts those bytes into hexadecimal.

One byte = two hexadecimal characters.

Therefore:
16 bytes × 2 = 32 hex characters

Example:
crypto.randomBytes(16).toString("hex")
might return:
"a91f3c72e84d10ab8f42c19e73d5a601"
*/