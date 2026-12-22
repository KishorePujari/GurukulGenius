// Render locally so names use the device's installed scripts and no student data goes to a PDF service.
window.downloadExamCard = function ({exam,card},school,campus,year) {
  const chunks=[],enc=new TextEncoder(),offsets=[0];
  let size=0;
  function append(value) {
    const bytes=typeof value==='string'?enc.encode(value):value;
    size+=bytes.length;
    chunks.push(bytes);
  }
  function object(id,content) {
    offsets[id]=size;
    append(id+' 0 obj\n'+content+'\nendobj\n');
  }
  const count=Math.ceil(card.rows.length/15);
  append('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+count+' /Kids ['+Array.from({length:count},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  for (let page=0;page<count;page++) {
    const canvas=document.createElement('canvas');
    canvas.width=1240;canvas.height=1754;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,1240,1754);
    function line(value,x,y,font=30,width=1080,color='#173447') {
      ctx.fillStyle=color;ctx.font=font+'px sans-serif';ctx.fillText(String(value),x,y,width);
    }
    line(school,80,110,50);
    line(campus+' | '+year,80,165);
    line('REPORT CARD   /   '+exam.name+'   /   '+exam.term,80,260,36);
    line([card.name,card.admission,exam.sectionName].filter(Boolean).join('   |   '),80,325,34);
    const columns=[80,630,805,950];
    ['Subject / Component','Score','Grade','Status'].forEach((s,i)=>line(s,columns[i],420,28,510,'#0756a0'));
    card.rows.slice(page*15,page*15+15).forEach((row,i)=>{
      const y=485+i*65;
      ctx.fillStyle='#dfebf1';ctx.fillRect(80,y-44,1080,2);
      [row.subject+' / '+row.component,typeof row.value==='number'?row.value+'/'+row.max:row.value,row.grade,row.status]
        .forEach((v,j)=>line(v,columns[j],y,27,[520,155,120,200][j]));
    });
    line('Total: '+card.total+' / '+card.max+'    Weighted: '+(card.percentage===null?'-':card.percentage+'%')+
      '    Grade: '+card.grade+'    '+card.status,80,1530,34);
    if (card.remark) line('Remarks: '+card.remark,80,1580,24);
    line('Published result   |   Page '+(page+1)+' of '+count,80,1660,24);
    const image=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',0.94).split(',')[1]),v=>v.charCodeAt(0));
    const id=3+page*3;
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Card '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
    offsets[id+1]=size;
    append((id+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>\nstream\n');
    append(image);append('\nendstream\nendobj\n');
    const draw='q 595 0 0 842 0 0 cm /Card Do Q';
    object(id+2,'<< /Length '+draw.length+' >>\nstream\n'+draw+'\nendstream');
  }
  const xref=size;
  append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(n=>append(String(n).padStart(10,'0')+' 00000 n \n'));
  append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(chunks,{type:'application/pdf'}));
  a.download='report-card.pdf';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};

window.printExamCards=function({exam,card,cards},school,campus,year) {
  const root=document.createElement('div');
  root.id='examPrint';
  const add=(parent,tag,value)=>{
    const el=document.createElement(tag);
    if (value!=null) el.textContent=value;
    parent.append(el);
    return el;
  };
  function table(parent,head,rows) {
    const grid=add(parent,'table');
    const header=add(add(grid,'thead'),'tr');
    head.forEach(v=>add(header,'th',v));
    const body=add(grid,'tbody');
    for (const values of rows) {
      const tr=add(body,'tr');
      values.forEach(v=>add(tr,'td',v));
    }
  }
  const percent=v=>v===null?'-':v+'%';
  for (const c of cards||[card]) {
    const page=add(root,'article');
    add(page,'h1',school);
    add(page,'p',[campus,year,'Report card'].join('  /  '));
    add(page,'h2',[exam.name,exam.term,exam.sectionName].join('  /  '));
    add(page,'h3',[c.name,c.admission].filter(Boolean).join('  /  '));
    table(page,['Subject','Component','Score','Max','Pass mark','Grade','Result'],
      c.rows.map(r=>[r.subject,r.component,r.value,r.max,r.pass,r.grade,r.status]));
    if (c.breakdown?.length) table(page,['Subject','Weighted %','Grade','Result'],
      c.breakdown.map(s=>[s.name,percent(s.percentage),s.grade,s.status]));
    const footer=add(page,'footer');
    add(footer,'h3','Total '+c.total+' / '+c.max+'     Weighted '+percent(c.percentage)+'     Grade '+c.grade+'     '+c.status);
    if (c.remark) add(footer,'p','Remarks: '+c.remark);
    if (exam.publishedAt) add(footer,'small','Published '+new Date(exam.publishedAt).toLocaleDateString('en-IN'));
    const signatures=add(footer,'div');
    for (const role of ['Class teacher','Principal','Parent / guardian']) add(signatures,'span',role);
  }
  document.getElementById(root.id)?.remove();
  document.body.append(root);
  window.addEventListener('afterprint',()=>root.remove(),{once:true});
  window.print();
};
