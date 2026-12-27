export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  addedAt: Date;
}

export interface Cart {
  customerId: string;
  items: CartItem[];
  updatedAt: Date | null;
}
