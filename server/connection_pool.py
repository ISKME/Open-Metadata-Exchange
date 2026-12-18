import os
from typing import Any

from nntp import NNTPClient, NNTPError
from pond import Pond, PooledObject, PooledObjectFactory


class ClientFactory(PooledObjectFactory):
    def createInstance(self) -> PooledObject:  # noqa: N802
        # Environment variable NNTP_SERVER is defined in docker-compose.yml file.
        # Not "localhost": on Windows that tries IPv6 first and every new
        # connection to INN in Docker then takes 2 s (#451).
        inn_server_name = os.getenv("NNTP_SERVER", "127.0.0.1")
        inn_username = os.getenv("NNTP_USER", "")
        inn_password = os.getenv("NNTP_PASSWD", "")
        port = 119
        nntp_client = NNTPClient(
            inn_server_name,
            port=port,
            username=inn_username,
            password=inn_password,
        )
        if inn_username:
            # Log in now: INN only asks for it when a command needs it (POST),
            # and an anonymous LIST just returns no groups.
            nntp_client.login()
        return PooledObject(nntp_client)

    def destroy(self, pooled_object: PooledObject) -> None:
        """Close the connection, so INN does not keep it open (#451).

        pond destroys a connection it does not keep: one returned to a full pool,
        or one borrowed for longer than `borrowed_timeout`.
        """
        nntp_client: NNTPClient = pooled_object.keeped_object
        try:
            nntp_client.quit()
        except (NNTPError, OSError):
            nntp_client.close()  # out of sync or gone: just close the socket

    def reset(self, pooled_object: PooledObject, **_kwargs: Any) -> PooledObject:  # noqa: ANN401
        # do whatever we need to do for resetting a connection.
        # e.g. commit or abort a transaction, in the case of an RDBMS.
        return pooled_object

    def validate(self, pooled_object: PooledObject) -> bool:
        # test the connection and validate it's working
        con = pooled_object.keeped_object
        try:
            # TODO(@aa-iskme): is there a way to check the con.socket.fd
            # to see if the connection is closed? This is good for now
            # but would be nice if we didn't have to issue a command to
            # the NNTP server to check if the connection is still
            # active.
            _dd = con.date()
        except NNTPError:
            # Connections isn't usable anymore.
            return False
        return True


pond = Pond(
    borrowed_timeout=2,
    time_between_eviction_runs=-1,
    thread_daemon=True,
    eviction_weight=0.8,
)

factory = ClientFactory(pooled_maxsize=10, least_one=True)
pond.register(factory)


class ClientContextManager:
    def __enter__(self) -> NNTPClient:
        self.pooled = pond.borrow(factory)
        return self.pooled.use()

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:  # noqa: ANN001
        if exc_type:
            # Exception occurred. Check to see if it's a connection
            # related exception. Then delete the connection.
            pass
        pond.recycle(self.pooled, factory)
