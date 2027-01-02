import React, { useEffect, useMemo, useState } from 'react';
import { adminOrdersApi, getApiErrorMessage, type AdminOrder } from '../lib/adminApi';
import AdminDialog from '../components/AdminDialog';
import OrdersStats from '../components/Orders/OrdersStats';
import OrdersFilters from '../components/Orders/OrdersFilters';
import OrdersTable from '../components/Orders/OrdersTable';
import '../styles/Orders.css';

export interface Order {
  id: string;
  apiId?:string;
  sellerId: string | number;
  customerId: string | number;
  customerName: string;
  totalAmount: number;
  status:
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'shipped'
    | 'delivered'
    | 'cancelled'
    | 'refunded';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  items: number;
  createdAt: string;
  updatedAt: string;
}

const mapApiOrder = (order: AdminOrder): Order => ({
  id: order.orderNumber || order.id,
  apiId:order.id,
  sellerId: order.sellerId,
  customerId: order.customerId,
  customerName:
    order.customerName || (order.customer && (order.customer.firstName || order.customer.lastName)
      ? `${order.customer.firstName ?? ''} ${order.customer.lastName ?? ''}`.trim()
      : `Customer #${order.customerId}`),
  totalAmount: order.total,
  status: (order.status || 'pending').toLowerCase() as Order['status'],
  paymentStatus: (order.paymentStatus === 'UNPAID' ? 'pending' : (order.paymentStatus || 'pending').toLowerCase()) as Order['paymentStatus'],
  items: Array.isArray(order.items) ? order.items.length : 0,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

const statusOptions = [
  'All',
  'Pending',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refunded',
];

const paymentOptions = ['All', 'Pending', 'Paid', 'Failed', 'Refunded'];

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

export const Orders: React.FC = () => {
  const [detail,setDetail]=useState<Order|null>(null);
  const [page,setPage]=useState(1),[pages,setPages]=useState(1);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');

  useEffect(() => {
    let cancelled = false;setIsLoading(true);setLoadError(null);

    adminOrdersApi
      .list({ limit:25,page,search:searchQuery.trim()||undefined,status:statusFilter==="All"?undefined:statusFilter.toUpperCase(),paymentStatus:paymentFilter==="All"?undefined:paymentFilter==="Pending"?"UNPAID":paymentFilter.toUpperCase() })
      .then((response) => {
        if (cancelled) return;
        setOrders(response.data.map(mapApiOrder));setPages(response.totalPages);
        setIsLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(getApiErrorMessage(error));
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page,searchQuery,statusFilter,paymentFilter]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !query ||
        order.id.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.sellerId.toString().includes(query);

      const matchesStatus =
        statusFilter === 'All' ||
        order.status.toLowerCase() === statusFilter.toLowerCase();

      const matchesPayment =
        paymentFilter === 'All' ||
        order.paymentStatus.toLowerCase() === paymentFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, searchQuery, statusFilter, paymentFilter]);

  const totalRevenue = orders.reduce((sum, order) => sum + order.totalAmount, 0);
  const averageOrderValue = orders.length ? totalRevenue / orders.length : 0;

  const clearFilters = () => {
    setPage(1);setSearchQuery('');
    setStatusFilter('All');
    setPaymentFilter('All');
  };

  return (
    <div className="orders-page">
      <header className="orders-page__header">
        <div>
          <h1 className="orders-page__title">Orders</h1>
          <p className="orders-page__subtitle">
            Review orders · summary reflects the current page
          </p>
        </div>
      </header>

      <OrdersStats
        total={orders.length}
        delivered={orders.filter((order) => order.status === 'delivered').length}
        totalRevenue={formatCurrency(totalRevenue)}
        averageOrderValue={formatCurrency(averageOrderValue)}
      />

      {loadError && (
        <div className="orders-page__error" role="alert">
          {loadError}
        </div>
      )}

      <OrdersFilters
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        paymentFilter={paymentFilter}
        statusOptions={statusOptions}
        paymentOptions={paymentOptions}
        onSearchChange={v=>{setSearchQuery(v);setPage(1);}}
        onStatusChange={v=>{setStatusFilter(v);setPage(1);}}
        onPaymentChange={v=>{setPaymentFilter(v);setPage(1);}}
        onClear={clearFilters}
      />

      <OrdersTable
        orders={filteredOrders}
        isLoading={isLoading}
        formatCurrency={formatCurrency} onManage={setDetail}
      />

      {!isLoading && (
        <footer className="orders-page__footer">
          <span>
            Page {page} of {pages} · {filteredOrders.length} orders
          </span>

          <div className="orders-page__pagination">
            <button type="button" className="orders-secondary-button" disabled={page<=1} onClick={()=>setPage(v=>v-1)}>
              Previous
            </button>
            <button type="button" className="orders-secondary-button" disabled={page>=pages} onClick={()=>setPage(v=>v+1)}>
              Next
            </button>
          </div>
        </footer>
      )}
      {detail&&<AdminDialog title={detail.id} onClose={()=>setDetail(null)}><p>Customer: {detail.customerName}</p><p>Seller: {detail.sellerId}</p><p>Amount: {formatCurrency(detail.totalAmount)}</p><p>Items: {detail.items} · Status: {detail.status} · Payment: {detail.paymentStatus}</p><p>Payment and refund changes are not performed from this view.</p></AdminDialog>}
    </div>
  );
};

export default Orders;
