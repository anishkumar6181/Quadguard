# QuadGuard API

Base URL: `http://localhost:5000/api`

All endpoints except `GET /health` and `POST /auth/login` require `Authorization: Bearer <JWT>`.

The Node API proxies the live AWS Insights API at
`https://djhq8qkl1j.execute-api.ap-southeast-2.amazonaws.com/insights`.
Set `AWS_API_BASE_URL` to that URL (or its base host) in the backend deployment
environment to override the built-in endpoint.

Roles:
- `admin`: read-only access to operational records; can manage users.
- `projectmanager`: can create/update operational records and settings.

## Routes
| Method | Path | Purpose |
|---|---|---|
| GET | /health | Health check |
| POST | /auth/login | Login |
| GET | /auth/me | Current user |
| POST | /auth/change-password | Change own password |
| GET | /dashboard | Dashboard summary |
| GET, POST | /sites | List/create sites |
| GET, PATCH | /sites/:id | Get/update site |
| GET, POST | /viewpoints?siteId= | List/create viewpoints |
| PATCH, DELETE | /viewpoints/:id | Update/archive viewpoint |
| GET, POST | /progress?siteId= | List/create progress records |
| GET, PATCH | /materials?siteId= | List/update material record |
| GET, POST | /alerts?siteId= | List/create alerts |
| PATCH | /alerts/:id | Update alert status |
| GET, POST | /reports?siteId= | List/create report records |
| GET | /reports/:id/pdf | Download generated PDF |
| GET, POST | /users | Admin list/create users |
| PATCH, DELETE | /users/:id | Admin update/deactivate users |
| GET, PATCH | /settings | Read/update settings |
| POST | /storage/presign | Create S3 presigned upload URL |

See README for DynamoDB table setup and S3 CORS notes.
