(function () {
  window.GG_DEV_TEST_USERS = {
  "generatedAt": "2026-04-26T06:34:52.000Z",
  "generatedBy": "npm run seed:dev:reset",
  "institution": {
    "code": "GURU",
    "name": "Gurukul Genius Demo School",
    "campuses": [
      {
        "code": "MAIN",
        "name": "Main Campus"
      },
      {
        "code": "EAST",
        "name": "East Campus"
      },
      {
        "code": "WEST",
        "name": "West Campus"
      },
      {
        "code": "NORTH",
        "name": "North Campus"
      },
      {
        "code": "SOUTH",
        "name": "South Campus"
      }
    ],
    "academicYear": "2025-2026"
  },
  "defaultPassword": "Admin@123",
  "scenarios": [
    {
      "code": "ROLE_BASELINE",
      "title": "Role Baseline",
      "description": "One user per active role.",
      "aliases": [
        "attendant",
        "campus_admin",
        "chairman_founder",
        "company_associate",
        "company_ceo",
        "driver",
        "fee_collector",
        "front_desk",
        "hostel_warden",
        "hr_admin",
        "librarian",
        "parent",
        "principal",
        "security",
        "student",
        "super_admin",
        "teacher",
        "user"
      ]
    },
    {
      "code": "PARENT_SINGLE_WARD",
      "title": "Parent with One Ward",
      "description": "Single ward mapped parent account.",
      "aliases": [
        "parent_single_ward"
      ]
    },
    {
      "code": "PARENT_MULTI_WARD",
      "title": "Parent with Two Wards",
      "description": "Two wards mapped parent account.",
      "aliases": [
        "parent_multi_ward"
      ]
    },
    {
      "code": "TEACHER_PARENT_COMBINED",
      "title": "Teacher + Parent Same Login",
      "description": "Staff and parent role on same account.",
      "aliases": [
        "teacher_parent"
      ]
    }
  ],
  "users": [
    {
      "alias": "attendant",
      "roleCode": "ATTENDANT",
      "roleName": "Attendant",
      "mobile": "9390000000",
      "password": "Admin@123",
      "displayName": "Attendant Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "campus_admin",
      "roleCode": "CAMPUS_ADMIN",
      "roleName": "Campus Admin",
      "mobile": "9390000001",
      "password": "Admin@123",
      "displayName": "Campus Admin Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "chairman_founder",
      "roleCode": "CHAIRMAN_FOUNDER",
      "roleName": "Chairman Founder",
      "mobile": "9390000002",
      "password": "Admin@123",
      "displayName": "Chairman Founder Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "company_associate",
      "roleCode": "COMPANY_ASSOCIATE",
      "roleName": "Company Associate",
      "mobile": "9390000003",
      "password": "Admin@123",
      "displayName": "Company Associate Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "company_ceo",
      "roleCode": "COMPANY_CEO",
      "roleName": "Company CEO",
      "mobile": "9390000004",
      "password": "Admin@123",
      "displayName": "Company Ceo Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "driver",
      "roleCode": "DRIVER",
      "roleName": "Driver",
      "mobile": "9390000005",
      "password": "Admin@123",
      "displayName": "Driver Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "fee_collector",
      "roleCode": "FEE_COLLECTOR",
      "roleName": "Fee Collector",
      "mobile": "9390000006",
      "password": "Admin@123",
      "displayName": "Fee Collector Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "front_desk",
      "roleCode": "FRONT_DESK",
      "roleName": "Front Desk",
      "mobile": "9390000007",
      "password": "Admin@123",
      "displayName": "Front Desk Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "hostel_warden",
      "roleCode": "HOSTEL_WARDEN",
      "roleName": "Hostel Warden",
      "mobile": "9390000008",
      "password": "Admin@123",
      "displayName": "Hostel Warden Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "hr_admin",
      "roleCode": "HR_ADMIN",
      "roleName": "HR Admin",
      "mobile": "9390000009",
      "password": "Admin@123",
      "displayName": "Hr Admin Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "librarian",
      "roleCode": "LIBRARIAN",
      "roleName": "Librarian",
      "mobile": "9390000010",
      "password": "Admin@123",
      "displayName": "Librarian Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "parent",
      "roleCode": "PARENT",
      "roleName": "Parent",
      "mobile": "9390000011",
      "password": "Admin@123",
      "displayName": "Parent Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "principal",
      "roleCode": "PRINCIPAL",
      "roleName": "Principal",
      "mobile": "9390000012",
      "password": "Admin@123",
      "displayName": "Principal Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "security",
      "roleCode": "SECURITY",
      "roleName": "Security",
      "mobile": "9390000013",
      "password": "Admin@123",
      "displayName": "Security Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "student",
      "roleCode": "STUDENT",
      "roleName": "Student",
      "mobile": "9390000014",
      "password": "Admin@123",
      "displayName": "Student Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "super_admin",
      "roleCode": "SUPER_ADMIN",
      "roleName": "Super Admin",
      "mobile": "9390000015",
      "password": "Admin@123",
      "displayName": "Super Admin Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "teacher",
      "roleCode": "TEACHER",
      "roleName": "Teacher",
      "mobile": "9390000016",
      "password": "Admin@123",
      "displayName": "Teacher Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "user",
      "roleCode": "USER",
      "roleName": "User",
      "mobile": "9390000017",
      "password": "Admin@123",
      "displayName": "User Test",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "ROLE_BASELINE"
      ]
    },
    {
      "alias": "parent_single_ward",
      "roleCode": "PARENT",
      "roleName": "Parent",
      "mobile": "9399000101",
      "password": "Admin@123",
      "displayName": "Parent Single Ward",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "PARENT_SINGLE_WARD"
      ]
    },
    {
      "alias": "parent_multi_ward",
      "roleCode": "PARENT",
      "roleName": "Parent",
      "mobile": "9399000102",
      "password": "Admin@123",
      "displayName": "Parent Multi Ward",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "PARENT_MULTI_WARD"
      ]
    },
    {
      "alias": "teacher_parent",
      "roleCode": "TEACHER,PARENT",
      "roleName": "Teacher + Parent",
      "mobile": "9399000103",
      "password": "Admin@123",
      "displayName": "Teacher Parent User",
      "institutionCode": "GURU",
      "campusCode": "MAIN",
      "scenarios": [
        "TEACHER_PARENT_COMBINED",
        "HOMEWORK_AUTHORING"
      ]
    }
  ]
};
})();
