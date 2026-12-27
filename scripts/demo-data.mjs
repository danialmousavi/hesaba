import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import DateObjectModule from "react-date-object";
import persian from "react-date-object/calendars/persian.js";
import gregorian from "react-date-object/calendars/gregorian.js";

const DateObject = DateObjectModule.default ?? DateObjectModule;
const id = () => "c" + randomUUID().replaceAll("-", "");
const millions = n => String(n * 1_000_000);

export async function setupDemo(db,base,credentials,desktop=false) {
  const signup = await fetch(base + "/api/auth/sign-up/email", {
    method:"POST", headers:{origin:base,"content-type":"application/json"},
    body:JSON.stringify({name:"سارا کیانی", ...credentials}),
  });
  assert.equal(signup.status, 200, "ساخت حساب آزمایشی انجام نشد.");
  const {user} = await signup.json();
  const cookie = signup.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
  const org = id();
  await db.query('INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ($1,$2,$3,now())',[org,"فناوری آفتاب","aftab-demo"]);
  await db.query('INSERT INTO "Membership" (id,"userId","organizationId",role,"updatedAt") VALUES ($1,$2,$3,$4,now())',[id(),user.id,org,"ADMIN"]);

  async function api(path, data, method=data?"POST":"GET") {
    const res=await fetch(base+"/api/"+path,{
      method,headers:{cookie,origin:base,"x-expected-organization-id":org,"content-type":"application/json"},
      body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(20000),
    });
    const body=await res.json();
    if(!res.ok) throw new Error(path+" · "+res.status+" · "+(body.error || "خطا در ساخت دادهٔ نمونه"));
    return body;
  }
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date());
  const start=new DateObject({date:today,format:"YYYY-MM-DD",calendar:gregorian}).convert(persian).setDay(1).subtract(5,"month");
  const iso=d=>new DateObject(d).convert(gregorian).format("YYYY-MM-DD");
  const date=month=>iso(new DateObject(start).add(month,"month"));
  const {year}=await api("fiscal-years",{name:"دورهٔ مالی آفتاب",startDate:date(0),endDate:iso(new DateObject(start).add(1,"year").subtract(1,"day"))});
  const fiscalYearId=year.id;

  async function account(code,name,type) {
    return (await api("ledger-accounts",{code,name,type,parentId:null})).account.id;
  }
  const cash=await account("101","صندوق","ASSET");
  const bank=await account("102","بانک ملت","ASSET");
  const stock=await account("103","موجودی کالا","ASSET");
  const revenue=await account("401","فروش کالا","REVENUE");
  const services=await account("402","درآمد خدمات","REVENUE");
  const rent=await account("501","اجاره دفتر","EXPENSE");
  await account("502","هزینه تبلیغات","EXPENSE");
  await account("301","سرمایه","EQUITY");

  async function party(name,phone,code,supplier=false) {
    const {party}=await api("parties",{name,phone,isCustomer:!supplier,isSupplier:supplier});
    const accountId=await account(code,name,supplier?"LIABILITY":"ASSET");
    await api("parties/"+party.id+"/accounts",{purpose:supplier?"PAYABLE":"RECEIVABLE",accountId},"PUT");
    return party.id;
  }
  const ali=await party("علی محمدی","09120000001","111");
  const rezaei=await party("علی رضایی","09120000002","112");
  const baran=await party("فروشگاه باران","09120000003","113");
  const supplier=await party("شرکت پارس","09120000004","201",true);
  async function product(code,name,sale,purchase) {
    return (await api("products",{code,name,type:purchase?"GOODS":"SERVICE",unit:purchase?"عدد":"ساعت",
      salePrice:millions(sale),purchasePrice:purchase?millions(purchase):null})).product.id;
  }
  const printer=await product("P101","چاپگر اداری",100,80);
  const keys=await product("P102","صفحه کلید",20,15);
  await product("P103","لپ‌تاپ ایسوس",400,340);
  const support=await product("S101","پشتیبانی شبکه",20);
  const line=(productId,quantity,price)=>({productId,quantity:String(quantity),unitPrice:millions(price),discountAmount:"0",taxAmount:"0"});
  async function sale(customerId,month,item,received,accountId=revenue) {
    const {invoice}=await api("invoices",{fiscalYearId,customerId,date:date(month),lines:[item]});
    await api("invoices/"+invoice.id+"/issue",{revision:invoice.revision,revenueAccountId:accountId,taxAccountId:null});
    if(received) {
      const amount=millions(received);
      await api("receipts",{requestKey:randomUUID(),fiscalYearId,partyId:customerId,date:date(month),amount,
        method:"BANK_TRANSFER",settlementAccountId:bank,allocations:[{invoiceId:invoice.id,amount}]});
    }
    return invoice.id;
  }
  await sale(baran,0,line(support,3,20),60,services);
  await sale(rezaei,2,line(keys,4,20),0);
  const invoiceId=await sale(ali,5,line(printer,2,100),50);
  await api("invoices",{fiscalYearId,customerId:baran,date:today,lines:[line(keys,2,20),line(support,1,20)]});
  const {invoice:purchase}=await api("purchase-invoices",{fiscalYearId,supplierId:supplier,supplierReference:"A-204",date:date(1),
    taxAccountId:null,lines:[{...line(keys,4,15),debitAccountId:stock}]});
  await api("purchase-invoices/"+purchase.id+"/post",{});
  await api("supplier-payments",{requestKey:randomUUID(),fiscalYearId,partyId:supplier,date:date(2),amount:millions(20),
    method:"BANK_TRANSFER",settlementAccountId:bank});
  for(const [month,income,expense] of [[1,40,10],[3,60,20],[4,80,30]]) {
    for(const type of ["INCOME","EXPENSE"]) {
      const earned=type==="INCOME";
      const {transaction}=await api("transactions",{type,fiscalYearId,date:date(month),description:earned?"قرارداد پشتیبانی":"اجاره دفتر",
        amount:millions(earned?income:expense),paymentMethod:"CASH",categoryAccountId:earned?services:rent,settlementAccountId:cash});
      await api("transactions/"+transaction.id+"/post",{});
    }
  }

  const ask=async message=>(await api("ai/chat",{message,fiscalYearId,interactive:true})).report;
  const summary=await ask("خلاصه عملکرد این سال را بگو");
  assert.deepEqual(summary.totals,{revenue:millions(520),expenses:millions(60),profit:millions(460)});
  const trial=await ask("تراز آزمایشی را نشان بده");
  assert.equal(trial.totals.debit,trial.totals.credit);
  assert.notEqual(trial.totals.debit,"0");
  assert.equal((await ask("این ماه چقدر سود کردم؟")).profit,millions(200));
  const chat = (message, reportContext) => api("ai/chat", {message, reportContext, fiscalYearId, interactive:true});
  const combined = await chat("سود و تراز این ماه");
  assert.ok(combined.content.includes("۲۰۰٬۰۰۰٬۰۰۰ ریال") && combined.content.includes("جمع بدهکار"));
  assert.equal(combined.sections[0].report.totals.profit, millions(200));
  assert.equal(combined.sections[1].report.totals.debit, combined.sections[1].report.totals.credit);
  const previous = await chat("ماه قبل چی؟", combined.reportContext);
  assert.equal(previous.sections.length, 2);
  assert.equal(previous.report.profit, millions(50));
  const compare = await chat("با ماه قبل مقایسه کن", combined.reportContext);
  assert.equal(compare.sections.length, 4);
  assert.ok(compare.tips.some(t => t.includes("۱۵۰٬۰۰۰٬۰۰۰ ریال افزایش")));
  const stale = await chat("ماه قبل چی؟", {...combined.reportContext, fiscalYearId:id()});
  assert.equal(stale.kind, "message");
  const balances = await chat("بدهکاران و طلبکاران");
  assert.equal(balances.sections.length, 2);
  assert.ok(balances.sections[1].content.includes("۴۰٬۰۰۰٬۰۰۰"));
  assert.equal((await chat("فاکتور بساز و یک هزینه ثبت کن")).kind, "message");
  const debtors=await ask("بیشترین بدهکارم کیه؟");
  assert.equal(debtors.rows[0].name,"علی محمدی");
  assert.equal(debtors.rows[0].balance,millions(150));
  assert.equal((await ask("طلبکاران را نشان بده")).total,millions(40));
  for (const route of ["dashboard","dashboard/assistant","dashboard/invoices","dashboard/reports/profit-loss"]) {
    const res=await fetch(base+"/"+route,{headers:{cookie},redirect:"manual"});
    assert.equal(res.status,200,route);
    await res.text();
  }
  const status=await api("ai/status").catch(error=>({error:error.message}));
  let fixture;
  if (desktop) {
    const {entry}=await api("journal-entries",{fiscalYearId,number:900,date:today,description:"آزمون ویرایش",
      lines:[{accountId:cash,debit:"100",credit:"0"},{accountId:bank,debit:"0",credit:"100"}]});
    fixture={invoiceId, entryId:entry.id};
  }
  return {status,posted:summary.postedCount,fixture};
}
