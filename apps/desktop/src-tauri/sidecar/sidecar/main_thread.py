"""Exécution sur le thread propriétaire des ressources non partageables.

La connexion SQLite du store appartient au thread principal du sidecar. Les
méthodes longues (tour d'agent, appels fournisseur) tournent sur un worker
pour ne plus bloquer la boucle RPC ; chaque appel au store qu'elles font est
renvoyé au thread principal, qui le traite entre deux requêtes.
"""

from __future__ import annotations

import queue
import threading
from collections.abc import Callable
from concurrent.futures import Future
from pathlib import PurePath
from typing import Any, TypeVar

T = TypeVar("T")

_PLAIN_TYPES = (str, bytes, int, float, bool, type(None), PurePath)


class MainThreadClosed(RuntimeError):
    pass


class MainThreadCalls:
    def __init__(self) -> None:
        self._owner = threading.get_ident()
        self._queue: queue.SimpleQueue[tuple[Future[Any], Callable[[], Any]]] = (
            queue.SimpleQueue()
        )
        self._closed = False
        self._lock = threading.Lock()

    def on_owner_thread(self) -> bool:
        return threading.get_ident() == self._owner

    def call(self, function: Callable[..., T], *args: Any, **kwargs: Any) -> T:
        if self.on_owner_thread():
            return function(*args, **kwargs)
        future: Future[T] = Future()
        with self._lock:
            if self._closed:
                raise MainThreadClosed("le sidecar s'arrête")
            self._queue.put((future, lambda: function(*args, **kwargs)))
        return future.result()

    def drain(self) -> int:
        """Exécute les appels en attente ; à appeler depuis le thread propriétaire."""

        handled = 0
        while True:
            try:
                future, job = self._queue.get_nowait()
            except queue.Empty:
                return handled
            handled += 1
            if not future.set_running_or_notify_cancel():
                continue
            try:
                future.set_result(job())
            except BaseException as error:  # noqa: BLE001 - relayée au worker
                future.set_exception(error)

    def close(self) -> None:
        with self._lock:
            self._closed = True
        while True:
            try:
                future, _job = self._queue.get_nowait()
            except queue.Empty:
                return
            if future.set_running_or_notify_cancel():
                future.set_exception(MainThreadClosed("le sidecar s'arrête"))


class OwnerThreadProxy:
    """Relaie chaque appel de méthode de ``target`` au thread propriétaire.

    Les attributs simples sont lus directement ; les objets composés (les
    repositories du store) sont eux-mêmes enveloppés.
    """

    __slots__ = ("_calls", "_target")

    def __init__(self, target: Any, calls: MainThreadCalls) -> None:
        object.__setattr__(self, "_target", target)
        object.__setattr__(self, "_calls", calls)

    def __getattr__(self, name: str) -> Any:
        value = getattr(self._target, name)
        if callable(value):
            calls = self._calls

            def relay(*args: Any, **kwargs: Any) -> Any:
                return calls.call(value, *args, **kwargs)

            return relay
        if isinstance(value, _PLAIN_TYPES):
            return value
        return OwnerThreadProxy(value, self._calls)

    def __setattr__(self, name: str, value: Any) -> None:
        raise AttributeError("objet en lecture seule hors du thread propriétaire")
