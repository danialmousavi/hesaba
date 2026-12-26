import "server-only";

export type AssistantAccess = "GUIDE" | "READ" | "DRAFT" | "CONFIRM";

/**
 * The assistant's product map. Keep this in sync with the dashboard routes.
 *
 * `access` describes the highest capability currently available through the
 * assistant, not the permission required by the page itself:
 * - GUIDE: explain the screen and take the user to it
 * - READ: safely read a bounded report for the active organization
 * - DRAFT: prepare a non-persisted proposal
 * - CONFIRM: persist only after an explicit confirmation step
 */
export type AssistantCapability = {
  title: string;
  href: string;
  description: string;
  operations: string[];
  access: AssistantAccess;
  keywords: RegExp;
};

export const assistantCapabilities: AssistantCapability[] = [
  { title: "فاکتورهای خرید", href: "/dashboard/purchase-invoices", description: "پیش‌نویس خرید و ثبت بدهی تأمین‌کننده را مدیریت می‌کند.", operations: ["مشاهده خرید", "پیش‌نمایش و ثبت"], access: "DRAFT", keywords: /(فاکتور(?:‌?های?)?[\s‌]+خرید|خرید از ت[اأ]مین)/u },
  { title: "نمای کلی", href: "/dashboard", description: "شاخص‌های درآمد، هزینه، سود و آخرین اسناد را نشان می‌دهد.", operations: ["بررسی سریع وضعیت مالی"], access: "READ", keywords: /(داشبورد|نمای کلی|خلاصه)/u },
  { title: "سازمان من", href: "/dashboard/organization", description: "مدیر می‌تواند نام، اعضا و نقش‌ها را پس از تأیید تغییر دهد.", operations: ["ویرایش مشخصات", "مدیریت عضو و نقش"], access: "CONFIRM", keywords: /(سازمان|اعضا|نقش|کاربر)/u },
  { title: "پروفایل و امنیت", href: "/dashboard/profile", description: "نام، رمز عبور و نشست‌های حساب کاربری را مدیریت می‌کند.", operations: ["ویرایش پروفایل", "تغییر رمز", "مدیریت نشست"], access: "GUIDE", keywords: /(پروفایل|رمز|گذرواژه|امنیت|حساب کاربری)/u },
  { title: "سال مالی", href: "/dashboard/fiscal-years", description: "سال مالی ایجاد، بسته و عملیات اختتامیه را پیش‌نمایش می‌کند.", operations: ["ایجاد سال", "پیش‌نمایش اختتامیه", "بستن سال"], access: "CONFIRM", keywords: /(سال مالی|اختتام|بستن سال|انتقال مانده)/u },
  { title: "کدینگ حساب‌ها", href: "/dashboard/accounts", description: "حساب‌های دارایی، بدهی، سرمایه، درآمد و هزینه را تعریف و مدیریت می‌کند.", operations: ["تعریف حساب", "ویرایش و غیرفعال‌سازی حساب"], access: "CONFIRM", keywords: /(کدینگ|حساب‌ها|حسابها|حساب درآمد|حساب هزینه|صندوق|بانک)/u },
  { title: "مشتریان و تأمین‌کنندگان", href: "/dashboard/parties", description: "اشخاص، مشتریان، تأمین‌کنندگان و حساب‌های مرتبط آن‌ها را مدیریت می‌کند.", operations: ["ثبت شخص", "ویرایش شخص", "تخصیص حساب دریافتنی/پرداختنی"], access: "GUIDE", keywords: /(مشتری|تأمین|تامین|شخص|طرف حساب)/u },
  { title: "کالا و خدمات", href: "/dashboard/products", description: "کالا، خدمت، واحد و قیمت‌های فروش را مدیریت می‌کند.", operations: ["ثبت کالا یا خدمت", "ویرایش قیمت و واحد"], access: "GUIDE", keywords: /(کالا|خدمت|محصول|قیمت فروش)/u },
  { title: "اسناد حسابداری", href: "/dashboard/journal", description: "اسناد دوطرفه را ایجاد، بررسی، نهایی یا برگشت می‌کند.", operations: ["ثبت سند", "نهایی‌سازی", "برگشت سند"], access: "DRAFT", keywords: /(سند حسابداری|دفتر روزنامه|بدهکار|بستانکار|برگشت سند)/u },
  { title: "درآمد و هزینه", href: "/dashboard/transactions", description: "پیش‌نویس و ثبت نهایی درآمد و هزینه را مدیریت می‌کند.", operations: ["ساخت پیش‌نویس درآمد", "ساخت پیش‌نویس هزینه", "ثبت نهایی در صفحه عملیات"], access: "CONFIRM", keywords: /(درآمد|هزینه|فروش نقدی|خرج)/u },
  { title: "فاکتورهای فروش", href: "/dashboard/invoices", description: "فاکتور فروش را ایجاد، صادر، چاپ یا ابطال می‌کند.", operations: ["ساخت پیش‌نویس", "صدور", "چاپ", "ابطال"], access: "CONFIRM", keywords: /(فاکتور|صورتحساب|فروش)/u },
  { title: "دریافت از مشتریان", href: "/dashboard/receipts", description: "دریافت‌ها و تخصیص آن‌ها به فاکتورهای مشتری را ثبت می‌کند.", operations: ["ثبت دریافت", "تخصیص به فاکتور"], access: "GUIDE", keywords: /(دریافت|وصول|پرداخت مشتری)/u },
  { title: "پرداخت به تأمین‌کنندگان", href: "/dashboard/supplier-payments", description: "پرداخت‌های تأمین‌کننده را به‌صورت پیش‌نویس و ثبت‌شده مدیریت می‌کند.", operations: ["ثبت پرداخت", "تخصیص به خرید"], access: "GUIDE", keywords: /(پرداخت|تأمین‌کننده|تامین‌کننده)/u },
  { title: "تراز آزمایشی", href: "/dashboard/reports/trial-balance", description: "جمع بدهکار و بستانکار حساب‌ها را برای یک سال مالی گزارش می‌کند.", operations: ["مشاهده تراز"], access: "READ", keywords: /(تراز آزمایشی|تراز)/u },
  { title: "مانده اشخاص و فاکتورها", href: "/dashboard/reports/party-balances", description: "مانده مشتریان، تأمین‌کنندگان و فاکتورها را گزارش می‌کند.", operations: ["بررسی مانده و سررسید"], access: "GUIDE", keywords: /(مانده اشخاص|مانده مشتری|مطالبات|بدهی)/u },
  { title: "گزارش فروش و مطالبات", href: "/dashboard/reports/sales", description: "فروش، فاکتورهای صادرشده و مطالبات را گزارش می‌کند.", operations: ["بررسی فروش و مطالبات"], access: "GUIDE", keywords: /(گزارش فروش|فروش و مطالبات|مطالبات)/u },
  { title: "دفتر کل", href: "/dashboard/reports/general-ledger", description: "گردش و مانده یک حساب را در سال مالی نشان می‌دهد.", operations: ["بررسی گردش و مانده حساب"], access: "GUIDE", keywords: /(دفتر کل|گردش حساب)/u },
  { title: "سود و زیان", href: "/dashboard/reports/profit-loss", description: "درآمد، هزینه و نتیجه عملکرد را گزارش می‌کند.", operations: ["نمایش سود و زیان"], access: "READ", keywords: /(سود و زیان|سود|زیان)/u },
  { title: "دستیار هوشمند", href: "/dashboard/assistant", description: "گفت‌وگوی محلی، گزارش‌خوانی و ساخت پیش‌نویس با تأیید کاربر را فراهم می‌کند.", operations: ["راهنمایی", "گزارش‌خوانی", "پیش‌نویس کنترل‌شده"], access: "CONFIRM", keywords: /(دستیار|هوش مصنوعی|ollama)/u },
];

export function assistantNavigation(message: string) {
  return assistantCapabilities.find((capability) => capability.keywords.test(message)) ?? null;
}

export function assistantCapabilityContext(message: string) {
  const relevant = assistantCapabilities.filter(item => item.keywords.test(message)).slice(0, 3);
  const topics = assistantCapabilities.map(item => item.title).join("، ");
  return [topics, ...relevant.map(item => `${item.title} · ${item.description} کارها: ${item.operations.join("، ")}`)].join("\n");
}
