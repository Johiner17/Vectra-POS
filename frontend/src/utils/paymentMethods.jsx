import { Banknote, CreditCard, DollarSign, Smartphone } from 'lucide-react';

const BinanceIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M12 2 L22 12 L12 22 L2 12 Z" />
        <path d="M12 7 L15 10 L12 13 L9 10 Z" />
        <path d="M7 12 L10 9 L10 15 L7 12 Z" />
        <path d="M17 12 L14 9 L14 15 L17 12 Z" />
        <path d="M12 17 L15 14 L12 11 L9 14 Z" />
    </svg>
);

export const PAYMENT_METHODS = [
    { id: 'punto_venta', label: 'Punto de Venta', moneda: 'BS', icon: CreditCard, color: '#2563eb' },
    { id: 'transferencia_bs', label: 'Pago Móvil', moneda: 'BS', icon: Smartphone, color: '#db2777' },
    { id: 'efectivo_bs', label: 'Efectivo Bs.', moneda: 'BS', icon: Banknote, color: '#ca8a04' },
    { id: 'efectivo_usd', label: 'Efectivo USD', moneda: 'USD', icon: DollarSign, color: '#16a34a' },
    { id: 'transferencia_usd', label: 'Binance USDT', moneda: 'USD', icon: BinanceIcon, color: '#7c3aed' },
];

export const MIXTO_AVAILABLE_METHODS = PAYMENT_METHODS;
