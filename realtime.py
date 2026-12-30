"""Lightweight thread-safe Server-Sent Events (SSE) hub for real-time updates."""
import json
import queue
import threading
import time
from typing import Dict, List


class RealtimeHub:
    """Broadcasts data-change events to connected browsers without DB polling storms."""

    def __init__(self, max_queue_size: int = 32) -> None:
        self._lock = threading.Lock()
        self._subscribers: List[queue.Queue] = []
        self._max_queue_size = max_queue_size
        self._version = 0

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=self._max_queue_size)
        with self._lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def publish(self, topic: str, payload: Dict = None) -> None:
        with self._lock:
            self._version += 1
            event = {
                "topic": topic,
                "version": self._version,
                "ts": int(time.time()),
                "data": payload or {},
            }
            dead = []
            for q in self._subscribers:
                try:
                    q.put_nowait(event)
                except queue.Full:
                    # Drop oldest event or mark slow subscriber dead to protect memory
                    try:
                        q.get_nowait()
                        q.put_nowait(event)
                    except Exception:
                        dead.append(q)
            for q in dead:
                if q in self._subscribers:
                    self._subscribers.remove(q)

    @property
    def subscriber_count(self) -> int:
        with self._lock:
            return len(self._subscribers)

    @property
    def version(self) -> int:
        with self._lock:
            return self._version

    @staticmethod
    def format_sse(event: Dict) -> str:
        return f"event: update\ndata: {json.dumps(event)}\n\n"


hub = RealtimeHub()
