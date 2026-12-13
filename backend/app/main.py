from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import settings
from .documents import extract_upload
from .interview_graph import registry, start_interview, submit_answer


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AnswerPayload(BaseModel):
    answer: str = Field(min_length=1, max_length=12_000)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.chroma_path.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(title="AI Interview Assistant API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "engine": "langgraph-rag"}


@app.post("/api/interviews")
async def create_interview(
    resume: UploadFile = File(...),
    job_description: str = Form(""),
    job_description_file: UploadFile | None = File(None),
    question_count: int = Form(5),
) -> dict:
    if not settings.openai_api_key:
        raise HTTPException(503, "The server is missing OPENAI_API_KEY. Configure it in .env and restart.")
    if not 3 <= question_count <= settings.max_questions:
        raise HTTPException(422, f"question_count must be between 3 and {settings.max_questions}.")

    resume_text = await extract_upload(resume, "Resume")
    jd_file_text = await extract_upload(job_description_file, "Job description") if job_description_file else ""
    combined_job_description = "\n\n".join(part for part in [job_description.strip(), jd_file_text] if part)
    if not resume_text:
        raise HTTPException(422, "The resume did not contain readable text.")
    if not combined_job_description:
        raise HTTPException(422, "Add a job description or upload a job-description document.")

    try:
        return start_interview(resume_text, combined_job_description, question_count)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except Exception as error:
        logger.exception("Could not start interview")
        raise HTTPException(502, "The interview engine could not start. Check the model configuration and try again.") from error


@app.post("/api/interviews/{session_id}/answers")
def answer_interview(session_id: str, payload: AnswerPayload) -> dict:
    try:
        return submit_answer(session_id, payload.answer.strip())
    except KeyError as error:
        raise HTTPException(404, str(error)) from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except Exception as error:
        logger.exception("Could not evaluate answer")
        raise HTTPException(502, "The interview engine could not evaluate this answer. Please try again.") from error


@app.delete("/api/interviews/{session_id}", status_code=204)
def delete_interview(session_id: str) -> None:
    registry.remove(session_id)
