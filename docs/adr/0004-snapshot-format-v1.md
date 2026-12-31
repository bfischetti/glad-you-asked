# Snapshot format: a readable header, then a plain or encrypted payload

**Now version 2** (owner, 2026-12-31): encrypted Snapshots use AES-256-GCM from the phone's operating system. Version 1 used XChaCha20-Poly1305 from `@noble/ciphers`. See "Why version 2".

A Snapshot has to be readable years later, on the other platform, by a newer app, and restore must know whether to ask for the Recovery phrase before it can decrypt anything (ADR-0002). So both backup modes share one small binary file with a header that is never encrypted. Once files exist, changing any of this makes them unreadable, which is why it is recorded here.

## File layout

| Offset | Size | Content |
| --- | --- | --- |
| 0 | 7 | Magic: ASCII `GYASNAP` |
| 7 | 1 | Format version: `2` |
| 8 | 4 | Header length `N`, unsigned, big-endian |
| 12 | N | Header: UTF-8 JSON |
| 12 + N | rest | Body: the payload, or its ciphertext followed by the 16-byte GCM tag |

Header fields:

- Always: `mode` (`"plain"` or `"encrypted"`), `createdAt` (ISO-8601 UTC), `schemaVersion` (integer, the notebook schema of the payload), `appVersion`.
- Only when Not encrypted: `sha256`, the SHA-256 of the payload in lowercase hex. Required.
- Only when encrypted: `cipher` (`"aes-256-gcm"`), `salt` (32 random bytes) and `nonce` (12 random bytes). Both are written in standard base64, with padding, and new for every Snapshot.

Readers ignore header fields they don't know, so fields can be added without a new format version. Anything else that changes the layout needs a new version, which older apps refuse as `UnsupportedVersion`.

## Encryption

- **Phrase key:** HKDF-SHA256 over the 16 entropy bytes behind the 12-word Recovery phrase (not the words, and not the BIP39 seed), with salt `glad-you-asked` and info `snapshot-key-v1` (both UTF-8), 32 bytes out. The input already has 128 random bits, so a slow KDF would add nothing. A different use of the phrase must use a different info string. Same as in version 1, so the Recovery phrase stored on the phone still works.
- **File key:** HKDF-SHA256 over the phrase key, with the header's `salt` and info `snapshot-file-key-v2` (UTF-8), 32 bytes out. The salt here, and the nonce below, are the decoded bytes, never their base64 text. Every Snapshot gets its own key, because GCM's 12-byte nonce is too short to pick at random again and again under one key.
- **Cipher:** AES-256-GCM through `expo-crypto`, which calls CryptoKit on iOS and the system's `Cipher` on Android. The app brings no cipher of its own.
- **Associated data:** the N header bytes exactly as they are in the file, so a changed header fails to decrypt. Readers must use the bytes from the file and never re-serialise the JSON.

## Integrity of Not encrypted Snapshots

Restore replaces the whole notebook, so a damaged file must be refused before anything is touched. The reader recomputes the SHA-256 of the body and rejects a mismatch, or a missing checksum, as `Corrupt`. It guards against accidental damage only: anyone who can edit the file can also recompute the checksum. It doesn't cover the other header fields.

Encrypted Snapshots carry no checksum. The GCM tag already covers header and payload, and a hash of the payload in the readable header would let someone test guesses about the notebook.

## Why version 2

- Apple asks whether an app's encryption is a recognised standard. AES-GCM is one (NIST SP 800-38D); XChaCha20-Poly1305 was published but only ever an IETF draft.
- Using the operating system's cipher may also mean less export paperwork. HKDF still comes from `@noble/hashes`, so that isn't certain (#172).
- ChaCha20-Poly1305 (RFC 8439) was the other candidate. It is a standard too, but `expo-crypto` doesn't offer it, so the app would have to bring it along.
- It is cheap now: testers only have throwaway data. **Until the public release, a format change doesn't have to keep old encrypted Snapshots readable.** After it, every released version must stay readable.

Version 1 files: Not encrypted ones still restore, as their layout is the same. Encrypted ones are refused: **format version 1 with `mode` `"encrypted"` is `OldEncryptedVersion`**, decided from the header, before asking for the Recovery phrase. It has its own code because `UnsupportedVersion` tells people a newer app made the file, and `WrongPhraseOrCorrupt` blames the phrase.

## Consequences

- Anyone holding an encrypted Snapshot can see when it was made, and the schema and app versions, but nothing from the notebook.
- For an encrypted Snapshot, a wrong Recovery phrase and a damaged file can't be told apart; both are `WrongPhraseOrCorrupt`. So is a header too damaged to tell the mode.
- Fixed test vectors for the key and the encrypted file are committed. If one has to change, the format has changed.
