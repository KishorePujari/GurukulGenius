# Transport Module Workflows

Prepare Passengers on an active trip. Offline boarding, absence and alighting
are provisional until accepted for the same trip. Alerts are delayed and
labelled. Never use a cached roster as proof of live location or pickup rights.

## 1. Vehicle Setup Workflow
1. Authorized user creates vehicle.
2. Vehicle details and campus are recorded.
3. Compliance documents may be added.
4. Vehicle becomes available for assignment.

---

## 2. Route and Stop Setup Workflow
1. User creates route.
2. Adds ordered stops.
3. Defines pickup/drop timings.
4. Saves route.
5. Route becomes available for student and vehicle mapping.

---

## 3. Driver / Vehicle Assignment Workflow
1. User opens assignment screen.
2. Selects vehicle, driver, optional attendant, and route.
3. Saves assignment.
4. Assignment becomes active for trip monitoring and live map.

---

## 4. Student Transport Mapping Workflow
1. User selects student.
2. Assigns route and stops.
3. Defines one-way/two-way usage.
4. Saves mapping.
5. Parent-facing transport view becomes active.

---

## 5. Trip Execution Workflow
1. Driver/attendant opens assigned trip.
2. Starts trip.
3. Boarding/deboarding events are recorded.
4. Delay/incidents can be marked.
5. Trip is ended.
6. Trip history is preserved.

---

## 6. Boarding / Deboarding Alert Workflow
1. Boarding/deboarding event is captured.
2. Alert eligibility is evaluated.
3. Notification queue entries are created.
4. Parent receives event update via configured channels.

---

## 7. Compliance Expiry Workflow
1. Compliance records are stored with expiry dates.
2. System evaluates expiry windows daily.
3. Alert generated for expiring DL / pollution / fitness / insurance / permit.
4. Institution admins and assigned staff receive alerts.
5. Overdue documents appear in compliance queue and dashboard.

---

## 8. Fleet Monitoring Workflow
1. Admin opens live fleet map.
2. All active vehicles load with current position/status.
3. Admin clicks a vehicle to inspect route, driver, onboard count, last update, and compliance.
4. Delayed or flagged vehicles are highlighted.

---

## 9. SOS / Panic Workflow
1. Driver/attendant triggers SOS.
2. Incident record is created.
3. Urgent notifications are sent to configured recipients.
4. Status progresses through acknowledgement and closure.
5. Audit trail preserved.
