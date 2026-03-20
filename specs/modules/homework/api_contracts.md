# Homework API Contracts

Base:
`/v1/homework`

## Homework
- GET /homework
- POST /homework
- GET /homework/{id}
- PUT /homework/{id}
- DELETE /homework/{id}

---

## Submission
- POST /homework/{id}/submit
- GET /homework/{id}/submissions

---

## Evaluation
- POST /submission/{id}/evaluate
- GET /submission/{id}

---

## Calendar
- GET /homework/calendar

---

## Analytics
- GET /homework/analytics