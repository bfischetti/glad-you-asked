# Snapshot format v1: a readable header, then a plain or encrypted payload

A Snapshot has to be readable years later, on the other platform, by a newer app, and restore must know whether to ask for the Recovery phrase before it can decrypt anything (ADR-0002). So both backup modes share one small binary file with a header that is never encrypted. Once files exist, changing any of this makes them unreadable, which is why it is recorded here.

## File layout

| Offset | Size | Content |
| --- | --- | --- |
| 0 | 7 | Magic: ASCII `GYASNAP` |
| 7 | 1 | Format version: `1` |
| 8 | 4 | Header length `N`, unsigned, big-endian |
| 12 | N | Header: UTF-8 JSON |
| 12 + N | rest | Body: the payload, or its ciphertext followed by the 16-byte Poly1305 tag |

Header fields:

- Always: `mode` (`"plain"` or `"encrypted"`), `createdAt` (ISO-8601 UTC), `schemaVersion` (integer, the notebook schema of the payload), `appVersion`.
- Only when encrypted: `cipher` (`"xchacha20poly1305"`) and `nonce` (24 random bytes, base64, new for every Snapshot).

Readers ignore header fields they don't know, so fields can be added without a new format version. Anything else that changes the layout needs a new version, which older apps refuse as `UnsupportedVersion`.

## Encryption

- **Key:** HKDF-SHA256 over the 16 entropy bytes behind the 12-word Recovery phrase (not the words, and not the BIP39 seed), with salt `glad-you-asked` and info `snapshot-key-v1` (both UTF-8), 32 bytes out. The input already has 128 random bits, so a slow KDF would add nothing. A different use of the phrase must use a different info string.
- **Cipher:** XChaCha20-Poly1305. Its 24-byte nonce is long enough to pick at random for every Snapshot under the same key.
- **Associated data:** the N header bytes exactly as they are in the file, so a changed header fails to decrypt. Readers must use the bytes from the file and never re-serialise the JSON.

## Consequences

- Anyone holding an encrypted Snapshot can see when it was made, and the schema and app versions, but nothing from the notebook.
- A wrong Recovery phrase and a damaged file can't be told apart; both are `WrongPhraseOrCorrupt`.
- A Not encrypted Snapshot has no integrity check: a changed payload is only noticed if it no longer parses. A checksum could be added later as an optional header field.
- Fixed test vectors for the key and the encrypted file are committed. If one has to change, the format has changed.
