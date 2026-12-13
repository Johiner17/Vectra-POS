import React, { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
    Wallet, ArrowDownRight, ArrowUpRight, DollarSign, ShoppingBag,
    Search, Pencil, Trash2, Download, Plus, Inbox, RefreshCw
} from 'lucide-react';
import {
    cashFlowRepository,
    ALL_CASH_CATEGORIES,
    CASH_PAYMENT_METHODS,
    getCategoryMeta,
    getPaymentMethodMeta,
} from '../services/cashFlowRepository';
import { useIsMobile } from '../hooks/useIsMobile';
import { formatBs } from '../utils/formatters';
import StatCard from '../components/StatCard';
import CashMovementModal from '../components/CashMovementModal';

const ChartTooltip = ({ active, payload, label, period }) => {
    if (!active || !payload || !payload.length) return null;
    let formattedLabel = label;
    if (period === 'semana' || period === 'mes') {
        try {
            formattedLabel = new Date(label + 'T00:00:00').toLocaleDateString('es-VE', { day: '2-digit', month: 'short' });
        } catch {}
    }
    return (
        <div style={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '0.7rem', boxShadow: '0 4px 10px rgba(0,0,0,0.08)' }}>
            <p style={{ margin: '0 0 0.3rem', fontWeight: 700, fontSize: '0.8rem', color: '#0f172a' }}>{formattedLabel}</p>
            {payload.map((entry) => (
                <p key={entry.dataKey} style={{ margin: '0.1rem 0', fontSize: '0.78rem', fontWeight: 600, color: entry.color }}>
                    {entry.name}: ${Number(entry.value || 0).toFixed(2)}
                </p>
            ))}
        </div>
    );
};

const CashFlow = () => {
    const isMobile = useIsMobile(768);
    const isNarrow = useIsMobile(960);

    const [period, setPeriod] = useState('dia');
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);

    // Filtros de listado
    const [typeFilter, setTypeFilter] = useState('todos'); // 'todos' | 'egreso' | 'ingreso'
    const [categoryFilter, setCategoryFilter] = useState('todas');
    const [searchTerm, setSearchTerm] = useState('');
    const [insightTab, setInsightTab] = useState('categorias'); // 'categorias' | 'canales'

    // Modales
    const [modalOpen, setModalOpen] = useState(false);
    const [modalInitialType, setModalInitialType] = useState('egreso');
    const [editingMovement, setEditingMovement] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);

    const loadOverview = useCallback(async () => {
        try {
            const data = await cashFlowRepository.getOverview(period);
            setOverview(data);
        } catch (err) {
            console.error(err);
            toast.error('Error al cargar flujo de caja');
        } finally {
            setLoading(false);
        }
    }, [period]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const openNewModal = (tipo) => {
        setEditingMovement(null);
        setModalInitialType(tipo);
        setModalOpen(true);
    };

    const openEditModal = (mov) => {
        setEditingMovement(mov);
        setModalInitialType(mov.tipo);
        setModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!pendingDelete) return;
        try {
            await cashFlowRepository.delete(pendingDelete.id);
            toast.success('Movimiento eliminado');
            setPendingDelete(null);
            loadOverview();
        } catch (err) {
            toast.error(err.message || 'No se pudo eliminar');
        }
    };

    const handleExportCsv = async () => {
        try {
            const count = await cashFlowRepository.exportCsv(filteredMovements);
            toast.success(`CSV exportado (${count} movimientos)`);
        } catch (err) {
            toast.error(err.message || 'No hay movimientos para exportar');
        }
    };

    const summary = overview?.summary;
    const movements = overview?.movements || [];

    const filteredMovements = movements.filter((m) => {
        if (typeFilter !== 'todos' && m.tipo !== typeFilter) return false;
        if (categoryFilter !== 'todas' && m.categoria !== categoryFilter) return false;
        if (searchTerm.trim()) {
            const q = searchTerm.trim().toLowerCase();
            const catLabel = getCategoryMeta(m.categoria, m.tipo).label.toLowerCase();
            const matchConcept = String(m.concepto || '').toLowerCase().includes(q);
            const matchNotes = String(m.notas || '').toLowerCase().includes(q);
            if (!matchConcept && !matchNotes && !catLabel.includes(q)) return false;
        }
        return true;
    });

    const netPositive = (summary?.neto_usd ?? 0) >= 0;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', maxWidth: '100%' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
                <div>
                    <h1 className="page-title" style={{ fontSize: '1.5rem', margin: 0 }}>Flujo de Caja</h1>
                    <p style={{ color: '#64748b', fontSize: '0.875rem', margin: '0.2rem 0 0' }}>
                        Control real de ingresos, gastos y ganancia neta del negocio
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => openNewModal('egreso')}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                            padding: '0.6rem 0.95rem', borderRadius: '0.65rem',
                            background: 'linear-gradient(135deg, #9f1239 0%, #9f1239dd 100%)', color: 'white',
                            fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer',
                            boxShadow: '0 6px 16px -4px rgba(159, 18, 57, 0.28)',
                        }}
                    >
                        <ArrowDownRight size={16} /> Registrar Gasto
                    </button>
                    <button
                        type="button"
                        onClick={() => openNewModal('ingreso')}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                            padding: '0.6rem 0.95rem', borderRadius: '0.65rem',
                            backgroundColor: '#16a34a', color: 'white',
                            fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer',
                            boxShadow: '0 4px 12px rgba(22,163,74,0.25)',
                        }}
                    >
                        <Plus size={16} /> Entrada Extra
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={filteredMovements.length === 0}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                            padding: '0.6rem 0.85rem', borderRadius: '0.65rem',
                            backgroundColor: 'white', border: '1px solid #e2e8f0',
                            color: filteredMovements.length === 0 ? '#94a3b8' : '#334155',
                            fontSize: '0.82rem', fontWeight: 600,
                            cursor: filteredMovements.length === 0 ? 'not-allowed' : 'pointer',
                        }}
                    >
                        <Download size={15} /> CSV
                    </button>
                </div>
            </div>

            {/* Selector de Período */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{
                    display: 'inline-flex', alignItems: 'center',
                    backgroundColor: 'white', padding: '0.25rem',
                    borderRadius: '0.75rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                    overflowX: 'auto', maxWidth: '100%',
                }}>
                    {[
                        { id: 'dia', label: 'Hoy' },
                        { id: 'semana', label: 'Semana' },
                        { id: 'mes', label: 'Mes' },
                        { id: 'anio', label: 'Año' },
                        { id: 'todo', label: 'Todo' },
                    ].map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => setPeriod(item.id)}
                            style={{
                                padding: isMobile ? '0.45rem 0.85rem' : '0.5rem 1.1rem',
                                borderRadius: '0.5rem', fontSize: '0.82rem', fontWeight: 600,
                                cursor: 'pointer', whiteSpace: 'nowrap',
                                backgroundColor: period === item.id ? '#2563eb' : 'transparent',
                                color: period === item.id ? 'white' : '#64748b',
                            }}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {overview?.rate > 0 && (
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', backgroundColor: 'white', padding: '0.4rem 0.75rem', borderRadius: '0.55rem', border: '1px solid #e2e8f0' }}>
                        Tasa BCV publicada{overview.rate_date ? ` · vigencia ${new Date(`${overview.rate_date}T12:00:00`).toLocaleDateString('es-VE')}` : ''}: <strong style={{ color: '#0f172a' }}>Bs. {formatBs(overview.rate)}</strong>
                    </span>
                )}
            </div>

            {/* KPIs Principales */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <StatCard
                    title="Ganancia Neta Real"
                    value={summary
                        ? `${netPositive ? '' : '-'}$${Math.abs(summary.neto_usd).toFixed(2)}`
                        : '$0.00'}
                    subtitle={summary
                        ? `Bs. ${formatBs(summary.neto_bs)} · Margen ${summary.margen_neto_pct}%`
                        : ''}
                    icon={Wallet}
                    color={netPositive ? '#16a34a' : '#9f1239'}
                    loading={loading}
                />
                <StatCard
                    title="Ventas POS"
                    value={summary ? `$${summary.ventas_usd.toFixed(2)}` : '$0.00'}
                    subtitle={summary ? `${summary.ventas_count} ventas · Bs. ${formatBs(summary.ventas_bs)}` : ''}
                    icon={ShoppingBag}
                    color="#2563eb"
                    loading={loading}
                />
                <StatCard
                    title="Entradas Extra"
                    value={summary ? `+$${summary.ingresos_extra_usd.toFixed(2)}` : '+$0.00'}
                    subtitle={summary ? `${summary.ingresos_count} registros · Bs. ${formatBs(summary.ingresos_extra_bs)}` : ''}
                    icon={ArrowUpRight}
                    color="#059669"
                    loading={loading}
                />
                <StatCard
                    title="Salidas / Gastos"
                    value={summary ? `-$${summary.egresos_usd.toFixed(2)}` : '-$0.00'}
                    subtitle={summary ? `${summary.egresos_count} gastos · Bs. ${formatBs(summary.egresos_bs)}` : ''}
                    icon={ArrowDownRight}
                    color="#9f1239"
                    loading={loading}
                />
            </div>

            {/* Gráfico Comparativo + Desglose (Categorías / Saldo por Método) */}
            <div style={{ display: 'grid', gridTemplateColumns: isNarrow ? '1fr' : '1.4fr 1fr', gap: '1.25rem' }}>
                {/* Gráfico Ingresos vs Egresos */}
                <div style={{ backgroundColor: 'white', borderRadius: '1rem', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', minWidth: 0 }}>
                    <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#1e293b' }}>
                        Ingresos vs. Gastos (USD)
                    </h3>
                    <div style={{ height: '240px' }}>
                        {loading ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                                <RefreshCw size={22} color="#64748b" style={{ animation: 'spin 1s linear infinite' }} />
                            </div>
                        ) : overview?.trend?.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={overview.trend}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                    <XAxis dataKey="punto" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                                    <Tooltip content={<ChartTooltip period={period} />} />
                                    <Legend wrapperStyle={{ fontSize: '0.78rem' }} />
                                    <Bar dataKey="ingresos" name="Ingresos" fill="#2563eb" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="egresos" name="Gastos" fill="#9f1239" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '0.4rem', color: '#94a3b8' }}>
                                <Inbox size={28} />
                                <p style={{ margin: 0, fontSize: '0.84rem' }}>Sin movimientos ni ventas en este período.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Desglose por Categoría / Saldo por Canal */}
                <div style={{ backgroundColor: 'white', borderRadius: '1rem', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'inline-flex', backgroundColor: '#f1f5f9', padding: '0.22rem', borderRadius: '0.6rem' }}>
                            <button
                                type="button"
                                onClick={() => setInsightTab('categorias')}
                                style={{
                                    padding: '0.35rem 0.7rem', borderRadius: '0.45rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                    backgroundColor: insightTab === 'categorias' ? 'white' : 'transparent',
                                    color: insightTab === 'categorias' ? '#0f172a' : '#64748b',
                                }}
                            >
                                Gastos por Categoría
                            </button>
                            <button
                                type="button"
                                onClick={() => setInsightTab('canales')}
                                style={{
                                    padding: '0.35rem 0.7rem', borderRadius: '0.45rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                                    backgroundColor: insightTab === 'canales' ? 'white' : 'transparent',
                                    color: insightTab === 'canales' ? '#0f172a' : '#64748b',
                                }}
                            >
                                Saldo por Método
                            </button>
                        </div>
                    </div>

                    {insightTab === 'categorias' ? (
                        overview?.expensesByCategory?.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {overview.expensesByCategory.map((cat) => (
                                    <div key={cat.id}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                                            <span style={{ fontWeight: 600, color: '#334155' }}>
                                                {cat.label} <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>({cat.count})</span>
                                            </span>
                                            <span style={{ fontWeight: 700, color: '#9f1239' }}>
                                                -${cat.total_usd.toFixed(2)} <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>({cat.pct}%)</span>
                                            </span>
                                        </div>
                                        <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
                                            <div style={{ width: `${cat.pct}%`, height: '100%', backgroundColor: cat.color, borderRadius: '999px' }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 0', color: '#94a3b8', gap: '0.35rem' }}>
                                <DollarSign size={26} />
                                <p style={{ margin: 0, fontSize: '0.82rem' }}>No hay gastos registrados en este período.</p>
                            </div>
                        )
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                            {(overview?.channelBalances || []).map((ch) => (
                                <div
                                    key={ch.id}
                                    style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '0.55rem 0.75rem', borderRadius: '0.6rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                                    }}
                                >
                                    <div>
                                        <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>{ch.label}</p>
                                        <p style={{ margin: '0.1rem 0 0', fontSize: '0.7rem', color: '#64748b' }}>
                                            +${ch.entradas_usd.toFixed(2)} / -${ch.salidas_usd.toFixed(2)}
                                        </p>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <p style={{ margin: 0, fontSize: '0.86rem', fontWeight: 800, color: ch.neto_usd >= 0 ? '#0f172a' : '#9f1239' }}>
                                            ${ch.neto_usd.toFixed(2)}
                                        </p>
                                        {ch.moneda === 'BS' && (
                                            <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b' }}>
                                                Bs. {formatBs(ch.neto_orig)}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Historial de Movimientos */}
            <div style={{ backgroundColor: 'white', borderRadius: '1rem', padding: isMobile ? '1rem' : '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#1e293b' }}>
                        Historial de Entradas y Salidas ({filteredMovements.length})
                    </h3>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
                        {/* Buscador */}
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '0.4rem',
                            backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                            borderRadius: '0.55rem', padding: '0.4rem 0.65rem',
                            flex: isMobile ? 1 : 'none', minWidth: '170px',
                        }}>
                            <Search size={15} color="#94a3b8" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Buscar concepto..."
                                style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: '0.82rem', width: '100%', color: '#0f172a' }}
                            />
                        </div>

                        {/* Filtro tipo */}
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            style={{ padding: '0.42rem 0.6rem', borderRadius: '0.55rem', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}
                        >
                            <option value="todos">Todos</option>
                            <option value="egreso">Solo Gastos</option>
                            <option value="ingreso">Solo Entradas</option>
                        </select>

                        {/* Filtro categoría */}
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            style={{ padding: '0.42rem 0.6rem', borderRadius: '0.55rem', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}
                        >
                            <option value="todas">Todas las categorías</option>
                            {ALL_CASH_CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {filteredMovements.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#94a3b8' }}>
                        <Wallet size={34} style={{ marginBottom: '0.5rem', opacity: 0.6 }} />
                        <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: '#64748b' }}>
                            No hay movimientos registrados con estos filtros
                        </p>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem' }}>
                            Registra gastos de ingredientes, servicios o entradas de caja para ver tu ganancia real.
                        </p>
                    </div>
                ) : isMobile ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {filteredMovements.map((m) => {
                            const cat = getCategoryMeta(m.categoria, m.tipo);
                            const method = getPaymentMethodMeta(m.metodo_pago);
                            const isIngreso = m.tipo === 'ingreso';
                            const usdVal = Number(m.monto_usd_centavos || 0) / 100;
                            const bsVal = Number(m.monto_bs_centavos || 0) / 100;

                            return (
                                <div key={m.id} style={{ padding: '0.85rem', borderRadius: '0.8rem', border: '1px solid #e2e8f0', backgroundColor: '#fafafa' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                        <div style={{ minWidth: 0 }}>
                                            <span style={{
                                                display: 'inline-block', fontSize: '0.68rem', fontWeight: 700,
                                                padding: '0.15rem 0.45rem', borderRadius: '999px',
                                                backgroundColor: isIngreso ? '#dcfce7' : '#ffe4e6',
                                                color: isIngreso ? '#15803d' : '#881337',
                                                marginBottom: '0.3rem',
                                            }}>
                                                {isIngreso ? 'Entrada' : 'Gasto'} · {cat.label}
                                            </span>
                                            <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>{m.concepto}</p>
                                            {m.notas && <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>{m.notas}</p>}
                                        </div>
                                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                            <p style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: isIngreso ? '#16a34a' : '#9f1239' }}>
                                                {isIngreso ? '+' : '-'}${usdVal.toFixed(2)}
                                            </p>
                                            <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
                                                Bs. {formatBs(bsVal)}
                                            </p>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.6rem', paddingTop: '0.5rem', borderTop: '1px solid #e2e8f0', fontSize: '0.72rem', color: '#64748b' }}>
                                        <span>{method.label} · {new Date(m.fecha || m.created_at).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}</span>
                                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                                            <button type="button" onClick={() => openEditModal(m)} style={{ padding: '0.3rem', borderRadius: '0.4rem', backgroundColor: '#eff6ff', color: '#2563eb' }}>
                                                <Pencil size={14} />
                                            </button>
                                            <button type="button" onClick={() => setPendingDelete(m)} style={{ padding: '0.3rem', borderRadius: '0.4rem', backgroundColor: '#fff1f2', color: '#9f1239' }}>
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase' }}>
                                    <th style={{ padding: '0.7rem 0.65rem' }}>Fecha</th>
                                    <th style={{ padding: '0.7rem 0.65rem' }}>Tipo / Categoría</th>
                                    <th style={{ padding: '0.7rem 0.65rem' }}>Concepto</th>
                                    <th style={{ padding: '0.7rem 0.65rem' }}>Método</th>
                                    <th style={{ padding: '0.7rem 0.65rem', textAlign: 'right' }}>Monto USD</th>
                                    <th style={{ padding: '0.7rem 0.65rem', textAlign: 'right' }}>Monto Bs.</th>
                                    <th style={{ padding: '0.7rem 0.65rem', textAlign: 'right' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredMovements.map((m) => {
                                    const cat = getCategoryMeta(m.categoria, m.tipo);
                                    const method = getPaymentMethodMeta(m.metodo_pago);
                                    const isIngreso = m.tipo === 'ingreso';
                                    const usdVal = Number(m.monto_usd_centavos || 0) / 100;
                                    const bsVal = Number(m.monto_bs_centavos || 0) / 100;

                                    return (
                                        <tr key={m.id} style={{ borderBottom: '1px solid #f1f5f9', fontSize: '0.84rem' }}>
                                            <td style={{ padding: '0.75rem 0.65rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                                                {new Date(m.fecha || m.created_at).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem' }}>
                                                <span style={{
                                                    display: 'inline-block', fontSize: '0.72rem', fontWeight: 700,
                                                    padding: '0.18rem 0.5rem', borderRadius: '999px',
                                                    backgroundColor: isIngreso ? '#dcfce7' : '#ffe4e6',
                                                    color: isIngreso ? '#15803d' : '#881337',
                                                    whiteSpace: 'nowrap',
                                                }}>
                                                    {isIngreso ? 'Entrada' : 'Gasto'} · {cat.label}
                                                </span>
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem' }}>
                                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{m.concepto}</div>
                                                {m.notas && <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{m.notas}</div>}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem', color: '#475569', whiteSpace: 'nowrap' }}>
                                                {method.label}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', fontWeight: 800, color: isIngreso ? '#16a34a' : '#9f1239', whiteSpace: 'nowrap' }}>
                                                {isIngreso ? '+' : '-'}${usdVal.toFixed(2)}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', color: '#475569', whiteSpace: 'nowrap' }}>
                                                Bs. {formatBs(bsVal)}
                                            </td>
                                            <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(m)}
                                                    style={{ padding: '0.35rem', borderRadius: '0.4rem', backgroundColor: '#eff6ff', color: '#2563eb', marginRight: '0.35rem', cursor: 'pointer' }}
                                                    title="Editar"
                                                >
                                                    <Pencil size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setPendingDelete(m)}
                                                    style={{ padding: '0.35rem', borderRadius: '0.4rem', backgroundColor: '#fff1f2', color: '#9f1239', cursor: 'pointer' }}
                                                    title="Eliminar"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modal Crear/Editar */}
            <CashMovementModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                initialType={modalInitialType}
                movement={editingMovement}
                currentRate={overview?.rate || 0}
                onSaved={loadOverview}
            />

            {/* Modal Confirmar Eliminación */}
            {pendingDelete && (
                <div
                    onClick={() => setPendingDelete(null)}
                    style={{
                        position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        zIndex: 9999, padding: '1rem',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ backgroundColor: 'white', borderRadius: '1rem', padding: '1.4rem', width: '100%', maxWidth: '380px', boxShadow: '0 20px 45px rgba(0,0,0,0.25)' }}
                    >
                        <h3 style={{ margin: '0 0 0.5rem', color: '#0f172a', fontSize: '1.05rem' }}>¿Eliminar movimiento?</h3>
                        <p style={{ margin: '0 0 1.15rem', fontSize: '0.85rem', color: '#475569' }}>
                            Se eliminará <strong>{pendingDelete.concepto}</strong> y se recalcularán las ganancias reales.
                        </p>
                        <div style={{ display: 'flex', gap: '0.65rem' }}>
                            <button
                                type="button"
                                onClick={() => setPendingDelete(null)}
                                style={{ flex: 1, padding: '0.65rem', borderRadius: '0.55rem', backgroundColor: '#f1f5f9', color: '#475569', fontWeight: 600 }}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={confirmDelete}
                                style={{ flex: 1, padding: '0.65rem', borderRadius: '0.55rem', background: 'linear-gradient(135deg, #9f1239 0%, #9f1239dd 100%)', color: 'white', fontWeight: 700 }}
                            >
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CashFlow;
