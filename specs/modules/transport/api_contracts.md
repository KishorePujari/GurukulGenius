# Transport API Contracts

Base:
`/v1/transport`

## Vehicles

### GET /vehicles
List vehicles.

### POST /vehicles/upsert
Create or update vehicle.

### GET /vehicles/{id}
Get vehicle details.

### PATCH /vehicles/{id}/status
Activate/deactivate vehicle.

---

## Routes / Stops

### GET /routes
List routes.

### POST /routes/upsert
Create or update route.

### GET /routes/{id}/stops
List route stops.

### POST /routes/{id}/stops/upsert
Create or update stop.

### POST /routes/{id}/stops/reorder
Reorder stops.

---

## Assignments

### GET /assignments
List driver/vehicle assignments.

### POST /assignments/upsert
Create or update assignment.

---

## Student Transport Mapping

### GET /student-mappings
List student transport mappings.

### POST /student-mappings/upsert
Create or update student mapping.

### POST /student-mappings/bulk-upsert
Bulk map students.

---

## Trips

### GET /trips
List trips.

### POST /trips/upsert
Create scheduled trip or update trip metadata.

### POST /trips/{id}/start
Start trip.

### POST /trips/{id}/end
End trip.

### POST /trips/{id}/delay
Mark delay / reason.

---

## Boarding / Deboarding

### GET /trips/{id}/students
List trip students.

### POST /trips/{id}/boarding-events
Capture boarding/deboarding event.

### GET /trips/{id}/boarding-events
List boarding/deboarding events.

---

## Live Map

### GET /fleet-map
Return active vehicle map data for authorized scope.

### GET /vehicles/{id}/live-status
Return detailed live status for a vehicle.

---

## Compliance

### GET /compliance/vehicles
List vehicle compliance records.

### POST /compliance/vehicles/upsert
Create or update vehicle compliance record.

### GET /compliance/drivers
List driver compliance records.

### POST /compliance/drivers/upsert
Create or update driver compliance record.

### GET /compliance/dashboard
Return expiry/overdue compliance summary.

---

## Alerts / Incidents

### GET /alerts
List transport alerts.

### POST /alerts/send
Send manual transport alert.

### POST /incidents/sos
Raise transport SOS.

### GET /incidents
List incidents.

### POST /incidents/{id}/acknowledge
Acknowledge incident.

### POST /incidents/{id}/close
Close incident.

---

## Parent View

### GET /parent-summary
Return child transport summary.

### GET /parent-live-status
Return current child-related live status where enabled.