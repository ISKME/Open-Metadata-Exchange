from collections import OrderedDict
from threading import Lock

from server.schemas import Post

type PostKey = tuple[str, int, str]


class PostCache:
    """Parsed posts by channel, article number and Message-ID, the least recently used
    go first.

    INN never changes an article once it has a number, but a number can point to
    another article after a removed group is created again. The Message-ID is part of
    the key, so such a number is a miss. A cancelled article stays in the cache, so
    callers ask INN which numbers exist, with their Message-ID, before they read.
    """

    def __init__(self, max_size: int) -> None:
        if max_size < 1:
            msg = f"A post cache needs room for one post, not {max_size}"
            raise ValueError(msg)
        self._max_size = max_size
        self._posts: OrderedDict[PostKey, Post] = OrderedDict()
        # FastAPI runs the NNTP routes in its thread pool, so requests share the cache
        self._lock = Lock()

    def get(self, channel: str, number: int, message_id: str) -> Post | None:
        key = (channel, number, message_id)
        with self._lock:
            post = self._posts.get(key)
            if post is not None:
                self._posts.move_to_end(key)
            return post

    def put(self, channel: str, number: int, message_id: str, post: Post) -> None:
        key = (channel, number, message_id)
        with self._lock:
            self._posts[key] = post
            self._posts.move_to_end(key)
            while len(self._posts) > self._max_size:
                self._posts.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._posts.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._posts)
