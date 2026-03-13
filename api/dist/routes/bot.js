import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const botRouter = Router();
function normalize(text) {
    return String(text || '').trim().toLowerCase();
}
function detectIntent(message) {
    const q = normalize(message);
    if (!q)
        return 'help';
    if (/\b(hi|hello|hey|namaste)\b/.test(q))
        return 'greeting';
    if (/\b(attendance|absent|present|roll call|rollcall)\b/.test(q))
        return 'attendance';
    if (/\b(fee|fees|invoice|payment|dues|due|receipt)\b/.test(q))
        return 'fees';
    if (/\b(timetable|schedule|period|class timing)\b/.test(q))
        return 'timetable';
    if (/\b(exam|marks|result|grade|report card|reportcard)\b/.test(q))
        return 'exams';
    if (/\b(student|admission|enroll|tc|transfer certificate)\b/.test(q))
        return 'students';
    if (/\b(staff|employee|teacher|payroll|salary|hr)\b/.test(q))
        return 'staff';
    if (/\b(notification|sms|whatsapp|email|alert|announcement)\b/.test(q))
        return 'notifications';
    if (/\b(transport|bus|route|pickup|drop)\b/.test(q))
        return 'transport';
    if (/\b(institution|campus|school)\b/.test(q))
        return 'institution';
    if (/\b(role|profile|switch|context|avatar)\b/.test(q))
        return 'profile';
    return 'help';
}
function quickReplies(roleCode) {
    const role = String(roleCode || '').trim().toUpperCase();
    if (role === 'TEACHER') {
        return ['How to take attendance?', 'How to view timetable?', 'How to send notifications?', 'How to open students?'];
    }
    if (role === 'PARENT' || role === 'STUDENT') {
        return ['How to check attendance?', 'How to check fee due?', 'How to view timetable?', 'How to view notifications?'];
    }
    if (role === 'COMPANY_CEO' || role === 'COMPANY_ASSOCIATE') {
        return ['Open institution management', 'Open campus management', 'How to manage capabilities?', 'How to open access audit?'];
    }
    if (role === 'CHAIRMAN_FOUNDER' || role === 'SUPER_ADMIN' || role === 'CAMPUS_ADMIN' || role === 'PRINCIPAL') {
        return ['How to collect fees?', 'How to manage staff?', 'How to view transport alerts?', 'How to manage notifications?'];
    }
    return ['How to take attendance?', 'How to check fee due?', 'How to view timetable?', 'How to send notifications?'];
}
function replyByIntent(intent, roleCode) {
    const role = String(roleCode || 'USER').trim().toUpperCase();
    if (intent === 'greeting') {
        return {
            reply: `Hello! I am GURU Assistant. I can guide you on attendance, fees, timetable, staff, and notifications for role ${role}.`,
            actions: [{ label: 'Open Dashboard', route: './dashboard.html' }]
        };
    }
    if (intent === 'attendance') {
        return {
            reply: 'Open Attendance to load session, mark present/absent, and save.',
            actions: [{ label: 'Open Attendance', route: './attendance.html' }]
        };
    }
    if (intent === 'fees') {
        return {
            reply: 'Open Fees to view due amounts, collect fees, and verify payment entries.',
            actions: [{ label: 'Open Fees', route: './fees_collections.html' }]
        };
    }
    if (intent === 'timetable') {
        return {
            reply: 'Open Timetable & Exams for schedules, exam plans, and updates.',
            actions: [{ label: 'Open Timetable & Exams', route: './timetable_exams.html' }]
        };
    }
    if (intent === 'exams') {
        return {
            reply: 'Exam workflows are under Timetable & Exams.',
            actions: [{ label: 'Open Timetable & Exams', route: './timetable_exams.html' }]
        };
    }
    if (intent === 'students') {
        return {
            reply: 'Open Students to view student profiles, admissions, and academic mapping.',
            actions: [{ label: 'Open Students', route: './students.html' }]
        };
    }
    if (intent === 'staff') {
        return {
            reply: 'Open Staff Management for staff profiles, identity, payroll inputs, and leave details.',
            actions: [{ label: 'Open Staff Management', route: './staff_settings.html' }]
        };
    }
    if (intent === 'notifications') {
        return {
            reply: 'Open Notifications to configure and monitor communication alerts.',
            actions: [{ label: 'Open Notifications', route: './notifications_communication.html' }]
        };
    }
    if (intent === 'transport') {
        return {
            reply: 'Open Transport for routes, pickup points, and transport updates.',
            actions: [{ label: 'Open Transport', route: './transport.html' }]
        };
    }
    if (intent === 'institution') {
        return {
            reply: 'Institution and campus setup is available in Institution Mgmt and Campus Mgmt.',
            actions: [
                { label: 'Open Institution Mgmt', route: './institution_management.html' },
                { label: 'Open Campus Mgmt', route: './campus_management.html' }
            ]
        };
    }
    if (intent === 'profile') {
        return {
            reply: 'Use the top-right profile combo to switch role/campus context and avatar for personal settings.',
            actions: [{ label: 'Open Personal Settings', route: './personal_settings.html' }]
        };
    }
    return {
        reply: 'I can help with attendance, fees, timetable, students, staff, transport, and notifications. Ask a direct question.',
        actions: [{ label: 'Open Dashboard', route: './dashboard.html' }]
    };
}
botRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'bot',
        viewAnyOf: ['support.bot.use', 'support.manage', 'access_control.manage'],
        manageAnyOf: ['support.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'bot',
        mode: 'rule-based',
        canManage: gate.canManage,
        role: gate.access.roleCode,
        quickReplies: quickReplies(gate.access.roleCode)
    });
});
botRouter.post('/ask', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'bot',
        viewAnyOf: ['support.bot.use', 'support.manage', 'access_control.manage'],
        manageAnyOf: ['support.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    const message = String(req.body?.message || '').trim();
    if (!message) {
        return res.status(400).json({ ok: false, error: 'message is required' });
    }
    if (message.length > 1000) {
        return res.status(400).json({ ok: false, error: 'message is too long' });
    }
    const tenantId = String(req.body?.tenantId || gate.access.tenantId || '').trim();
    const intent = detectIntent(message);
    const answer = replyByIntent(intent, gate.access.roleCode);
    return res.json({
        ok: true,
        bot: { code: 'GURUKUL_ASSISTANT_V2', mode: 'rule-based' },
        tenantId,
        roleCode: gate.access.roleCode,
        intent,
        reply: answer.reply,
        actions: answer.actions,
        quickReplies: quickReplies(gate.access.roleCode)
    });
});
