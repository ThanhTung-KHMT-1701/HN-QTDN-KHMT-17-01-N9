# config_helper.py
import os
import logging

logging.basicConfig(level=logging.INFO)
_logger = logging.getLogger(__name__)

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_PROJECT_ROOT = os.path.dirname(_BASE_DIR)
# Ưu tiên .env trong smart_biz_services, sau đó tới .env ở thư mục gốc project
_ENV_CANDIDATES = [
    os.path.join(_BASE_DIR, ".env"),
    os.path.join(_PROJECT_ROOT, ".env"),
]


def load_dotenv(env_path: str) -> bool:
    """Đọc file .env và nạp vào os.environ (không ghi đè biến môi trường đã tồn tại)."""
    if not os.path.exists(env_path):
        return False
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#"):
                    continue
                if line.startswith("export "):
                    line = line[len("export "):].strip()
                if "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip()
                if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                    value = value[1:-1]
                if key and key not in os.environ:
                    os.environ[key] = value
        _logger.info(f"✅ Đã nạp cấu hình từ .env: {env_path}")
        return True
    except Exception as e:
        _logger.error(f"❌ Không thể đọc file .env {env_path}: {str(e)}")
        return False


def load_env() -> None:
    """Nạp các file .env có sẵn theo thứ tự ưu tiên."""
    if not any(load_dotenv(p) for p in _ENV_CANDIDATES):
        _logger.warning(f"⚠️ Không tìm thấy file .env trong: {_ENV_CANDIDATES}")


def _get_bool(key: str, default: bool = False) -> bool:
    value = os.getenv(key)
    if value is None:
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


def _get_int(key: str, default: int) -> int:
    value = os.getenv(key)
    if value is None:
        return default
    try:
        return int(value.strip())
    except (TypeError, ValueError):
        _logger.warning(f"⚠️ Giá trị không phải số cho {key}: {value!r}, dùng mặc định {default}")
        return default


def _resolve_path(path: str) -> str:
    """Hỗ trợ đường dẫn tuyệt đối hoặc tương đối (tương đối theo thư mục smart_biz_services)."""
    if os.path.isabs(path):
        return path
    return os.path.join(_BASE_DIR, path)


class ConfigHelper:
    """Đọc cấu hình từ file .env - Tập trung tất cả config"""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._load_config()
        return cls._instance

    def _load_config(self):
        """Nạp biến môi trường từ file .env"""
        load_env()

    # ============ GEMINI ============
    @property
    def gemini_api_key(self):
        return os.getenv("GEMINI_API_KEY", "")

    @property
    def gemini_model(self):
        return os.getenv("GEMINI_MODEL", "gemini-1.5-flash")

    @property
    def gemini_api_base_url(self):
        return os.getenv("GEMINI_API_BASE_URL", "https://generativelanguage.googleapis.com/v1beta").rstrip("/")

    # ============ TELEGRAM ============
    @property
    def telegram_bot_token(self):
        return os.getenv("TELEGRAM_BOT_TOKEN", "")

    @property
    def telegram_default_chat_id(self):
        return os.getenv("TELEGRAM_DEFAULT_CHAT_ID", "")

    # ============ EMAIL ============
    @property
    def email_smtp_server(self):
        return os.getenv("EMAIL_SMTP_SERVER", "smtp.gmail.com")

    @property
    def email_smtp_port(self):
        return _get_int("EMAIL_SMTP_PORT", 465)

    @property
    def email_sender(self):
        return os.getenv("EMAIL_SENDER", "")

    @property
    def email_app_password(self):
        return os.getenv("EMAIL_APP_PASSWORD", "")

    @property
    def email_default_recipient(self):
        return os.getenv("EMAIL_DEFAULT_RECIPIENT", "")

    # ============ GOOGLE ============
    @property
    def google_token_file(self):
        token_file = os.getenv("GOOGLE_TOKEN_FILE", "token.json")
        return _resolve_path(token_file)

    @property
    def google_credentials_file(self):
        creds_file = os.getenv("GOOGLE_CREDENTIALS_FILE", "credentials.json")
        return _resolve_path(creds_file)

    @property
    def google_default_calendar_id(self):
        return os.getenv("GOOGLE_DEFAULT_CALENDAR_ID", "primary")

    # ============ DEFAULTS ============
    @property
    def default_employee_name(self):
        return os.getenv("DEFAULT_EMPLOYEE_NAME", "Nhân viên")

    @property
    def default_employee_email(self):
        return os.getenv("DEFAULT_EMPLOYEE_EMAIL", "")

    @property
    def default_employee_chat_id(self):
        return os.getenv("DEFAULT_EMPLOYEE_CHAT_ID", "")

    @property
    def default_meeting_duration(self):
        return _get_int("DEFAULT_MEETING_DURATION_MINUTES", 30)

    # ============ UTILITY ============
    def reload(self):
        self._load_config()


# Singleton instance
config = ConfigHelper()
