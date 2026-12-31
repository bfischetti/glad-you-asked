export const bytesToUtf8 = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
