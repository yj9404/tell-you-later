"""앱인토스 파트너 API(mTLS): 익명 키 교환, 기능성 메시지 발송.

문서: https://developers-apps-in-toss.toss.im/push/develop.html
- 성공 판정은 HTTP 상태가 아니라 resultType == "SUCCESS"다(업무 오류도 HTTP 200).
- 단건 발송(send-message)은 밤(21~08시)에도 나간다. 사용자 식별키별 분당 10회.
"""

import logging
import ssl
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings

log = logging.getLogger(__name__)

EXCHANGE_PATH = "/api-partner/v1/apps-in-toss/users/anon-key/exchange"
SEND_PATH = "/api-partner/v1/apps-in-toss/messenger/send-message"
TIMEOUT = 10.0


class ExchangeError(Exception):
    """status는 클라이언트에 돌려줄 HTTP 상태."""

    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


@dataclass(frozen=True)
class SendResult:
    ok: bool
    # 다시 시도해 볼 만한 실패(네트워크·한도·서버 오류)인지
    retry: bool
    code: str = ""


def _pem_file(value: str, suffix: str) -> str:
    """경로면 그대로, PEM 본문이면 0600 임시 파일로 써서 경로를 준다(Railway 변수에는 파일을 둘 수 없다)."""
    if not value.lstrip().startswith("-----BEGIN"):
        return value
    with tempfile.NamedTemporaryFile("w", suffix=suffix, delete=False, encoding="ascii") as f:
        f.write(value.replace("\\n", "\n"))
        return f.name


def mtls_context(settings: Settings) -> ssl.SSLContext | None:
    cert = settings.toss_mtls_cert.get_secret_value().strip()
    key = settings.toss_mtls_key.get_secret_value().strip()
    if not cert or not key:
        return None
    ctx = ssl.create_default_context()
    cert_path, key_path = _pem_file(cert, ".crt"), _pem_file(key, ".key")
    try:
        ctx.load_cert_chain(cert_path, key_path)
    finally:
        for path, raw in ((cert_path, cert), (key_path, key)):
            if path != raw:
                Path(path).unlink(missing_ok=True)
    return ctx


def _json(resp: httpx.Response) -> dict[str, Any]:
    try:
        body = resp.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


def _error(body: dict[str, Any]) -> tuple[str, str]:
    error = body.get("error") if isinstance(body.get("error"), dict) else {}
    return str(error.get("errorCode", "")), str(error.get("reason", ""))


class TossClient:
    def __init__(self, http: httpx.AsyncClient):
        self._http = http

    async def exchange(self, code: str) -> str:
        """일회용 코드(User.createAnonymousKeyAuthCode)를 익명 사용자 키로 바꾼다."""
        try:
            resp = await self._http.post(EXCHANGE_PATH, json={"code": code})
        except httpx.HTTPError as exc:
            log.warning("exchange network error: %s", type(exc).__name__)
            raise ExchangeError(502, "exchange unavailable") from exc
        body = _json(resp)
        success = body.get("success")
        if (
            resp.status_code == 200
            and body.get("resultType") == "SUCCESS"
            and isinstance(success, dict)
            and isinstance(success.get("anonKey"), str)
            and success["anonKey"]
        ):
            return success["anonKey"]
        code_, reason = _error(body)
        log.warning(
            "exchange failed: http %d, errorCode %s, reason %s",
            resp.status_code,
            code_ or "-",
            reason or "-",
        )
        if code_ == "4011" or resp.status_code == 400:
            raise ExchangeError(401, "invalid or expired authCode")
        if code_ == "4095":
            raise ExchangeError(429, "rate limited")
        raise ExchangeError(502, "exchange failed")

    async def send(self, anon_key: str, template: str, context: dict[str, str]) -> SendResult:
        try:
            resp = await self._http.post(
                SEND_PATH,
                headers={"x-anon-key": anon_key},
                json={"templateSetCode": template, "context": context},
            )
        except httpx.HTTPError as exc:
            log.warning("send network error: %s", type(exc).__name__)
            return SendResult(False, True, "network")
        body = _json(resp)
        if resp.status_code == 200 and body.get("resultType") == "SUCCESS":
            return SendResult(True, False)
        code_, reason = _error(body)
        log.warning(
            "send failed: http %d, errorCode %s, reason %s",
            resp.status_code,
            code_ or "-",
            reason or "-",
        )
        retry = code_ == "4095" or resp.status_code >= 500 or resp.status_code == 429
        return SendResult(False, retry, code_ or str(resp.status_code))


def make_client(settings: Settings) -> tuple[TossClient, httpx.AsyncClient] | None:
    ctx = mtls_context(settings)
    if ctx is None:
        return None
    http = httpx.AsyncClient(base_url=settings.toss_api_base, verify=ctx, timeout=TIMEOUT)
    return TossClient(http), http
