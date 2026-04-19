from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.routers import interview, resume, project, upload, profile

app = FastAPI(title="AI 求职助手", version="1.0.0")

app.include_router(interview.router)
app.include_router(resume.router)
app.include_router(project.router)
app.include_router(upload.router)
app.include_router(profile.router)

app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
async def root():
    return FileResponse("static/index.html")


@app.get("/health")
async def health():
    return {"status": "ok"}
