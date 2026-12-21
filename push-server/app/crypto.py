"""anonKey 보관. 발송할 때 원문이 필요해서 해시만 둘 수 없으므로 AES-GCM으로 암호화해 둔다."""

import base64
import hashlib
import hmac
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class DataKey:
    def __init__(self, raw_b64: str):
        key = base64.b64decode(raw_b64)
        if len(key) != 32:
            raise ValueError("DATA_KEY must be 32 bytes (base64)")
        # 같은 키를 두 용도에 그대로 쓰지 않도록 갈라 쓴다.
        self._enc = hmac.new(key, b"enc", hashlib.sha256).digest()
        self._mac = hmac.new(key, b"user", hashlib.sha256).digest()

    def user_hash(self, anon_key: str) -> str:
        return hmac.new(self._mac, anon_key.encode(), hashlib.sha256).hexdigest()

    def seal(self, anon_key: str) -> str:
        nonce = os.urandom(12)
        ct = AESGCM(self._enc).encrypt(nonce, anon_key.encode(), b"anon-key")
        return base64.urlsafe_b64encode(nonce + ct).decode()

    def open(self, sealed: str) -> str:
        raw = base64.urlsafe_b64decode(sealed)
        return AESGCM(self._enc).decrypt(raw[:12], raw[12:], b"anon-key").decode()
