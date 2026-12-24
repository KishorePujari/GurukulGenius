// A deployed worker must never infer its destination from a developer's credentials.
export async function firebaseMessaging(){
  const stage=process.env.DEPLOY_ENV;
  const projectId=process.env.GOOGLE_CLOUD_PROJECT;
  if(stage && (!projectId || !['staging','production'].includes(stage) ||
      (stage==='staging')!==projectId.endsWith('-staging')))
    throw Error('Firebase deployment project mismatch');
  const {getApps,initializeApp}=await import('firebase-admin/app');
  const {getMessaging}=await import('firebase-admin/messaging');
  const name=stage?'gg-'+stage:'[DEFAULT]';
  const app=getApps().find(a=>a.name===name) ??
    (stage?initializeApp({projectId},name):initializeApp());
  if(stage && app.options.projectId!==projectId)throw Error('Firebase project changed');
  return getMessaging(app);
}
