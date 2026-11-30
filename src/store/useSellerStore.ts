import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface SellerProfile {
  sellerName: string;
  sellerGstin: string;
  sellerPhone: string;
  sellerAddress: string;
  sellerState: string;
}

interface SellerState extends SellerProfile {
  updateSellerProfile: (patch: Partial<SellerProfile>) => void;
}

export const useSellerStore = create<SellerState>()(
  persist(
    (set) => ({
      sellerName: 'Shree Balaji Kirana & General Store',
      sellerGstin: '27AABCS1429B1Z5',
      sellerPhone: '+91 98200 11223',
      sellerAddress: 'Shop 14, Main Mandi Road, Pune',
      sellerState: 'Maharashtra',
      updateSellerProfile: (patch) => set((state) => ({ ...state, ...patch })),
    }),
    {
      name: 'bhashabill_seller_profile_v1',
    }
  )
);