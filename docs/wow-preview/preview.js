const paths={
Home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
Today:'M4 5h16v16H4zM8 3v5m8-5v5M4 11h16M8 15h3',
Attendance:'M9 4H5v17h14V4h-4M9 3h6v4H9zM8 14l3 3 5-6',
Homework:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
Alerts:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0',
Tasks:'M3 6l2 2 4-5M12 6h9M3 16l2 2 4-5M12 16h9',
More:'M4 6h16M4 12h16M4 18h16',Right:'M5 12h14m-6-6 6 6-6 6',Back:'M19 12H5m6-6-6 6 6 6',
Check:'M4 12l5 5L20 6',Clock:'M12 3a9 9 0 1 1-0.01 0M12 7v6l4 2',
Moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',Sun:'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
People:'M9 4a4 4 0 1 1-.01 0M2 21v-2q0-5 7-5t7 5v2M16 4q7 4 0 8m2 3q4 1 4 6',
Guru:'M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z',
File:'M5 3h10l5 5v13H5zM14 3v6h6M9 13h7m-7 4h5',
Send:'M2 10 22 2l-8 20-3-9ZM11 13 22 2',Settings:'M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z'
}
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'
const art='<svg viewBox="0 0 320 240" class="art" aria-hidden="true"><defs><linearGradient id="a" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#9dc6ff"/></linearGradient><linearGradient id="b" x2="1" y2="1"><stop stop-color="#a1ffec"/><stop offset="1" stop-color="#15c9c2"/></linearGradient></defs><g fill="none" stroke="#fff" opacity=".2"><circle cx="180" cy="125" r="105"/><circle cx="180" cy="125" r="132"/><path d="M0 60H320M0 120H320M0 180H320M60 0V240M120 0V240M180 0V240M240 0V240M300 0V240" opacity=".5"/></g><g transform="rotate(-16 174 125)"><ellipse cx="175" cy="170" rx="92" ry="39" fill="#102995" opacity=".45"/><path d="M90 110v21a85 58 0 1 0 170 0v-21" fill="#77a5f1"/><ellipse cx="175" cy="110" rx="85" ry="58" fill="url(#a)"/><path d="M175 110 90 110M175 110v58M175 110l60 41M175 110l-60-41M175 110V52" fill="none" stroke="#608ede" stroke-width="3"/><path d="M175 110 260 110A85 58 0 0 0 175 52Z" fill="#1946b0"/><path d="M190 94V35a85 59 0 0 1 85 59v-19h-85" fill="#04adae"/><path d="M190 75V16a85 59 0 0 1 85 59Z" fill="url(#b)"/></g><g fill="#fff" font-family="Georgia" font-style="italic" font-size="26"><text x="47" y="71">¼</text><text x="257" y="180">π</text><text x="69" y="200">+</text></g></svg>'
const names=['Aarav Shah','Anika Rao','Dev Patel','Ira Kapoor','Kabir Khan','Meera Das','Neil Roy','Riya Sen']
const marks=['Present','Present','Late','Leave','','','','']
const modes=['Dashboard','Attendance','Homework']
let current=4,phone,dark,screenName,toast
const title='Fractions on a number line'
let assignment=title,description='Draw a number line from 0 to 1. Mark ¼, ½ and ¾. Complete questions 1–5 on page 42.'
const go=(n,label,cls='')=>'<button class="'+cls+'" data-go="'+n+'">'+label+'</button>'
const heading=(name,line,action='')=>'<div class="spread heading"><div><h1>'+name+'</h1><div class="sub">'+line+'</div></div>'+action+'</div>'
const badge=(n,cls='')=>'<span class="icon '+cls+'">'+icon(n)+'</span>'
const person=i=>names[i].split(' ').map(x=>x[0]).join('')
const brand='<div class="brand"><img src="../../web/assets/brand/logo-mark-128.png" alt="">Gurukul<br>Genius</div>'
function dashboard(){
const hero='<div class="hero">'+art+'<div class="row"><span class="cap">Up next</span><span class="tag">In 10 min</span></div><h2>Mathematics</h2><p>6A &nbsp; / &nbsp; 10:30 – 11:15 &nbsp; / &nbsp; B-204</p>'+go(1,'Take attendance '+icon('Right'),'onblue')+'</div>'
const stats='<div class="stats">'+[['Today','2 of 5','Classes done',''],['Homework','12','To review','warn'],['Tasks','3','Open tasks','good']].map(([i,v,l,c])=>'<div class="stat">'+badge(i,c)+'<div><b>'+v+'</b><small>'+l+'</small></div></div>').join('')+'</div>'
const schedule='<div class="panel timeline"><div class="spread"><h2>Today’s classes</h2>'+go(4,'Timetable','link')+'</div>'+[['10:30 AM','Mathematics','6A · Room B-204'],['11:30 AM','Mathematics','7B · Room B-210'],['2:00 PM','Maths lab','6B · Lab 1']].map(([time,n,l],i)=>'<div class="item '+(!i?'now':'')+'"><span class="time">'+time+'</span><i class="tick"></i><div class="grow"><strong>'+n+'</strong><small>'+l+'</small></div>'+(!i?'<span class="tag good">Next</span>':'')+'</div>').join('')+'</div>'
const tasks='<div class="panel"><div class="spread"><h2>Needs attention</h2><span class="tag warn">3 today</span></div>'+[['Homework','Review 12 submissions','7B · Linear equations','warn'],['Attendance','Confirm leave request','6A · Ira Kapoor','good'],['File','Share practice sheet','6A · Fractions','']].map(([i,n,l,c])=>'<div class="item">'+badge(i,c)+'<div class="grow"><strong>'+n+'</strong><small>'+l+'</small></div>'+icon('Right')+'</div>').join('')+'</div>'
const quick='<div class="panel"><h2>Quick actions</h2><div class="stack" style="margin-top:19px;gap:14px">'+go(2,icon('Homework')+' Add homework','primary')+go(1,icon('Attendance')+' Take attendance','btn')+'</div></div>'
return heading('Good morning, Priya','Tuesday, 14 July 2026 · 10:20 AM',phone?'':go(2,'+ Add homework','primary'))+(phone?'<div class="stack">'+hero+stats+schedule+tasks+quick+'</div>':stats+'<div class="grid"><div class="stack">'+hero+schedule+'</div><div class="stack">'+tasks+quick+'</div></div>')
}
function attendance(){
const count=marks.filter(Boolean).length
const action=go(5,'Save attendance '+icon('Check'),'primary')
const buttons=i=>'<div class="mark">'+['Present','Absent','Late','Leave'].map((s,j)=>'<button data-mark="'+i+'" aria-pressed="'+(marks[i]===s)+'" class="'+(marks[i]===s?['yes','no','late','leave'][j]:'')+'">'+(marks[i]===s?icon('Check'):'')+s+'</button>').join('')+'</div>'
const summary='<div class="panel"><div class="spread"><strong>'+count+' of 8 marked</strong>'+go(6,'Mark rest present','link')+'</div><div class="track"><i style="width:'+count/8*100+'%"></i></div><div class="spread">'+['Present','Absent','Late','Leave'].map(s=>'<small>'+s+' <b>'+marks.filter(m=>m===s).length+'</b></small>').join('')+'</div></div>'
return heading('Take attendance','6A · Mathematics · 10:30 AM',phone?'':action)+'<div class="stack">'+summary+(phone?'<div class="panel center"><div class="spread">'+go(7,icon('Back'),'circle')+'<strong>Roll 0'+(current+1)+' / 08</strong>'+go(8,icon('Right'),'circle')+'</div><div class="portrait">'+person(current)+'</div><h2>'+names[current]+'</h2><small>'+(current===3?'Approved leave':marks[current]||'Not marked')+'</small><div style="margin-top:18px">'+buttons(current)+'</div></div><div class="row actions">'+action+'</div>':'<div class="panel roll"><div class="spread"><h2>Class register</h2><span class="tag good">1 approved leave</span></div>'+names.map((n,i)=>'<div class="item"><span class="num">0'+(i+1)+'</span><span class="badge">'+person(i)+'</span><strong class="grow">'+n+'</strong>'+(i===3?'<small>Approved leave</small>':'')+buttons(i)+'</div>').join('')+'</div>')+'</div>'
}
function homework(){
const form='<div class="panel form"><div class="spread"><h2>Assignment</h2><span class="tag good">From timetable</span></div><div class="fields"><label>Class<select class="field"><option>6A</option><option>6B</option></select></label><label>Subject<select class="field"><option>Mathematics</option></select></label></div><label>Title<input id="subjectTitle"></label><label>Instructions<textarea id="description"></textarea></label><label>Due by<div class="field spread">Thu, 16 Jul · 5:00 PM '+icon('Today')+'</div></label><div class="row file">'+icon('File')+'<div class="grow"><strong>Fractions.pdf</strong><small>Worksheet · 240 KB</small></div>'+icon('Check')+'</div><div class="spread"><button class="link">+ Attach file</button><button class="link">More options</button></div></div>'
const actions='<div class="row actions">'+go(5,'Save draft','btn')+go(5,'Publish '+icon('Send'),'primary')+'</div>'
return heading('Add homework','Tuesday, 14 July · Period 3',phone?'':actions)+'<div class="grid">'+form+(phone?actions:'<div class="stack"><div class="panel"><div class="spread"><h2>Student preview</h2><span class="tag warn">Draft</span></div><div class="item"><div class="book">¼</div><div><strong>Mathematics</strong><small>Class 6A · Priya Nair</small></div></div><h2 id="previewTitle" style="margin-top:20px;overflow-wrap:anywhere"></h2><p id="previewBody" style="margin-top:12px;line-height:1.65;overflow-wrap:anywhere"></p><div class="due"><b>Due Thursday at 5:00 PM</b><br>16 July 2026 · 1 attachment</div></div><div class="panel row">'+badge('Alerts','good')+'<div><strong>Notify on publish</strong><small>Students and linked parents</small></div></div></div>')+'</div>'
}
function render(){
clearTimeout(toast)
phone=layoutChoice.selectedIndex===1;dark=themeChoice.selectedIndex===1;screenName=screenChoice.selectedIndex
const menu=(n,i,l)=>go(n,icon(i)+l,screenName===n?'selected':'')
const rail='<aside>'+brand+'<div class="cap">My workspace</div>'+menu(0,'Home','Dashboard')+menu(3,'Tasks','Tasks')+menu(4,'Alerts','Notifications')+'<div class="cap">Teaching</div>'+menu(1,'Attendance','Attendance')+menu(2,'Homework','Homework')+menu(4,'Today','Timetable')+'<div class="bottom">'+menu(4,'Guru','Guru')+menu(4,'Settings','Settings')+'</div></aside>'
const dock='<nav>'+menu(0,'Home','Home')+menu(1,'Attendance','Attendance')+menu(2,'Homework','Homework')+menu(4,'Alerts','Alerts')+menu(4,'More','More')+'</nav>'
stage.innerHTML='<div class="app '+(phone?'phone ':'')+(dark?'dark':'')+'">'+rail+'<main><header>'+(phone?brand:'<strong>Gurukul Genius Demo School &nbsp; <small> / &nbsp; Teacher workspace</small></strong>')+'<div class="cluster">'+go(9,icon(dark?'Sun':'Moon'),'circle')+go(4,icon('Alerts'),'circle dot')+'<div class="row"><span class="face">PN</span><strong class="desktop">Priya Nair<small>Maths teacher</small></strong></div></div></header>'+[dashboard,attendance,homework][screenName]()+'</main>'+dock+'<div id="note" hidden></div></div>'
stage.querySelectorAll('button.circle').forEach(b=>b.setAttribute('aria-label',({4:'Alerts',7:'Previous student',8:'Next student',9:'Toggle theme'})[b.dataset.go]))
if(screenName===2){
subjectTitle.value=assignment;document.querySelector('#description').value=description
const update=()=>{assignment=subjectTitle.value;description=document.querySelector('#description').value;if(!phone){previewTitle.textContent=assignment;previewBody.textContent=description;document.querySelector('.book + div small').textContent=document.querySelector('.form select').value+' · Priya Nair'}}
document.querySelector('.form select').value=window.lastClass||'6A'
document.querySelector('.form select').onchange=e=>window.lastClass=e.target.value
stage.oninput=update;update()
}else stage.oninput=null
resize()
}
function resize(){
const w=phone?390:1380,h=phone?844:920,s=Math.min(1,innerWidth/w)
stage.style.width=w*s+'px';stage.style.height=h*s+'px';stage.firstChild.style.transform='scale('+s+')'
}
stage.onclick=e=>{
const b=e.target.closest('button');if(!b)return
const n=Number(b.dataset.go)
if(b.dataset.mark){marks[b.dataset.mark]=b.textContent.trim();render();return}
if(n<3)screenChoice.selectedIndex=n
else if(n===9)themeChoice.selectedIndex=dark?0:1
else if(n===6)marks.forEach((v,i)=>{if(!v)marks[i]='Present'})
else if(n===7||n===8)current=(current+(n===7?7:1))%8
else {clearTimeout(toast);note.textContent='Design preview only. Nothing was sent or saved.';note.hidden=false;toast=setTimeout(()=>note.hidden=true,2200);return}
render()
}
const query=new URLSearchParams(location.search)
screenChoice.selectedIndex=Math.max(0,modes.indexOf(query.get('screen')))
layoutChoice.selectedIndex=query.has('mobile')||innerWidth<650?1:0
themeChoice.selectedIndex=query.has('dark')?1:0
controls.onchange=render;window.onresize=resize;render()
