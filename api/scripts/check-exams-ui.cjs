const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(3500);
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      const profile={tenantId:'school',profileId:'profile',roleCode:'SUPER_ADMIN',name:'Staff'};
      const students=['Asha','Dev'].map((name,i)=>({name,id:'s'+i,admission:'A0'+i}));
      const paper={subjectName:'English',component:'Theory',teacherName:'Staff',status:'Draft',marks:{},max:100,pass:35};
      const exam={id:'cycle',name:'Final exam',term:'Term 2',sectionName:'Grade 5',state:'Scheduled',
        version:1,students,papers:[paper],publishedAt:'2026-04-03'};
      const cards=students.map(s=>({...s,grade:'A',status:'Pass',total:85,max:100,percentage:85,remark:'Good progress',
        rows:[{subject:'English',component:'Theory',value:85,max:100,pass:35,grade:'A',status:'Pass'}],
        breakdown:[{name:'English',percentage:85,grade:'A',status:'Pass'}]}));
      await page.addInitScript(()=>{
        window.print=()=>document.body.dataset.printed='yes';
        localStorage.gg_auth=JSON.stringify({token:'mock'});
      });
      let submitted;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        const body=file.startsWith('v1/exams/')?route.request().postDataJSON():{};
        if (file.endsWith('/submit')) {
          submitted=body.values;paper.marks=submitted;paper.status='Submitted';
        }
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['exams.manage','exams.view','exams.export','exams.marks.entry'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'Example School'}],campuses:[{id:'campus',name:'Main Campus'}],
          years:[{id:'year',name:'2026',current:true}],wards:[{studentId:'s0',fullName:'Asha'}],
          refs:{subjects:[],sections:[],assignments:[],teachers:[]},items:[exam],exam,id:exam.id,canExport:true,canEnter:true,
          card:body.studentId?cards[0]:undefined,cards:body.wholeSection?cards:undefined}});
      });
      await page.goto('https://localhost/marks_entry.html');
      await page.fill('#scores input:first-of-type >> nth=0','85');
      await page.click('#submit');
      assert.equal(await page.locator('#scores .mark:visible').count(),1);
      await page.locator('#scores select').nth(1).selectOption('Absent');
      await page.click('#submit');
      await page.click('#exDialog [value=yes]');
      await page.getByText('Marks submitted for review.').waitFor();
      assert.deepEqual(submitted,{s0:85,s1:'Absent'});
      exam.state='Published';paper.status='Approved';
      await page.goto('https://localhost/manage_exams.html');
      await page.click('#printSection');
      await page.click('#exDialog [value=yes]');
      await page.locator('body[data-printed=yes]').waitFor();
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('#examPrint article:visible').count(),2);
      assert.equal(await page.locator('#examRoot').isVisible(),false);
      const pdf=await page.pdf({preferCSSPageSize:true});
      assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,2);
      await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
      await page.emulateMedia({media:'screen'});
      await page.click('#newExam');
      await page.click('.ex-scale summary');
      await page.click('#addGrade');
      assert.equal(await page.locator('#gradeBands [name=grade]').count(),7);
      profile.roleCode='PARENT';
      await page.goto('https://localhost/exams_dashboard.html');
      await page.click('#printCard');
      await page.locator('body[data-printed=yes]').waitFor();
      assert.equal(await page.locator('#examPrint article').count(),1);
      assert.ok(!(await page.locator('#examPrint').textContent()).includes('Dev'));
      const download=page.waitForEvent('download');
      await page.click('#downloadCard');
      assert.equal((await download).suggestedFilename(),'report-card.pdf');
      assert.deepEqual(errors,[]);
      console.log(width,'marks, grades, parent PDF and section printing passed');
      await page.close();
    }
  } finally {await browser.close();}
})();
