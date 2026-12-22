import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { env } from './config.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { studentsRouter } from './routes/students.js';
import { academicsRouter } from './routes/academics.js';
import { attendanceRouter } from './routes/attendance.js';
import { feesRouter } from './routes/fees.js';
import {storeRouter} from './routes/store.js';
import {facilitiesRouter} from './routes/facilities.js';
import {governanceRouter} from './routes/governance.js';
import {accreditationRouter} from './routes/accreditation.js';
import {surveysRouter} from './routes/surveys.js';
import {givingRouter} from './routes/giving.js';
import {publicGivingRouter} from './routes/public-giving.js';
import {createSimpleRateLimiter} from './middleware/rate-limit.js';
import {mode} from './services/routing.js';
import {visitorRouter} from './routes/visitor.js';
import {schoolHealthRouter} from './routes/school-health.js';
import {hostelRouter} from './routes/hostel.js';
import {planningRouter} from './routes/planning.js';
import {lmsRouter} from './routes/lms.js';
import { payrollRouter } from './routes/payroll.js';
import { institutionRouter } from './routes/institution.js';
import { mastersRouter } from './routes/masters.js';
import { notificationsRouter } from './routes/notifications.js';
import { executiveRouter } from './routes/executive.js';
import { alumniRouter } from './routes/alumni.js';
import { supportRouter } from './routes/support.js';
import { securityRouter } from './routes/security.js';
import { softwareCapabilitiesRouter } from './routes/software-capabilities.js';
import { botRouter } from './routes/bot.js';
import { hr_staffRouter } from './routes/hr-staff.js';
import { homeworkRouter } from './routes/homework.js';
import { sync_telemetryRouter } from './routes/sync-telemetry.js';
import { transportRouter } from './routes/transport.js';
import { templatesRouter } from './routes/templates.js';
import { recipientPreferencesRouter } from './routes/recipient-preferences.js';
import { circularsRouter } from './routes/circulars.js';
import { noticesRouter } from './routes/notices.js';
import { timetableRouter } from './routes/timetable.js';
import { examsRouter } from './routes/exams.js';
import { enrollmentRouter } from './routes/enrollment.js';
import { libraryRouter } from './routes/library.js';
import { licenses } from './routes/licenses.js';
import { invitations } from './routes/invitations.js';
import { peopleImport } from './routes/people-import.js';
import { createGateway } from './routes/gateway.js';
import { routingRouter } from './routes/routing.js';
import { onboardingRouter } from './routes/institution-onboarding.js';

const app = express();
app.use(
  helmet({
    // Allow images/static assets to be used by web pages served from another origin (or file:// during local dev).
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(cors({ origin: env.CORS_ORIGIN }));
if(mode!=='worker'){
  for(const file of ['donate.html','donate.js','donate.css']){
    app.get('/'+file,(_req,res)=>res.sendFile(path.resolve(process.cwd(),'../web',file)));
  }
  app.use('/v1/public-giving',express.json({limit:'4kb'}),createSimpleRateLimiter({bucketKey:'guest',windowMs:60000,maxHits:60}));
  app.use('/v1/public-giving/start',createSimpleRateLimiter({bucketKey:'guest-start',windowMs:60000,maxHits:6}));
}
app.use('/v1/fees/payment-callback',express.raw({type:'application/json',limit:'256kb'}));
app.use(express.json({ limit: '12mb' }));
app.use(createGateway());
app.use('/v1/people-import',peopleImport);
app.use('/v1/invitations', invitations);
app.use('/v1/licenses', licenses);
app.use('/v1/timetable',timetableRouter);
app.use('/v1/exams',examsRouter);
app.use('/v1/enrollment',enrollmentRouter);
app.use('/v1/library',libraryRouter);
app.use('/v1/routing', routingRouter);
app.use('/v1/onboarding', onboardingRouter);

const uploadsDir = path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsDir));

app.use('/v1', healthRouter);
app.use('/v1/auth', authRouter);
app.use('/v1/dashboard', dashboardRouter);
app.use('/v1/students', studentsRouter);
app.use('/v1/academics', academicsRouter);
app.use('/v1/attendance', attendanceRouter);
app.use('/v1/fees', feesRouter);
app.use('/v1/store',storeRouter);
app.use('/v1/facilities',facilitiesRouter);
app.use('/v1/governance',governanceRouter);
app.use('/v1/accreditation',accreditationRouter);
app.use('/v1/surveys',surveysRouter);
app.use('/v1/giving',givingRouter);
app.use('/v1/public-giving',publicGivingRouter);
app.use('/v1/visitor',visitorRouter);
app.use('/v1/school-health',schoolHealthRouter);
app.use('/v1/hostel',hostelRouter);
app.use('/v1/planning',planningRouter);
app.use('/v1/lms',lmsRouter);
app.use('/v1/payroll', payrollRouter);
app.use('/v1/institution', institutionRouter);
app.use('/v1/masters', mastersRouter);
app.use('/v1/notifications', notificationsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/v1/api/notifications', notificationsRouter);
app.use('/v1/executive', executiveRouter);
app.use('/v1/alumni', alumniRouter);
app.use('/v1/support', supportRouter);
app.use('/v1/security', securityRouter);
app.use('/v1/software-capabilities', softwareCapabilitiesRouter);
app.use('/v1/bot', botRouter);
app.use('/v1/hr-staff', hr_staffRouter);
app.use('/v1/homework', homeworkRouter);
app.use('/v1/sync-telemetry', sync_telemetryRouter);
app.use('/v1/transport', transportRouter);
app.use('/v1/circulars', circularsRouter);
app.use('/v1/notices', noticesRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/recipient_preferences', recipientPreferencesRouter);
app.use('/v1/api/templates', templatesRouter);
app.use('/v1/api/recipient_preferences', recipientPreferencesRouter);

app.use('/v1', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found' });
});

app.listen(env.PORT, () => {
  console.log(`API running on http://localhost:${env.PORT}`);
});
