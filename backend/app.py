from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

_GATEWAY_FILE = Path(__file__).resolve().parent / "api-gateway" / "app.py"
_SPEC = spec_from_file_location("api_gateway_app", _GATEWAY_FILE)
if _SPEC is None or _SPEC.loader is None:
    raise RuntimeError(f"No se pudo cargar api-gateway desde {_GATEWAY_FILE}")

_MODULE = module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MODULE)

app = _MODULE.app
