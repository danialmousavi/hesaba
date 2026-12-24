export type Product = { id: string; code: string; name: string; type: "GOODS" | "SERVICE"; unit: string; salePrice: string; purchasePrice: string | null; description: string | null; isActive: boolean };

export const validPrice = (value: string) => /^\d{1,20}$/.test(value);
