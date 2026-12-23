/* Office identity and financial planning. Values belong to the active account. */
'use strict';
const Office = {
  key(section) { return 'pra.office.' + section + '.' + (Account.session?.user?.id || 'local'); },
  read(section, fallback) {
    try { return JSON.parse(localStorage.getItem(this.key(section))) || fallback; }
    catch { return fallback; }
  },
  branding() { return this.read('branding', {name:'',logo:''}); },
  header(brand=this.branding()) {
    if (!brand.name && !brand.logo) return '';
    const logo=/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(brand.logo||'') ? brand.logo : '';
    return '<div class="office-letterhead" dir="rtl"><strong>'+esc(brand.name||'')+'</strong>'+
      (logo?'<img alt="לוגו המשרד" src="'+logo+'">':'')+'</div>';
  },
  wordHeader(D, brand=App.doc.branding) {
    if (!brand || (!brand.name && !brand.logo)) return {};
    const children=[new D.TextRun({text:brand.name||'',rightToLeft:true})];
    if (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(brand.logo||'')) {
      const bytes=Uint8Array.from(atob(brand.logo.split(',')[1]),c=>c.charCodeAt(0));
      children.push(new D.TextRun('  '),new D.ImageRun({type:'png',data:bytes,transformation:{width:brand.logoWidth||130,height:brand.logoHeight||55}}));
    }
    return {headers:{default:new D.Header({children:[new D.Paragraph({bidirectional:true,children})]})}};
  },
  signatureHTML(signature=App.doc.signature) {
    if(!signature||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature.image||''))return '';
    return '<div class="office-signature" dir="rtl"><p>'+esc(signature.name||'')+'</p><img alt="חתימה" src="'+signature.image+'"><p>'+esc(signature.date||'')+'</p></div>';
  },
  wordSignature(D) {
    const signature=App.doc.signature;
    if(!signature||!this.signatureHTML(signature))return [];
    const bytes=Uint8Array.from(atob(signature.image.split(',')[1]),c=>c.charCodeAt(0));
    return [new D.Paragraph({bidirectional:true,children:[new D.TextRun(signature.name||'')]}),
      new D.Paragraph({children:[new D.ImageRun({type:'png',data:bytes,transformation:{width:220,height:88}})]}),
      new D.Paragraph({children:[new D.TextRun(signature.date||'')]})];
  },
  mountSignature() {
    const button=document.createElement('button');button.className='tool';button.textContent='הוספת חתימה';
    $('.ws-toolbar').append(button);
    document.body.insertAdjacentHTML('beforeend',`<dialog id="office-sign-dialog" dir="rtl"><form method="dialog"><h2>חתימה על המסמך</h2>
      <label for="office-sign-name">שם החותם</label><input class="inp" id="office-sign-name" maxlength="160">
      <p>ציירו חתימה בעכבר או במגע. החתימה תצורף למסמך ולייצוא כייצוג חזותי. זהות החותם אינה מאומתת כאן.</p>
      <canvas id="office-sign-canvas" width="500" height="200" aria-label="משטח ציור חתימה"></canvas>
      <div class="actions"><button type="button" id="office-sign-remove" class="btn btn-outline">הסרת חתימה מהמסמך</button><button type="button" id="office-sign-clear" class="btn btn-outline">ניקוי</button><button type="button" id="office-sign-apply" class="btn btn-green">צירוף החתימה</button><button value="cancel" class="btn btn-outline">סגירה</button></div><p id="office-sign-status" role="status"></p></form></dialog>`);
    const canvas=$('#office-sign-canvas'),context=canvas.getContext('2d');
    let drawing=false,hasInk=false;
    const position=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];};
    canvas.onpointerdown=e=>{drawing=true;canvas.setPointerCapture(e.pointerId);context.beginPath();context.moveTo(...position(e));};
    canvas.onpointermove=e=>{if(!drawing)return;context.lineWidth=2;context.lineCap='round';context.strokeStyle='#17283d';context.lineTo(...position(e));context.stroke();hasInk=true;};
    canvas.onpointerup=canvas.onpointercancel=()=>{drawing=false;};
    $('#office-sign-remove').onclick=()=>{delete App.doc.signature;this.renderBrand();Workspace.changed();if(Workspace.save(true))$('#office-sign-dialog').close();};
    $('#office-sign-clear').onclick=()=>{context.clearRect(0,0,canvas.width,canvas.height);hasInk=false;};
    button.onclick=()=>{if(App.doc.court){toast('בכתבי בי־דין יש למקם חתימות ואימותים בשדות המתאימים לאחר הייצוא ל־Word.','bad');return;}$('#office-sign-name').value='';$('#office-sign-status').textContent='';$('#office-sign-clear').click();$('#office-sign-dialog').showModal();};
    $('#office-sign-apply').onclick=()=>{
      const name=$('#office-sign-name').value.trim();
      if(!name||!hasInk){$('#office-sign-status').textContent='יש להזין שם ולצייר חתימה.';return;}
      App.doc.signature={name,image:canvas.toDataURL('image/png'),date:new Date().toLocaleDateString('he-IL')};
      this.renderBrand();Workspace.changed();
      if(Workspace.save(true))$('#office-sign-dialog').close();
      else $('#office-sign-status').textContent='השמירה נכשלה. ייצאו את המסמך לפני סגירה.';
    };
  },
  renderBrand() {
    const oldSignature=document.getElementById('office-doc-signature');
    if(oldSignature)oldSignature.remove();
    const old=document.getElementById('office-doc-brand');
    if (old) old.remove();
    if (!App.doc.html) return;
    const el=document.createElement('div');
    el.id='office-doc-brand';
    el.innerHTML=this.header(App.doc.branding||{});
    $('#doc').before(el);
    const signature=document.createElement('div');signature.id='office-doc-signature';signature.innerHTML=this.signatureHTML();$('#doc').after(signature);
  },
  async logo(file) {
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>3*1024*1024)
      throw Error('בחרו PNG, JPG או WebP בגודל עד 3MB.');
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,520/bitmap.width,220/bitmap.height);
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    this.pendingLogo=canvas.toDataURL('image/png');
    const displayScale=Math.min(130/canvas.width,55/canvas.height);
    this.pendingWidth=canvas.width*displayScale;this.pendingHeight=canvas.height*displayScale;
    $('#office-brand-preview').innerHTML=this.header({name:$('#office-name').value,logo:this.pendingLogo});
  },
  mount() {
    VIEW_TITLE.office='המשרד שלי';
    const nav=document.createElement('button');
    nav.className='rail-btn';nav.dataset.view='office';
    nav.innerHTML=svg('building')+'<span class="rail-label">המשרד שלי</span>';
    nav.onclick=()=>{this.load();Router.to('office');};
    $('.rail-gap').before(nav);
    $('.canvas').insertAdjacentHTML('beforeend',`<section class="view" id="v-office"><div class="scroller"><div class="office-panel">
      <h2>המשרד שלי</h2><fieldset><legend>מיתוג המסמכים</legend>
      <label for="office-name">שם המשרד או החברה</label><input id="office-name" class="inp" maxlength="160">
      <label for="office-logo">לוגו למסמכים ולתוכניות עסקיות</label><input id="office-logo" type="file" accept="image/png,image/jpeg,image/webp">
      <div id="office-brand-preview"></div><div class="actions"><button class="btn btn-green" id="office-brand-save">שמירת המיתוג</button><button class="btn btn-outline" id="office-logo-clear">הסרת הלוגו</button></div>
      <p>המיתוג מצורף למסמכים חדשים. במסמך פתוח ניתן לעדכן אותו דרך כפתור ״מיתוג המשרד״. ההגדרות נשמרות בדפדפן ובחשבון הנוכחי.</p>
      <p id="office-status" role="status"></p></fieldset>
    </div></div></section>`);
    $('#office-logo').onchange=async e=>{
      try { await this.logo(e.target.files[0]); }
      catch(err) { $('#office-status').textContent=err.message; }
    };
    $('#office-logo-clear').onclick=()=>{this.pendingLogo='';this.pendingHeight=55;$('#office-logo').value='';$('#office-brand-preview').innerHTML=this.header({name:$('#office-name').value,logo:''});};
    $('#office-brand-save').onclick=()=>{
      try {
        localStorage.setItem(this.key('branding'),JSON.stringify({name:$('#office-name').value.trim(),logo:this.pendingLogo||'',logoWidth:this.pendingWidth||130,logoHeight:this.pendingHeight||55}));
        $('#office-status').textContent='המיתוג נשמר.';
      } catch { $('#office-status').textContent='השמירה נכשלה. נסו לוגו קטן יותר.'; }
    };
    const button=document.createElement('button');
    button.className='tool';button.textContent='מיתוג המשרד';
    button.onclick=()=>{
      App.doc.branding=this.branding();
      this.renderBrand();Workspace.changed();Workspace.save(true);
    };
    $('.ws-toolbar').append(button);
    const show=Workspace.show.bind(Workspace);
    Workspace.show=doc=>{
      const prepared={...doc,branding:doc.branding||(doc.id?{}:this.branding())};
      show(prepared);this.renderBrand();
    };
    this.load();
    Finance.mount();
    this.mountSignature();
  },
  load() {
    const brand=this.branding();
    this.pendingLogo=brand.logo;this.pendingHeight=brand.logoHeight;this.pendingWidth=brand.logoWidth;
    $('#office-name').value=brand.name;
    $('#office-brand-preview').innerHTML=this.header(brand);
    $('#office-status').textContent='';
  }
};

const Finance = {
  fields:[
    ['revenue','הכנסה בשנה הראשונה',0],['growth','צמיחה שנתית בהכנסות (%)',0],
    ['cost','עלות מכר מתוך ההכנסה (%)',0],['operating','הוצאות תפעול שנתיות',0],
    ['depreciation','פחת שנתי',0],['interest','הוצאות מימון שנתיות',0],
    ['tax','שיעור מס להנחת התכנון (%)',0],['investment','השקעה ראשונית',0],
    ['discount','שיעור היוון (%)',0]
  ],
  labels:['שנה','הכנסות','עלות מכר','רווח גולמי','הוצאות תפעול','EBITDA','פחת','רווח תפעולי','הוצאות מימון','רווח לפני מס','מס לפי הנחת התכנון','רווח נקי','תזרים לפני השקעות נוספות','תזרים מהוון'],
  input() {
    return Object.fromEntries(this.fields.map(([id])=>[id,Number($('#fin-'+id).value)]));
  },
  calculate(d) {
    return Array.from({length:5},(_,index)=>{
      const revenue=d.revenue*Math.pow(1+d.growth/100,index);
      const cost=revenue*d.cost/100;
      const gross=revenue-cost,ebitda=gross-d.operating;
      const operating=ebitda-d.depreciation,beforeTax=operating-d.interest;
      const tax=Math.max(0,beforeTax)*d.tax/100,net=beforeTax-tax;
      const cash=net+d.depreciation,discounted=cash/Math.pow(1+d.discount/100,index+1);
      return [index+1,revenue,cost,gross,d.operating,ebitda,d.depreciation,operating,d.interest,beforeTax,tax,net,cash,discounted];
    });
  },
  render() {
    const data=this.input(),years=this.calculate(data);
    const n=x=>Number(x).toLocaleString('he-IL',{maximumFractionDigits:0});
    $('#finance-results').innerHTML='<table><thead><tr><th>סעיף</th>'+years.map(y=>'<th>שנה '+y[0]+'</th>').join('')+'</tr></thead><tbody>'+
      this.labels.slice(1).map((label,i)=>'<tr><th>'+label+'</th>'+years.map(y=>'<td>'+n(y[i+1])+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    $('#finance-npv').textContent='ערך נוכחי נקי (NPV) לפי ההנחות — '+n(years.reduce((sum,y)=>sum+y[13],-data.investment))+' ₪';
  },
  mount() {
    const host=document.createElement('fieldset');
    host.id='finance-panel';host.dir='rtl';
    host.innerHTML='<legend>תחזית פיננסית לחמש שנים</legend><p>הזינו הנחות שנתיות בש״ח. עלות המכר מחושבת כאחוז מההכנסה, והוצאות התפעול, הפחת והמימון נשארות קבועות. שיעור המס הוא הנחת תכנון להזנה ולבדיקה. התזרים אינו כולל שינויים בהון חוזר, החזרי קרן או השקעות נוספות.</p><form id="finance-form"><div class="row2">'+
      this.fields.map(([id,label,value])=>'<div class="field"><label for="fin-'+id+'">'+label+'</label><input class="inp" id="fin-'+id+'" type="number" step="any" value="'+value+'" min="'+(id==='growth'?-99:0)+'" '+(['tax','cost'].includes(id)?'max="100"':'')+' required></div>').join('')+
      '</div><div class="actions"><button class="btn btn-green" type="submit">הורדת Excel עם נוסחאות</button><button class="btn btn-outline" type="button" id="finance-import">העתקת נתוני התוכנית</button></div></form><div class="office-finance-table" id="finance-results"></div><p id="finance-npv"></p><p id="finance-status" role="status"></p>';
    $('#v-plan .pad').append(host);
    $('#finance-form').oninput=()=>this.render();
    $('#finance-import').onclick=()=>{
      const number=id=>Number(val(id).replace(/[,₪\s]/g,''))||0;
      $('#fin-revenue').value=number('bp-rev');
      $('#fin-investment').value=number('bp-inv');
      this.render();
    };
    $('#finance-form').onsubmit=async e=>{
      e.preventDefault();
      try { await this.download();$('#finance-status').textContent='קובץ Excel נוצר עם הנחות ונוסחאות לעריכה.'; }
      catch(err) { $('#finance-status').textContent='הייצוא נכשל: '+err.message; }
    };
    this.render();
  },
  async download() {
    const d=this.input(),years=this.calculate(d);
    const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
    const cell=(ref,value,formula)=>formula?'<c r="'+ref+'"><f>'+xml(formula)+'</f><v>'+value+'</v></c>':
      typeof value==='number'?'<c r="'+ref+'"><v>'+value+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t>'+xml(value)+'</t></is></c>';
    const row=(index,cells)=>'<row r="'+index+'">'+cells.join('')+'</row>';
    const assumptions=this.fields.map(([id,label],i)=>row(i+2,[cell('A'+(i+2),label),cell('B'+(i+2),d[id])]));
    const rows=[row(1,[cell('A1','הנחות תכנון בש״ח'),cell('B1',val('bp-co')||'תוכנית פיננסית')]),...assumptions,
      row(12,[cell('A12','כל ההוצאות שנתיות; שיעורי צמיחה, עלות מכר, מס והיוון באחוזים.')]),
      row(13,[cell('A13','תזרים ללא הון חוזר, החזרי קרן והשקעות נוספות. יש להתאים להנחות העסק.')]),
      row(15,[cell('A15','סעיף'),...years.map((y,i)=>cell(String.fromCharCode(66+i)+'15','שנה '+y[0]))])];
    for(let r=16;r<=28;r++) {
      rows.push(row(r,[cell('A'+r,this.labels[r-15]),...years.map((y,i)=>{
        const col=String.fromCharCode(66+i),prev=String.fromCharCode(65+i);
        const formulas={
          16:i===0?'$B$2':prev+'16*(1+$B$3/100)',17:col+'16*$B$4/100',
          18:col+'16-'+col+'17',19:'$B$5',20:col+'18-'+col+'19',21:'$B$6',
          22:col+'20-'+col+'21',23:'$B$7',24:col+'22-'+col+'23',
          25:'MAX(0,'+col+'24)*$B$8/100',26:col+'24-'+col+'25',
          27:col+'26+'+col+'21',28:col+'27/(1+$B$10/100)^'+(i+1)
        };
        return cell(col+r,y[r-15],formulas[r]);
      })]));
    }
    rows.push(row(30,[cell('A30','NPV'),cell('B30',years.reduce((s,y)=>s+y[13],-d.investment),'SUM(B28:F28)-$B$9')]));
    const files={
      '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="תחזית פיננסית" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>',
      'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="15" topLeftCell="A16" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="6" width="20" customWidth="1"/></cols><sheetData>'+rows.join('')+'</sheetData></worksheet>'
    };
    Doc.download(OfficeZip.pack(files),'Paralegal-Financial-Plan.xlsx');
  }
};

/* ZIP store method for the small XML-only workbook, with standard CRC-32 checksums. */
const OfficeZip = {
  pack(files) {
    const encoder=new TextEncoder(),chunks=[],directory=[];
    let offset=0,directorySize=0;
    const header=(size)=>new Uint8Array(size);
    const crc32=bytes=>{
      let crc=0xffffffff;
      for(const byte of bytes) {
        crc^=byte;
        for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      return (crc^0xffffffff)>>>0;
    };
    for(const [path,content] of Object.entries(files)) {
      const name=encoder.encode(path),data=encoder.encode(content),crc=crc32(data);
      const local=header(30),view=new DataView(local.buffer);
      view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);
      view.setUint32(14,crc,true);view.setUint32(18,data.length,true);view.setUint32(22,data.length,true);view.setUint16(26,name.length,true);
      chunks.push(local,name,data);
      const central=header(46),cv=new DataView(central.buffer);
      cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
      cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);
      directory.push(central,name);directorySize+=central.length+name.length;
      offset+=local.length+name.length+data.length;
    }
    const end=header(22),ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true);ev.setUint16(8,directory.length/2,true);ev.setUint16(10,directory.length/2,true);
    ev.setUint32(12,directorySize,true);ev.setUint32(16,offset,true);
    return new Blob([...chunks,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
};
if(typeof document!=='undefined') {
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>Office.mount());
  else Office.mount();
}
if(typeof module!=='undefined')module.exports={Office,Finance,OfficeZip};
