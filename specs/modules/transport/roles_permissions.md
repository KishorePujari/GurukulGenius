# Transport Module Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view transport configuration and health across institutions
- support onboarding and diagnostics
- review route and compliance setup where authorized

Cannot:
- operate institution transport workflows unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view transport dashboards
- review safety and compliance trends
- review fleet health and transport financial summaries

### SUPER_ADMIN
Can:
- manage vehicles
- manage routes and stops
- assign drivers and attendants
- manage transport students and route mappings
- review compliance and document expiries
- view holistic fleet map
- trigger/manual-send transport alerts where allowed
- review trip history and reports

### CAMPUS_ADMIN
Can:
- manage campus routes and stops
- manage campus vehicles and assignments
- review live map for campus/institution scope where allowed
- manage compliance records
- review boarding/deboarding and trip execution
- manage transport alerts and parent notifications where allowed

### PRINCIPAL / VICE_PRINCIPAL
Can:
- view transport dashboards
- view route status and student transport visibility
- review safety/compliance summaries
- view trip and attendance linkage reports

---

## Operational Roles

### DRIVER
Can:
- view assigned vehicle and route
- start/end trip
- view student list for trip
- mark/confirm boarding and deboarding where workflow allows
- trigger SOS/panic
- view compliance summary for assigned vehicle/docs where allowed

### ATTENDANT
Can:
- view assigned route/trip
- mark boarding/deboarding
- verify student pickup/drop visibility
- trigger urgent alert where allowed

### SECURITY / FRONT DESK
Can:
- view transport alerts
- view selected live fleet and pickup-related information
- support emergency workflows

---

## Parent / Student Roles

### PARENT
Can:
- view authorized child transport assignment
- view bus/trip status
- receive boarding/deboarding alerts
- receive delay/route alerts
- view child-related route information only

### STUDENT
Can:
- view own transport assignment if enabled
- view bus status / ETA where allowed

---

# Suggested Permission Codes

transport.view
transport.vehicle.manage
transport.route.manage
transport.stop.manage
transport.assignment.manage
transport.trip.manage
transport.boarding.manage
transport.map.view
transport.compliance.view
transport.compliance.manage
transport.alert.manage
transport.sos.send
transport.report.view
transport.report.export
transport.parent.view