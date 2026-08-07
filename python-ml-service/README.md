# Python ML Service

AI/ML microservice for the ERP system. Handles model training and inference for various AI features including demand forecasting, credit scoring, fraud detection, and more.

## Features

- **Model Management**: Load, cache, and manage ML models
- **Training API**: Train models with custom data and hyperparameters
- **Inference API**: Single and batch predictions
- **Health Checks**: Readiness, liveness, and metrics endpoints
- **Caching**: Redis-based caching for improved performance
- **Monitoring**: Built-in metrics and logging

## Tech Stack

- **Framework**: FastAPI
- **ML Libraries**: scikit-learn, TensorFlow, Prophet
- **NLP**: Transformers, IndicNLP
- **Database**: PostgreSQL (via SQLAlchemy)
- **Caching**: Redis
- **Containerization**: Docker

## Getting Started

### Prerequisites

- Python 3.11+
- Docker and Docker Compose (for containerized deployment)
- PostgreSQL (if running locally)
- Redis (if running locally)

### Installation

1. Clone the repository and navigate to the service directory:
```bash
cd python-ml-service
```

2. Create a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Copy environment file:
```bash
cp .env.example .env
```

5. Update `.env` with your configuration

### Running Locally

```bash
# Development mode with auto-reload
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Production mode
uvicorn main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Running with Docker

```bash
# Build and start services
docker-compose up -d

# View logs
docker-compose logs -f ml-service

# Stop services
docker-compose down
```

## API Documentation

Once the service is running, access the interactive API documentation:

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## API Endpoints

### Health Checks

- `GET /health` - Basic health check
- `GET /health/ready` - Readiness check
- `GET /health/live` - Liveness check
- `GET /health/metrics` - Service metrics

### Model Management

- `GET /api/v1/models` - List all loaded models
- `GET /api/v1/models/{model_name}` - Get model info
- `POST /api/v1/models/{model_name}/load` - Load a model
- `DELETE /api/v1/models/{model_name}` - Unload a model

### Training

- `POST /api/v1/training` - Start model training
- `GET /api/v1/training/{job_id}` - Get training status
- `GET /api/v1/training` - List all training jobs
- `DELETE /api/v1/training/{job_id}` - Cancel training job

### Inference

- `POST /api/v1/inference/predict` - Single prediction
- `POST /api/v1/inference/predict/batch` - Batch predictions
- `GET /api/v1/inference/models/{model_name}/warmup` - Warmup model

## Project Structure

```
python-ml-service/
├── app/
│   ├── api/              # API endpoints
│   │   ├── health.py     # Health check endpoints
│   │   ├── models.py     # Model management endpoints
│   │   ├── training.py   # Training endpoints
│   │   └── inference.py  # Inference endpoints
│   ├── core/             # Core functionality
│   │   ├── logging_config.py
│   │   └── model_manager.py
│   └── config.py         # Configuration
├── models/               # Trained models storage
├── data/                 # Training data storage
├── logs/                 # Application logs
├── main.py              # Application entry point
├── requirements.txt     # Python dependencies
├── Dockerfile          # Docker configuration
├── docker-compose.yml  # Docker Compose configuration
└── README.md           # This file
```

## Development

### Adding New Model Types

1. Create a new training function in `app/api/training.py`
2. Create a new inference function in `app/api/inference.py`
3. Update model manager if needed

### Testing

```bash
# Run tests
pytest

# Run with coverage
pytest --cov=app --cov-report=html
```

## Deployment

### Production Considerations

1. **Environment Variables**: Set proper values in production
2. **Security**: Change `SECRET_KEY` and use HTTPS
3. **Scaling**: Use multiple workers and load balancing
4. **Monitoring**: Set up proper logging and metrics collection
5. **Model Storage**: Use cloud storage (S3, GCS) for models
6. **Database**: Use managed PostgreSQL service
7. **Caching**: Use managed Redis service

### Docker Production Build

```bash
docker build -t ml-service:latest .
docker run -p 8000:8000 --env-file .env ml-service:latest
```

## Monitoring

The service exposes metrics at `/health/metrics` including:

- CPU usage
- Memory usage
- Disk usage
- Number of loaded models
- Model cache statistics

## Troubleshooting

### Common Issues

1. **Model not found**: Ensure model files are in the correct path
2. **Out of memory**: Reduce `MODEL_CACHE_SIZE` or increase container memory
3. **Slow predictions**: Enable model warmup or increase workers
4. **Connection errors**: Check database and Redis connectivity

### Logs

View logs:
```bash
# Docker
docker-compose logs -f ml-service

# Local
tail -f logs/ml-service.log
```

## Contributing

1. Follow PEP 8 style guide
2. Add tests for new features
3. Update documentation
4. Create pull request

## License

Proprietary - All rights reserved
