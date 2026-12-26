export const entryActions = ["CREATE_PARTY", "CREATE_PRODUCT", "INCOME", "EXPENSE", "RECEIPT", "SUPPLIER_PAYMENT"] as const;
export type EntryAction = typeof entryActions[number];
export type EntrySeed = { fields?: Record<string, string>; partyQuery?: string; amountHint?: string };

export const normalizeEntry = (text: string) => text.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16))
  .replace(/ك/g,"ک").replace(/ي/g,"ی").replace(/\u200c/g," ").replace(/\s+/g," ").trim();

const words: Record<string,number> = {یک:1,یه:1,دو:2,سه:3,چهار:4,پنج:5,شش:6,هفت:7,هشت:8,نه:9,ده:10,یازده:11,دوازده:12,پانزده:15,بیست:20,سی:30,چهل:40,پنجاه:50,شصت:60,هفتاد:70,هشتاد:80,نود:90,صد:100,دویست:200,سیصد:300,چهارصد:400,پانصد:500};
const scales: Record<string,bigint> = {هزار:1000n,میلیون:1000000n,میلیارد:1000000000n};
const numeric = "(?:\\d{1,3}(?:[,٬،]\\d{3})+|\\d+)(?:[.٫]\\d+)?";
const number = "(?:" + numeric + "|" + Object.keys(words).join("|") + ")";
const price = new RegExp("^("+number+")\\s*(هزار|میلیون|میلیارد)?\\s*(ریال|تومان|تومن)?$");
const amountInText = new RegExp("(?:^|\\s)("+number+"\\s*(?:(?:هزار|میلیون|میلیارد)\\s*(?:تومان|تومن|ریال)?|تومان|تومن|ریال))(?=\\s|$|[،,.])","g");

export function entryMoney(raw: string, defaultUnit?: "ریال" | "تومان") {
  const match = normalizeEntry(raw).match(price);
  if (!match) return null;
  const [,value,scale,unit=defaultUnit] = match;
  const parts = (words[value]?.toString() ?? value.replace(/[,٬،]/g,"")).split(/[.٫]/);
  if (parts.join("").length > 24) return null;
  const fraction = 10n ** BigInt(parts[1]?.length ?? 0);
  const total = BigInt(parts.join("")) * (scales[scale] ?? 1n) * (unit && unit !== "ریال" ? 10n : 1n);
  if (total % fraction || (total/fraction).toString().length > 20) return null;
  return { rial:(total/fraction).toString(), needsUnit: !unit };
}

export function detectEntry(raw:string): EntryAction | null {
  const text = normalizeEntry(raw);
  if (/چگونه|چطور|چیست|چیه|راهنما|ویرایش|حذف|گزارش|ثبت شده|ثبت کردم|[؟?]|کجاست|نکن|نمی خواهم|نمی خوام|لغو|فاکتور خرید|اتصال|وصل کن|حساب (?:پرداختنی|دریافتنی)/.test(text)) return null;
  const command = /ثبت|بساز|ایجاد|تعریف|اضافه|بزن|پیش نویس|پیشنویس|وارد کن/.test(text);
  if (/دریافت|وصول|گرفتم/.test(text) && (command || /کردم|گرفتم|شد/.test(text)) && !/درآمد/.test(text)) return "RECEIPT";
  if (/پرداخت|دادم|واریز/.test(text) && (command || /کردم|دادم|شد/.test(text)) && !/هزینه|بابت/.test(text)
    && /(?:^| )به |ت[اأ]مین ?کننده|پرداختنی/.test(text)) return "SUPPLIER_PAYMENT";
  if (/فاکتور/.test(text)) return null;
  if (/پرداخت|دریافت/.test(text) && !/هزینه|درآمد|بابت/.test(text)) return null;
  if (command && /مشتری|شخص|ت[اأ]مین ?کننده|طرف حساب/.test(text)) return "CREATE_PARTY";
  if (command && /کالا|محصول|خدمت|خدمات|قیمت فروش|با قیمت/.test(text) && !/درآمد|هزینه/.test(text)) return "CREATE_PRODUCT";
  if ((command || /داشتم|کسب کردم|واریز شد/.test(text)) && /درآمد/.test(text)) return "INCOME";
  if ((command || /کردم|دادم|داشتم/.test(text)) && /هزینه|خرج|بابت .+(?:پرداخت|دادم)/.test(text)) return "EXPENSE";
  return null;
}

function cleanName(value: string) {
  return value.split(/(?:،|,| با | به (?:عنوان|مبلغ)| تلفن| شماره| موبایل| ایمیل| کد | واحد | قیمت | رو | را | ثبت| بساز| ایجاد| اضافه| تعریف)/)[0]
    .replace(/^(?:(?:یه|یک|جدید|به نام|به اسم|بنام|با نام|نام|با اسم) )+/,"").replace(/^(?:جدید|کن|بزن|ثبت کن|بساز|ایجاد کن|تعریف کن|اضافه کن)$/,"").trim();
}

export function extractEntry(action: EntryAction, message: string): EntrySeed {
  const text = normalizeEntry(message).replace(/[.!]+$/,"");
  const fields: Record<string,string> = {};
  const seed: EntrySeed = {fields};
  if (action === "CREATE_PARTY") {
    const customer = text.includes("مشتری"), supplier = /ت[اأ]مین ?کننده/.test(text);
    if (customer || supplier) fields.role = customer && supplier ? "BOTH" : customer ? "CUSTOMER" : "SUPPLIER";
    const name = text.match(/(?:به نام|به اسم|بنام|با نام|با اسم) (.+)/)?.[1]
      ?? text.match(/^(.+?) (?:رو |را )?(?:به عنوان )?(?:ت[اأ]مین ?کننده|مشتری) ثبت/)?.[1]
      ?? text.match(/(?:مشتری|شخص|طرف حساب|ت[اأ]مین ?کننده) (.+)/)?.[1];
    if (name && !/^(?:یک|یه|ثبت|ایجاد|و)$/.test(name) && cleanName(name)) fields.name = cleanName(name);
    const phone = text.match(/(?:تلفن|موبایل|شماره(?: تماس)?)[: ]+(\+?\d{5,15})/);
    if (phone) fields.phone = phone[1];
    const email = text.match(/[\w.+-]+@[\w.-]+\.\w+/);
    if (email) fields.email = email[0];
    return seed;
  }
  const amounts = Array.from(text.matchAll(amountInText));
  if (amounts.length === 1 && !/(?:منفی| و|[-−])\s*$/.test(text.slice(0,amounts[0].index).trimEnd())
    && !/(هزار|میلیون|میلیارد)\s+و\s|(?:هزار|میلیون|میلیارد)\s+\d|تومان\s+و/.test(text)) {
    const raw = amounts[0][1].trim();
    const parsed = entryMoney(raw);
    if (parsed?.needsUnit) seed.amountHint = raw;
    else if (parsed) fields[action === "CREATE_PRODUCT" ? "salePrice" : "amount"] = parsed.rial;
  }
  if (action === "CREATE_PRODUCT") {
    if (/خدمت|خدمات/.test(text)) fields.type = "SERVICE";
    else if (/کالا|محصول/.test(text)) fields.type = "GOODS";
    fields.name = cleanName(text.replace(/^(?:(?:یک|یه|ثبت|ایجاد|کالا|کالای|محصول|خدمت|خدمات|جدید) )+/,""));
    if (!fields.name) delete fields.name;
    const code = text.match(/(?:^| )کد[: ]+([^\s،,]+)/), unit = text.match(/(?:^| )واحد[: ]+([^\s،,]+)/);
    if (code) fields.code = code[1];
    if (unit) fields.unit = unit[1];
    if (/قیمت خرید/.test(text)) { delete fields.salePrice; delete seed.amountHint; }
    return seed;
  }
  const recipient = action === "RECEIPT" ? "از" : "به";
  if (action === "RECEIPT" || action === "SUPPLIER_PAYMENT") {
    const before = amounts.length ? text.replace(amounts[0][0]," | ") : text;
    const person = before.split(new RegExp("(?:^| )"+recipient+" "))[1]?.replace(/^(?:مشتری|ت[اأ]مین ?کننده) /,"")
      .split(/\|| به مبلغ| مبلغ| بابت| با | نقدی| دریافت| پرداخت| واریز| گرفتم| دادم| ثبت|،/)[0].trim();
    if (person && !/^(?:مشتری|ت[اأ]مین ?کننده|مبلغ|ثبت کن|بزن|ایجاد کن|بساز)$/.test(person)) seed.partyQuery = person;
  }
  const description = text.match(/بابت (.+?)(?: پرداخت| دریافت| واریز| کردم| ثبت| دادم|$)/)?.[1];
  if (description) fields.description = description;
  if (/نقدی|نقدا/.test(text)) fields.method = "CASH";
  else if (/انتقال بانکی|کارت به کارت/.test(text)) fields.method = "BANK_TRANSFER";
  if (text.includes("امروز") || text.includes("دیروز")) {
    const date = new Date(Date.now() - (text.includes("دیروز") ? 86400000 : 0));
    fields.date = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(date);
  }
  return seed;
}
