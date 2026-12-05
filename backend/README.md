# CPCoach backend

See the [project README](../README.md) for installation, a database-free guest preview, disposable PostgreSQL setup and test commands.

## Routes

- `GET /api/demo` returns sample history and a recommendation with a starting target of 1500.
- `POST /api/demo/feedback` accepts `{"result":"pass"}` or `{"result":"fail"}` and returns a simulated result and next recommendation.
- `POST /auth/register` and `POST /auth/login` issue a JWT for the email/password flow.
- `GET /api/me`, `POST /api/handle`, `GET /api/roadmap`, `POST /api/recommend` and `POST /api/feedback` require a bearer token.

`JWT_SECRET` is required to start the API. `PORT` defaults to `5001` and `FRONTEND_URL` defaults to `http://localhost:5173`. `DATABASE_URL` is used for signed-in persistence and `GROQ_API_KEY` is optional for signed-in recommendation rationale.
