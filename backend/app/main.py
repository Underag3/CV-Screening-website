from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import settings


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "Backend API untuk AI-Powered CV Screening Automation "
            "(3-Tier Evaluation: Admin Knockout, Weighted Rubric Scoring, Gemini AI Qualitative Insights)."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router)

    @app.get("/")
    async def root():
        return {
            "message": "CV Screening Automation API is running",
            "docs_url": "/docs",
            "health_url": "/api/v1/health",
        }

    return app


app = create_app()
