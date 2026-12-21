from functools import cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

APP_NAME = "tell-you-later"

# SDK 3.1.0+는 apps/private-apps, 3.0.x는 web/private-web. 넷 다 허용한다.
DEFAULT_CORS_ORIGINS = ",".join(
    f"https://{APP_NAME}.{sub}.tossmini.com"
    for sub in ("apps", "private-apps", "web", "private-web")
)
LOCAL_DEV_ORIGIN = "http://localhost:5173"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: SecretStr = SecretStr("")
    env: str = "prod"
    cors_origins: str = DEFAULT_CORS_ORIGINS
    # base64 32바이트. anonKey 암호화(AES-GCM)와 user_hash(HMAC)에 쓴다. 바꾸면 등록된 알림을 보낼 수 없다.
    data_key: SecretStr = SecretStr("")
    # 앱인토스 파트너 API mTLS 인증서·개인 키. 파일 경로 또는 PEM 본문. 비우면 등록은 503, 발송은 멈춘다.
    toss_mtls_cert: SecretStr = SecretStr("")
    toss_mtls_key: SecretStr = SecretStr("")
    toss_api_base: str = "https://apps-in-toss-api.toss.im"
    # 콘솔 스마트발송의 기능성 메시지 발송 코드(tell-you-later-…). 비우면 발송하지 않는다.
    push_template_code: str = ""
    # 발송 루프 간격(초)
    worker_interval: float = 20.0
    railway_git_commit_sha: str = ""

    @property
    def is_dev(self) -> bool:
        return self.env.strip().lower() == "dev"

    @property
    def commit(self) -> str:
        return self.railway_git_commit_sha.strip()[:7] or "local"

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [
            o.strip() for o in (self.cors_origins or DEFAULT_CORS_ORIGINS).split(",") if o.strip()
        ]
        if self.is_dev and LOCAL_DEV_ORIGIN not in origins:
            origins.append(LOCAL_DEV_ORIGIN)
        return origins


@cache
def get_settings() -> Settings:
    return Settings()
