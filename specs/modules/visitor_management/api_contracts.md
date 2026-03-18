# Visitor APIs

Base path:

/v1/visitor

---

# Visitor Registration

POST /checkin

Register visitor entry.

---

POST /checkout

Register visitor exit.

---

GET /active

List visitors currently inside campus.

---

GET /history

List visitor logs.

---

# Pickup APIs

POST /pickup/request

Create pickup request.

---

POST /pickup/approve

Teacher approves pickup.

---

POST /pickup/reject

Teacher rejects pickup.

---

POST /pickup/exit-verify

Security verifies student exit.

---

GET /pickup/requests

List pickup requests.

---

# Guardians

GET /guardians/{studentId}

List authorized guardians.

---

POST /guardians/upsert

Add or update guardian.