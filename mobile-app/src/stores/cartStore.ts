import { create } from 'zustand';

export interface CartItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  price: number;
  unit: string;
  hsnCode: string;
}

interface CartStore {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  getTotalAmount: () => number;
  getTotalItems: () => number;
}

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],

  addItem: (item: CartItem) => {
    set(state => {
      const existingItem = state.items.find(i => i.productId === item.productId);

      if (existingItem) {
        // Update quantity if item already exists
        return {
          items: state.items.map(i =>
            i.productId === item.productId
              ? { ...i, quantity: i.quantity + item.quantity }
              : i
          ),
        };
      } else {
        // Add new item
        return {
          items: [...state.items, item],
        };
      }
    });
  },

  updateQuantity: (productId: string, quantity: number) => {
    set(state => ({
      items: state.items.map(item =>
        item.productId === productId ? { ...item, quantity } : item
      ),
    }));
  },

  removeItem: (productId: string) => {
    set(state => ({
      items: state.items.filter(item => item.productId !== productId),
    }));
  },

  clearCart: () => {
    set({ items: [] });
  },

  getTotalAmount: () => {
    const { items } = get();
    return items.reduce((total, item) => total + item.price * item.quantity, 0);
  },

  getTotalItems: () => {
    const { items } = get();
    return items.reduce((total, item) => total + item.quantity, 0);
  },
}));
