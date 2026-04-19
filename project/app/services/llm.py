from __future__ import annotations

import asyncio
import logging
import os
from typing import AsyncGenerator, List, Dict, Any

import httpx
from anthropic import AsyncAnthropic, APIStatusError

from app.config import settings

logger = logging.getLogger(__name__)

os.environ.pop("ANTHROPIC_AUTH_TOKEN", None)

_http_client = httpx.AsyncClient(
    proxy="socks5://127.0.0.1:7897",
    timeout=httpx.Timeout(120.0, connect=30.0),
)

_stainless_omit = {
    "x-stainless-lang": "__omit__",
    "x-stainless-package-version": "__omit__",
    "x-stainless-os": "__omit__",
    "x-stainless-arch": "__omit__",
    "x-stainless-runtime": "__omit__",
    "x-stainless-runtime-version": "__omit__",
    "x-stainless-async": "__omit__",
    "x-stainless-timeout": "__omit__",
    "x-stainless-read-timeout": "__omit__",
    "x-stainless-retry-count": "__omit__",
    "User-Agent": "curl/8.7.1",
}

client = AsyncAnthropic(
    api_key=settings.anthropic_api_key,
    base_url=settings.anthropic_base_url,
    http_client=_http_client,
    default_headers=_stainless_omit,
)

MAX_RETRIES = 3
RETRYABLE_STATUS_CODES = {403, 429, 500, 502, 503, 529}


def _split_system_and_messages(messages: List[Dict[str, Any]]):
    """Anthropic API requires system prompt as a separate parameter."""
    system = ""
    chat_messages = []
    for msg in messages:
        if msg["role"] == "system":
            system = (system + "\n\n" + msg["content"]).strip()
        else:
            chat_messages.append({"role": msg["role"], "content": msg["content"]})

    if not chat_messages or chat_messages[0]["role"] != "user":
        chat_messages.insert(0, {"role": "user", "content": "请开始。"})

    return system, chat_messages


def build_content_with_images(text: str, images: List[Dict[str, str]] | None = None) -> Any:
    """Build Anthropic content block with optional images.

    images: list of {"base64": "...", "media_type": "image/png"}
    """
    if not images:
        return text

    blocks: List[Dict[str, Any]] = []
    for img in images:
        blocks.append({
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": img["media_type"],
                "data": img["base64"],
            }
        })
    blocks.append({"type": "text", "text": text or "请分析这些图片中的内容。"})
    return blocks


class LLMError(Exception):
    """Raised when the LLM API returns a non-retryable error."""
    pass


async def chat_completion(messages: List[Dict], temperature: float = 0.7) -> str:
    system, chat_messages = _split_system_and_messages(messages)
    response = await client.messages.create(
        model=settings.anthropic_model,
        system=system,
        messages=chat_messages,
        temperature=temperature,
        max_tokens=4096,
    )
    return response.content[0].text


async def chat_completion_stream(
    messages: List[Dict], temperature: float = 0.7, max_tokens: int = 8192
) -> AsyncGenerator[str, None]:
    system, chat_messages = _split_system_and_messages(messages)
    last_error = None

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            async with client.messages.stream(
                model=settings.anthropic_model,
                system=system,
                messages=chat_messages,
                temperature=temperature,
                max_tokens=max_tokens,
            ) as stream:
                async for text in stream.text_stream:
                    yield text
                return
        except APIStatusError as e:
            last_error = e
            if e.status_code in RETRYABLE_STATUS_CODES and attempt < MAX_RETRIES:
                wait = 2 ** attempt
                logger.warning(
                    "LLM API error [%s] on attempt %d/%d, retrying in %ds: %s",
                    e.status_code, attempt, MAX_RETRIES, wait, e.message,
                )
                await asyncio.sleep(wait)
                continue

            error_map = {
                401: "API 认证失败，请检查 API Key 是否正确",
                403: "请求被代理拒绝，已重试仍失败。可能是代理临时限流或 Key 权限不足",
                429: "请求过于频繁，已重试仍失败，请稍后再试",
                500: "API 服务端错误，已重试仍失败",
                502: "API 代理网关错误，已重试仍失败",
                529: "API 服务过载，已重试仍失败",
            }
            msg = error_map.get(e.status_code, f"API 错误 ({e.status_code}): {e.message}")
            logger.error("LLM API error [%s] after %d attempts: %s", e.status_code, attempt, e.message)
            raise LLMError(msg) from e
        except Exception as e:
            logger.error("LLM unexpected error [%s]: %s", type(e).__name__, e, exc_info=True)
            raise LLMError(f"LLM 调用异常: {str(e)}") from e

    if last_error:
        raise LLMError(f"API 请求在 {MAX_RETRIES} 次重试后仍然失败") from last_error
