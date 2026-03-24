import json
import asyncio
from channels.generic.websocket import AsyncWebsocketConsumer


class OccupancyConsumer(AsyncWebsocketConsumer):
    """
    Async WebSocket consumer for real-time occupancy updates.
    Tracks connected consumers and the ASGI event loop so the
    detector thread can push data across threads safely.
    """
    # Class-level registry of connected consumers + the ASGI event loop
    _connected = set()
    _event_loop = None

    async def connect(self):
        await self.accept()
        OccupancyConsumer._connected.add(self)
        # Capture the ASGI event loop (this runs on the correct loop)
        OccupancyConsumer._event_loop = asyncio.get_event_loop()
        print(f"🔗 WebSocket connected ({len(OccupancyConsumer._connected)} clients)")

    async def disconnect(self, close_code):
        OccupancyConsumer._connected.discard(self)
        print(f"🔌 WebSocket disconnected ({len(OccupancyConsumer._connected)} clients)")

    async def receive(self, text_data=None, bytes_data=None):
        # Client sends pings to keep alive — ignore them
        pass

    @classmethod
    async def _do_broadcast(cls, message: str):
        """Async method that sends to all connected consumers."""
        dead = []
        for consumer in list(cls._connected):
            try:
                await consumer.send(text_data=message)
            except Exception:
                dead.append(consumer)
        for d in dead:
            cls._connected.discard(d)

    @classmethod
    def broadcast_sync(cls, data: dict):
        """
        Called from the detector thread (non-async) to push data to
        all connected WebSocket clients via the ASGI event loop.
        """
        if not cls._connected or cls._event_loop is None:
            return

        message = json.dumps(data)
        try:
            future = asyncio.run_coroutine_threadsafe(
                cls._do_broadcast(message),
                cls._event_loop
            )
            # Wait briefly for it to complete (don't block detector too long)
            future.result(timeout=2.0)
        except Exception as e:
            print(f"❌ WS broadcast error: {e}")
