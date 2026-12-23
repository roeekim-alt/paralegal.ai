/* Bounded spreadsheet tools. Never execute model-generated JavaScript or macros. */
(function(root){
'use strict';
const LIMIT=10000;
function address(ref){
 const m=/^\$?([A-Z]{1,3})\$?([1-9]\d{0,3})$/i.exec(String(ref));
 if(!m)throw Error('Invalid cell address');
 const col=[...m[1].toUpperCase()].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0),row=Number(m[2]);
 if(col>100||row>5000)throw Error('Cell outside supported area (100 columns / 5000 rows)');
 return {col,row,key:m[1].toUpperCase()+row};
}
function column(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;}
function range(ref,max=500){const [a,b=a]=String(ref).split(':');if(String(ref).split(':').length>2)throw Error('Invalid range');const x=address(a),y=address(b);if(y.row<x.row||y.col<x.col||(y.row-x.row+1)*(y.col-x.col+1)>max)throw Error('Range too large or reversed');const out=[];for(let r=x.row;r<=y.row;r++)for(let c=x.col;c<=y.col;c++)out.push(column(c)+r);return out;}
function finite(n){if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1e100)throw Error('Non-finite or excessive numeric result');return n;}
function expression(input,resolve=()=>{throw Error('Cell reference unavailable');}){
 const src=String(input).replace(/^=/,'').toUpperCase();if(src.length>1000)throw Error('Formula too long');
 const tokens=[];let pos=0;
 while(pos<src.length){if(/\s/.test(src[pos])){pos++;continue;}const m=/^(?:\d+(?:\.\d*)?(?:E[+-]?\d+)?|\.\d+|\$?[A-Z]+\$?\d+|[A-Z]+|[+\-*/^(),:%])/.exec(src.slice(pos));if(!m)throw Error('Unsupported formula syntax');tokens.push(m[0]);pos+=m[0].length;}
 let i=0,depth=0;const peek=()=>tokens[i],take=()=>tokens[i++];
 function atom(){if(++depth>50)throw Error('Formula nesting limit');let n,t=take();
 if(t==='+'||t==='-')n=(t==='-'?-1:1)*atom();
 else if(t==='('){n=add();if(take()!==')')throw Error('Missing )');}
 else if(t&&/^(?:\d|\.)/.test(t))n=Number(t);
 else if(t&&/^\$?[A-Z]+\$?\d+$/.test(t)){n=resolve(address(t).key);}
 else if(['SUM','AVERAGE','MIN','MAX','ROUND','ABS'].includes(t)){
  if(take()!=='(')throw Error('Expected (');const args=[];
  if(peek()!==')')while(true){
   if(/^\$?[A-Z]+\$?\d+$/.test(peek()||'')&&tokens[i+1]===':'){const a=take();take();const b=take();args.push(...range(a+':'+b,LIMIT).map(resolve));}else args.push(add());
   if(peek()!==',')break;take();
  }
  if(take()!==')')throw Error('Expected )');
  if(!args.length)throw Error('Empty function');
  if(t==='SUM')n=args.reduce((a,b)=>a+b,0);
  if(t==='AVERAGE')n=args.reduce((a,b)=>a+b,0)/args.length;
  if(t==='MIN')n=Math.min(...args);if(t==='MAX')n=Math.max(...args);
  if(t==='ABS'){if(args.length!==1)throw Error('ABS expects one argument');n=Math.abs(args[0]);}
  if(t==='ROUND'){if(args.length!==2||!Number.isInteger(args[1])||Math.abs(args[1])>12)throw Error('ROUND precision unsupported');const p=10**args[1];n=Math.sign(args[0])*Math.floor(Math.abs(args[0])*p+0.5+Number.EPSILON*Math.abs(args[0])*p)/p;}
 }else throw Error('Unsupported function or operand: '+t);
 while(peek()==='%'){take();n/=100;}depth--;return finite(n);
 }
 function power(){let n=atom();while(peek()==='^'){take();n=n**atom();}return finite(n);}
 function mul(){let n=power();while(['*','/'].includes(peek())){const op=take(),v=power();if(op==='/'&&v===0)throw Error('Division by zero');n=op==='*'?n*v:n/v;}return finite(n);}
 function add(){let n=mul();while(['+','-'].includes(peek())){const op=take(),v=mul();n=op==='+'?n+v:n-v;}return finite(n);}
 const result=add();if(i!==tokens.length)throw Error('Unsupported trailing formula');return result;
}
function value(sheet,ref,seen=new Set(),budget={n:0}){
 if(++budget.n>20000||seen.size>80)throw Error('Calculation dependency limit');const key=address(ref).key;
 if(seen.has(key))throw Error('Circular reference: '+key);const c=sheet.cells[key];
 if(!c)return 0;if(c.error)throw Error(c.error);if(c.formula){const next=new Set(seen);next.add(key);return expression(c.formula,r=>value(sheet,r,next,budget));}
 if(typeof c.value!=='number')throw Error('Non-numeric cell: '+key);return finite(c.value);
}
function inspect(sheet,ref){const key=address(ref).key,c=sheet.cells[key]||{value:null};let computed,error;try{computed=value(sheet,key);}catch(e){error=e.message;}return {cell:key,...c,...(computed===undefined?{}:{computed}),...(error?{calculationError:error}:{})};}
function zipBudget(buffer){const b=new DataView(buffer);let start=-1;for(let i=b.byteLength-22;i>=Math.max(0,b.byteLength-65557);i--)if(b.getUint32(i,true)===0x06054b50){start=i;break;}if(start<0)throw Error('Invalid XLSX archive');const count=b.getUint16(start+10,true);let at=b.getUint32(start+16,true),total=0;if(count>3000)throw Error('Archive has too many entries');for(let i=0;i<count;i++){if(at+46>b.byteLength||b.getUint32(at,true)!==0x02014b50)throw Error('Invalid ZIP directory');total+=b.getUint32(at+24,true);if(total>25*1024*1024)throw Error('Expanded workbook exceeds 25MB');at+=46+b.getUint16(at+28,true)+b.getUint16(at+30,true)+b.getUint16(at+32,true);}}
async function read(file,Excel=root.ExcelJS){
 if(file.size>8*1024*1024)throw Error('Workbook exceeds 8MB');const buffer=await file.arrayBuffer();zipBudget(buffer);
 const wb=new Excel.Workbook();await wb.xlsx.load(buffer);if(wb.worksheets.length>20)throw Error('Maximum 20 sheets');const sheets=[];let count=0;
 wb.eachSheet(ws=>{const sheet={name:ws.name,cells:{}};ws.eachRow(row=>row.eachCell(cell=>{
  if(++count>LIMIT)throw Error('Maximum 10,000 populated cells');const key=address(cell.address).key,v=cell.value;let c;
  if(v&&typeof v==='object'&&('formula'in v||'sharedFormula'in v))c={formula:cell.formula,cached:v.result??null};
  else if(v instanceof Date)c={value:v.toISOString()};
  else if(v&&typeof v==='object')c=v.error?{error:v.error}:{value:cell.text};
  else c={value:v};if(typeof c.value==='string'&&c.value.length>4000)throw Error('Cell text exceeds 4000 characters');sheet.cells[key]=c;
 }));sheets.push(sheet);});return {name:file.name,sheets};
}
function build(name,cells){
 if(!Array.isArray(cells)||!cells.length||cells.length>1000)throw Error('Provide 1–1000 cells');const sheet={name:String(name||'Results').slice(0,31).replace(/[\\/*?:\[\]]/g,'_'),cells:{}};
 for(const c of cells){const key=address(c.cell).key;if(Object.hasOwn(sheet.cells,key))throw Error('Duplicate cell '+key);if(c.formula!=null){if(typeof c.formula!=='string')throw Error('Invalid formula');sheet.cells[key]={formula:c.formula.replace(/^=/,'')};}else{if(!['number','string'].includes(typeof c.value))throw Error('Cell must be number or text');if(typeof c.value==='string'&&c.value.length>4000)throw Error('Text too long');if(typeof c.value==='number')finite(c.value);sheet.cells[key]={value:c.value};}}
 for(const [key,c]of Object.entries(sheet.cells))if(c.formula)c.cached=value(sheet,key);
 return sheet;
}
async function write(sheets,language,Excel=root.ExcelJS){const wb=new Excel.Workbook();for(const s of sheets){const ws=wb.addWorksheet(s.name,{views:[{rightToLeft:language==='he'}]});for(const [ref,c] of Object.entries(s.cells)){const cell=ws.getCell(ref);cell.value=c.formula?{formula:c.formula,result:value(s,ref)}:c.value;cell.alignment={readingOrder:language==='he'?'rtl':'ltr'};}ws.columns.forEach(c=>c.width=22);}return wb.xlsx.writeBuffer();}
const api={address,range,expression,value,inspect,read,build,write,zipBudget};root.PRAAgentSheets=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
