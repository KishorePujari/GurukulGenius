// Keep existing bookmarks and invitation links without a second application shell.
const target=new URL('./institution_management.html',location.href);
target.search=location.search;
if(location.pathname.endsWith('onboarding.html')){
  if(!target.searchParams.has('job'))target.searchParams.set('setup','1');
}else if(target.searchParams.has('institutionId'))target.searchParams.set('readiness','1');
location.replace(target.href);
