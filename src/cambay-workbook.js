import ExcelJS from 'exceljs';

export function exportDate(date) {
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const value=part=>parts.find(p=>p.type===part).value;
 return [value('year'),value('month'),value('day')].join('-');
}

const clean=value=>value==null?null:String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').slice(0,32767);
const number=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
const asDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?new Date(value+'T00:00:00Z'):null;
const fill=argb=>({type:'pattern',pattern:'solid',fgColor:{argb}});

export async function createCambayWorkbook(records, now=new Date()) {
 const book=new ExcelJS.Workbook();
 book.creator='ZNP Packaging';
 const sheet=book.addWorksheet('In transit',{
  views:[{state:'frozen',ySplit:7,showGridLines:false}],
  pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:7'}
 });
 sheet.columns=[{width:3},{width:19},{width:17},{width:18},{width:18},{width:42},{width:19}];
 sheet.getCell('B2').value='Cambay | Orders in transit';
 sheet.getCell('B2').font={name:'Calibri',size:16,bold:true,color:{argb:'FF233B50'}};
 sheet.getRow(2).height=25;
 sheet.getCell('B3').value='Export date: '+exportDate(now)+' (Europe/Amsterdam)';
 sheet.getCell('B5').value='Blank PO or ETA = not recorded. Verify blank PO numbers before sending.';
 for(const addr of ['B3','B5'])sheet.getCell(addr).font={name:'Calibri',size:10,italic:true,color:{argb:'FF566C7C'}};
 const headers=['Container No.','ETA Rotterdam','PO No.','Item No.','Description','Quantity (pcs)'];
 sheet.getRow(7).values=[null,...headers];sheet.getRow(7).height=20;
 for(let col=2;col<=7;col++){
  const c=sheet.getCell(7,col);
  c.fill=fill('FF233B50');c.font={name:'Calibri',size:11,bold:true,color:{argb:'FFFFFFFF'}};
  c.alignment={horizontal:'center',vertical:'middle'};
 }
 let previous, grouping=0;
 records.forEach((item,i)=>{
  const change=item.container_number!==previous;
  if(change)grouping+=1;
  previous=item.container_number;
  const n=8+i;
  const row=sheet.getRow(n);
  row.values=[null,clean(item.container_number),asDate(item.eta),clean(item.order_number),clean(item.article_number),clean(item.description),number(item.quantity)];
  row.height=18;
  for(let col=2;col<=7;col++){
   const cell=row.getCell(col);
   cell.font={name:'Calibri',size:11,color:{argb:'FF263B4D'}};
   cell.alignment={vertical:'middle',horizontal:col===7?'right':col===3?'center':'left'};
   if(grouping%2===1)cell.fill=fill('FFF0F5F8');
   if(change)cell.border={top:{style:'thin',color:{argb:'FFADC3D1'}}};
  }
  row.getCell(3).numFmt='dd-mmm-yyyy';
  row.getCell(4).numFmt='@';row.getCell(5).numFmt='@';
  if(!String(item.order_number??'').trim())row.getCell(4).fill=fill('FFFFF2D3');
  const g=row.getCell(7);g.numFmt=Number.isInteger(g.value)?'#,##0':'#,##0.00########';
 });
 sheet.autoFilter={from:'B7',to:'G'+(7+records.length)};
 return book.xlsx.writeBuffer();
}
