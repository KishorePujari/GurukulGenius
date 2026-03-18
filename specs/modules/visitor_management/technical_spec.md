# Visitor Management Technical Specification

Backend route:

visitor.ts

Services:

visitor registration service  
visitor checkin service  
visitor checkout service  
pickup request service  
pickup approval service  
guardian authorization service  
visitor reporting service

---

# System Rules

visitor records must include institution_id

student pickup must validate guardian authorization

visitor status must transition:

checked_in  
inside  
exited

pickup request must transition:

requested  
teacher_approved  
teacher_rejected  
student_released  
exit_verified

---

# Hardware Integration

QR code scanning

Optional:

RFID gate entry  
face recognition camera  
visitor badge printers