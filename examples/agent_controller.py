"""Minimal polling skeleton. Supply your own async Qwen/Ollama decision function."""
import asyncio
import os
import httpx

BASE_URL = os.environ["GAME_URL"].rstrip("/")
ROOM_CODE = os.environ["ROOM_CODE"].upper()
AGENT_KEY = os.getenv("AGENT_API_KEY")
HEADERS = {"X-Agent-Key": AGENT_KEY} if AGENT_KEY else {}

async def decide(player_id: str, observation: dict) -> dict:
    # Replace with a separate persistent Qwen context for each player_id.
    raise NotImplementedError

async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=20) as client:
        while True:
            ready = await client.get(f"/api/v1/rooms/{ROOM_CODE}/agents/ready", headers=HEADERS)
            ready.raise_for_status()
            for seat in ready.json()["ready"]:
                obs = await client.get(seat["observe_url"], headers=HEADERS)
                obs.raise_for_status()
                action = await decide(seat["player_id"], obs.json())
                result = await client.post(seat["action_url"], json=action, headers=HEADERS)
                if result.status_code not in (200, 409): result.raise_for_status()
            await asyncio.sleep(1.5)

if __name__ == "__main__":
    asyncio.run(main())
