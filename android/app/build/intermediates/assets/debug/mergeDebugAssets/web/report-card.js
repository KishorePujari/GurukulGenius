window.downloadExamCard=function({exam:m,card:s},C,E,S){const R=[],u=new TextEncoder,e=[0];let g=0;function d(n){const r=typeof n=="string"?u.encode(n):n;g+=r.length,R.push(r)}function t(n,r){e[n]=g,d(n+` 0 obj
`+r+`
endobj
`)}const a=Math.ceil(s.rows.length/15);d(`%PDF-1.4
`),t(1,"<< /Type /Catalog /Pages 2 0 R >>"),t(2,"<< /Type /Pages /Count "+a+" /Kids ["+Array.from({length:a},(n,r)=>3+r*3+" 0 R").join(" ")+"] >>");for(let n=0;n<a;n++){let l=function(c,b,j,P=30,y=1080,T="#173447"){p.fillStyle=T,p.font=P+"px sans-serif",p.fillText(String(c),b,j,y)};var o=l;const r=document.createElement("canvas");r.width=1240,r.height=1754;const p=r.getContext("2d");p.fillStyle="#fff",p.fillRect(0,0,1240,1754),l(C,80,110,50),l(E+" | "+S,80,165),l("REPORT CARD   /   "+m.name+"   /   "+m.term,80,260,36),l([s.name,s.admission,m.sectionName].filter(Boolean).join("   |   "),80,325,34);const w=[80,630,805,950];["Subject / Component","Score","Grade","Status"].forEach((c,b)=>l(c,w[b],420,28,510,"#0756a0")),s.rows.slice(n*15,n*15+15).forEach((c,b)=>{const j=485+b*65;p.fillStyle="#dfebf1",p.fillRect(80,j-44,1080,2),[c.subject+" / "+c.component,typeof c.value=="number"?c.value+"/"+c.max:c.value,c.grade,c.status].forEach((P,y)=>l(P,w[y],j,27,[520,155,120,200][y]))}),l("Total: "+s.total+" / "+s.max+"    Weighted: "+(s.percentage===null?"-":s.percentage+"%")+"    Grade: "+s.grade+"    "+s.status,80,1530,34),s.remark&&l("Remarks: "+s.remark,80,1580,24),l("Published result   |   Page "+(n+1)+" of "+a,80,1660,24);const k=Uint8Array.from(atob(r.toDataURL("image/jpeg",.94).split(",")[1]),c=>c.charCodeAt(0)),h=3+n*3;t(h,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Card "+(h+1)+" 0 R >> >> /Contents "+(h+2)+" 0 R >>"),e[h+1]=g,d(h+1+` 0 obj
<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length `+k.length+` >>
stream
`),d(k),d(`
endstream
endobj
`);const x="q 595 0 0 842 0 0 cm /Card Do Q";t(h+2,"<< /Length "+x.length+` >>
stream
`+x+`
endstream`)}const f=g;d(`xref
0 `+e.length+`
0000000000 65535 f 
`),e.slice(1).forEach(n=>d(String(n).padStart(10,"0")+` 00000 n 
`)),d(`trailer
<< /Size `+e.length+` /Root 1 0 R >>
startxref
`+f+`
%%EOF`);const i=document.createElement("a");i.href=URL.createObjectURL(new Blob(R,{type:"application/pdf"})),i.download="report-card.pdf",i.click(),setTimeout(()=>URL.revokeObjectURL(i.href),6e4)},window.printExamCards=function({exam:m,card:s,cards:C},E,S,R){const u=document.createElement("div");u.id="examPrint";const e=(t,a,f)=>{const i=document.createElement(a);return f!=null&&(i.textContent=f),t.append(i),i};function g(t,a,f){const i=e(t,"table"),o=e(e(i,"thead"),"tr");a.forEach(r=>e(o,"th",r));const n=e(i,"tbody");for(const r of f){const p=e(n,"tr");r.forEach(l=>e(p,"td",l))}}const d=t=>t===null?"-":t+"%";for(const t of C||[s]){const a=e(u,"article");e(a,"h1",E),e(a,"p",[S,R,"Report card"].join("  /  ")),e(a,"h2",[m.name,m.term,m.sectionName].join("  /  ")),e(a,"h3",[t.name,t.admission].filter(Boolean).join("  /  ")),g(a,["Subject","Component","Score","Max","Pass mark","Grade","Result"],t.rows.map(o=>[o.subject,o.component,o.value,o.max,o.pass,o.grade,o.status])),t.breakdown?.length&&g(a,["Subject","Weighted %","Grade","Result"],t.breakdown.map(o=>[o.name,d(o.percentage),o.grade,o.status]));const f=e(a,"footer");e(f,"h3","Total "+t.total+" / "+t.max+"     Weighted "+d(t.percentage)+"     Grade "+t.grade+"     "+t.status),t.remark&&e(f,"p","Remarks: "+t.remark),m.publishedAt&&e(f,"small","Published "+new Date(m.publishedAt).toLocaleDateString("en-IN"));const i=e(f,"div");for(const o of["Class teacher","Principal","Parent / guardian"])e(i,"span",o)}document.getElementById(u.id)?.remove(),document.body.append(u),window.addEventListener("afterprint",()=>u.remove(),{once:!0}),window.print()};
