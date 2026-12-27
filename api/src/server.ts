import express from 'express';
import {verifyDeploymentDatabase} from './db.js';
import {measure,startMetrics} from './services/monitoring.js';
import {rowSync} from './middleware/row-sync.js';
import {compatibilityGate} from './middleware/compatibility.js';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { env, assertProductionConfig } from './config.js';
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
import {publicAdmissions} from './routes/public-admissions.js';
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
import { familyRouter } from './routes/family.js';
import { libraryRouter } from './routes/library.js';
import { licenses } from './routes/licenses.js';
import { invitations } from './routes/invitations.js';
import { peopleImport } from './routes/people-import.js';
import { createGateway } from './routes/gateway.js';
import { readFile } from './routes/private-files.js';
import { routingRouter } from './routes/routing.js';
import { onboardingRouter } from './routes/institution-onboarding.js';

assertProductionConfig();
const app = express();
if(process.env.GG_EDGE==='true'){
  if(mode==='local')throw Error('Container deployment requires gateway or worker routing');
  app.set('trust proxy',1);
}
app.use(measure);
app.use('/v1',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  if (env.NODE_ENV==='production' && Object.hasOwn(req.query,'token')) {
    res.status(400).json({error:'Use Authorization instead of a URL token'});
    return;
  }
  next();
});
app.use(
  helmet({
    // Allow images/static assets to be used by web pages served from another origin (or file:// during local dev).
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(cors({ origin: env.CORS_ORIGIN, maxAge:600 }));
// Local file previews need a real browser origin for map requests. No app
// credentials, APIs or tile proxy are exposed by this standalone document.
if(env.NODE_ENV==='development'&&!process.env.DEPLOY_ENV){
  const leaflet=path.resolve(process.cwd(),'node_modules/leaflet/dist');
  app.get('/campus-map/',(_req,res)=>{
    res.removeHeader('X-Frame-Options');
    res.setHeader('Referrer-Policy','origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors file:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org");
    res.type('html').send(`<!doctype html><html lang="en"><title>Campus location</title>
      <link rel="stylesheet" href="leaflet.css"><style>body{margin:0}#map{height:100vh}</style>
      <div id="map"></div><script src="leaflet.js"></script><script src="picker.js"></script></html>`);
  });
  app.get('/campus-map/picker.js',(_req,res)=>res.sendFile(path.resolve(process.cwd(),'../web/campus-map-dev.js')));
  app.use('/campus-map',express.static(leaflet,{index:false,redirect:false}));
}
if(process.env.GG_EDGE==='true' && mode==='gateway'){
  // Serve only the packaged web tree. API and private file paths always use the gateway.
  const storageOrigin=process.env.FILE_STORAGE_ENDPOINT?new URL(process.env.FILE_STORAGE_ENDPOINT).origin:'';
  const connect=storageOrigin.startsWith('https://')?' '+storageOrigin:'';
  const web=express.static(path.resolve(process.cwd(),'../web'),{
    dotfiles:'deny',redirect:false,setHeaders(res,file){
      // Only public packaged assets. Scripts and HTML revalidate on every deployment.
      if(process.env.GG_PUBLIC_CDN==='true'&&/\.(?:woff2?|png|jpe?g|webp|ico|css|js|svg)$/i.test(file)){
        res.setHeader('CDN-Cache-Control',/\.(css|js)$/i.test(file)?'public, max-age=300':'public, max-age=86400');
      }
      res.setHeader('Cache-Control',/\.(?:woff2?|png|jpe?g|webp|ico)$/i.test(file)?
        'public, max-age=86400':'no-cache');
      res.setHeader('Content-Security-Policy',"script-src 'self'; script-src-attr 'none'; connect-src 'self'"+connect+"; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; frame-src 'none'; form-action 'self'");
      res.setHeader('Referrer-Policy','no-referrer');
    }
  });
  app.use((req,res,next)=>{
    if(/^\/(v1|api|uploads)(\/|$)/i.test(req.path))return next();
    return web(req,res,next);
  });
}
if(mode!=='worker'){
  for(const file of ['apply.html','apply.js','apply.css','registration-fields.js','donate.html','donate.js','donate.css','public-theme.js','public-theme.css']){
    app.get('/'+file,(_req,res)=>res.sendFile(path.resolve(process.cwd(),'../web',file)));
  }
  app.use('/v1/public-giving',express.json({limit:'4kb'}),createSimpleRateLimiter({bucketKey:'guest',windowMs:60000,maxHits:60}));
  app.use('/v1/public-giving/start',createSimpleRateLimiter({bucketKey:'guest-start',windowMs:60000,maxHits:6}));
  app.use('/v1/public-admissions',createSimpleRateLimiter({bucketKey:'intake',windowMs:60000,maxHits:50}));
  app.use(['/v1/public-admissions/apply','/v1/public-admissions/save'],createSimpleRateLimiter({bucketKey:'intake-start',windowMs:60000,maxHits:5}));
  app.use('/v1/public-admissions/upload',express.json({limit:'500kb'}));
  app.use(['/v1/public-admissions/apply','/v1/public-admissions/resume'],express.json({limit:'128kb'}));
  app.use('/v1/public-admissions',express.json({limit:'6kb'}));
}
app.use('/v1/fees/payment-callback',express.raw({type:'application/json',limit:'256kb'}));
app.use('/v1/sync-telemetry/device',express.json({limit:'2kb'}),
  createSimpleRateLimiter({bucketKey:'device',windowMs:60000,maxHits:300}));
app.use('/v1/sync-telemetry/workflows',express.json({limit:'800kb'}),
  createSimpleRateLimiter({bucketKey:'offline-workflows',windowMs:60000,maxHits:120}));
app.use('/v1/sync-telemetry/school',express.json({limit:'128kb'}),
  createSimpleRateLimiter({bucketKey:'school-workspaces',windowMs:60000,maxHits:180}));
app.use(/^\/v1\/(homework|notices)\/[a-f0-9-]{36}\/attachments$/,express.json({limit:'17mb'}));
app.use('/v1/homework/workflow',express.json({limit:'17mb'}));
app.use(express.json({ limit: '12mb' }));
if(mode!=='worker')app.use(compatibilityGate);
app.use(createGateway());
app.use('/v1',rowSync);
app.use('/v1/people-import',peopleImport);
app.use('/v1/invitations', invitations);
app.use('/v1/licenses', licenses);
app.use('/v1/timetable',timetableRouter);
app.use('/v1/exams',examsRouter);
app.use('/v1/enrollment',enrollmentRouter);
app.use('/v1/family',familyRouter);
app.use('/v1/library',libraryRouter);
app.use('/v1/routing', routingRouter);
app.use('/v1/onboarding', onboardingRouter);

app.post('/v1/files/read',readFile);
app.get(/^\/uploads\/institution-logos\/[a-f0-9-]+\.(png|jpe?g|webp)$/i,(req,res)=>{
  res.set('X-Content-Type-Options','nosniff');
  res.sendFile(path.basename(req.path),{root:path.resolve('uploads','institution-logos')});
});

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
app.use('/v1/public-admissions',publicAdmissions);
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

export {app};
if(env.NODE_ENV!=='test'){
  await verifyDeploymentDatabase();
  const server=app.listen(env.PORT,process.env.GG_TEST_BIND==='127.0.0.1'?'127.0.0.1':'0.0.0.0', () => {
    startMetrics();
    console.log(`API running on http://localhost:${env.PORT}`);
  });
  const drain=()=>{
    server.close(()=>process.exit(0));
    // Long-lived inbox streams reconnect to the new slot after draining.
    setTimeout(()=>server.closeAllConnections(),35000).unref();
  };
  process.once('SIGTERM',drain);
  process.once('SIGINT',drain);
}
