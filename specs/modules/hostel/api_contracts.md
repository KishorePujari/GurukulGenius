# Hostel: api contracts

Bearer POST /v1/hostel/:action: schools, wards, options, list, search, building, room, maintenance, allocate, vacate, mark, request, change, menu, log. Campus requests require institutionId and campusId. Reject unauthorized requests with 403, stale state and conflicts with 409.
