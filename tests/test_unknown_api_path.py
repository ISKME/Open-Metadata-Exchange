from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from server.main import app

client = TestClient(app)


@pytest.mark.parametrize(
    "path",
    [
        "/api/imls/v2/does-not-exist/",
        "/api/imls/v2/resources/index.json",
        "/api/imls/v2/explore-oer-exchange/index.json",
    ],
)
def test_an_api_path_without_a_route_gives_404(path: str) -> None:
    assert client.get(path).status_code == HTTPStatus.NOT_FOUND
