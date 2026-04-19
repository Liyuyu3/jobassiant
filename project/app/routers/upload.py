import asyncio

from fastapi import APIRouter, UploadFile, File, HTTPException

from app.services.file_parser import parse_file, image_to_base64

router = APIRouter(prefix="/api/upload", tags=["upload"])

ALLOWED_DOC_TYPES = {
    "application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain", "text/markdown",
}

ALLOWED_IMAGE_TYPES = {
    "image/png", "image/jpeg", "image/gif", "image/webp",
}

MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB


@router.post("/file")
async def upload_file(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_DOC_TYPES:
        raise HTTPException(400, f"不支持的文件类型: {file.content_type}。请上传 PDF、DOCX 或 TXT 文件。")

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(400, "文件大小不能超过 20MB")

    try:
        text = parse_file(content, file.filename)
    except ValueError as e:
        raise HTTPException(400, str(e))

    return {"filename": file.filename, "text": text}


@router.post("/image")
async def upload_image(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, f"不支持的图片格式: {file.content_type}。请上传 PNG、JPEG、GIF 或 WebP 图片。")

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(400, "图片大小不能超过 20MB")

    b64, media_type = image_to_base64(content, file.content_type)
    return {"base64": b64, "media_type": media_type, "filename": file.filename}


ALLOWED_AUDIO_TYPES = {
    "audio/webm", "audio/wav", "audio/mp4", "audio/mpeg",
    "audio/ogg", "audio/x-m4a", "audio/mp3",
    "video/webm",  # Chrome MediaRecorder sometimes reports this
}


@router.post("/audio")
async def upload_audio(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(400, f"不支持的音频格式: {file.content_type}")

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(400, "音频文件不能超过 20MB")

    if len(content) < 1000:
        return {"text": ""}

    from app.services.transcribe import transcribe_audio
    text = await asyncio.get_event_loop().run_in_executor(
        None, transcribe_audio, content, file.filename or "audio.webm"
    )
    return {"text": text}
