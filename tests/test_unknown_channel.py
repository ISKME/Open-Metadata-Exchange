"""A channel that INN does not have gives 404 on the channel routes."""

import re
from http import HTTPStatus

import nntp
import pytest
from fastapi.testclient import TestClient

from server import ome_node, utils
from server.main import NEWSGROUP_NAME, NEWSGROUP_NAME_MAX_LENGTH, app

UNKNOWN = "ome.does-not-exist"
LONGEST = "ome." + "a" * (NEWSGROUP_NAME_MAX_LENGTH - len("ome."))
CHANNEL_ROUTES = {
    "/api/channel/{name}": "/api/channel/{}",
    "/api/imls/v2/collections/{channel}/{_id}": "/api/imls/v2/collections/{}/0",
    "/api/imls/v2/collections/{channel}/{_id}/resources": (
        "/api/imls/v2/collections/{}/0/resources"
    ),
    "/api/imls/v2/resources/": "/api/imls/v2/resources/?tenant={}",
}
client = TestClient(app)


def test_a_missing_group_on_inn_raises_channel_not_found() -> None:
    with pytest.raises(ome_node.ChannelNotFoundError) as caught:
        ome_node.channel_summary(UNKNOWN)
    assert caught.value.code == ome_node.NO_SUCH_GROUP
    # The save route and the resource page catch this one: they keep their 404
    assert isinstance(caught.value, nntp.NNTPTemporaryError)


def test_a_group_on_inn_gives_its_summary() -> None:
    assert ome_node.channel_summary("local.test").name == "local.test"


@pytest.mark.parametrize("url", CHANNEL_ROUTES.values())
@pytest.mark.parametrize("name", [UNKNOWN, LONGEST])
def test_an_unknown_channel_gives_404(url: str, name: str) -> None:
    response = client.get(url.format(name))
    assert response.status_code == HTTPStatus.NOT_FOUND
    assert response.json() == {"detail": f"Channel {name} not found"}


@pytest.mark.parametrize("url", CHANNEL_ROUTES.values())
@pytest.mark.parametrize(
    "name", ["ome..dspace", ".ome", "ome dspace", "ome.*", f"{LONGEST}a"]
)
def test_a_bad_name_gives_422(url: str, name: str) -> None:
    response = client.get(url.format(name))
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_every_channel_of_a_plugin_is_a_good_name() -> None:
    for slug, _description, _plugin in utils.get_channels():
        assert re.fullmatch(NEWSGROUP_NAME, slug), slug


@pytest.mark.parametrize("path", CHANNEL_ROUTES)
def test_the_404_is_in_the_openapi_docs_with_an_example(path: str) -> None:
    responses = client.get("/openapi.json").json()["paths"][path]["get"]["responses"]
    assert {"200", "404", "422"} <= set(responses)
    example = responses["404"]["content"]["application/json"]["example"]
    assert example == {"detail": f"Channel {UNKNOWN} not found"}
