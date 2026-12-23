# Backup encryption is optional, chosen when backups are turned on

The spec assumed every backup is encrypted with a key derived from a 12-word phrase. We made backups opt-in (off by default) and let the owner choose, when turning them on, between Encrypted (recommended, 12-word phrase) and Not encrypted (with an explicit warning that anyone with access to their iCloud/Google account can read the notes). A lost phrase makes encrypted backups useless; for a two-person personal app, some owners will rationally prefer recoverability over secrecy from their own cloud provider.

## Consequences

- The snapshot format carries a versioned header recording whether the payload is encrypted, so restore can detect the mode, and mixed-mode snapshot histories are valid.
- "Data leaves the phone only encrypted" is no longer a guarantee of the product, only of the default.
