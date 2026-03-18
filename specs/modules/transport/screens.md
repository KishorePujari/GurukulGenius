# Transport Module Screens

## Screen 1: transport_dashboard.html

Purpose:
Institution/campus transport overview.

Widgets:
- active vehicles
- trips in progress
- students boarded
- students pending
- compliance expiries upcoming
- expired compliance items
- delayed trips
- SOS/open incidents
- route coverage summary

Actions:
- open fleet map
- open compliance queue
- open trip monitor
- open reports

---

## Screen 2: vehicles_list.html

Purpose:
Manage vehicles.

Columns:
- vehicle number
- vehicle type
- capacity
- assigned driver
- campus
- active status
- compliance status
- next expiry alert

Actions:
- create vehicle
- edit vehicle
- assign route/driver
- open compliance record
- activate/deactivate

---

## Screen 3: vehicle_create_edit.html

Purpose:
Create or update vehicle record.

Fields:
- vehicle number
- vehicle type
- registration number
- capacity
- campus
- GPS device reference
- CCTV enabled
- panic button enabled
- active status

Optional:
- fuel type
- manufacturer/model
- purchase date
- notes

---

## Screen 4: driver_assignment.html

Purpose:
Assign driver and optional attendant to vehicle/route.

Fields:
- vehicle
- driver
- attendant
- route
- effective from
- effective to
- active status

Functions:
- create assignment
- end assignment
- reassign

---

## Screen 5: routes_list.html

Purpose:
Manage routes.

Columns:
- route code
- route name
- campus
- stop count
- assigned vehicles
- status

Actions:
- create route
- edit route
- open stop manager
- activate/deactivate

---

## Screen 6: route_create_edit.html

Purpose:
Create/update route details.

Fields:
- route code
- route name
- campus
- route type
- one-way / two-way
- notes
- active status

---

## Screen 7: route_stops.html

Purpose:
Manage stop sequence.

Fields:
- stop name
- stop order
- pickup time
- drop time
- geofence coordinates if used
- status

Functions:
- add stop
- reorder stops
- edit timings
- activate/deactivate stop

---

## Screen 8: transport_student_mapping.html

Purpose:
Map students to transport.

Fields:
- student
- route
- pickup stop
- drop stop
- one-way/two-way
- effective date
- active status

Functions:
- create mapping
- edit mapping
- deactivate mapping
- bulk map students

---

## Screen 9: live_fleet_map.html

Purpose:
Holistic institution admin view of all active vehicles on a map.

Access:
- super admin
- campus admin
- principal/founder as view-only where allowed

Functions:
- show all active vehicles
- current route path
- current stop/ETA
- trip status
- delayed vehicle marker
- compliance warning marker
- click vehicle for details panel

Details panel:
- vehicle number
- driver
- route
- onboard count
- last updated time
- compliance summary
- alert status

---

## Screen 10: trip_monitor.html

Purpose:
Trip execution monitoring.

Functions:
- upcoming trips
- active trips
- completed trips
- start trip
- end trip
- mark route progress
- delayed trip reason
- incident flag

---

## Screen 11: boarding_deboarding.html

Purpose:
Manage boarding/deboarding events.

Functions:
- scan / RFID / manual mark
- board student
- deboard student
- mark absent from trip
- parent alert status visibility
- route-wise student list

Views:
- trip student list
- stop-wise boarding queue
- live count summary

---

## Screen 12: compliance_dashboard.html

Purpose:
Manage driver and vehicle compliance.

Widgets:
- documents expiring in 7 / 15 / 30 days
- expired documents
- DL expiries
- pollution certificate expiries
- fitness expiries
- insurance expiries
- permit expiries
- route blocked due to non-compliance

Functions:
- review queue
- filter by document type
- notify responsible users
- update document records

---

## Screen 13: compliance_record.html

Purpose:
Store and manage compliance documents.

Document examples:
- driving license
- insurance
- pollution certificate
- fitness certificate
- permit
- RC / registration
- school bus safety certificate

Fields:
- document type
- document number
- issue date
- expiry date
- file upload
- verified by
- status
- reminder thresholds

---

## Screen 14: transport_alerts.html

Purpose:
Review/send transport alerts.

Functions:
- boarding alert logs
- deboarding alert logs
- route delay alerts
- route change alerts
- emergency alerts
- manual parent alert trigger

---

## Screen 15: parent_transport_view.html

Purpose:
Parent-facing child transport view.

Functions:
- route assignment
- vehicle details
- trip status
- last boarding/deboarding event
- ETA where available
- alert history
- current map snippet if enabled by policy

---

## Screen 16: transport_reports.html

Purpose:
Transport reports and exports.

Reports:
- route report
- stop utilization
- student transport mapping
- trip history
- boarding/deboarding summary
- compliance expiry report
- delayed trip report
- driver/vehicle assignment report