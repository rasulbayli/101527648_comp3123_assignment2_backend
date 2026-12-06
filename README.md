# COMP3123 Assignment II · Backend API

A secure employee management REST API carried forward from Assignment 1 and extended for Assignment II. It adds owner-scoped department/position search, validated profile-picture uploads, and a restricted CORS origin. MongoDB is used only by the backend.

## Setup

Use Node.js 20 or newer. Run `npm install`, copy `.env.example` to `.env`, set `MONGODB_URI`, `JWT_SECRET` (32+ characters), and the frontend `CORS_ORIGIN`, then run `npm start`. The database is named `comp3123_assignment1` to match the course employee schema and Compose database. Use `npm run dev` during development.

## Environment variables

`PORT` (default 3000), `MONGODB_URI`, `JWT_SECRET` (32+ characters), `JWT_EXPIRES_IN` (default `1h`), `NODE_ENV`, and `CORS_ORIGIN` (default `http://localhost:5173`). Never commit `.env` or production credentials.

## API endpoints

| Method | Path | Auth | Success |
|---|---|---|---|
| GET | `/health` | No | 200 |
| POST | `/api/v1/user/signup` | No | 201 |
| POST | `/api/v1/user/login` | No | 200 |
| GET | `/api/v1/emp/employees` | Bearer JWT | 200 |
| POST | `/api/v1/emp/employees` | Bearer JWT | 201 |
| GET | `/api/v1/emp/employees/{eid}` | Bearer JWT | 200 |
| GET | `/api/v1/emp/employees/search?department=&position=` | Bearer JWT | 200 |
| PUT | `/api/v1/emp/employees/{eid}` | Bearer JWT | 200 |
| DELETE | `/api/v1/emp/employees?eid={eid}` | Bearer JWT | 204 |

Signup accepts `username`, `email`, and `password` (minimum 8 characters). Login accepts either `username` or `email` plus `password`. Employee create/update accepts `first_name`, `last_name`, `email`, `position`, `salary`, `date_of_joining` (ISO date), and `department`. Optional profile photos use the `profile_picture` multipart field and accept JPEG, PNG, or WebP up to 2 MB. Files receive random names, live under `/uploads`, and are removed on employee deletion/replacement. The owner ID always comes from the verified JWT.

Send `Authorization: Bearer <token>` for employee routes. Successful login returns a JWT. Employee database queries include both the employee ID and authenticated user's ID, so another user's record returns 404 and cannot be read, updated, or deleted.

## Security and errors

Passwords are hashed with bcryptjs (12 rounds) and never returned. JWTs are signed with `JWT_SECRET` and expire. Helmet sets security headers; only the configured frontend origin is allowed by CORS. express-validator checks fields, formats, salary, dates, and IDs. Search text is escaped before regex matching and every search includes the authenticated user filter. General traffic is limited to 300 requests per 15 minutes per IP; signup and login have a shared limit of 10 per 15 minutes. Exceeding a limit returns 429. Typical statuses: 400 validation, 401 authentication, 404 route/employee (including unowned records), 409 duplicate account, 429 rate limit, and 500 unexpected errors.

## Logging and health

Request logs and application events go to `logs/app.log`, including timestamp, method/path/status and authentication, validation, authorization, startup, and error events. Passwords and full tokens are excluded. `GET /health` reports service state, MongoDB connection state, and timestamp.

## Postman evidence

The collection covers endpoint success and common validation/authentication errors, including two-user ownership checks. Run it against a database you control, then capture actual Postman responses and MongoDB screenshots for submission. The collection creates sample users and stores tokens and employee IDs as variables.

## Vercel deployment

`api/index.js` and `vercel.json` configure Express for Vercel. Add `MONGODB_URI`, `JWT_SECRET`, and optionally `JWT_EXPIRES_IN` to Vercel project environment variables, deploy, and check `/health`. Configure MongoDB Atlas access for the deployment.

## Project structure

`src/config` database setup; `src/models` User and Employee; `src/routes` and `src/controllers` endpoints; `src/middleware` auth, validation, and errors; `src/validators` request rules; `src/utils` logging; `postman/` the importable collection.


